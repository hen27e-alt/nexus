"""Platform registry configuration validation tests."""

from __future__ import annotations

from nexus.backend.orchestration.platforms import PlatformRegistry


def test_rejected_remote_urls_are_reported_unconfigured(monkeypatch):
    monkeypatch.setenv("ALPHA_BASE_URL", "https://alpha.example")
    monkeypatch.setenv("ZULA_BASE_URL", "https://zula.example")
    monkeypatch.setenv("LEONIDAS_BASE_URL", "https://leonidas.example")

    registry = PlatformRegistry()

    for platform_id in ("alpha", "zula", "leonidas"):
        platform = registry.get(platform_id)
        assert platform is not None
        assert platform.base_url is None
        assert platform.status == "unconfigured"


def test_loopback_urls_are_reported_configured(monkeypatch):
    monkeypatch.setenv("ALPHA_BASE_URL", "http://127.0.0.1:8101")
    monkeypatch.setenv("ZULA_BASE_URL", "http://localhost:4100")
    monkeypatch.setenv("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")

    registry = PlatformRegistry()

    for platform_id in ("alpha", "zula", "leonidas"):
        platform = registry.get(platform_id)
        assert platform is not None
        assert platform.base_url is not None
        assert platform.status == "configured"
