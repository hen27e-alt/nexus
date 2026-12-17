"""Integration tests for durable NEXUS-to-ZULA job management."""

from __future__ import annotations

import httpx
import respx


ZULA_URL = "http://127.0.0.1:4100"
JOB_BODY = {
    "engine_id": "zula",
    "job_type": "creative.story",
    "payload": {"brief": "סיפור על עיר שנעלמה", "language": "he"},
    "priority": "normal",
}


def _create(client, headers, extra_headers=None):
    merged = {**headers, **(extra_headers or {})}
    return client.post("/orchestrator/jobs", json=JOB_BODY, headers=merged)


def test_create_job_requires_auth(client):
    response = client.post("/orchestrator/jobs", json=JOB_BODY)
    assert response.status_code == 401


def test_create_job_is_persisted_and_waits_for_approval(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    response = _create(client, auth_headers, {"Idempotency-Key": "campaign-001-story-01"})

    assert response.status_code == 202
    body = response.json()
    assert body["created"] is True
    assert body["approval_required"] is True
    assert body["job"]["status"] == "awaiting_approval"
    assert body["job"]["engine_id"] == "zula"
    assert body["job"]["engine_job_id"] is None

    duplicate = _create(client, auth_headers, {"Idempotency-Key": "campaign-001-story-01"})
    assert duplicate.status_code == 200
    assert duplicate.json()["created"] is False
    assert duplicate.json()["job"]["job_id"] == body["job"]["job_id"]

    conflicting = client.post(
        "/orchestrator/jobs",
        json={**JOB_BODY, "payload": {"brief": "Different work request"}},
        headers={**auth_headers, "Idempotency-Key": "campaign-001-story-01"},
    )
    assert conflicting.status_code == 409

    listed = client.get("/orchestrator/jobs", headers=auth_headers)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1


def test_approve_dispatches_to_zula_with_dedicated_service_identity(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    created = _create(client, auth_headers)
    job_id = created.json()["job"]["job_id"]

    with respx.mock(base_url=ZULA_URL) as mock:
        submit = mock.post("/jobs").mock(return_value=httpx.Response(202, json={
            "engineJobId": "zula-engine-001",
            "status": "queued",
            "nexusJobId": job_id,
        }))
        approved = client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)

    assert approved.status_code == 200
    assert approved.json()["job"]["status"] == "queued"
    assert approved.json()["job"]["engine_job_id"] == "zula-engine-001"
    assert submit.called
    request = submit.calls[0].request
    assert request.headers["x-nexus-api-version"] == "1.0"
    assert request.headers["authorization"] == "Bearer test-zula-engine-secret"
    assert "test-token-nexus" not in request.headers["authorization"]


def test_get_job_syncs_progress_and_persists_events(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    job_id = _create(client, auth_headers).json()["job"]["job_id"]

    with respx.mock(base_url=ZULA_URL) as mock:
        mock.post("/jobs").mock(return_value=httpx.Response(202, json={
            "engineJobId": "zula-engine-002", "status": "queued",
        }))
        client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)

        mock.get("/jobs/zula-engine-002").mock(return_value=httpx.Response(200, json={
            "jobId": job_id,
            "engineJobId": "zula-engine-002",
            "status": "running",
            "progress": 45,
            "progressMessage": "Writing scene outline",
        }))
        current = client.get(f"/orchestrator/jobs/{job_id}", headers=auth_headers)

    assert current.status_code == 200
    assert current.json()["job"]["status"] == "running"
    assert current.json()["job"]["progress"] == 45
    events = client.get(f"/orchestrator/jobs/{job_id}/events", headers=auth_headers)
    assert events.status_code == 200
    event_types = [event["event_type"] for event in events.json()["events"]]
    assert "job.created" in event_types
    assert "job.approval_granted" in event_types
    assert "job.dispatched" in event_types
    assert "job.status_synced" in event_types


def test_queued_job_can_be_cancelled(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    job_id = _create(client, auth_headers).json()["job"]["job_id"]

    with respx.mock(base_url=ZULA_URL) as mock:
        mock.post("/jobs").mock(return_value=httpx.Response(202, json={
            "engineJobId": "zula-engine-003", "status": "queued",
        }))
        client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)
        cancel = mock.delete("/jobs/zula-engine-003").mock(
            return_value=httpx.Response(200, json={"success": True})
        )
        response = client.post(f"/orchestrator/jobs/{job_id}/cancel", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["job"]["status"] == "cancelled"
    assert cancel.called


def test_unapproved_job_can_be_cancelled_without_calling_engine(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    job_id = _create(client, auth_headers).json()["job"]["job_id"]

    response = client.post(f"/orchestrator/jobs/{job_id}/cancel", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["job"]["status"] == "cancelled"


def test_dispatch_timeout_is_unknown_and_never_auto_retried(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    job_id = _create(client, auth_headers).json()["job"]["job_id"]

    with respx.mock(base_url=ZULA_URL) as mock:
        submit = mock.post("/jobs").mock(side_effect=httpx.ConnectTimeout("timeout"))
        failed = client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)
        again = client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)

    assert failed.status_code == 503
    assert failed.json()["detail"]["code"] == "dispatch_outcome_unknown"
    assert again.status_code == 409
    assert submit.call_count == 1
    current = client.get(f"/orchestrator/jobs/{job_id}", headers=auth_headers)
    assert current.json()["job"]["status"] == "dispatch_unknown"


def test_job_rejects_unsupported_engine_job_type_and_short_brief(client, auth_headers):
    unsupported = client.post(
        "/orchestrator/jobs",
        json={**JOB_BODY, "job_type": "image.render"},
        headers=auth_headers,
    )
    assert unsupported.status_code == 422

    invalid = client.post(
        "/orchestrator/jobs",
        json={**JOB_BODY, "payload": {"brief": "x"}},
        headers=auth_headers,
    )
    assert invalid.status_code == 422


def test_job_status_reads_survive_zula_outage(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    job_id = _create(client, auth_headers).json()["job"]["job_id"]

    with respx.mock(base_url=ZULA_URL) as mock:
        mock.post("/jobs").mock(return_value=httpx.Response(202, json={
            "engineJobId": "zula-engine-004", "status": "queued",
        }))
        client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)
        mock.get("/jobs/zula-engine-004").mock(side_effect=httpx.ConnectError("offline"))
        response = client.get(f"/orchestrator/jobs/{job_id}", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["job"]["status"] == "queued"
    assert response.json()["job"]["engine_job_id"] == "zula-engine-004"



def test_running_job_cannot_be_cancelled_with_queued_only_zula_contract(client, auth_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "jobs.sqlite3"))
    job_id = _create(client, auth_headers).json()["job"]["job_id"]

    with respx.mock(base_url=ZULA_URL) as mock:
        mock.post("/jobs").mock(return_value=httpx.Response(202, json={
            "engineJobId": "zula-engine-005", "status": "queued",
        }))
        client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)
        mock.get("/jobs/zula-engine-005").mock(return_value=httpx.Response(200, json={
            "jobId": job_id, "status": "running", "progress": 50,
        }))
        client.get(f"/orchestrator/jobs/{job_id}", headers=auth_headers)
        response = client.post(f"/orchestrator/jobs/{job_id}/cancel", headers=auth_headers)

    assert response.status_code == 409


def test_zula_client_rejects_non_loopback_target():
    import pytest
    from nexus.backend.clients.zula import ZulaClient

    with pytest.raises(ValueError, match="loopback"):
        ZulaClient("https://example.com", "secret")



def test_local_studio_job_routes_use_same_lifecycle_without_browser_token(client, monkeypatch, tmp_path):
    from nexus.backend.routes.orchestration import _require_local_browser

    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "local-jobs.sqlite3"))
    client.app.dependency_overrides[_require_local_browser] = lambda: None
    try:
        created = client.post("/orchestrator/local/jobs", json=JOB_BODY)
        assert created.status_code == 202
        job_id = created.json()["job"]["job_id"]

        listed = client.get("/orchestrator/local/jobs")
        assert listed.status_code == 200
        assert listed.json()["total"] == 1

        events = client.get(f"/orchestrator/local/jobs/{job_id}/events")
        assert events.status_code == 200
        assert events.json()["events"][0]["event_type"] == "job.created"
    finally:
        client.app.dependency_overrides.pop(_require_local_browser, None)



def test_zero_spend_policy_blocks_zula_dispatch_until_explicitly_enabled(client, auth_headers, monkeypatch, tmp_path):
    from types import SimpleNamespace
    import nexus.backend.routes.orchestration_jobs as jobs_routes

    monkeypatch.setenv("NEXUS_JOBS_DB_PATH", str(tmp_path / "zero-spend.sqlite3"))
    monkeypatch.setattr(
        jobs_routes,
        "get_settings",
        lambda: SimpleNamespace(
            nexus_auth_token="test-token-nexus",
            nexus_allow_paid_zula_jobs=False,
        ),
    )
    job_id = _create(client, auth_headers).json()["job"]["job_id"]
    response = client.post(f"/orchestrator/jobs/{job_id}/approve", headers=auth_headers)

    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "paid_zula_dispatch_disabled"
    current = client.get(f"/orchestrator/jobs/{job_id}", headers=auth_headers)
    assert current.json()["job"]["status"] == "awaiting_approval"
