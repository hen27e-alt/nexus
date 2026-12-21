"""
Async HTTP client for the CRM Firebase webhook endpoint.

Security:
  - Base URL locked to config (never caller-supplied) → SSRF prevention.
  - Token never logged or included in error messages.
  - Response bodies hard-capped at network level via streaming (not post-read).
  - CrmDisabledError raised immediately when CRM_WEBHOOK_URL is empty.
"""
from __future__ import annotations

import json
import logging
import re
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

import httpx

logger = logging.getLogger(__name__)
_BODY_CAP = 128_000  # 128 KB — enforced at network read, not after


def _redact(msg: str) -> str:
    return re.sub(r"Bearer\s+\S+", "Bearer <redacted>", msg, flags=re.IGNORECASE)


class CrmError(Exception):
    """Clean error from CrmClient — never contains secrets."""


class CrmDisabledError(CrmError):
    """CRM_WEBHOOK_URL not set — integration disabled."""


class CrmUnavailableError(CrmError):
    """Firebase Function unreachable."""


class CrmAuthError(CrmError):
    """401/403 — token mismatch or secret not deployed."""


class CrmClient:
    """
    Async HTTP client for the CRM nexusWebhook Firebase Function.

    Endpoints:
      GET  /health          → {ok, engine_id, status, firestore, timestamp}
      GET  /leads/summary   → {ok, period, total, by_status, by_source}
      POST /notify          → {ok, event, stored}
    """

    def __init__(self, base_url: str, token: str, timeout: float = 15.0) -> None:
        self._base_url = base_url
        self._token = token
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    @classmethod
    def from_settings(cls) -> "CrmClient":
        from nexus.backend.config import get_settings
        s = get_settings()
        if not s.crm_webhook_url:
            raise CrmDisabledError(
                "CRM integration disabled. Set CRM_WEBHOOK_URL in .env to enable."
            )
        return cls(base_url=s.crm_webhook_url, token=s.nexus_auth_token, timeout=s.crm_timeout)

    async def __aenter__(self) -> "CrmClient":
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

    def _require_client(self) -> httpx.AsyncClient:
        if self._client is None:
            raise RuntimeError("CrmClient must be used as async context manager.")
        return self._client

    async def _request(self, method: str, path: str, **kwargs: Any) -> dict:
        """
        Stream the response and read at most _BODY_CAP bytes from the network.
        This prevents unbounded memory use even if the server sends a huge body.
        """
        c = self._require_client()
        async with c.stream(method, path, **kwargs) as r:
            if r.status_code in (401, 403):
                raise CrmAuthError(f"CRM returned {r.status_code}.")
            r.raise_for_status()
            raw = b""
            async for chunk in r.aiter_bytes(chunk_size=4096):
                raw += chunk
                if len(raw) >= _BODY_CAP:
                    break
        return json.loads(raw[:_BODY_CAP]) if raw else {}

    async def health(self) -> dict:
        """GET /health — liveness check."""
        try:
            return await self._request("GET", "/health")
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise CrmUnavailableError(type(exc).__name__) from exc

    async def leads_summary(self) -> dict:
        """GET /leads/summary — lead counts, last 7 days."""
        try:
            return await self._request("GET", "/leads/summary")
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise CrmUnavailableError(type(exc).__name__) from exc

    async def notify(
        self,
        event: str,
        job_id: str | None = None,
        engine: str = "nexus",
        payload: dict | None = None,
    ) -> dict:
        """POST /notify — push an event to CRM."""
        try:
            return await self._request("POST", "/notify", json={
                "event": event,
                "job_id": job_id,
                "engine": engine,
                "payload": payload or {},
            })
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise CrmUnavailableError(type(exc).__name__) from exc


@asynccontextmanager
async def get_crm_client() -> AsyncIterator[CrmClient]:
    async with CrmClient.from_settings() as client:
        yield client
