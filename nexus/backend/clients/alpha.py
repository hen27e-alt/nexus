"""Async HTTP client for the ALPHA audio engine API."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

import httpx

logger = logging.getLogger(__name__)

_BODY_CAP = 512_000  # 512 KB


class AlphaError(Exception):
    """Clean error from AlphaClient."""


class AlphaUnavailableError(AlphaError):
    """ALPHA is unreachable (connection refused, timeout)."""


class AlphaClient:
    """
    Async HTTP client for ALPHA API.

    Usage:
        async with AlphaClient.from_settings() as client:
            health = await client.health()

    The base URL is taken from Settings — callers cannot override it.
    """

    def __init__(self, base_url: str, timeout: float = 30.0) -> None:
        self._base_url = base_url
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    @classmethod
    def from_settings(cls) -> "AlphaClient":
        from nexus.backend.config import get_settings
        s = get_settings()
        return cls(base_url=s.alpha_base_url, timeout=s.alpha_timeout)

    async def __aenter__(self) -> "AlphaClient":
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            timeout=self._timeout,
            follow_redirects=False,
        )
        return self

    async def __aexit__(self, *_: Any) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None

    def _require_client(self) -> httpx.AsyncClient:
        if self._client is None:
            raise RuntimeError("AlphaClient must be used as async context manager.")
        return self._client

    def _handle_response(self, r: httpx.Response) -> dict:
        r.raise_for_status()
        raw = r.content[:_BODY_CAP]
        return r.json() if raw else {}

    async def health(self) -> dict:
        client = self._require_client()
        try:
            r = await client.get("/health")
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            logger.warning("ALPHA health probe failed: %s", type(exc).__name__)
            raise AlphaUnavailableError(type(exc).__name__) from exc

    async def capabilities(self) -> dict:
        client = self._require_client()
        try:
            r = await client.get("/v1/capabilities")
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise AlphaUnavailableError(type(exc).__name__) from exc

    async def transcribe(
        self,
        filename: str,
        content: bytes,
        content_type: str,
        language: str | None = None,
    ) -> dict:
        client = self._require_client()
        files = {"file": (filename, content, content_type)}
        data: dict = {}
        if language:
            data["language"] = language
        try:
            r = await client.post("/v1/audio/transcriptions", files=files, data=data)
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise AlphaUnavailableError(type(exc).__name__) from exc

    async def synthesize_speech(self, text: str, voice: str | None = None) -> bytes:
        client = self._require_client()
        payload: dict = {"text": text}
        if voice:
            payload["voice"] = voice
        try:
            r = await client.post("/v1/audio/speech", json=payload)
            r.raise_for_status()
            return r.content[:_BODY_CAP]
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise AlphaUnavailableError(type(exc).__name__) from exc


@asynccontextmanager
async def get_alpha_client() -> AsyncIterator[AlphaClient]:
    async with AlphaClient.from_settings() as client:
        yield client
