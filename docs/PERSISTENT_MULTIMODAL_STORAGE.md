# Persistent multimodal recording storage

The guided check-in retains the **original captured audio container and original video** after the user explicitly consents. The WAV used for audio analysis is a separate derived copy.

## Neon Object Storage

A private bucket named `nuvyra-private-media` has been provisioned on the NUVYRA production branch in `ap-southeast-1`. Do not change it to public access.

Configure these environment variables on the **Render backend service** (never in GitHub, frontend build variables, or source files):

- `MEDIA_STORAGE_ENDPOINT`: the S3 endpoint for the NUVYRA production branch.
- `MEDIA_STORAGE_REGION=ap-southeast-1`
- `MEDIA_STORAGE_ACCESS_KEY_ID`: the full `token_id` (the `nak_live_...` value) from a Neon storage credential scoped to `storage:read` and `storage:write`.
- `MEDIA_STORAGE_SECRET_ACCESS_KEY`: the full `s3_secret_access_key` (the `nsk_live_...` value) from that same Neon credential. Do not use the `api_token` or shortened token ID.
- `MEDIA_STORAGE_BUCKET=nuvyra-private-media`

The backend must be redeployed after setting the variables. If any storage variable is missing, the attachment endpoint fails closed and does not claim that media was retained.

## Data flow

1. The browser records audio and video separately. It keeps the original audio file and creates a separate WAV analysis copy.
2. The quality-check endpoint receives the WAV analysis copy, original audio, and original video. It does not persist them.
3. After the user saves a check-in, the frontend uploads both original files and the WAV analysis copy to the authenticated attachment endpoint.
4. The backend verifies that the check-in belongs to the signed-in user, reruns the quality analysis, writes original bytes to the private bucket, and stores metadata in the existing `audio_recordings` and `video_recordings` tables.
5. Storage keys are scoped by user and check-in. The database records consent version, MIME type, byte count, SHA-256 digest, and storage key.
6. Recording retrieval verifies check-in ownership and returns signed URLs that expire after 60 seconds.
7. Deletion removes the two private objects, metadata rows, and associated experimental audio/video feature rows. The user's self-reported check-in remains.

## Current extraction scope in this release

The current experimental extractor reports:

- Audio: RMS/loudness, speech-activity and pause ratio, pause count and duration summaries, estimated SNR, clipping fraction, duration, autocorrelation-based pitch median/variability when enough voiced frames exist, zero-crossing rate, spectral centroid/rolloff, and 13 mean MFCC coefficients.
- Video: face visibility/size/position, lighting and sharpness, frame stability, eye-opening ratio and observed blink events, landmark geometry, iris-position proxies when refined iris landmarks are available, head-orientation proxies, and image-texture/edge descriptors.

It does **not** currently provide a transcript, language identification, word-per-minute speech rate, validated jitter/shimmer/HNR, validated facial Action Units, or clinically validated eye tracking. Those values must remain unavailable rather than guessed or fabricated. The iris and head-pose values are geometric proxies affected by camera position and are not attention, emotion, or health labels. Posture is not measured by this face-only framing.

## Retention and privacy

- Retention is **until the user deletes the recordings**.
- The bucket is private. Never expose bucket credentials or object keys to the browser.
- The frontend must not receive long-lived storage credentials.
- A separate opt-in is required before recordings are used for research or model training; this feature does not grant that permission.
- This is an experimental, non-diagnostic workflow. Storage of recordings does not establish clinical validity.

## Operational verification

Before enabling the workflow for users, verify in Render that the backend has all five variables, deploy the backend, and run an authenticated test check-in. Confirm both objects appear in the private bucket, metadata rows point to the same check-in, cross-account retrieval returns 404, signed links expire, and deletion removes both objects and rows.
