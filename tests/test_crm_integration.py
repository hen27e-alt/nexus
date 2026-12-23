"""
Tests for CRM client and /crm routes.

Firebase Function calls are mocked with respx.
"""
from __future__ import annotations

import os
import pytest
import respx
import httpx

os.environ.setdefault("NEXUS_AUTH_TOKEN", "test-token-nexus")
os.environ.setdefault("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")

CRM_URL = "https://europe-west1-test-proj.cloudfunctions.net/nexusWebhook"
AUTH = {"Authorization": "Bearer test-token-nexus"}


# ── CrmClient unit tests ──────────────────────────────────────────────────────

class TestCrmClientDisabled:
    def test_raises_when_no_url(self):
        os.environ.pop("CRM_WEBHOOK_URL", None)
        # Reset settings cache so the new env is picked up
        from nexus.backend.config import get_settings
        get_settings.cache_clear()
        from nexus.backend.clients.crm import CrmClient, CrmDisabledError
        with pytest.raises(CrmDisabledError):
            CrmClient.from_settings()


class TestCrmClientEnabled:
    @pytest.fixture(autouse=True)
    def set_crm_env(self):
        os.environ["CRM_WEBHOOK_URL"] = CRM_URL
        from nexus.backend.config import get_settings
        get_settings.cache_clear()
        yield
        os.environ.pop("CRM_WEBHOOK_URL", None)
        from nexus.backend.config import get_settings
        get_settings.cache_clear()

    @respx.mock
    @pytest.mark.anyio
    async def test_health_ok(self):
        respx.get(f"{CRM_URL}/health").mock(return_value=httpx.Response(
            200, json={"ok": True, "engine_id": "crm", "status": "healthy", "firestore": "ok", "timestamp": "2026-12-18T00:00:00Z"}
        ))
        from nexus.backend.clients.crm import CrmClient
        async with CrmClient(base_url=CRM_URL, token="test-token-nexus") as c:
            result = await c.health()
        assert result["ok"] is True
        assert result["engine_id"] == "crm"

    @respx.mock
    @pytest.mark.anyio
    async def test_leads_summary(self):
        respx.get(f"{CRM_URL}/leads/summary").mock(return_value=httpx.Response(
            200, json={"ok": True, "period": "7d", "total": 5, "by_status": {}, "by_source": {}}
        ))
        from nexus.backend.clients.crm import CrmClient
        async with CrmClient(base_url=CRM_URL, token="test-token-nexus") as c:
            result = await c.leads_summary()
        assert result["total"] == 5

    @respx.mock
    @pytest.mark.anyio
    async def test_notify(self):
        respx.post(f"{CRM_URL}/notify").mock(return_value=httpx.Response(
            200, json={"ok": True, "event": "job_complete", "stored": "event123"}
        ))
        from nexus.backend.clients.crm import CrmClient
        async with CrmClient(base_url=CRM_URL, token="test-token-nexus") as c:
            result = await c.notify("job_complete", job_id="abc", engine="leonidas")
        assert result["ok"] is True

    @respx.mock
    @pytest.mark.anyio
    async def test_auth_error_raises(self):
        respx.get(f"{CRM_URL}/health").mock(return_value=httpx.Response(403))
        from nexus.backend.clients.crm import CrmClient, CrmAuthError
        with pytest.raises(CrmAuthError):
            async with CrmClient(base_url=CRM_URL, token="wrong") as c:
                await c.health()

    @respx.mock
    @pytest.mark.anyio
    async def test_unavailable_raises(self):
        respx.get(f"{CRM_URL}/health").mock(side_effect=httpx.ConnectError("refused"))
        from nexus.backend.clients.crm import CrmClient, CrmUnavailableError
        with pytest.raises(CrmUnavailableError):
            async with CrmClient(base_url=CRM_URL, token="test-token-nexus") as c:
                await c.health()


# ── /crm routes ───────────────────────────────────────────────────────────────

