"""Authenticated NEXUS client for the independent ZULA engine adapter."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, AsyncIterator
from urllib.parse import urlsplit

import httpx


class ZulaError(Exception):
    """Base error for ZULA calls; messages never contain credentials."""


class ZulaUnavailableError(ZulaError):
    """ZULA could not be reached before the request outcome was known."""


class ZulaAuthError(ZulaError):
    """ZULA rejected the configured service identity."""


class ZulaRequestError(ZulaError):
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code
        super().__init__(f"ZULA returned HTTP {status_code}.")


def _validate_base_url(base_url: str) -> str:
    if not base_url:
        return base_url  # empty = disabled
    parsed = urlsplit(base_url)
    if parsed.scheme != "http" or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}:
        raise ValueError("ZULA_BASE_URL must use an HTTP loopback address.")
    if parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("ZULA_BASE_URL must not contain credentials, query, or fragment.")
    return base_url.rstrip("/")


class ZulaClient:
    """Versioned service-to-service adapter for ZULA jobs."""

    def __init__(self, base_url: str, token: str, timeout: float = 10.0) -> None:
        self._base_url = _validate_base_url(base_url)
        self._token = token
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> "ZulaClient":
        if not self._token:
            raise ZulaAuthError("ZULA service identity is not configured.")
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            headers={
                "Authorization": f"Bearer {self._token}",
                "X-Nexus-API-Version": "1.0",
            },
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
            raise RuntimeError("ZulaClient must be used as an async context manager.")
        return self._client

    @staticmethod
    def _json(response: httpx.Response) -> dict[str, Any]:
        if response.status_code in (401, 403):
            raise ZulaAuthError("ZULA rejected the NEXUS service identity.")
        if response.status_code >= 400:
            raise ZulaRequestError(response.status_code)
        try:
            body = response.json()
        except ValueError as exc:
            raise ZulaRequestError(502) from exc
        if not isinstance(body, dict):
            raise ZulaRequestError(502)
        return body

    async def health(self) -> dict[str, Any]:
        try:
            response = await self._require_client().get("/health")
            return self._json(response)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ZulaUnavailableError(type(exc).__name__) from exc

    async def capabilities(self) -> dict[str, Any]:
        try:
            response = await self._require_client().get("/capabilities")
            return self._json(response)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ZulaUnavailableError(type(exc).__name__) from exc

    async def submit_job(
        self,
        *,
        job_type: str,
        nexus_job_id: str,
        correlation_id: str,
        payload: dict[str, Any],
        priority: str,
    ) -> dict[str, Any]:
        try:
            response = await self._require_client().post(
                "/jobs",
                json={
                    "jobType": job_type,
                    "nexusJobId": nexus_job_id,
                    "correlationId": correlation_id,
                    "payload": payload,
                    "priority": priority,
                },
            )
            return self._json(response)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ZulaUnavailableError(type(exc).__name__) from exc

    async def get_job(self, engine_job_id: str) -> dict[str, Any]:
        try:
            response = await self._require_client().get(f"/jobs/{engine_job_id}")
            return self._json(response)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ZulaUnavailableError(type(exc).__name__) from exc

    async def cancel_job(self, engine_job_id: str) -> dict[str, Any]:
        try:
            response = await self._require_client().delete(f"/jobs/{engine_job_id}")
            return self._json(response)
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ZulaUnavailableError(type(exc).__name__) from exc


@asynccontextmanager
async def get_zula_client() -> AsyncIterator[ZulaClient]:
    from nexus.backend.config import get_settings
    from nexus.backend.services.manager import get_live_url

    settings = get_settings()
    base_url = get_live_url("zula") or settings.zula_base_url
    client = ZulaClient(
        base_url=base_url,
        token=settings.zula_engine_token,
        timeout=settings.zula_timeout,
    )
    async with client:
        yield client
