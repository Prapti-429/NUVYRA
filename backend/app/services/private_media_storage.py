"""Private S3-compatible storage for user-consented original recordings."""
from __future__ import annotations

from hashlib import sha256
from pathlib import PurePosixPath
from uuid import uuid4

import boto3
from botocore.config import Config
from fastapi import HTTPException

from app.core.config import settings

CONSENT_VERSION = "multimodal-retention-v1"
MAX_MEDIA_BYTES = 40 * 1024 * 1024


def storage_client():
    required = (
        settings.MEDIA_STORAGE_ENDPOINT,
        settings.MEDIA_STORAGE_ACCESS_KEY_ID,
        settings.MEDIA_STORAGE_SECRET_ACCESS_KEY,
    )
    if not all(required):
        raise HTTPException(
            status_code=503,
            detail="Secure recording storage is not configured. No original recording was saved.",
        )
    return boto3.client(
        "s3",
        endpoint_url=settings.MEDIA_STORAGE_ENDPOINT,
        region_name=settings.MEDIA_STORAGE_REGION,
        aws_access_key_id=settings.MEDIA_STORAGE_ACCESS_KEY_ID,
        aws_secret_access_key=settings.MEDIA_STORAGE_SECRET_ACCESS_KEY,
        config=Config(s3={"addressing_style": "path"}),
    )


def persist_original_recordings(user_id, check_in_id, audio: bytes, video: bytes,
                                audio_filename: str, video_filename: str,
                                audio_mime: str, video_mime: str) -> dict:
    if not audio or not video or len(audio) > MAX_MEDIA_BYTES or len(video) > MAX_MEDIA_BYTES:
        raise HTTPException(status_code=413, detail="Each original recording must be non-empty and no larger than 40 MB.")
    client = storage_client()
    bucket = settings.MEDIA_STORAGE_BUCKET
    saved = {}
    try:
        for modality, payload, filename, mime in (
            ("audio", audio, audio_filename, audio_mime),
            ("video", video, video_filename, video_mime),
        ):
            suffix = PurePosixPath(filename or "").suffix.lower()
            if suffix not in {".wav", ".webm", ".ogg", ".mp4", ".m4a"}:
                suffix = ".webm"
            key = f"users/{user_id}/checkins/{check_in_id}/{modality}-{uuid4().hex}{suffix}"
            digest = sha256(payload).hexdigest()
            client.put_object(
                Bucket=bucket, Key=key, Body=payload, ContentType=mime or "application/octet-stream",
                Metadata={"owner-id": str(user_id), "check-in-id": str(check_in_id),
                          "consent-version": CONSENT_VERSION, "sha256": digest},
            )
            saved[modality] = {
                "storage_path": key, "filename": PurePosixPath(filename or key).name[:255],
                "mime_type": (mime or "application/octet-stream")[:64],
                "bytes": len(payload), "sha256": digest,
            }
        return saved
    except Exception:
        for item in saved.values():
            try:
                client.delete_object(Bucket=bucket, Key=item["storage_path"])
            except Exception:
                pass
        raise


def delete_original_recording(storage_path: str) -> None:
    if storage_path:
        storage_client().delete_object(Bucket=settings.MEDIA_STORAGE_BUCKET, Key=storage_path)


def signed_recording_url(storage_path: str, expires_seconds: int = 60) -> str:
    return storage_client().generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.MEDIA_STORAGE_BUCKET, "Key": storage_path},
        ExpiresIn=expires_seconds,
    )
