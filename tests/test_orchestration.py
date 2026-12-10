"""Tests for NEXUS platform registry and zero-spend AI Director planning."""
from nexus.backend.orchestration.director import create_production_plan
from nexus.backend.orchestration.platforms import PlatformRegistry


def test_registry_includes_independent_platforms():
    registry = PlatformRegistry()
    ids = {item["platform_id"] for item in registry.list_all()}
    assert {"alpha", "zula", "leonidas", "notebooklm", "elevenlabs"} <= ids


def test_plan_routes_audio_and_video_across_engines():
    plan = create_production_plan(
        "Create a cinematic video trailer with dramatic Hebrew narration and music"
    )
    platforms = {step["platform_id"] for step in plan["steps"]}
    assert {"alpha", "zula", "leonidas"} <= platforms
    assert plan["execution_policy"]["external_spend_limit"] == 0
    assert plan["execution_policy"]["execution_started"] is False


def test_plan_never_enables_paid_external_services():
    plan = create_production_plan("Prepare a podcast based on research sources")
    assert plan["execution_policy"]["paid_services_enabled"] is False
    assert plan["execution_policy"]["automatic_external_calls"] is False
    assert any(step["platform_id"] == "notebooklm" for step in plan["steps"])


def test_elevenlabs_is_not_automatically_invoked():
    registry = PlatformRegistry()
    eleven = registry.get("elevenlabs")
    assert eleven is not None
    assert eleven.status == "disabled_until_explicit_free_quota_configured"
    assert eleven.cost_policy == "zero_spend_hard_limit"


def test_local_studio_can_create_plan_without_exposing_bearer_token(app):
    from fastapi.testclient import TestClient

    with TestClient(app, base_url="http://127.0.0.1:7700") as local_client:
        response = local_client.post(
            "/orchestrator/local/plans",
            headers={"Origin": "http://127.0.0.1:7700"},
            json={"idea": "Create a Hebrew audio drama with music and voice acting"},
        )
    assert response.status_code == 200
    assert response.json()["execution_policy"]["external_spend_limit"] == 0


def test_local_studio_endpoint_rejects_remote_clients(app):
    from fastapi.testclient import TestClient

    with TestClient(app, base_url="http://192.0.2.10:7700") as remote_client:
        response = remote_client.post(
            "/orchestrator/local/plans",
            headers={"Origin": "http://127.0.0.1:7700"},
            json={"idea": "Create a Hebrew audio drama"},
        )
    assert response.status_code == 403
