# NUVYRA measurement and evidence policy

Status: product-development policy for a non-diagnostic prototype. This document is not a clinical validation report and does not establish clinical performance.

## Core rule

NUVYRA must distinguish four different things:

1. **Data completeness** — whether required questions or fields were supplied.
2. **Capture quality** — whether a recording or document is technically readable.
3. **Measurement validity** — whether the method reliably measures the named feature under the stated conditions.
4. **Clinical validity and utility** — whether the measurement has a demonstrated relationship to a defined clinical concept in the intended population and whether it improves a real care task.

These are not interchangeable. An 80% capture-quality score is not 80% measurement accuracy, diagnostic accuracy, or clinical confidence. Do not label a heuristic score as accuracy, confidence, or probability.

## Check-in acceptance rule

The five core self-reported reflections are fatigue, energy, sleep quality, stress and concentration. All five must be supplied with values inside their allowed ranges before the current check-in can be saved. This is a completeness requirement only. In addition, the current multimodal check-in requires explicit consent and separate server-computed audio and video capture-quality scores of at least 80% each. The 80% threshold describes capture usability, not measurement validity, medical accuracy, or clinical confidence. Missing or unreliable measurements are not imputed as normal.

## Current product boundary

- The numerical personal-pattern index still uses the five required self-reported check-in fields only. Audio/video features are stored and baselined separately; they do not change that index.
- The active `/check-in` flow now requires explicit consent, guided voice and face-video capture, and separate server-computed quality scores of at least 80% for both modalities.
- Audio extraction currently measures RMS/loudness, estimated SNR, clipping, speech activity and pause ratio, pitch median/variation, zero-crossing rate, spectral centroid and spectral rolloff. Speech rate, jitter, shimmer and HNR are explicitly unavailable in this extractor.
- Video extraction uses MediaPipe face landmarks and OpenCV to calculate face visibility/position, normalized facial geometry, bilateral landmark symmetry, eye-opening/blink proxies, head movement/stability, exposure, sharpness and regional 2D texture/line-like edge descriptors.
- Facial edge/texture descriptors are image statistics, not validated skin or crease biomarkers. Ordinary 2D video cannot establish physical crease depth or infer disease, deficiency, age or emotional state.
- Quality-approved numerical features and modality quality metadata are persisted; raw recordings are not saved as application file records by this check-in workflow. Video decoding uses a short-lived temporary file that is removed during normal cleanup.
- Uploaded documents are currently summarized as background context. Their laboratory values are not incorporated into the numerical pattern score. OCR or AI extraction is not proof that a value was read correctly.

Until a modality passes the validation steps below, it must not contribute to a health interpretation, a personal-pattern score, a report conclusion, or a clinician-facing claim. Do not collect sensitive audio/video solely to create the impression of multimodal analysis.

## Candidate modalities and evidence boundaries

### Patient-reported context
Self-reported symptoms, energy, fatigue, sleep, stress, concentration, and functional changes can be useful longitudinal context. They are reports of experience, not objective measurements or diagnoses. Preserve the person's wording, timing, severity, duration, frequency, and relevant context. Do not convert an unvalidated symptom checklist into a disease score.

### Voice and speech
The current extractor estimates fundamental frequency from voiced frames, pitch variation, RMS/loudness, speech activity, pause ratio, clipping, approximate SNR and spectral descriptors. It does not currently provide reliable speech rate, jitter, shimmer or HNR; these fields remain unavailable and must not be imputed. These are experimental acoustic descriptors, not validated clinical measurements. Keep them separate from the self-report index and out of clinical interpretation until there is a fixed protocol, validated signal processing, language-specific evaluation, and independent prospective validation.

Reference: https://pubmed.ncbi.nlm.nih.gov/41062257/

Parkinson's research includes voice-based smartphone tasks and longitudinal speech features, but this does not mean a generic 20-second recording can detect Parkinson's disease or be generalized to other conditions.

References:
- https://pubmed.ncbi.nlm.nih.gov/39001636/
- https://pubmed.ncbi.nlm.nih.gov/40643097/

### Face, eye and facial movement
The current research extractor uses MediaPipe landmarks for normalized face geometry, bilateral landmark symmetry, eye-opening/blink proxies, head movement and stability. OpenCV calculates exposure, sharpness and regional face-image texture/edge descriptors. These measurements remain experimental and sensitive to camera, lighting, frame rate, compression, pose and occlusion. A blink proxy is not a clinical blink assessment. Do not infer disease, mood, pain, fatigue, age, deficiency or neurological status from facial appearance or expressions. 2D image statistics cannot measure physical crease depth.

Reference: https://pubmed.ncbi.nlm.nih.gov/42453495/

### Breathing and respiratory signals
Do not infer respiratory rate or breathing quality from ordinary still photographs or generic selfie video. Respiratory audio research typically uses task-specific cough, breath, or lung-sound recordings and still faces substantial clinical-validation and bias challenges. NUVYRA's current selfie-video brightness/motion routine cannot measure breathing.

Reference: https://pubmed.ncbi.nlm.nih.gov/40368428/

### Camera-derived pulse or other vital signs
Remote photoplethysmography is a distinct technical method, not generic facial analysis. Lighting, motion, frame rate, compression, skin reflectance, device and population can affect its signal. No heart rate, blood pressure, oxygen saturation, or respiratory rate should be reported from NUVYRA's current camera routine.

