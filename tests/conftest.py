"""Shared pytest fixtures for NEXUS tests."""

from __future__ import annotations

import os
import pytest
import respx
import httpx
from fastapi.testclient import TestClient

# Set required env vars before any imports that call get_settings()
os.environ.setdefault("NEXUS_AUTH_TOKEN", "test-token-nexus")
os.environ.setdefault("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")
os.environ.setdefault("ZULA_BASE_URL", "http://127.0.0.1:4100")
os.environ.setdefault("NEXUS_ENGINE_SECRET_ZOULA", "test-zula-engine-secret")
os.environ.setdefault("NEXUS_ALLOW_PAID_ZULA_JOBS", "true")


@pytest.fixture
def app():
    import nexus.backend.registry.engines as _eng_mod
    _eng_mod._registry = None  # reset singleton so env changes from other tests don't leak
    # Restore env vars that tests may have popped
    os.environ["ZULA_BASE_URL"] = "http://127.0.0.1:4100"
    os.environ["NEXUS_ENGINE_SECRET_ZOULA"] = "test-zula-engine-secret"
    from nexus.backend.config import get_settings
    get_settings.cache_clear()
    from nexus.backend.app import create_app
    return create_app()


@pytest.fixture
def client(app):
    return TestClient(app, raise_server_exceptions=True)


@pytest.fixture
def auth_headers():
    return {"Authorization": "Bearer test-token-nexus"}


# ── Sample LEONIDAS response payloads (from contract) ─────────────────────────

@pytest.fixture
def sample_health():
    return {
        "status": "healthy",
        "version": "1.0.0",
        "components": {
            "database": "ok",
            "ffmpeg": "ok",
            "ytdlp": "ok",
            "fpcalc": "ok",
            "redis": "ok",
            "disk": "ok",
        },
        "api_keys": {"acoustid": True, "tmdb": True},
        "checked_at": "2026-12-09T12:00:00Z",
        "probe_ms": 42,
    }


@pytest.fixture
def sample_capabilities():
    return {
        "engine": "leonidas",
        "version": "1.0.0",
        "channels": ["hebrew_tiktok", "english_tiktok", "english_instagram"],
        "capabilities": [
            "health_check", "diagnostics", "capabilities",
            "production_status", "list_jobs", "get_job", "submit_job",
        ],
    }


@pytest.fixture
def sample_status():
    return {
        "queue_depth": 3,
        "active_jobs": 1,
        "total_items": 42,
        "by_status": {"pending": 2, "rendered": 10},
    }


@pytest.fixture
def sample_jobs():
    return {
        "items": [
            {
                "item_id": "abc123",
                "status": "rendered",
                "channel": "hebrew_tiktok",
                "url": "https://www.youtube.com/watch?v=test",
                "created_at": "2026-12-09T10:00:00Z",
            }
        ],
        "total": 1,
    }


@pytest.fixture
def sample_job():
    return {
        "item_id": "abc123",
        "status": "rendered",
        "channel": "hebrew_tiktok",
        "url": "https://www.youtube.com/watch?v=test",
        "created_at": "2026-12-09T10:00:00Z",
        "events": [],
    }


@pytest.fixture
def sample_submit_response():
    return {
        "item_id": "new456",
        "status": "pending",
        "message": "Job queued successfully.",
    }


@pytest.fixture
def sample_diagnostics():
    return {
        "engine": "leonidas",
        "version": "1.0.0",
        "ffmpeg_version": "6.0",
        "ytdlp_version": "2024.01.01",
        "disk_free_gb": 50.0,
        "queue_depth": 3,
    }
