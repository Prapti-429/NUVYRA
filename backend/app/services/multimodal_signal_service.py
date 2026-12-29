"""Ephemeral multimodal extraction. Video decoder staging files are deleted immediately after processing."""
from __future__ import annotations

from io import BytesIO
import math
from typing import Any

import numpy as np
from scipy.io import wavfile
from scipy.fftpack import dct


QUALITY_THRESHOLD = 80.0


def _score(checks: dict[str, tuple[float, float]]) -> tuple[float, dict[str, float], list[str]]:
    total = sum(weight for weight, _ in checks.values())
    parts = {name: round(max(0.0, min(100.0, value)), 1) for name, (_, value) in checks.items()}
    score = sum(weight * parts[name] / 100 for name, (weight, _) in checks.items()) / total * 100
    failed = [name.replace("_", " ") for name, value in parts.items() if value < 70]
    return round(score, 1), parts, failed


def analyze_audio(data: bytes) -> dict[str, Any]:
    try:
        rate, raw = wavfile.read(BytesIO(data))
    except Exception as exc:
        return {"quality_score": 0.0, "quality_checks": {}, "reasons": [f"Audio must be a valid PCM WAV recording ({type(exc).__name__})."], "features": {}}
    if raw.size == 0 or rate < 16000:
        return {"quality_score": 0.0, "quality_checks": {}, "reasons": ["Audio is empty or has a sample rate below 16 kHz."], "features": {}}
    x = raw.astype(np.float64)
    if x.ndim == 2:
        x = x.mean(axis=1)
    peak = float(np.max(np.abs(x))) or 1.0
    x = x / (32768.0 if np.issubdtype(raw.dtype, np.integer) else peak)
    duration = len(x) / rate
    frame = max(1, int(rate * 0.025))
    frames = np.array([x[i:i + frame] for i in range(0, len(x) - frame + 1, frame)])
    rms_frames = np.sqrt(np.mean(frames ** 2, axis=1)) if len(frames) else np.array([])
    rms = float(np.sqrt(np.mean(x ** 2)))
    clip_fraction = float(np.mean(np.abs(x) >= 0.999))
    noise_floor = float(np.percentile(rms_frames, 20)) if len(rms_frames) else 0.0
    snr = 20 * math.log10(max(rms, 1e-8) / max(noise_floor, 1e-8))
    active = rms_frames > max(noise_floor * 2.5, 0.008)
    speech_activity = float(np.mean(active)) if len(active) else 0.0
    pauses = 1.0 - speech_activity
    # Pause segmentation at the 25 ms analysis hop; only gaps >=150 ms are
    # counted as pauses to avoid treating tiny frame fluctuations as silence.
    inactive = ~active
    transitions = np.diff(np.concatenate(([False], inactive, [False])).astype(np.int8))
    pause_starts = np.where(transitions == 1)[0]
    pause_ends = np.where(transitions == -1)[0]
    pause_durations = [(end - start) * 0.025 for start, end in zip(pause_starts, pause_ends)
                       if (end - start) * 0.025 >= 0.15]
    # Autocorrelation pitch estimates are only reported for voiced frames with a clear peak.
    pitches = []
    for segment in frames[active][:400]:
        if len(segment) < 512:
            continue
        segment = segment - np.mean(segment)
        corr = np.fft.irfft(np.abs(np.fft.rfft(segment, n=2 * len(segment))) ** 2)[:len(segment)]
        lo, hi = max(1, int(rate / 400)), min(len(corr)-1, int(rate / 60))
        if hi <= lo:
            continue
        lag = lo + int(np.argmax(corr[lo:hi]))
        strength = corr[lag] / max(corr[0], 1e-12)
        if strength >= 0.35:
            pitches.append(rate / lag)
    pitch_median = float(np.median(pitches)) if len(pitches) >= 5 else None
    spectral_centroids, spectral_rolloffs = [], []
    for segment in frames[active][:400]:
        spectrum = np.abs(np.fft.rfft(segment * np.hanning(len(segment))))
        frequencies = np.fft.rfftfreq(len(segment), 1 / rate)
        total = float(np.sum(spectrum))
        if total > 0:
            spectral_centroids.append(float(np.sum(frequencies * spectrum) / total))
            cumulative = np.cumsum(spectrum)
            spectral_rolloffs.append(float(frequencies[min(np.searchsorted(cumulative, 0.85 * total), len(frequencies)-1)]))
    pitch_cv = float(np.std(pitches) / max(np.mean(pitches), 1e-8)) if len(pitches) >= 5 else None
    # Compact 13-coefficient MFCC summary from voiced 25 ms frames. These are
    # acoustic descriptors, not language or emotion labels.
    mfcc_frames = []
    mel_low = 2595.0 * np.log10(1.0 + 0.0 / 700.0)
    mel_high = 2595.0 * np.log10(1.0 + min(rate / 2, 8000.0) / 700.0)
    mel_points = np.linspace(mel_low, mel_high, 28)
    hz_points = 700.0 * (10 ** (mel_points / 2595.0) - 1.0)
    bins = np.floor((len(frames[0]) + 1) * hz_points / rate).astype(int) if len(frames) else np.array([], dtype=int)
    for segment in frames[active][:400]:
        if len(segment) < 256:
            continue
        power = np.abs(np.fft.rfft(segment * np.hanning(len(segment)), n=max(512, 2 ** int(np.ceil(np.log2(len(segment))))))) ** 2
        fft_freqs = np.fft.rfftfreq(max(512, 2 ** int(np.ceil(np.log2(len(segment))))), 1.0 / rate)
        mel_energy = []
        for index in range(1, len(hz_points) - 1):
            left, center, right = hz_points[index - 1:index + 2]
            rising = np.maximum(0.0, (fft_freqs - left) / max(center - left, 1e-9))
            falling = np.maximum(0.0, (right - fft_freqs) / max(right - center, 1e-9))
            weights = np.minimum(rising, falling)
            mel_energy.append(float(np.sum(power * weights)))
        if mel_energy:
            coefficients = dct(np.log(np.maximum(mel_energy, 1e-10)), type=2, norm="ortho")[:13]
            mfcc_frames.append(coefficients)
    mfcc_mean = np.mean(mfcc_frames, axis=0) if mfcc_frames else None
    duration_score = 100 if 8 <= duration <= 45 else max(0, 100 - abs(duration - (8 if duration < 8 else 45)) * 10)
    active_volume_cv = (float(np.std(rms_frames[active])) / max(float(np.mean(rms_frames[active])), 1e-6)) if np.any(active) else None
    volume_consistency_score = max(0, 100 - active_volume_cv * 60) if active_volume_cv is not None else 0.0
    checks = {
        "snr_estimate": (25, max(0, min(100, (snr + 5) * 5))),
        "clipping_distortion": (20, max(0, 100 - clip_fraction * 10000)),
        "speech_content": (20, min(100, speech_activity / 0.35 * 100)),
        "volume_consistency": (15, volume_consistency_score),
        "duration": (10, duration_score),
        "sample_rate": (10, min(100, rate / 24000 * 100)),
    }
    score, parts, failed = _score(checks)
    reasons = []
    if snr < 12: reasons.append("Background noise is too close to the speech level; move to a quieter room.")
    if clip_fraction > 0.005: reasons.append("Audio peaks are clipped; move slightly farther from the microphone.")
    if speech_activity < 0.2: reasons.append("There is not enough clear speech; speak naturally for 15–30 seconds.")
    if duration < 8: reasons.append("The recording is too short; please record for at least 8 seconds.")
    if score < QUALITY_THRESHOLD and not reasons: reasons.append("Audio consistency or recording conditions reduced the quality score; please try again in a quiet place.")
    features = {
        "audio_rms": rms, "audio_loudness_dbfs": 20 * math.log10(max(rms, 1e-8)),
        "audio_speech_activity": speech_activity, "audio_pause_ratio": pauses,
        "audio_pause_count_over_150ms": len(pause_durations),
        "audio_pause_duration_mean_seconds": float(np.mean(pause_durations)) if pause_durations else 0.0,
        "audio_pause_duration_max_seconds": float(np.max(pause_durations)) if pause_durations else 0.0,
        "audio_pause_duration_total_seconds": float(np.sum(pause_durations)) if pause_durations else 0.0,
        "audio_snr_estimate_db": snr, "audio_clipping_fraction": clip_fraction,
        "audio_duration_seconds": duration, "audio_pitch_median_hz": pitch_median,
        "audio_pitch_variation_cv": pitch_cv,
        "audio_pitch_frames_available": len(pitches),
        # Speech rate needs a language-aware transcript/VAD; jitter, shimmer and HNR
        # require validated cycle-level analysis and are intentionally unavailable here.
        "audio_speech_rate_wpm": None, "audio_jitter_percent": None,
        "audio_shimmer_percent": None, "audio_hnr_db": None,
        "audio_zero_crossing_rate": float(np.mean(np.abs(np.diff(np.signbit(x))))),
        "audio_spectral_centroid_hz": float(np.mean(spectral_centroids)) if spectral_centroids else None,
        "audio_spectral_rolloff_85_hz": float(np.mean(spectral_rolloffs)) if spectral_rolloffs else None,
        **({f"audio_mfcc_{index + 1:02d}_mean": float(value) for index, value in enumerate(mfcc_mean)} if mfcc_mean is not None else {}),
    }
    return {"quality_score": score, "quality_checks": parts, "reasons": reasons, "features": features, "quality_passed": score >= QUALITY_THRESHOLD}


