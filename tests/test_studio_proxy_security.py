"""Security regression tests for the same-origin Studio facade."""
from __future__ import annotations

import pytest


@pytest.mark.parametrize(
    ("method", "path", "kwargs"),
    [
        ("get", "/jobs", {}),
        ("get", "/jobs/example-id", {}),
        ("post", "/api/v1/discovery/search", {"json": {"query": "test"}}),
        ("post", "/jobs", {"json": {"url": "https://example.com/video", "channel": "test"}}),
    ],
)
def test_studio_proxy_requires_authentication(client, method, path, kwargs):
    response = getattr(client, method)(path, **kwargs)
    assert response.status_code == 401
    assert "NEXUS_AUTH_TOKEN" not in response.text


def test_studio_proxy_rejects_wrong_token(client):
    response = client.get("/jobs", headers={"Authorization": "Bearer incorrect"})
    assert response.status_code == 401
    assert "incorrect" not in response.text


def test_studio_proxy_rejects_oversized_list_limit(client, auth_headers):
    response = client.get("/jobs?limit=1000", headers=auth_headers)
    assert response.status_code == 422
