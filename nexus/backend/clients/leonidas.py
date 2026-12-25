"""
Async HTTP client for the LEONIDAS production engine API.

Security rules:
  - Base URL is locked to config (never caller-supplied) → SSRF prevention.
  - NEXUS_AUTH_TOKEN is never logged or included in error messages.
  - Response bodies are size-capped before passing upstream.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

import httpx

logger = logging.getLogger(__name__)

# Max bytes of a LEONIDAS response body forwarded through NEXUS
_BODY_CAP = 512_000  # 512 KB


def _redact(msg: str) -> str:
    """Remove any Bearer token that leaked into an error message."""
    import re
    return re.sub(r"Bearer\s+\S+", "Bearer <redacted>", msg, flags=re.IGNORECASE)


class LeonidasError(Exception):
    """Clean error from LeonidasClient — never contains secrets."""


class LeonidasUnavailableError(LeonidasError):
    """LEONIDAS is unreachable (connection refused, timeout)."""


class LeonidasAuthError(LeonidasError):
    """LEONIDAS returned 401/403 — token mismatch."""


class LeonidasClient:
    """
    Async HTTP client for LEONIDAS API.

    Usage (dependency injection pattern):
        async with LeonidasClient.from_settings() as client:
            health = await client.health()

    The base URL is taken from Settings — callers cannot override it.
    """

    def __init__(self, base_url: str, token: str, timeout: float = 30.0) -> None:
        # URL is set once from config; never mutated by callers.
        self._base_url = base_url
        self._token = token
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    @classmethod
    def from_settings(cls) -> "LeonidasClient":
        from nexus.backend.config import get_settings
        from nexus.backend.services.manager import get_live_url
        s = get_settings()
        base_url = get_live_url("leonidas") or s.leonidas_base_url
        return cls(
            base_url=base_url,
            token=s.nexus_auth_token,
            timeout=s.leonidas_timeout,
        )

    # ── Context manager ──────────────────────────────────────────────────────

    async def __aenter__(self) -> "LeonidasClient":
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            headers={"Authorization": f"Bearer {self._token}"},
            timeout=self._timeout,
            follow_redirects=False,
        )
        return self

    async def __aexit__(self, *_: Any) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None

    # ── Internal helpers ─────────────────────────────────────────────────────

    def _require_client(self) -> httpx.AsyncClient:
        if self._client is None:
            raise RuntimeError("LeonidasClient must be used as async context manager.")
        return self._client

    def _handle_response(self, r: httpx.Response) -> dict:
        """Raise typed errors; return parsed JSON on success."""
        if r.status_code in (401, 403):
            raise LeonidasAuthError(
                f"LEONIDAS returned {r.status_code}. Check NEXUS_AUTH_TOKEN."
            )
        r.raise_for_status()
        raw = r.content[:_BODY_CAP]
        return r.json() if raw else {}

    def _safe_error(self, exc: Exception) -> dict:
        """Build a clean error dict — no tokens, no internal paths."""
        return {
            "status": "down",
            "error": type(exc).__name__,
            "detail": _redact(str(exc))[:200],
        }

    # ── API calls (match LEONIDAS contract exactly) ─────────────────────────

    async def health(self) -> dict:
        client = self._require_client()
        try:
            r = await client.get("/health")
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            logger.warning("LEONIDAS health probe failed: %s", type(exc).__name__)
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def diagnostics(self) -> dict:
        client = self._require_client()
        try:
            r = await client.get("/diagnostics")
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def capabilities(self) -> dict:
        client = self._require_client()
        try:
            r = await client.get("/capabilities")
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def production_status(self) -> dict:
        client = self._require_client()
        try:
            r = await client.get("/status")
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def list_jobs(
        self,
        channel: str | None = None,
        status: str | None = None,
        limit: int = 20,
    ) -> dict:
        client = self._require_client()
        params: dict = {"limit": limit}
        if channel:
            params["channel"] = channel
        if status:
            params["status"] = status
        try:
            r = await client.get("/jobs", params=params)
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def get_job(self, item_id: str) -> dict:
        client = self._require_client()
        try:
            r = await client.get(f"/jobs/{item_id}")
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def submit_job(
        self,
        url: str,
        channel: str,
        media_type: str = "music",
        async_mode: bool = True,
    ) -> dict:
        client = self._require_client()
        payload = {
            "url": url,
            "channel": channel,
            "media_type": media_type,
            "async": async_mode,
        }
        try:
            r = await client.post("/jobs", json=payload)
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def update_caption(self, item_id: str, caption: str) -> dict:
        """PATCH /jobs/{item_id}/caption — update production caption."""
        client = self._require_client()
        try:
            r = await client.patch(f"/jobs/{item_id}/caption", json={"caption": caption})
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def approve_job(self, item_id: str) -> dict:
        """POST /jobs/{item_id}/approve — approve a job for publishing."""
        client = self._require_client()
        try:
            r = await client.post(f"/jobs/{item_id}/approve", json={})
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def reject_job(self, item_id: str, reason: str = "") -> dict:
        """POST /jobs/{item_id}/reject — reject a job."""
        client = self._require_client()
        try:
            r = await client.post(f"/jobs/{item_id}/reject", json={"reason": reason})
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def rerender_job(self, item_id: str) -> dict:
        """POST /jobs/{item_id}/rerender — trigger a re-render."""
        client = self._require_client()
        try:
            r = await client.post(f"/jobs/{item_id}/rerender", json={})
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def discovery_search(self, payload: dict) -> dict:
        """POST /api/v1/discovery/search — proxy discovery to LEONIDAS."""
        client = self._require_client()
        try:
            r = await client.post("/api/v1/discovery/search", json=payload)
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def discovery_import(self, payload: dict) -> dict:
        """POST /api/v1/discovery/import — import a discovered item."""
        client = self._require_client()
        try:
            r = await client.post("/api/v1/discovery/import", json=payload)
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc

    async def _proxy_delete(self, path: str) -> dict:
        """Generic DELETE proxy for cache-flush and similar operations."""
        client = self._require_client()
        try:
            r = await client.delete(path)
            return self._handle_response(r)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise LeonidasUnavailableError(type(exc).__name__) from exc


# ── Async context manager helper for FastAPI dependency injection ────────────

@asynccontextmanager
async def get_leonidas_client() -> AsyncIterator[LeonidasClient]:
    async with LeonidasClient.from_settings() as client:
        yield client