References:
- https://pubmed.ncbi.nlm.nih.gov/34240262/
- https://www.sciencedirect.com/science/article/pii/S2590005626002924

### Uploaded laboratory reports and medical documents
The original document is the source of truth. Extracted text must remain traceable to the filename, page/section where possible, date, test name, value, unit, and the reference interval printed by that laboratory. If any of these are unclear, display **Needs review** and do not guess.

A plain-language explanation may describe what a test generally measures. It must not diagnose, recommend treatment, or declare a result normal/abnormal using a generic range. Reference intervals differ by laboratory, method, age, sex and other context. Only state whether a result is outside the *reference interval printed on that same report* when the value, unit and interval have been reliably extracted and verified. Keep extracted content separate from clinician-verified information.

Current document OCR/AI summaries do not yet meet this standard. They must not be represented as validated lab interpretation.

## Check-in gating

- Require every field that is explicitly marked required; validate allowed ranges, units, and internally consistent values.
- A missing required field means the check-in is incomplete. Explain exactly what is missing.
- In the current multimodal `/check-in` flow, explicit consent and both recordings are required. If consent or device permission is not available, do not submit a check-in.
- Audio and video quality are scored separately on the server. If either is below 80%, reject the capture, return the quality diagnostics, and require a retry. The server issues a short-lived, account-bound, single-use signed approval only after both pass.
- The `/ai/analyze` endpoint rejects requests without a valid signed approval or with either modality below 80%; client-side checks alone are not trusted.
- Show capture quality separately from survey completeness and baseline deviation. Never call any of them clinical accuracy.
- Missing or unreliable signal features are omitted and marked unavailable; do not impute a normal value.

## Validation required before any clinical claim

For every candidate feature, document:
- Intended use, target population, and exact clinical construct.
- Acquisition protocol, devices, languages, environment, and preprocessing.
- Analytical validity: repeatability, reproducibility, measurement error, agreement with a suitable reference method, and failure rates.
- Clinical validity: comparison against an appropriate clinician-established or laboratory reference standard.
- Prospective, external, multicentre validation with participant-level separation between training and test data.
- Performance with confidence intervals, calibration, sensitivity, specificity, predictive values at realistic prevalence, subgroup performance, and missing-data behaviour.
- Usability testing to confirm that people understand and can follow the instructions.
- Independent clinical review, privacy/security review, and regulatory assessment for the intended market and claims.

Do not choose an arbitrary “80% accuracy” threshold. The acceptable performance must be justified for the exact intended use and harm profile, agreed with qualified clinical/statistical/regulatory experts, and supported by independent evidence.

FDA references:
- https://www.fda.gov/regulatory-information/search-fda-guidance-documents/digital-health-technologies-remote-data-acquisition-clinical-investigations
- https://www.fda.gov/medical-devices/digital-health-center-excellence/key-considerations-development-and-use-digitally-derived-measures-clinical-investigations-fda-paper

WHO reference:
- https://www.who.int/publications/i/item/9789240029200

## Patient-facing report design

Use a calm, readable, interactive experience rather than a wall of medical text. For each item, show:

1. **What was recorded** — the exact reported value or extracted result.
2. **What it means in everyday language** — a short neutral explanation.
3. **Compared with** — the person's prior usable observations, or the lab's own printed interval when reliably extracted.
4. **What may affect it** — relevant context and known confounders.
5. **How certain the extraction/measurement is** — a technical status with a plain explanation, never a disease probability.
6. **What is missing or needs review** — explicit, visible uncertainty.

Use progressive disclosure: one short instruction per screen, a simple illustration or progress indicator, optional “Why are we asking?” details, and one next action. Avoid frightening colour coding, disease predictions, and false precision.

## Release gate

Do not describe a feature as clinically accurate, validated, diagnostic, or ready for clinician decision-making until its evidence file, independent validation, safety review, and intended-use/regulatory review are complete. A successful software build or a passing capture heuristic does not satisfy this gate.


## Multimodal privacy and retention (current implementation)

- The active check-in presents a consent statement before enabling the microphone or camera. The consent state is submitted to the server with the quality-check request and is recorded in the signed approval and check-in metadata.
- Recordings are transmitted to the authenticated API for temporary processing. The check-in workflow does not create a persistent file-upload record or object-storage asset for these recordings. The video decoder stages the WebM bytes in a temporary server file and removes that file in normal cleanup; abrupt process termination can prevent cleanup.
- The server returns a short-lived signed token containing only extracted numeric features, modality quality scores, the authenticated account identifier, consent flag and expiry. The token expires after 15 minutes and is single-use. The raw media bytes are not placed in this token.
- On check-in submission, only approved numeric features and modality quality metadata are saved to the existing biomarker-feature and analysis-metadata tables. No raw audio/video file is stored by this check-in flow.
- The user can delete the stored audio/video-derived feature rows and associated modality quality metadata for an individual check-in using the report's deletion control. This does not delete the check-in's self-reported answers, unrelated account records, or media previously uploaded through the separate general file-upload feature.
- The separate general `/uploads` feature currently persists uploaded files, including supported voice/video categories. Do not describe that separate upload path as ephemeral; it is outside the check-in capture workflow and has separate retention behaviour.
- This is an implementation description, not a complete legal privacy notice. Before public release, the product owner must add the data controller's legal identity, contact details, hosting/subprocessor locations, applicable retention periods for other account data, user-rights process, and jurisdiction-specific legal basis after review by qualified privacy counsel.
