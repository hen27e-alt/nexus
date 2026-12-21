"""Async HTTP client for ZULA visual/video engine."""
from __future__ import annotations
import logging
import re
from typing import Any
import httpx

logger = logging.getLogger(__name__)
_BODY_CAP = 256_000


def _redact(msg: str) -> str:
    return re.sub(r"Bearer\s+\S+", "Bearer <redacted>", msg, flags=re.IGNORECASE)


class ZulaError(Exception): ...
class ZulaUnavailableError(ZulaError): ...
class ZulaAuthError(ZulaError): ...


class ZulaClient:
    def __init__(self, base_url: str, token: str, timeout: float = 15.0) -> None:
        self._base_url = base_url
        self._token = token
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    @classmethod
    def from_settings(cls) -> "ZulaClient":
        from nexus.backend.config import get_settings
        s = get_settings()
        if not s.zula_base_url:
            raise ZulaUnavailableError("ZULA_BASE_URL not configured.")
        return cls(base_url=s.zula_base_url, token=s.nexus_auth_token, timeout=s.zula_timeout)

    async def __aenter__(self) -> "ZulaClient":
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
            raise RuntimeError("ZulaClient must be used as async context manager.")
        return self._client

    def _handle(self, r: httpx.Response) -> dict:
        if r.status_code in (401, 403):
            raise ZulaAuthError(f"ZULA returned {r.status_code}.")
        r.raise_for_status()
        return r.json() if r.content[:_BODY_CAP] else {}

    async def health(self) -> dict:
        c = self._require_client()
        try:
            return self._handle(await c.get("/health"))
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            logger.warning("ZULA health probe failed: %s", type(exc).__name__)
            raise ZulaUnavailableError(type(exc).__name__) from exc
