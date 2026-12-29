"""Quality-filtered per-user multimodal baselines; never mixed into the self-report index."""
from datetime import datetime
from typing import Any
import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.db.models import BiomarkerFeature, DailyCheckIn
from app.schemas.ai_schemas import BiomarkerFeatureRead

QUALITY_THRESHOLD = 80.0


def persist_multimodal_features(
    db: Session, user_id, check_in_id, claims: dict, extracted_at: datetime
) -> tuple[list[BiomarkerFeatureRead], dict[str, Any]]:
    history = db.scalars(
        select(BiomarkerFeature).join(DailyCheckIn, DailyCheckIn.id == BiomarkerFeature.check_in_id)
        .where(DailyCheckIn.user_id == user_id, BiomarkerFeature.source_modality.in_(["audio", "video"]))
    ).all()
    by_name: dict[str, list[float]] = {}
    by_session: dict[str, dict[str, dict[str, float]]] = {"audio": {}, "video": {}}
    for item in history:
        props = item.extra_properties or {}
        if (props.get("extractor_version") != "multimodal-v1"
                or float(props.get("capture_quality_score", 0)) < QUALITY_THRESHOLD
                or float(props.get("report_confidence", 0)) < 50.0):
            continue
        by_name.setdefault(item.feature_name, []).append(float(item.feature_value))
        by_session[item.source_modality].setdefault(str(item.check_in_id), {})[item.feature_name] = float(item.feature_value)

    reads: list[BiomarkerFeatureRead] = []
    current: dict[str, dict[str, float]] = {"audio": {}, "video": {}}
    for modality in ("audio", "video"):
        quality = float(claims[f"{modality}_quality_score"])
        for name, raw_value in (claims.get(f"{modality}_features") or {}).items():
            if raw_value is None or not isinstance(raw_value, (int, float)):
                continue
            value = float(raw_value)
            current[modality][name] = value
            prior = by_name.get(name, [])
            deviation = None
            if len(prior) >= 3:
                center = float(np.median(prior))
                mad = float(np.median(np.abs(np.asarray(prior) - center)))
                deviation = round((value - center) / max(1.4826 * mad, abs(center) * 0.05, 1e-6), 3)
            category = "acoustic" if modality == "audio" else "facial_visual"
            db.add(BiomarkerFeature(
                check_in_id=check_in_id, feature_name=name, feature_category=category,
                feature_value=value, source_modality=modality, extracted_at=extracted_at,
                extra_properties={"capture_quality_score": quality, "quality_threshold": QUALITY_THRESHOLD,
                                  "report_confidence": float(claims.get("report_confidence", 0)),
                                  "report_confidence_threshold": 50.0,
                                  "baseline_n": len(prior), "robust_baseline_deviation": deviation,
                                  "research_only": True, "extractor_version": "multimodal-v1"}
            ))
            reads.append(BiomarkerFeatureRead(name=name, category=category, value=value, deviation=deviation))

    classifications: dict[str, str] = {}
    for modality in ("audio", "video"):
        sessions = list(by_session[modality].values())
        names = [name for name in current[modality] if sum(name in row for row in sessions) >= 5]
        complete = [row for row in sessions if names and all(name in row for name in names)]
        if len(names) < 2 or len(complete) < 5:
            classifications[modality] = "baseline_building"
            continue
        try:
            from sklearn.ensemble import IsolationForest
            matrix = np.asarray([[row[name] for name in names] for row in complete], dtype=float)
            model = IsolationForest(n_estimators=100, contamination="auto", random_state=17)
            model.fit(matrix)
            label = int(model.predict(np.asarray([[current[modality][name] for name in names]], dtype=float))[0])
            classifications[modality] = "unusual_multivariate_pattern" if label < 0 else "within_observed_multivariate_pattern"
        except Exception:
            classifications[modality] = "insufficient_model_support"

    metadata = {
        "consent_recorded": True, "raw_media_retained": False,
        "audio_quality_score": float(claims["audio_quality_score"]),
        "video_quality_score": float(claims["video_quality_score"]),
        "report_confidence": float(claims.get("report_confidence", 0)),
        "report_confidence_threshold": 50.0, "report_confidence_calibrated": False,
        "quality_threshold": QUALITY_THRESHOLD, "extractor_version": "multimodal-v1",
        "pattern_classification": classifications, "research_only": True
    }
    return reads, metadata
