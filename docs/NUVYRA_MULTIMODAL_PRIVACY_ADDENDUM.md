# NUVYRA multimodal privacy notice — implementation addendum

**Status:** Engineering description of the current /check-in implementation. This is not a complete jurisdiction-specific legal privacy policy and requires review by qualified privacy counsel before public release.

## What the check-in collects

The guided multimodal check-in asks the user to provide:
- A short voice recording, converted in the browser to PCM WAV for analysis.
- A short front-camera video recording in WebM format.
- Five required self-reported reflections.

The user must actively check the consent box before the microphone or camera controls become available. Both recordings are required for this check-in. If either recording fails its separate 80% technical capture-quality gate, the server rejects the attempt and asks for a retry. The 80% score is not medical accuracy or diagnostic confidence.

## How recordings are processed

1. The browser keeps the recordings in memory while the user completes the capture and quality-check step.
2. The authenticated API receives the audio and video for temporary processing. The quality-check endpoint does not create a database file-upload record or object-storage asset.
3. Audio processing uses waveform and spectral analysis. Video processing uses MediaPipe face landmarks and OpenCV image processing.
4. OpenCV currently requires the video bytes to be staged in a short-lived temporary .webm file. The service deletes that file in normal completion and exception cleanup. Abrupt process termination can prevent cleanup.
5. If both recordings pass, the server returns a signed token that contains the authenticated account identifier, consent flag, quality scores, extracted numeric features, extractor version, a unique token identifier and a 15-minute expiry. It does not contain the raw recording bytes.
6. The /ai/analyze endpoint verifies the token signature, expiry, account ownership, unique token identifier, consent flag and both quality scores before saving the check-in.

## What is saved

The check-in workflow saves:
- Numeric audio and video feature values in the existing biomarker-feature table.
- Per-modality capture-quality scores, extractor version and experimental pattern-classification metadata in the analysis metadata.
- The check-in's ordinary self-reported answers.

The workflow does not intentionally save the raw voice or video as persistent application files. The numerical measurements are experimental research descriptors. They do not diagnose disease and are not inputs to the five-question self-report personal-pattern index.

Some requested features are deliberately unavailable in the current extractor, including speech rate, jitter, shimmer and harmonic-to-noise ratio. They are not filled with guessed values. Two-dimensional face texture/edge measurements do not establish crease depth or infer health, age, deficiency or emotional state.

## Deletion

The check-in report includes a control to delete the audio/video-derived feature rows and associated modality quality metadata for that check-in. This does not delete the user's five self-reported answers, unrelated account records, or files uploaded through other product features. No automatic retention period is currently configured for saved numeric multimodal features; they remain until deleted through the available control or removed through the broader account-data deletion process.

## Separate file-upload feature

The general /uploads endpoint is separate from the guided check-in. It currently accepts voice and video file categories and persists uploaded files using the file-storage service. Do not assume that files submitted through that separate upload feature are ephemeral or covered by the check-in's raw-media handling.

## Important limits and required release work

- The consent checkbox documents the user's action in this workflow; it does not by itself establish every legal basis or satisfy all jurisdiction-specific biometric/privacy requirements.
- The current implementation does not provide a complete privacy-rights workflow, fixed retention schedule for all account data, or a complete list of hosting/subprocessor locations.
- Before public release, NUVYRA must identify the data controller, provide a privacy contact, document hosting and subprocessors, define retention periods for all data categories, describe access/deletion rights, and assess any required parental/guardian consent and age restrictions.
- Production deployments must use HTTPS and protect database access, secrets, logs and backups under an independently reviewed security policy.
