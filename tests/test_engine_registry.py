"""Unit tests for the EngineRegistry."""

from __future__ import annotations

import os

os.environ.setdefault("NEXUS_AUTH_TOKEN", "test-token-nexus")
os.environ.setdefault("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")

from nexus.backend.registry.engines import EngineRegistration, EngineRegistry, build_default_registry


def test_default_registry_has_leonidas():
    reg = build_default_registry()
    assert reg.get("leonidas") is not None


def test_list_engines_returns_list():
    reg = build_default_registry()
    engines = reg.list_all()
    assert isinstance(engines, list)
    # Always includes leonidas + alpha; zula/crm only when their URLs are set
    ids = {e["engine_id"] for e in engines}
    assert "leonidas" in ids
    assert "alpha" in ids


def test_update_health():
    reg = build_default_registry()
    reg.update_health("leonidas", True)
    assert reg.get("leonidas").healthy is True
    assert reg.get("leonidas").last_seen is not None


def test_update_capabilities():
    reg = build_default_registry()
    reg.update_capabilities("leonidas", ["health_check", "submit_job"])
    assert "submit_job" in reg.get("leonidas").capabilities


def test_get_unknown_engine_returns_none():
    reg = build_default_registry()
    assert reg.get("unknown") is None


def test_registration_to_dict():
    reg = EngineRegistration(
        engine_id="test",
        display_name="Test Engine",
        base_url="http://127.0.0.1:9999",
    )
    d = reg.to_dict()
    assert d["engine_id"] == "test"
    assert "registered_at" in d
    assert d["healthy"] is None
