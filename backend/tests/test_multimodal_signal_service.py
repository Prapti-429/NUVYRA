from io import BytesIO

import numpy as np
from scipy.io import wavfile

from app.services.multimodal_signal_service import analyze_audio, QUALITY_THRESHOLD, _signal_report_confidence


def _wav(samples: np.ndarray, rate: int = 24000) -> bytes:
    stream = BytesIO()
    wavfile.write(stream, rate, samples.astype(np.int16))
    return stream.getvalue()


def test_silence_does_not_pass_audio_quality_gate():
    silence = np.zeros(24000 * 12, dtype=np.int16)
    result = analyze_audio(_wav(silence))
    assert result["quality_score"] < QUALITY_THRESHOLD
    assert result["quality_passed"] is False
    assert any("speech" in reason.lower() for reason in result["reasons"])


def test_audio_extractor_returns_measured_pitch_and_marks_unavailable_features():
    rate = 24000
    time = np.arange(rate * 12) / rate
    voice_like_signal = 3200 * np.sin(2 * np.pi * 220 * time)
    voice_like_signal[(time % 2) > 1.5] = 0
    result = analyze_audio(_wav(voice_like_signal))
    features = result["features"]
    assert features["audio_pitch_median_hz"] is not None
    assert 180 <= features["audio_pitch_median_hz"] <= 260
    assert features["audio_rms"] > 0
    assert features["audio_speech_rate_wpm"] is None
    assert features["audio_jitter_percent"] is None
    assert features["audio_shimmer_percent"] is None
    assert features["audio_hnr_db"] is None


def test_quality_score_is_bounded_and_threshold_is_separate_from_medical_accuracy():
    result = analyze_audio(_wav(np.zeros(24000 * 12, dtype=np.int16)))
    assert 0 <= result["quality_score"] <= 100
    assert result["quality_passed"] == (result["quality_score"] >= 80)
    assert result["quality_score"] != 80  # no forced or default score


def test_signal_report_confidence_rejects_missing_feature_coverage():
    result = _signal_report_confidence(
        {"quality_score": 80, "features": {}},
        {"quality_score": 80, "features": {}},
    )
    assert result["score"] < 50
    assert result["threshold"] == 50
    assert result["calibrated"] is False


def test_signal_report_confidence_uses_both_modalities_and_temporal_support():
    audio_features = {
        "audio_rms": 0.1,
        "audio_speech_activity": 0.5,
        "audio_snr_estimate_db": 20.0,
        "audio_duration_seconds": 12.0,
        "audio_pitch_median_hz": 180.0,
        "audio_spectral_centroid_hz": 1200.0,
        "audio_spectral_rolloff_85_hz": 3000.0,
    }
    video_features = {
        "video_face_visible_fraction": 0.95,
        "video_face_area_ratio": 0.15,
        "video_face_center_error": 0.05,
        "video_mean_luminance": 120.0,
        "video_laplacian_sharpness": 80.0,
        "video_frame_stability": 0.02,
        "video_eye_opening_ratio_mean": 0.3,
        "video_head_displacement_mean": 0.01,
        "video_facial_landmark_frames": 12,
    }
    result = _signal_report_confidence(
        {"quality_score": 90, "features": audio_features},
        {"quality_score": 85, "features": video_features},
    )
    assert result["score"] >= 50
    assert result["score"] == min(result["audio"], result["video"])
    assert result["audio"] >= result["video"]
