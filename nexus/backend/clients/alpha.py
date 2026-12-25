"""
Async HTTP client for ALPHA audio engine (:8101).

Security: base URL locked to config (127.0.0.1 only), token never logged.
"""
from __future__ import annotations

import logging
import re
from typing import Any

import httpx

logger = logging.getLogger(__name__)
_BODY_CAP = 256_000


def _redact(msg: str) -> str:
    return re.sub(r"Bearer\s+\S+", "Bearer <redacted>", msg, flags=re.IGNORECASE)


class AlphaError(Exception): ...
class AlphaUnavailableError(AlphaError): ...
class AlphaAuthError(AlphaError): ...


class AlphaClient:
    """
    Minimal async client for ALPHA — health probe only for now.
    Extend with synthesis/transcription calls as needed.
    """

    def __init__(self, base_url: str, token: str, timeout: float = 15.0) -> None:
        self._base_url = base_url
        self._token = token
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    @classmethod
    def from_settings(cls) -> "AlphaClient":
        from nexus.backend.config import get_settings
        from nexus.backend.services.manager import get_live_url
        s = get_settings()
        base_url = get_live_url("alpha") or s.alpha_base_url
        return cls(base_url=base_url, token=s.alpha_api_token, timeout=s.alpha_timeout)

    async def __aenter__(self) -> "AlphaClient":
        headers: dict[str, str] = {}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        self._client = httpx.AsyncClient(
            base_url=self._base_url, headers=headers,
            timeout=self._timeout, follow_redirects=False,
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

    def _handle(self, r: httpx.Response) -> dict:
        if r.status_code in (401, 403):
            raise AlphaAuthError(f"ALPHA returned {r.status_code}.")
        r.raise_for_status()
        raw = r.content[:_BODY_CAP]
        return r.json() if raw else {}

    async def health(self) -> dict:
        """GET /health — public endpoint on ALPHA."""
        c = self._require_client()
        try:
            return self._handle(await c.get("/health"))
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            logger.warning("ALPHA health probe failed: %s", type(exc).__name__)
            raise AlphaUnavailableError(type(exc).__name__) from exc