class TestCrmRoutesDisabled:
    """When CRM_WEBHOOK_URL is not set, all /crm endpoints return 503."""

    @pytest.fixture(autouse=True)
    def clear_crm_env(self):
        os.environ.pop("CRM_WEBHOOK_URL", None)
        from nexus.backend.config import get_settings
        get_settings.cache_clear()
        yield
        from nexus.backend.config import get_settings
        get_settings.cache_clear()

    def test_crm_health_disabled(self, client):
        r = client.get("/crm/health", headers=AUTH)
        assert r.status_code == 503

    def test_crm_leads_disabled(self, client):
        r = client.get("/crm/leads/summary", headers=AUTH)
        assert r.status_code == 503

    def test_crm_notify_disabled(self, client):
        r = client.post("/crm/notify", json={"event": "test"}, headers=AUTH)
        assert r.status_code == 503


class TestCrmRoutesEnabled:
    @pytest.fixture(autouse=True)
    def set_crm_env(self):
        os.environ["CRM_WEBHOOK_URL"] = CRM_URL
        from nexus.backend.config import get_settings
        get_settings.cache_clear()
        yield
        os.environ.pop("CRM_WEBHOOK_URL", None)
        from nexus.backend.config import get_settings
        get_settings.cache_clear()

    def test_crm_health_requires_auth(self, client):
        r = client.get("/crm/health")
        assert r.status_code == 401

    @respx.mock
    def test_crm_health_proxies(self, client):
        respx.get(f"{CRM_URL}/health").mock(return_value=httpx.Response(
            200, json={"ok": True, "engine_id": "crm", "status": "healthy", "firestore": "ok", "timestamp": "2026-12-18T00:00:00Z"}
        ))
        r = client.get("/crm/health", headers=AUTH)
        assert r.status_code == 200
        assert r.json()["engine_id"] == "crm"

    @respx.mock
    def test_crm_leads_proxies(self, client):
        respx.get(f"{CRM_URL}/leads/summary").mock(return_value=httpx.Response(
            200, json={"ok": True, "period": "7d", "total": 3, "by_status": {}, "by_source": {}}
        ))
        r = client.get("/crm/leads/summary", headers=AUTH)
        assert r.status_code == 200
        assert r.json()["total"] == 3

    @respx.mock
    def test_crm_notify_proxies(self, client):
        respx.post(f"{CRM_URL}/notify").mock(return_value=httpx.Response(
            200, json={"ok": True, "event": "job_complete", "stored": "ev1"}
        ))
        r = client.post("/crm/notify", json={"event": "job_complete"}, headers=AUTH)
        assert r.status_code == 200


# ── Registry: ALPHA + ZULA + CRM registration ────────────────────────────────

class TestEngineRegistry:
    def test_alpha_always_registered(self):
        os.environ.pop("CRM_WEBHOOK_URL", None)
        os.environ.pop("ZULA_BASE_URL", None)
        from nexus.backend.config import get_settings
        get_settings.cache_clear()
        from nexus.backend.registry.engines import build_default_registry
        reg = build_default_registry()
        ids = {e["engine_id"] for e in reg.list_all()}
        assert "leonidas" in ids
        assert "alpha" in ids
        assert "crm" not in ids
        assert "zula" in ids  # ZULA has a default URL — always registered

    def test_zula_registered_when_url_set(self):
        os.environ["ZULA_BASE_URL"] = "http://127.0.0.1:4100"
        os.environ.pop("CRM_WEBHOOK_URL", None)
        from nexus.backend.config import get_settings
        get_settings.cache_clear()
        from nexus.backend.registry.engines import build_default_registry
        reg = build_default_registry()
        ids = {e["engine_id"] for e in reg.list_all()}
        assert "zula" in ids
        os.environ.pop("ZULA_BASE_URL", None)
        get_settings.cache_clear()

    def test_crm_registered_when_url_set(self):
        os.environ["CRM_WEBHOOK_URL"] = CRM_URL
        os.environ.pop("ZULA_BASE_URL", None)
        from nexus.backend.config import get_settings
        get_settings.cache_clear()
        from nexus.backend.registry.engines import build_default_registry
        reg = build_default_registry()
        ids = {e["engine_id"] for e in reg.list_all()}
        assert "crm" in ids
        os.environ.pop("CRM_WEBHOOK_URL", None)
        get_settings.cache_clear()
