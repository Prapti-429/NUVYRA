"""Consent-based, ephemeral multimodal capture validation and feature persistence."""
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.db.models import User, DailyCheckIn, BiomarkerFeature
from app.db.session import get_db
from app.services.multimodal_signal_service import analyze_multimodal, QUALITY_THRESHOLD

router = APIRouter(prefix="/ai/multimodal", tags=["Experimental Multimodal Research"])
MAX_MEDIA_BYTES = 40 * 1024 * 1024


async def _read_media(audio: UploadFile, video: UploadFile):
    a, v = await audio.read(), await video.read()
    if not a or not v:
        raise HTTPException(status_code=422, detail="Both audio and video recordings are required.")
    if len(a) > MAX_MEDIA_BYTES or len(v) > MAX_MEDIA_BYTES:
        raise HTTPException(status_code=413, detail="Each recording must be 40 MB or smaller.")
    return a, v


@router.post("/quality-check", status_code=status.HTTP_200_OK)
async def quality_check(
    audio: UploadFile = File(...),
    video: UploadFile = File(...),
    consent: bool = Form(...),
    current_user: User = Depends(get_current_user),
):
    """Analyze recordings in memory and return diagnostics only; nothing is persisted."""
    if consent is not True:
        raise HTTPException(status_code=400, detail="Explicit consent is required before processing voice and face recordings.")
    a, v = await _read_media(audio, video)
    result = analyze_multimodal(a, v)
    if not result["quality_passed"]:
        raise HTTPException(status_code=422, detail=result)
    return result


@router.post("/{check_in_id}", status_code=status.HTTP_201_CREATED)
async def attach_multimodal_features(
    check_in_id: UUID,
    audio: UploadFile = File(...),
    video: UploadFile = File(...),
    consent: bool = Form(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Recompute quality on the server and persist only approved numeric features."""
    if consent is not True:
        raise HTTPException(status_code=400, detail="Explicit consent is required.")
    check_in = db.scalar(select(DailyCheckIn).where(DailyCheckIn.id == check_in_id, DailyCheckIn.user_id == current_user.id))
    if check_in is None:
        raise HTTPException(status_code=404, detail="Check-in not found.")
    a, v = await _read_media(audio, video)
    result = analyze_multimodal(a, v)
    if not result["quality_passed"] or min(result["audio"]["quality_score"], result["video"]["quality_score"]) < QUALITY_THRESHOLD:
        raise HTTPException(status_code=422, detail=result)
    # A retry replaces this session's previous experimental modality features.
    db.query(BiomarkerFeature).filter(
        BiomarkerFeature.check_in_id == check_in_id,
        BiomarkerFeature.source_modality.in_(["audio", "video"])
    ).delete(synchronize_session=False)
    history = db.scalars(
        select(BiomarkerFeature).join(DailyCheckIn, DailyCheckIn.id == BiomarkerFeature.check_in_id)
        .where(DailyCheckIn.user_id == current_user.id, DailyCheckIn.id != check_in_id,
               BiomarkerFeature.source_modality.in_(["audio", "video"]))
    ).all()
    history_by_name = {}
    for item in history:
        history_by_name.setdefault(item.feature_name, []).append(float(item.feature_value))
    now_features = []
    for modality in ("audio", "video"):
        for name, value in result[modality]["features"].items():
            if value is None or not isinstance(value, (int, float)):
                continue
            prior = history_by_name.get(name, [])
            deviation = None
            if len(prior) >= 3:
                import numpy as np
                median = float(np.median(prior))
                mad = float(np.median(np.abs(np.asarray(prior) - median)))
                scale = max(1.4826 * mad, abs(median) * 0.05, 1e-6)
                deviation = round((float(value) - median) / scale, 3)
            db.add(BiomarkerFeature(
                check_in_id=check_in_id, feature_name=name,
                feature_category="acoustic" if modality == "audio" else "facial_visual",
                feature_value=float(value), source_modality=modality, extracted_at=__import__("datetime").datetime.now(__import__("datetime").timezone.utc),
                extra_properties={"capture_quality_score": result[modality]["quality_score"],
                                  "quality_threshold": QUALITY_THRESHOLD, "baseline_n": len(prior),
                                  "robust_baseline_deviation": deviation,
                                  "research_only": True, "extractor_version": "multimodal-v1"}
            ))
            now_features.append({"name": name, "modality": modality, "value": float(value), "baseline_observations": len(prior), "deviation": deviation})
    metadata = dict(check_in.extra_metadata or {})
    metadata["multimodal_capture"] = {
        "consent_recorded": True, "raw_media_retained": False,
        "audio_quality_score": result["audio"]["quality_score"],
        "video_quality_score": result["video"]["quality_score"],
        "quality_threshold": QUALITY_THRESHOLD, "feature_count": len(now_features),
        "extractor_version": "multimodal-v1", "research_only": True
    }
    check_in.extra_metadata = metadata
    db.commit()
    return {"check_in_id": str(check_in_id), "quality_passed": True,
            "audio_quality_score": result["audio"]["quality_score"],
            "video_quality_score": result["video"]["quality_score"],
            "features": now_features,
            "limitations": ["Experimental signal descriptors only; not diagnostic or validated medical biomarkers.",
                            "Speech rate, jitter, shimmer and HNR are unavailable in this extractor and are not imputed.",
                            "2D texture descriptors do not measure physical crease depth or infer health, age or emotion."]}


@router.delete("/{check_in_id}", status_code=status.HTTP_200_OK)
def delete_multimodal_features(
    check_in_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete this user's stored voice/video-derived feature rows from a check-in."""
    check_in = db.scalar(select(DailyCheckIn).where(DailyCheckIn.id == check_in_id, DailyCheckIn.user_id == current_user.id))
    if check_in is None:
        raise HTTPException(status_code=404, detail="Check-in not found.")
    db.query(BiomarkerFeature).filter(BiomarkerFeature.check_in_id == check_in_id,
        BiomarkerFeature.source_modality.in_(["audio", "video"])).delete(synchronize_session=False)
    metadata = dict(check_in.extra_metadata or {})
    metadata.pop("multimodal_capture", None)
    check_in.extra_metadata = metadata
    db.commit()
    return {"deleted": True, "message": "Stored experimental audio/video measurements were deleted. Raw recordings are not retained by this workflow."}
