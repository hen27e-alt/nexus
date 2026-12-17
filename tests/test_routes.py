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
os.environ.setdefault("ALPHA_BASE_URL", "http://127.0.0.1:8101")

LEONIDAS_URL = "http://127.0.0.1:8700"
ALPHA_URL = "http://127.0.0.1:8101"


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
    ids = {e["engine_id"] for e in engines}
    assert "leonidas" in ids
    assert "alpha" in ids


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


# ── PATCH /engines/leonidas/jobs/{id}/caption ─────────────────────────────────

def test_update_caption_ok(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.patch("/jobs/abc123/caption").mock(
            return_value=httpx.Response(200, json={"item_id": "abc123", "caption": "new cap"})
        )
        r = client.patch(
            "/engines/leonidas/jobs/abc123/caption",
            json={"caption": "new cap"},
            headers=auth_headers,
        )
    assert r.status_code == 200
    assert r.json()["caption"] == "new cap"


def test_update_caption_no_auth(client):
    r = client.patch(
        "/engines/leonidas/jobs/abc123/caption",
        json={"caption": "new cap"},
    )
    assert r.status_code == 401


def test_update_caption_leonidas_down(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.patch("/jobs/abc123/caption").mock(side_effect=httpx.ConnectError("refused"))
        r = client.patch(
            "/engines/leonidas/jobs/abc123/caption",
            json={"caption": "new cap"},
            headers=auth_headers,
        )
    assert r.status_code == 503


# ── POST /engines/leonidas/jobs/{id}/approve ──────────────────────────────────

def test_approve_job_ok(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs/abc123/approve").mock(
            return_value=httpx.Response(200, json={"item_id": "abc123", "status": "approved"})
        )
        r = client.post("/engines/leonidas/jobs/abc123/approve", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["status"] == "approved"


def test_approve_job_no_auth(client):
    r = client.post("/engines/leonidas/jobs/abc123/approve")
    assert r.status_code == 401


def test_approve_job_leonidas_down(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs/abc123/approve").mock(side_effect=httpx.ConnectError("refused"))
        r = client.post("/engines/leonidas/jobs/abc123/approve", headers=auth_headers)
    assert r.status_code == 503


# ── POST /engines/leonidas/jobs/{id}/reject ───────────────────────────────────

def test_reject_job_ok(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs/abc123/reject").mock(
            return_value=httpx.Response(200, json={"item_id": "abc123", "status": "rejected"})
        )
        r = client.post(
            "/engines/leonidas/jobs/abc123/reject",
            json={"reason": "wrong channel"},
            headers=auth_headers,
        )
    assert r.status_code == 200


def test_reject_job_no_auth(client):
    r = client.post("/engines/leonidas/jobs/abc123/reject", json={"reason": "x"})
    assert r.status_code == 401


# ── POST /engines/leonidas/jobs/{id}/rerender ─────────────────────────────────

def test_rerender_job_ok(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs/abc123/rerender").mock(
            return_value=httpx.Response(202, json={"item_id": "abc123", "status": "pending"})
        )
        r = client.post("/engines/leonidas/jobs/abc123/rerender", headers=auth_headers)
    assert r.status_code == 202


def test_rerender_job_no_auth(client):
    r = client.post("/engines/leonidas/jobs/abc123/rerender")
    assert r.status_code == 401


def test_rerender_job_leonidas_down(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs/abc123/rerender").mock(side_effect=httpx.ConnectError("refused"))
        r = client.post("/engines/leonidas/jobs/abc123/rerender", headers=auth_headers)
    assert r.status_code == 503


# ── POST /engines/leonidas/discovery/search ───────────────────────────────────

def test_discovery_search_ok(client):
    discovery_response = {
        "results": [
            {"id": "yt_abc", "title": "Test Song", "provider": "youtube", "score": 95}
        ],
        "total": 1,
        "query": "test song",
        "providers_used": ["youtube"],
        "statuses": {"youtube": "ok"},
        "took_ms": 120,
    }
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/api/v1/discovery/search").mock(
            return_value=httpx.Response(200, json=discovery_response)
        )
        r = client.post(
            "/engines/leonidas/discovery/search",
            json={"query": "test song", "providers": ["youtube"]},
        )
    assert r.status_code == 200
    assert r.json()["total"] == 1
    assert r.json()["results"][0]["score"] == 95


def test_discovery_search_leonidas_down(client):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/api/v1/discovery/search").mock(side_effect=httpx.ConnectError("refused"))
        r = client.post(
            "/engines/leonidas/discovery/search",
            json={"query": "test", "providers": ["youtube"]},
        )
    assert r.status_code == 503


def test_discovery_search_401_from_leonidas(client):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/api/v1/discovery/search").mock(return_value=httpx.Response(401))
        r = client.post(
            "/engines/leonidas/discovery/search",
            json={"query": "test", "providers": ["youtube"]},
        )
    assert r.status_code == 502


# ── POST /engines/leonidas/discovery/import ───────────────────────────────────

def test_discovery_import_ok(client, auth_headers):
    import_response = {"item_id": "imp789", "status": "pending"}
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/api/v1/discovery/import").mock(
            return_value=httpx.Response(202, json=import_response)
        )
        r = client.post(
            "/engines/leonidas/discovery/import",
            json={"id": "yt_abc", "provider": "youtube", "channel": "hebrew_tiktok"},
            headers=auth_headers,
        )
    assert r.status_code == 202
    assert r.json()["item_id"] == "imp789"


def test_discovery_import_no_auth(client):
    r = client.post(
        "/engines/leonidas/discovery/import",
        json={"id": "yt_abc", "provider": "youtube"},
    )
    assert r.status_code == 401


def test_discovery_import_leonidas_down(client, auth_headers):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/api/v1/discovery/import").mock(side_effect=httpx.ConnectError("refused"))
        r = client.post(
            "/engines/leonidas/discovery/import",
            json={"id": "yt_abc", "provider": "youtube"},
            headers=auth_headers,
        )
    assert r.status_code == 503


# ── Token never leaks ──────────────────────────────────────────────────────────

def test_token_never_in_error_responses(client):
    """The real NEXUS_AUTH_TOKEN must never appear in any error response."""
    token = "test-token-nexus"
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/health").mock(side_effect=httpx.ConnectError("refused"))
        r = client.get("/engines/leonidas/health")
    assert token not in r.text

    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs").mock(side_effect=httpx.ConnectError("refused"))
        r = client.post(
            "/engines/leonidas/jobs",
            json={"url": "https://www.youtube.com/watch?v=x", "channel": "hebrew_tiktok"},
            headers={"Authorization": f"Bearer {token}"},
        )
    assert token not in r.text


# ── Studio Proxy (/health, /jobs native paths via NEXUS) ──────────────────────

def test_studio_proxy_health(client, auth_headers, sample_health):
    """NEXUS /health (no auth) returns NEXUS status — takes priority over Studio proxy."""
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert "engines_registered" in r.json()


def test_studio_proxy_list_jobs(client, auth_headers, sample_jobs):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs").mock(return_value=httpx.Response(200, json=sample_jobs))
        r = client.get("/jobs", headers=auth_headers)
    assert r.status_code == 200
    assert "items" in r.json()


def test_studio_proxy_list_jobs_no_auth(client):
    r = client.get("/jobs")
    assert r.status_code == 401


def test_studio_proxy_submit_job(client, auth_headers, sample_submit_response):
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/jobs").mock(return_value=httpx.Response(202, json=sample_submit_response))
        r = client.post(
            "/jobs",
            json={"url": "https://www.youtube.com/watch?v=test", "channel": "hebrew_tiktok"},
            headers=auth_headers,
        )
    assert r.status_code == 202
    assert r.json()["item_id"] == "new456"


def test_studio_proxy_discovery_search(client, auth_headers):
    discovery_response = {"results": [{"id": "yt_x", "score": 90}], "total": 1}
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.post("/api/v1/discovery/search").mock(
            return_value=httpx.Response(200, json=discovery_response)
        )
        r = client.post(
            "/api/v1/discovery/search",
            json={"query": "test", "providers": ["youtube"]},
            headers=auth_headers,
        )
    assert r.status_code == 200
    assert r.json()["total"] == 1


def test_studio_proxy_leonidas_offline(client, auth_headers):
    """Studio proxy returns 503 when LEONIDAS is offline."""
    with respx.mock(base_url=LEONIDAS_URL) as mock:
        mock.get("/jobs").mock(side_effect=httpx.ConnectError("refused"))
        r = client.get("/jobs", headers=auth_headers)
    assert r.status_code == 503
    assert "test-token-nexus" not in r.text


# ── /engines/alpha/health ─────────────────────────────────────────────────────

def test_alpha_engine_health_ok(client):
    with respx.mock(base_url=ALPHA_URL) as mock:
        mock.get("/health").mock(return_value=httpx.Response(200, json={"status": "ok", "service": "alpha", "version": "0.1.0"}))
        r = client.get("/engines/alpha/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_alpha_engine_health_down(client):
    with respx.mock(base_url=ALPHA_URL) as mock:
        mock.get("/health").mock(side_effect=httpx.ConnectError("refused"))
        r = client.get("/engines/alpha/health")
    assert r.status_code == 503


# ── /engines/alpha/capabilities ───────────────────────────────────────────────

def test_alpha_engine_capabilities_ok(client):
    caps_response = {
        "service": "alpha",
        "version": "0.1.0",
        "capabilities": {
            "audio.transcription": {"available": True, "provider": "openai"},
            "audio.speech": {"available": True, "provider": "openai"},
            "language.text": {"available": False, "status": "planned"},
        },
    }
    with respx.mock(base_url=ALPHA_URL) as mock:
        mock.get("/v1/capabilities").mock(return_value=httpx.Response(200, json=caps_response))
        r = client.get("/engines/alpha/capabilities")
    assert r.status_code == 200
    assert "audio.transcription" in r.json()["capabilities"]


# ── /audio/speech ─────────────────────────────────────────────────────────────

def test_audio_speech_ok(client, auth_headers):
    with respx.mock(base_url=ALPHA_URL) as mock:
        mock.post("/v1/audio/speech").mock(
            return_value=httpx.Response(200, content=b"fake-mp3-bytes", headers={"content-type": "audio/mpeg"})
        )
        r = client.post("/audio/speech", json={"text": "שלום עולם"}, headers=auth_headers)
    assert r.status_code == 200
    assert r.headers["content-type"] == "audio/mpeg"


def test_audio_speech_no_auth(client):
    r = client.post("/audio/speech", json={"text": "שלום"})
    assert r.status_code == 401


def test_audio_speech_alpha_down(client, auth_headers):
    with respx.mock(base_url=ALPHA_URL) as mock:
        mock.post("/v1/audio/speech").mock(side_effect=httpx.ConnectError("refused"))
        r = client.post("/audio/speech", json={"text": "שלום"}, headers=auth_headers)
    assert r.status_code == 503


# ── /audio/transcriptions ─────────────────────────────────────────────────────

def test_audio_transcription_no_auth(client):
    r = client.post(
        "/audio/transcriptions",
        files={"file": ("test.wav", b"fake-audio", "audio/wav")},
    )
    assert r.status_code == 401


def test_audio_transcription_empty_file(client, auth_headers):
    r = client.post(
        "/audio/transcriptions",
        files={"file": ("empty.wav", b"", "audio/wav")},
        headers=auth_headers,
    )
    assert r.status_code == 400
    assert r.json()["detail"]["code"] == "empty_audio"
