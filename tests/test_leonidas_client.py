"""
Unit tests for LeonidasClient.

All HTTP calls are mocked with respx — LEONIDAS server is never started.
"""

from __future__ import annotations

import os
import pytest
import respx
import httpx

os.environ.setdefault("NEXUS_AUTH_TOKEN", "test-token-nexus")
os.environ.setdefault("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")

from nexus.backend.clients.leonidas import (
    LeonidasAuthError,
    LeonidasClient,
    LeonidasUnavailableError,
)


LEONIDAS_URL = "http://127.0.0.1:8700"


def make_client() -> LeonidasClient:
    return LeonidasClient(
        base_url=LEONIDAS_URL,
        token="test-token-nexus",
        timeout=5.0,
    )


# ── health ────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_health_ok(sample_health):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(return_value=httpx.Response(200, json=sample_health))
        async with make_client() as client:
            result = await client.health()
        assert result["status"] == "healthy"
        assert "components" in result
        # api_keys values are boolean only (no raw key values)
        for v in result["api_keys"].values():
            assert isinstance(v, bool)


@pytest.mark.asyncio
async def test_health_503_when_down():
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(side_effect=httpx.ConnectError("refused"))
        async with make_client() as client:
            with pytest.raises(LeonidasUnavailableError):
                await client.health()


@pytest.mark.asyncio
async def test_health_timeout():
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(side_effect=httpx.TimeoutException("timeout"))
        async with make_client() as client:
            with pytest.raises(LeonidasUnavailableError):
                await client.health()


@pytest.mark.asyncio
async def test_health_401_raises_auth_error():
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(return_value=httpx.Response(401))
        async with make_client() as client:
            with pytest.raises(LeonidasAuthError) as exc_info:
                await client.health()
        # Token must NOT appear in error message
        assert "test-token-nexus" not in str(exc_info.value)
        assert "Bearer" not in str(exc_info.value) or "<redacted>" in str(exc_info.value)


# ── diagnostics ───────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_diagnostics_ok(sample_diagnostics):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/diagnostics").mock(return_value=httpx.Response(200, json=sample_diagnostics))
        async with make_client() as client:
            result = await client.diagnostics()
        assert result["engine"] == "leonidas"


@pytest.mark.asyncio
async def test_diagnostics_unavailable():
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/diagnostics").mock(side_effect=httpx.ConnectError("refused"))
        async with make_client() as client:
            with pytest.raises(LeonidasUnavailableError):
                await client.diagnostics()


# ── capabilities ──────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_capabilities_ok(sample_capabilities):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/capabilities").mock(return_value=httpx.Response(200, json=sample_capabilities))
        async with make_client() as client:
            result = await client.capabilities()
        assert "channels" in result
        assert "capabilities" in result


# ── production_status ─────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_production_status_ok(sample_status):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/status").mock(return_value=httpx.Response(200, json=sample_status))
        async with make_client() as client:
            result = await client.production_status()
        assert "queue_depth" in result


# ── list_jobs ─────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_list_jobs_ok(sample_jobs):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs").mock(return_value=httpx.Response(200, json=sample_jobs))
        async with make_client() as client:
            result = await client.list_jobs()
        assert "items" in result


@pytest.mark.asyncio
async def test_list_jobs_with_filter(sample_jobs):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        route = mock.get("/jobs").mock(return_value=httpx.Response(200, json=sample_jobs))
        async with make_client() as client:
            await client.list_jobs(channel="hebrew_tiktok", status="rendered", limit=5)
        request = route.calls.last.request
        assert "channel=hebrew_tiktok" in str(request.url)
        assert "limit=5" in str(request.url)


@pytest.mark.asyncio
async def test_list_jobs_unavailable():
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs").mock(side_effect=httpx.ConnectError("refused"))
        async with make_client() as client:
            with pytest.raises(LeonidasUnavailableError):
                await client.list_jobs()


# ── get_job ───────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_get_job_ok(sample_job):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs/abc123").mock(return_value=httpx.Response(200, json=sample_job))
        async with make_client() as client:
            result = await client.get_job("abc123")
        assert result["item_id"] == "abc123"
        # Security: local_path must NOT be in response
        assert "local_path" not in result
        assert "metadata_json" not in result


@pytest.mark.asyncio
async def test_get_job_404():
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs/notfound").mock(return_value=httpx.Response(404, json={"detail": "Not found"}))
        async with make_client() as client:
            with pytest.raises(httpx.HTTPStatusError):
                await client.get_job("notfound")


# ── submit_job ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_submit_job_ok(sample_submit_response):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        route = mock.post("/jobs").mock(return_value=httpx.Response(202, json=sample_submit_response))
        async with make_client() as client:
            result = await client.submit_job(
                url="https://www.youtube.com/watch?v=test",
                channel="hebrew_tiktok",
            )
        assert result["item_id"] == "new456"
        # Verify Authorization header was sent
        request = route.calls.last.request
        assert request.headers["authorization"] == "Bearer test-token-nexus"


@pytest.mark.asyncio
async def test_submit_job_401():
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs").mock(return_value=httpx.Response(401))
        async with make_client() as client:
            with pytest.raises(LeonidasAuthError) as exc_info:
                await client.submit_job(url="https://example.com", channel="hebrew_tiktok")
        # Token must NEVER appear in error
        assert "test-token-nexus" not in str(exc_info.value)


# ── SSRF prevention: base_url is never caller-supplied ───────────────────────

def test_client_url_comes_from_config():
    """Base URL is determined by Settings, not passed by callers."""
    from nexus.backend.config import get_settings
    s = get_settings()
    # The only way to change the base URL is via env var — never via HTTP input
    assert s.leonidas_base_url == os.environ.get("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")
    # Confirm it's a loopback address
    assert "127.0.0.1" in s.leonidas_base_url or "localhost" in s.leonidas_base_url


# ── Token never in repr/logs ──────────────────────────────────────────────────

def test_settings_repr_redacts_token():
    from nexus.backend.config import get_settings
    s = get_settings()
    assert "test-token-nexus" not in repr(s)
