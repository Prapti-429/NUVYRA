"""Schemas for NUVYRA's self-reported personal-pattern check-in."""

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AIAnalysisRequest(BaseModel):
    """Self-reported answers for one daily check-in.

    Five 1–5 ratings contribute to the current experimental personal-pattern
    index; all five are required before a check-in is saved. Categorical answers are context only. Legacy sensor
    fields remain accepted for backwards compatibility but are ignored by the
    current scoring model and are not collected in the standard check-in.
    """
    fatigue: Optional[float] = Field(default=None, ge=1, le=5)
    mood_deviation: Optional[float] = Field(default=None, ge=0, le=1)
    symptom_burden: float = Field(default=0, ge=0, le=1)
    energy_level: Optional[float] = Field(default=None, ge=1, le=5)
    sleep_quality: Optional[float] = Field(default=None, ge=1, le=5)
    stress_level: Optional[float] = Field(default=None, ge=1, le=5)
    concentration_level: Optional[float] = Field(default=None, ge=1, le=5)
    physical_comfort: Optional[float] = Field(default=None, ge=1, le=7)
    appetite_level: Optional[float] = Field(default=None, ge=0, le=10)
    mood_level: Optional[float] = Field(default=None, ge=1, le=5)
    sleep_hours: Optional[float] = Field(default=None, ge=0, le=24)
    sleep_awakenings: Optional[int] = Field(default=None, ge=0, le=30)
    physical_comfort_observation: Optional[str] = Field(default=None, max_length=100)
    physical_comfort_notes: Optional[str] = Field(default=None, max_length=2000)
    voice_rms: Optional[float] = Field(default=None, ge=0)
    voice_zero_crossing_rate: Optional[float] = Field(default=None, ge=0, le=1)
    voice_pitch_hz: Optional[float] = Field(default=None, ge=50, le=1000)
    voice_speech_activity: Optional[float] = Field(default=None, ge=0, le=1)
    voice_speech_rate: Optional[float] = Field(default=None, ge=0, le=10)
    voice_pause_ratio: Optional[float] = Field(default=None, ge=0, le=1)
    voice_language: Optional[str] = Field(default=None, max_length=20)
    face_motion: Optional[float] = Field(default=None, ge=0)
    face_luminance_variability: Optional[float] = Field(default=None, ge=0)
    face_blink_proxy: Optional[float] = Field(default=None, ge=0, le=1)
    blink_rate_per_minute: Optional[float] = Field(default=None, ge=0, le=120)
    eye_opening_proxy: Optional[float] = Field(default=None, ge=0, le=1)
    gait_motion: Optional[float] = Field(default=None, ge=0)
    gait_variability: Optional[float] = Field(default=None, ge=0)
    gait_symmetry_proxy: Optional[float] = Field(default=None, ge=0, le=1)
    breathing_rate_per_minute: Optional[float] = Field(default=None, ge=0, le=60)
    breathing_variability: Optional[float] = Field(default=None, ge=0)
    head_motion: Optional[float] = Field(default=None, ge=0)
    head_motion_variability: Optional[float] = Field(default=None, ge=0)
    source_duration_seconds: float = Field(default=0, ge=0, le=300)
    multimodal_quality_token: Optional[str] = Field(default=None, min_length=20, max_length=12000)


class BiomarkerFeatureRead(BaseModel):
    name: str
    category: str
    value: float
    deviation: Optional[float] = None


class AIContextSummary(BaseModel):
    """Non-diagnostic context used to explain how the assessment was formed."""
    past_history_count: int = 0
    document_count: int = 0
    pending_reminder_count: int = 0
    document_types: List[str] = Field(default_factory=list)
    context_used: List[str] = Field(default_factory=list)
    history_items: List[str] = Field(default_factory=list)
    analyzed_documents: List[dict] = Field(default_factory=list)


class AIAnalysisResponse(BaseModel):
    check_in_id: UUID
    overall_score: float = Field(ge=0, le=100)
    trend: str
    confidence: float = Field(ge=0, le=1)
    model_name: str
    model_version: str
    baseline_observations: int
    explanation: str
    features: List[BiomarkerFeatureRead]
    generated_at: datetime
    data_quality_score: float = Field(ge=0, le=1, default=0)
    modalities_present: List[str] = Field(default_factory=list)
    top_drivers: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)
    limitations: List[str] = Field(default_factory=list)
    missing_modalities: List[str] = Field(default_factory=list)
    persistence_signal: str = "INSUFFICIENT_HISTORY"
    multimodal_quality: Optional[dict] = None
    context: AIContextSummary = Field(default_factory=AIContextSummary)
    model_config = ConfigDict(from_attributes=True)


class AIHistoryPoint(BaseModel):
    check_in_id: UUID
    score: float
    trend: str
    confidence: float
    generated_at: datetime


class AIHistoryResponse(BaseModel):
    items: List[AIHistoryPoint]
    baseline_observations: int
    model_name: str
    model_version: str
