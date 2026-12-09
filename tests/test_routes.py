"""
Integration tests for NEXUS backend routes.

HTTP calls to LEONIDAS are mocked with respx.
Tests the FastAPI layer: routing, auth, error propagation.
"""

from __future__ import annotations

import os
import pytest
import respx
import httpx

os.environ.setdefault("NEXUS_AUTH_TOKEN", "test-token-nexus")
os.environ.setdefault("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")

LEONIDAS_URL = "http://127.0.0.1:8700"


# ── /health (NEXUS backend) ───────────────────────────────────────────────────

def test_nexus_root_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert "engines_registered" in r.json()


# ── /engines ──────────────────────────────────────────────────────────────────

def test_list_engines(client):
    r = client.get("/engines")
    assert r.status_code == 200
    engines = r.json()["engines"]
    assert len(engines) == 1
    assert engines[0]["engine_id"] == "leonidas"


def test_get_engine(client):
    r = client.get("/engines/leonidas")
    assert r.status_code == 200
    assert r.json()["engine_id"] == "leonidas"


def test_get_engine_404(client):
    r = client.get("/engines/doesnotexist")
    assert r.status_code == 404


# ── /engines/leonidas/health ──────────────────────────────────────────────────

def test_engine_health_ok(client, sample_health):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(return_value=httpx.Response(200, json=sample_health))
        r = client.get("/engines/leonidas/health")
    assert r.status_code == 200
    assert r.json()["status"] == "healthy"


def test_engine_health_leonidas_down(client):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(side_effect=httpx.ConnectError("refused"))
        r = client.get("/engines/leonidas/health")
    assert r.status_code == 503
    assert "test-token-nexus" not in r.text


def test_engine_health_401_from_leonidas(client):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(return_value=httpx.Response(401))
        r = client.get("/engines/leonidas/health")
    assert r.status_code == 502
    assert "test-token-nexus" not in r.text


# ── /engines/leonidas/diagnostics ────────────────────────────────────────────

def test_engine_diagnostics_ok(client, sample_diagnostics):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/diagnostics").mock(return_value=httpx.Response(200, json=sample_diagnostics))
        r = client.get("/engines/leonidas/diagnostics")
    assert r.status_code == 200


def test_engine_diagnostics_unavailable(client):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/diagnostics").mock(side_effect=httpx.ConnectError("refused"))
        r = client.get("/engines/leonidas/diagnostics")
    assert r.status_code == 503


# ── /engines/leonidas/capabilities ───────────────────────────────────────────

def test_engine_capabilities_ok(client, sample_capabilities):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/capabilities").mock(return_value=httpx.Response(200, json=sample_capabilities))
        r = client.get("/engines/leonidas/capabilities")
    assert r.status_code == 200
    assert "channels" in r.json()


# ── /engines/leonidas/status ──────────────────────────────────────────────────

def test_engine_status_ok(client, sample_status):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/status").mock(return_value=httpx.Response(200, json=sample_status))
        r = client.get("/engines/leonidas/status")
    assert r.status_code == 200
    assert "queue_depth" in r.json()


# ── /engines/leonidas/jobs (GET) ──────────────────────────────────────────────

def test_list_jobs_ok(client, sample_jobs):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs").mock(return_value=httpx.Response(200, json=sample_jobs))
        r = client.get("/engines/leonidas/jobs")
    assert r.status_code == 200
    assert "items" in r.json()


def test_list_jobs_unavailable(client):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs").mock(side_effect=httpx.ConnectError("refused"))
        r = client.get("/engines/leonidas/jobs")
    assert r.status_code == 503


# ── /engines/leonidas/jobs/{id} ───────────────────────────────────────────────

def test_get_job_ok(client, sample_job):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs/abc123").mock(return_value=httpx.Response(200, json=sample_job))
        r = client.get("/engines/leonidas/jobs/abc123")
    assert r.status_code == 200
    assert r.json()["item_id"] == "abc123"


def test_get_job_unavailable(client):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs/abc123").mock(side_effect=httpx.ConnectError("refused"))
        r = client.get("/engines/leonidas/jobs/abc123")
    assert r.status_code == 503


# ── POST /engines/leonidas/jobs (WRITE) ───────────────────────────────────────

def test_submit_job_ok(client, auth_headers, sample_submit_response):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs").mock(return_value=httpx.Response(202, json=sample_submit_response))
        r = client.post(
            "/engines/leonidas/jobs",
            json={"url": "https://www.youtube.com/watch?v=test", "channel": "hebrew_tiktok"},
            headers=auth_headers,
        )
    assert r.status_code == 202
    assert r.json()["item_id"] == "new456"


def test_submit_job_no_auth(client, sample_submit_response):
    """POST /jobs without token must be rejected by NEXUS (not forwarded to LEONIDAS)."""
    r = client.post(
        "/engines/leonidas/jobs",
        json={"url": "https://www.youtube.com/watch?v=test", "channel": "hebrew_tiktok"},
    )
    assert r.status_code == 401  # FastAPI HTTPBearer returns 401 when header missing


def test_submit_job_wrong_token(client):
    """POST /jobs with wrong token must be rejected."""
    r = client.post(
        "/engines/leonidas/jobs",
        json={"url": "https://www.youtube.com/watch?v=test", "channel": "hebrew_tiktok"},
        headers={"Authorization": "Bearer wrong-token"},
    )
    assert r.status_code == 401
    assert "wrong-token" not in r.text
    assert "test-token-nexus" not in r.text


def test_submit_job_leonidas_down(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs").mock(side_effect=httpx.ConnectError("refused"))
        r = client.post(
            "/engines/leonidas/jobs",
            json={"url": "https://www.youtube.com/watch?v=test", "channel": "hebrew_tiktok"},
            headers=auth_headers,
        )
    assert r.status_code == 503
    assert "test-token-nexus" not in r.text


def test_submit_job_missing_fields(client, auth_headers):
    r = client.post(
        "/engines/leonidas/jobs",
        json={"channel": "hebrew_tiktok"},  # missing url
        headers=auth_headers,
    )
    assert r.status_code == 422
