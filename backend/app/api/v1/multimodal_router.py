"""Consent-based, ephemeral multimodal capture validation and feature persistence."""
from typing import Annotated
from uuid import UUID, uuid4
from datetime import datetime, timedelta, timezone
import jwt

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.db.models import User, DailyCheckIn, BiomarkerFeature, HealthStabilityScore, AudioRecording, VideoRecording
from app.db.session import get_db
from app.core.config import settings
from app.services.multimodal_signal_service import analyze_multimodal, QUALITY_THRESHOLD
from app.services.private_media_storage import persist_original_recordings, delete_original_recording, signed_recording_url, CONSENT_VERSION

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
    audio_original: UploadFile = File(...),
    video: UploadFile = File(...),
    consent: bool = Form(...),
    current_user: User = Depends(get_current_user),
):
    """Analyze recordings in memory and return diagnostics only; nothing is persisted."""
    if consent is not True:
        raise HTTPException(status_code=400, detail="Explicit consent is required before processing voice and face recordings.")
    a, v = await _read_media(audio, video)
    original_audio = await audio_original.read()
    if not original_audio or len(original_audio) > MAX_MEDIA_BYTES:
        raise HTTPException(status_code=413, detail="Original audio must be non-empty and no larger than 40 MB.")
    result = analyze_multimodal(a, v)
    if not result["quality_passed"]:
        raise HTTPException(status_code=422, detail=result)
    issued = datetime.now(timezone.utc)
    claims = {
        "sub": str(current_user.id), "purpose": "nuvyra_multimodal_checkin",
        "consent_recorded": True, "jti": str(uuid4()),
        "audio_quality_score": result["audio"]["quality_score"],
        "video_quality_score": result["video"]["quality_score"],
        "audio_features": result["audio"]["features"],
        "video_features": result["video"]["features"],
        "extractor_version": "multimodal-v1",
        "iat": issued, "exp": issued + timedelta(minutes=15)
    }
    result["analysis_token"] = jwt.encode(claims, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return result


@router.post("/{check_in_id}", status_code=status.HTTP_201_CREATED)
async def attach_multimodal_features(
    check_in_id: UUID,
    audio: UploadFile = File(...),
    audio_original: UploadFile = File(...),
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
    original_audio = await audio_original.read()
    if not original_audio or len(original_audio) > MAX_MEDIA_BYTES:
        raise HTTPException(status_code=413, detail="Original audio must be non-empty and no larger than 40 MB.")
    result = analyze_multimodal(a, v)
    if not result["quality_passed"] or min(result["audio"]["quality_score"], result["video"]["quality_score"]) < QUALITY_THRESHOLD:
        raise HTTPException(status_code=422, detail=result)
    stored = persist_original_recordings(
        current_user.id, check_in_id, original_audio, v,
        audio_original.filename or "voice.webm", video.filename or "face.webm",
        audio_original.content_type or "audio/webm", video.content_type or "video/webm",
    )
    old_paths = []
    for model, modality in ((AudioRecording, "audio"), (VideoRecording, "video")):
        previous = db.scalar(select(model).where(model.check_in_id == check_in_id))
        if previous and previous.storage_path:
            old_paths.append(previous.storage_path)
        row = previous or model(check_in_id=check_in_id, filename=stored[modality]["filename"], storage_path=stored[modality]["storage_path"])
        row.filename = stored[modality]["filename"]
        row.storage_path = stored[modality]["storage_path"]
        row.mime_type = stored[modality]["mime_type"]
        db.add(row)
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
    history_by_session = {"audio": {}, "video": {}}
    for item in history:
        properties = item.extra_properties or {}
        if properties.get("extractor_version") != "multimodal-v1" or float(properties.get("capture_quality_score", 0)) < QUALITY_THRESHOLD:
            continue
        history_by_name.setdefault(item.feature_name, []).append(float(item.feature_value))
        history_by_session[item.source_modality].setdefault(str(item.check_in_id), {})[item.feature_name] = float(item.feature_value)
    now_features = []
    current_vectors = {"audio": {}, "video": {}}
    pattern_labels = {}
    for modality in ("audio", "video"):
        for name, value in result[modality]["features"].items():
            if value is None or not isinstance(value, (int, float)):
                continue
            prior = history_by_name.get(name, [])
            current_vectors[modality][name] = float(value)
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
            pattern = "baseline_building" if len(prior) < 3 else ("notable_personal_change" if deviation is not None and abs(deviation) >= 2 else "within_observed_personal_range")
            now_features.append({"name": name, "modality": modality, "value": float(value), "baseline_observations": len(prior), "deviation": deviation, "pattern": pattern})
    # Per-user unsupervised anomaly classification is run independently for
    # audio and video, and only after five quality-approved historical sessions.
    for modality in ("audio", "video"):
        current = current_vectors[modality]
        sessions = list(history_by_session[modality].values())
        common = [name for name in current if sum(name in row for row in sessions) >= 5]
        complete = [row for row in sessions if common and all(name in row for name in common)]
        if len(common) >= 2 and len(complete) >= 5:
            try:
                import numpy as np
                from sklearn.ensemble import IsolationForest
                matrix = np.asarray([[row[name] for name in common] for row in complete], dtype=float)
                model = IsolationForest(n_estimators=100, contamination="auto", random_state=17)
                model.fit(matrix)
                prediction = int(model.predict(np.asarray([[current[name] for name in common]], dtype=float))[0])
                pattern_labels[modality] = "unusual_multivariate_pattern" if prediction < 0 else "within_observed_multivariate_pattern"
            except Exception:
                pattern_labels[modality] = "insufficient_model_support"
        else:
            pattern_labels[modality] = "baseline_building"
    metadata = dict(check_in.extra_metadata or {})
    metadata["multimodal_capture"] = {
        "consent_recorded": True, "raw_media_retained": True, "retention_policy": "until_user_deletes", "consent_version": CONSENT_VERSION,
        "audio_quality_score": result["audio"]["quality_score"],
        "video_quality_score": result["video"]["quality_score"],
        "quality_threshold": QUALITY_THRESHOLD, "feature_count": len(now_features),
        "extractor_version": "multimodal-v1", "research_only": True,
        "pattern_classification": pattern_labels
    }
    check_in.extra_metadata = metadata
    score_row = db.scalar(select(HealthStabilityScore).where(HealthStabilityScore.check_in_id == check_in_id))
    if score_row is not None:
        score_metadata = dict(score_row.model_metadata or {})
        score_metadata["multimodal_research"] = metadata["multimodal_capture"]
        score_row.model_metadata = score_metadata
    metadata = dict(check_in.extra_metadata or {})
    metadata["multimodal_capture"] = {
        **dict(metadata.get("multimodal_capture") or {}),
        "consent_recorded": True, "consent_version": CONSENT_VERSION,
        "raw_media_retained": True, "retention_policy": "until_user_deletes",
        "storage": "private_object_storage", "audio": stored["audio"], "video": stored["video"],
    }
    check_in.extra_metadata = metadata
    db.commit()
    for old_path in old_paths:
        if old_path not in {stored["audio"]["storage_path"], stored["video"]["storage_path"]}:
            try:
                delete_original_recording(old_path)
            except Exception:
                pass
    return {"check_in_id": str(check_in_id), "quality_passed": True, "raw_media_retained": True,
            "audio_quality_score": result["audio"]["quality_score"],
            "video_quality_score": result["video"]["quality_score"],
            "features": now_features, "pattern_classification": pattern_labels,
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
    for model in (AudioRecording, VideoRecording):
        row = db.scalar(select(model).where(model.check_in_id == check_in_id))
        if row:
            if row.storage_path:
                delete_original_recording(row.storage_path)
            db.delete(row)
    db.query(BiomarkerFeature).filter(BiomarkerFeature.check_in_id == check_in_id,
        BiomarkerFeature.source_modality.in_(["audio", "video"])).delete(synchronize_session=False)
    score_row = db.scalar(select(HealthStabilityScore).where(HealthStabilityScore.check_in_id == check_in_id))
    if score_row is not None:
        score_metadata = dict(score_row.model_metadata or {})
        score_metadata.pop("multimodal_research", None)
        score_metadata["modalities_present"] = [item for item in score_metadata.get("modalities_present", []) if item not in {"acoustic", "facial_visual"}]
        score_row.model_metadata = score_metadata
    metadata = dict(check_in.extra_metadata or {})
    metadata.pop("multimodal_capture", None)
    metadata.pop("multimodal_token_jti", None)
    check_in.extra_metadata = metadata
    db.commit()
    return {"deleted": True, "message": "Original audio/video recordings and derived experimental measurements were deleted for this check-in."}


@router.get("/history", status_code=status.HTTP_200_OK)
def multimodal_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = Query(default=300, ge=1, le=2000),
):
    """Return only quality-approved, versioned feature observations for this user."""
    rows = db.execute(
        select(BiomarkerFeature, DailyCheckIn.check_in_date)
        .join(DailyCheckIn, DailyCheckIn.id == BiomarkerFeature.check_in_id)
        .where(DailyCheckIn.user_id == current_user.id,
               BiomarkerFeature.source_modality.in_(["audio", "video"]))
        .order_by(DailyCheckIn.check_in_date.desc(), BiomarkerFeature.extracted_at.desc())
        .limit(limit)
    ).all()
    items = []
    for feature, check_in_date in rows:
        properties = feature.extra_properties or {}
        if properties.get("extractor_version") != "multimodal-v1" or float(properties.get("capture_quality_score", 0)) < QUALITY_THRESHOLD:
            continue
        items.append({
            "check_in_id": str(feature.check_in_id), "date": check_in_date.isoformat(),
            "feature_name": feature.feature_name, "modality": feature.source_modality,
            "value": float(feature.feature_value),
            "quality_score": float(properties.get("capture_quality_score", 0)),
            "baseline_observations": int(properties.get("baseline_n", 0)),
            "baseline_deviation": properties.get("robust_baseline_deviation"),
            "research_only": True
        })
    return {"items": items, "count": len(items), "quality_threshold": QUALITY_THRESHOLD,
            "note": "Experimental within-person observations only; not medical conclusions."}


@router.get("/{check_in_id}/recordings", status_code=status.HTTP_200_OK)
def get_recording_links(
    check_in_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return short-lived private links only after verifying check-in ownership."""
    check_in = db.scalar(select(DailyCheckIn).where(
        DailyCheckIn.id == check_in_id, DailyCheckIn.user_id == current_user.id
    ))
    if check_in is None:
        raise HTTPException(status_code=404, detail="Check-in not found.")
    recordings = {}
    for modality, model in (("audio", AudioRecording), ("video", VideoRecording)):
        row = db.scalar(select(model).where(model.check_in_id == check_in_id))
        if row and row.storage_path:
            recordings[modality] = {
                "url": signed_recording_url(row.storage_path, 60),
                "filename": row.filename, "mime_type": row.mime_type,
                "created_at": row.created_at.isoformat(),
            }
    return {"check_in_id": str(check_in_id), "recordings": recordings, "url_expires_in_seconds": 60}