def analyze_video(data: bytes) -> dict[str, Any]:
    try:
        import cv2
        import mediapipe as mp
    except Exception:
        return {"quality_score": 0.0, "quality_checks": {}, "reasons": ["The server's face-landmark model is unavailable. Video analysis is paused; please contact support rather than retrying repeatedly."], "features": {}, "quality_passed": False}
    # OpenCV VideoCapture requires a path on some builds; decode from memory through
    # a temporary file that is removed immediately after processing.
    import tempfile, os
    fd, path = tempfile.mkstemp(suffix=".webm")
    try:
        with os.fdopen(fd, "wb") as out: out.write(data)
        cap = cv2.VideoCapture(path)
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0)
        count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        duration = count / fps if fps > 0 else 0
        face_mesh = mp.solutions.face_mesh.FaceMesh(static_image_mode=False, max_num_faces=1, refine_landmarks=True, min_detection_confidence=0.55, min_tracking_confidence=0.55)
        face_ratios, centers, brightness, sharpness, textures, symmetry, eye_ratios, orientations, regional_texture, geometry, line_density, line_contrast, regional_line_density, gaze_horizontal, gaze_vertical, head_pose_proxies = [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []
        sampled = 0
        processed = 0
        sample_every = max(1, int(max(fps, 1) / 12))
        while cap.isOpened() and processed < 150:
            ok, frame = cap.read()
            if not ok: break
            sampled += 1
            if sampled % sample_every != 0: continue
            processed += 1
            h, w = frame.shape[:2]
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            result = face_mesh.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            brightness.append(float(np.mean(gray)))
            sharpness.append(float(cv2.Laplacian(gray, cv2.CV_64F).var()))
            if not result.multi_face_landmarks: continue
            lm = result.multi_face_landmarks[0].landmark
            xs, ys = [p.x for p in lm], [p.y for p in lm]
            x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
            face_width, face_height = max(x1-x0, 1e-8), max(y1-y0, 1e-8)
            face_ratios.append(face_width * face_height)
            centers.append(((x0+x1)/2, (y0+y1)/2))
            interocular = math.dist((lm[33].x, lm[33].y), (lm[263].x, lm[263].y)) / face_width
            mouth_width = math.dist((lm[61].x, lm[61].y), (lm[291].x, lm[291].y)) / face_width
            eye_mid = ((lm[33].x + lm[263].x) / 2, (lm[33].y + lm[263].y) / 2)
            nose_eye = math.dist((lm[1].x, lm[1].y), eye_mid) / face_height
            geometry.append((face_width / face_height, interocular, mouth_width, nose_eye))
            # Eye aspect ratio using standard six-point eye contours.
            def ear(ids):
                pts = np.array([[lm[i].x, lm[i].y] for i in ids])
                return (np.linalg.norm(pts[1]-pts[5]) + np.linalg.norm(pts[2]-pts[4])) / max(2*np.linalg.norm(pts[0]-pts[3]), 1e-8)
            eye_ratios.append((ear([33,160,158,133,153,144]) + ear([362,385,387,263,373,380]))/2)
            # Refined MediaPipe iris landmarks provide only approximate gaze-position
            # proxies; they are not eye-tracking measurements or attention labels.
            if len(lm) > 477:
                right_iris = np.mean([[lm[i].x, lm[i].y] for i in range(468, 473)], axis=0)
                left_iris = np.mean([[lm[i].x, lm[i].y] for i in range(473, 478)], axis=0)
                right_width = max(abs(lm[33].x - lm[133].x), 1e-8)
                left_width = max(abs(lm[362].x - lm[263].x), 1e-8)
                gaze_horizontal.append(float((right_iris[0] - (lm[33].x + lm[133].x) / 2) / right_width
                                              + (left_iris[0] - (lm[362].x + lm[263].x) / 2) / left_width) / 2)
                eye_line_y = (lm[33].y + lm[133].y + lm[362].y + lm[263].y) / 4
                gaze_vertical.append(float(((right_iris[1] + left_iris[1]) / 2 - eye_line_y) / face_height))
            eye_dx = lm[263].x - lm[33].x
            eye_dy = lm[263].y - lm[33].y
            eye_span = max(math.hypot(eye_dx, eye_dy), 1e-8)
            eye_mid_x = (lm[33].x + lm[263].x) / 2
            eye_mid_y = (lm[33].y + lm[263].y) / 2
            head_pose_proxies.append((
                float((lm[1].x - eye_mid_x) / eye_span),
                float((lm[1].y - eye_mid_y) / face_height),
                float(math.degrees(math.atan2(eye_dy, eye_dx)))
            ))
            pairs = [(33,263),(133,362),(61,291),(78,308),(10,152),(234,454)]
            center_x = lm[1].x
            symmetry_error = np.mean([abs((lm[left].x-center_x) + (lm[right].x-center_x)) + abs(lm[left].y-lm[right].y) for left,right in pairs])
            symmetry.append(float(symmetry_error))
            crop = gray[max(0,int(y0*h)):min(h,int(y1*h)), max(0,int(x0*w)):min(w,int(x1*w))]
            if crop.size:
                gx, gy = cv2.Sobel(crop, cv2.CV_32F, 1, 0), cv2.Sobel(crop, cv2.CV_32F, 0, 1)
                mag, ang = cv2.cartToPolar(gx, gy, angleInDegrees=True)
                textures.append(float(np.mean(mag)))
                edge_mask = cv2.Canny(crop, 60, 140) > 0
                line_density.append(float(np.mean(edge_mask)))
                line_contrast.append(float(np.mean(mag[edge_mask])) if np.any(edge_mask) else None)
                bins = np.linspace(0, 180, 19)
                hist, _ = np.histogram(ang % 180, bins=bins, weights=mag)
                orientations.append(float((np.argmax(hist) + 0.5) * 10))
                third = max(1, crop.shape[0] // 3)
                regional_line_density.append([float(np.mean(edge_mask[:third,:])), float(np.mean(edge_mask[third:2*third,:])), float(np.mean(edge_mask[2*third:,:]))])
                regional_texture.append([
                    float(np.mean(mag[:third,:])), float(np.mean(mag[third:2*third,:])), float(np.mean(mag[2*third:,:])),
                    float(np.std(crop[:third,:])), float(np.std(crop[third:2*third,:])), float(np.std(crop[2*third:,:]))
                ])
        cap.release()
        face_mesh.close()
        face_fraction = len(face_ratios) / max(1, math.ceil(sampled / max(1, int(max(fps,1)/12))))
        face_size = float(np.median(face_ratios)) if face_ratios else 0
        center_error = float(np.mean([math.dist(c, (0.5,0.48)) for c in centers])) if centers else 1
        mean_brightness = float(np.mean(brightness)) if brightness else 0
        mean_sharpness = float(np.mean(sharpness)) if sharpness else 0
        stability = float(np.std([c[0] for c in centers]) + np.std([c[1] for c in centers])) if len(centers)>1 else 1
        displacements = [math.dist(a, b) for a, b in zip(centers, centers[1:])]
        blink_events = int(sum(1 for a,b in zip(eye_ratios,eye_ratios[1:]) if a > 0.20 and b < 0.16))
        duration_safe = max(duration, 1e-6)
        checks = {
            "face_detection_visibility": (25, min(100, face_fraction/0.9*100)),
            "face_size_position": (15, min(100, face_size/0.12*100) * max(0, 1-center_error/0.55)),
            "lighting_exposure": (15, max(0, 100-abs(mean_brightness-125)*1.5)),
            "sharpness_blur": (15, min(100, mean_sharpness/100*100)),
            "occlusion_frame_stability": (15, min(100, (face_fraction*0.6 + max(0,1-stability*4)*0.4)*100)),
            "duration_frame_rate": (15, min(100, duration/10*100) if fps >= 10 else 0),
        }
        score, parts, failed = _score(checks)
        reasons=[]
        if face_fraction < 0.8: reasons.append("Keep your full face visible and unobstructed throughout the recording.")
        if face_size < 0.08: reasons.append("Move the camera closer so your face fills a little more of the frame.")
        if mean_brightness < 65: reasons.append("The video is too dark; face a soft light source.")
        if mean_brightness > 210: reasons.append("The video is overexposed; reduce direct light behind or in front of you.")
        if mean_sharpness < 35: reasons.append("The image is blurry; clean the lens and keep the phone steady.")
        if duration < 8: reasons.append("Record for at least 8 seconds.")
        if score < QUALITY_THRESHOLD and not reasons: reasons.append("Face visibility or recording stability reduced the quality score; adjust your framing and retry.")
        # Visible surface descriptors are image statistics only, not line-depth or health assessments.
        features = {
            "video_face_visible_fraction": face_fraction, "video_face_area_ratio": face_size,
            "video_face_aspect_ratio": float(np.mean([g[0] for g in geometry])) if geometry else None,
            "video_interocular_distance_normalized": float(np.mean([g[1] for g in geometry])) if geometry else None,
            "video_mouth_width_normalized": float(np.mean([g[2] for g in geometry])) if geometry else None,
            "video_nose_to_eye_distance_normalized": float(np.mean([g[3] for g in geometry])) if geometry else None,
            "video_face_center_error": center_error, "video_mean_luminance": mean_brightness,
            "video_laplacian_sharpness": mean_sharpness, "video_frame_stability": stability,
            "video_eye_opening_ratio_mean": float(np.mean(eye_ratios)) if eye_ratios else None,
            "video_eye_opening_variability": float(np.std(eye_ratios)) if len(eye_ratios)>1 else None,
            "video_iris_horizontal_position_proxy": float(np.mean(gaze_horizontal)) if gaze_horizontal else None,
            "video_iris_vertical_position_proxy": float(np.mean(gaze_vertical)) if gaze_vertical else None,
            "video_head_yaw_proxy": float(np.mean([p[0] for p in head_pose_proxies])) if head_pose_proxies else None,
            "video_head_pitch_proxy": float(np.mean([p[1] for p in head_pose_proxies])) if head_pose_proxies else None,
            "video_head_roll_proxy_degrees": float(np.mean([p[2] for p in head_pose_proxies])) if head_pose_proxies else None,
            "video_blink_events_observed": blink_events if len(eye_ratios)>1 else None,
            "video_blink_events_per_minute": blink_events * 60 / duration_safe if len(eye_ratios)>1 else None,
            "video_head_displacement_mean": float(np.mean(displacements)) if displacements else None,
            "video_head_movement_variability": float(np.std(displacements)) if len(displacements)>1 else None,
            "video_landmark_bilateral_symmetry_error": float(np.mean(symmetry)) if symmetry else None,
            "video_texture_edge_strength": float(np.mean(textures)) if textures else None,
            "video_line_like_edge_density": float(np.mean(line_density)) if line_density else None,
            "video_line_like_edge_contrast": float(np.mean([x for x in line_contrast if x is not None])) if any(x is not None for x in line_contrast) else None,
            "video_line_like_edge_density_upper_face": float(np.mean([x[0] for x in regional_line_density])) if regional_line_density else None,
            "video_line_like_edge_density_mid_face": float(np.mean([x[1] for x in regional_line_density])) if regional_line_density else None,
            "video_line_like_edge_density_lower_face": float(np.mean([x[2] for x in regional_line_density])) if regional_line_density else None,
            "video_texture_upper_face_edge_strength": float(np.mean([x[0] for x in regional_texture])) if regional_texture else None,
            "video_texture_mid_face_edge_strength": float(np.mean([x[1] for x in regional_texture])) if regional_texture else None,
            "video_texture_lower_face_edge_strength": float(np.mean([x[2] for x in regional_texture])) if regional_texture else None,
            "video_texture_upper_face_contrast": float(np.mean([x[3] for x in regional_texture])) if regional_texture else None,
            "video_texture_mid_face_contrast": float(np.mean([x[4] for x in regional_texture])) if regional_texture else None,
            "video_texture_lower_face_contrast": float(np.mean([x[5] for x in regional_texture])) if regional_texture else None,
            "video_texture_orientation_dominant_deg": float(np.mean(orientations)) if orientations else None,
            "video_line_depth": None, "video_facial_landmark_frames": len(face_ratios),
        }
        return {"quality_score":score,"quality_checks":parts,"reasons":reasons,"features":features,"quality_passed":score>=QUALITY_THRESHOLD}
    finally:
        try: os.unlink(path)
        except OSError: pass


def analyze_multimodal(audio: bytes, video: bytes) -> dict[str, Any]:
    a, v = analyze_audio(audio), analyze_video(video)
    passed = a.get("quality_passed", False) and v.get("quality_passed", False)
    return {"quality_threshold": QUALITY_THRESHOLD, "quality_passed": passed, "audio": a, "video": v,
            "message": "Both recordings passed the 80% capture-quality requirement." if passed else "A recording did not meet the 80% capture-quality requirement. No measurements were accepted; please record again."}
