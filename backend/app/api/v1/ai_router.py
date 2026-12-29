"""AI inference REST endpoints for longitudinal digital biomarkers."""

from typing import Annotated, Optional
from uuid import UUID
import jwt

from fastapi import APIRouter, Depends, Query, status, HTTPException
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.core.config import settings
from app.schemas.ai_schemas import AIAnalysisRequest, AIAnalysisResponse, AIHistoryResponse
from app.services.ai_service import AIService

router = APIRouter(prefix="/ai", tags=["AI Biomarker Inference"])


@router.post(
    "/analyze",
    response_model=AIAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Analyze one multimodal daily monitoring session",
)
def analyze_session(
    payload: AIAnalysisRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AIAnalysisResponse:
    """Runs the observational model only after server-verified audio and video quality approval."""
    token = payload.multimodal_quality_token
    if not token:
        raise HTTPException(status_code=422, detail="Both audio and video recordings must pass the separate 80% quality checks before this check-in can be submitted.")
    try:
        claims = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=422, detail="The recording quality approval has expired or is invalid. Please repeat both recording quality checks.")
    if not claims.get("jti") or claims.get("sub") != str(current_user.id) or claims.get("purpose") != "nuvyra_multimodal_checkin" or claims.get("consent_recorded") is not True:
        raise HTTPException(status_code=403, detail="The recording approval does not belong to this account or consent was not recorded.")
    if min(float(claims.get("audio_quality_score", 0)), float(claims.get("video_quality_score", 0))) < 80:
        raise HTTPException(status_code=422, detail="Both recordings must independently meet the 80% capture-quality threshold.")
    if claims.get("extractor_version") != "multimodal-v1":
        raise HTTPException(status_code=422, detail="The recording analysis version is no longer supported. Please record again.")
    report_confidence = float(claims.get("report_confidence", 0))
    if report_confidence < 50:
        raise HTTPException(status_code=422, detail="Signal report confidence is below 50%. This check-in was not saved and does not count. Please repeat the guided reading and recording.")
    return AIService(db).analyze(current_user.id, payload, multimodal_claims=claims)


@router.get(
    "/latest",
    response_model=AIAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Get the latest AI biomarker result",
)
def latest_result(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AIAnalysisResponse:
    result = AIService(db).latest(current_user.id)
    if result is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="No AI analysis has been generated yet.")
    return result


@router.get(
    "/history",
    response_model=AIHistoryResponse,
    status_code=status.HTTP_200_OK,
    summary="Get longitudinal AI biomarker history",
)
def history(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    limit: int = Query(default=30, ge=1, le=100),
) -> AIHistoryResponse:
    return AIService(db).history(current_user.id, limit=limit)
