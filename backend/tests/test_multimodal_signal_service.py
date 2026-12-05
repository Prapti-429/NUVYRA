from io import BytesIO

import numpy as np
from scipy.io import wavfile

from app.services.multimodal_signal_service import analyze_audio, QUALITY_THRESHOLD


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
    voice_like_signal = 3200 * np.sin(2 * np.pi * 220 * time)\n    voice_like_signal[(time % 2) > 1.5] = 0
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
