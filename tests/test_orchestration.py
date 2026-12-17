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



def _request_with_client(host):
    from starlette.requests import Request

    return Request({
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/orchestrator/local/plans",
        "raw_path": b"/orchestrator/local/plans",
        "query_string": b"",
        "headers": [(b"origin", b"http://127.0.0.1:7700")],
        "client": (host, 54321),
        "server": ("127.0.0.1", 7700),
    })


def test_local_studio_endpoint_allows_loopback_browser():
    from nexus.backend.routes.orchestration import _require_local_browser

    assert _require_local_browser(_request_with_client("127.0.0.1")) is None


def test_local_studio_endpoint_rejects_remote_clients():
    import pytest
    from fastapi import HTTPException
    from nexus.backend.routes.orchestration import _require_local_browser

    with pytest.raises(HTTPException) as error:
        _require_local_browser(_request_with_client("192.0.2.10"))
    assert error.value.status_code == 403


def test_local_studio_endpoint_rejects_untrusted_origin():
    import pytest
    from fastapi import HTTPException
    from starlette.requests import Request
    from nexus.backend.routes.orchestration import _require_local_browser

    request = _request_with_client("127.0.0.1")
    scope = dict(request.scope)
    scope["headers"] = [(b"origin", b"https://example.com")]
    with pytest.raises(HTTPException) as error:
        _require_local_browser(Request(scope))
    assert error.value.status_code == 403



def test_alpha_studio_is_registered_and_launchable_by_default(monkeypatch):
    monkeypatch.delenv("ALPHA_BASE_URL", raising=False)
    alpha = PlatformRegistry().get("alpha")
    assert alpha is not None
    assert alpha.base_url == "http://127.0.0.1:8101"
    assert alpha.status == "configured"
