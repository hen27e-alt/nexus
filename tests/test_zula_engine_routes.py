"""NEXUS ZULA engine discovery and probe route tests."""

from __future__ import annotations

import httpx
import respx

ZULA_URL = "http://127.0.0.1:4100"


def test_zula_health_probe(client):
    with respx.mock(base_url=ZULA_URL) as mock:
        request = mock.get("/health").mock(return_value=httpx.Response(200, json={
            "status": "ok", "service": "zula-api", "version": "0.1.0",
        }))
        response = client.get("/engines/zula/health")

    assert response.status_code == 200
    assert response.json()["service"] == "zula-api"
    assert request.calls[0].request.headers["authorization"] == "Bearer test-zula-engine-secret"


def test_zula_capabilities_probe(client):
    capabilities = {
        "engineId": "zoula",
        "version": "0.1.0",
        "capabilities": [
            {"id": "creative.story", "supported": True},
            {"id": "creative.scene", "supported": True},
        ],
    }
    with respx.mock(base_url=ZULA_URL) as mock:
        request = mock.get("/capabilities").mock(return_value=httpx.Response(200, json=capabilities))
        response = client.get("/engines/zula/capabilities")

    assert response.status_code == 200
    assert response.json()["capabilities"][0]["id"] == "creative.story"
    assert request.calls[0].request.headers["x-nexus-api-version"] == "1.0"


def test_zula_auth_failure_is_reported_as_bad_gateway(client):
    with respx.mock(base_url=ZULA_URL) as mock:
        mock.get("/health").mock(return_value=httpx.Response(401, json={"error": "Unauthorized"}))
        response = client.get("/engines/zula/health")

    assert response.status_code == 502
    assert "test-zula-engine-secret" not in response.text
