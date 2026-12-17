"""NEXUS audio proxy routes — forwards to ALPHA engine."""

from __future__ import annotations

import hmac

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from nexus.backend.clients.alpha import AlphaUnavailableError, get_alpha_client
from nexus.backend.config import get_settings

router = APIRouter(prefix="/audio", tags=["audio"])
_bearer = HTTPBearer(auto_error=True)


def _require_token(credentials: HTTPAuthorizationCredentials = Depends(_bearer)) -> None:
    expected = get_settings().nexus_auth_token
    if not hmac.compare_digest(credentials.credentials, expected):
        raise HTTPException(status_code=401, detail="Invalid NEXUS_AUTH_TOKEN.")


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    voice: str | None = Field(default=None, max_length=64)


@router.post("/transcriptions", dependencies=[Depends(_require_token)])
async def create_transcription(
    file: UploadFile = File(...),
    language: str | None = Form(default=None),
) -> dict:
    """Proxy audio transcription to ALPHA."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail={"code": "empty_audio", "message": "The uploaded audio file is empty."})
    try:
        async with get_alpha_client() as client:
            return await client.transcribe(
                file.filename or "audio.bin",
                content,
                file.content_type or "application/octet-stream",
                language,
            )
    except AlphaUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"code": "alpha_unavailable", "message": "ALPHA engine is not reachable."}) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail={"code": "transcription_failed", "message": "ALPHA could not complete the transcription."}) from exc


@router.post("/speech", dependencies=[Depends(_require_token)])
async def create_speech(request: SpeechRequest) -> Response:
    """Proxy text-to-speech generation to ALPHA."""
    try:
        async with get_alpha_client() as client:
            audio = await client.synthesize_speech(request.text, request.voice)
    except AlphaUnavailableError as exc:
        raise HTTPException(status_code=503, detail={"code": "alpha_unavailable", "message": "ALPHA engine is not reachable."}) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail={"code": "speech_failed", "message": "ALPHA could not generate speech."}) from exc
    return Response(
        content=audio,
        media_type="audio/mpeg",
        headers={"Content-Disposition": 'attachment; filename="nexus-speech.mp3"'},
    )
