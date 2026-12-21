"""NEXUS backend configuration — read from environment variables only."""

from __future__ import annotations

import os
from functools import lru_cache

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # ── LEONIDAS connection ──────────────────────────────────────────────────
    # Hard-coded loopback default; no dynamic URL from callers (SSRF prevention).
    leonidas_base_url: str = "http://127.0.0.1:8700"
    leonidas_timeout: float = 30.0

    # ── Shared auth token ────────────────────────────────────────────────────
    # Same value must be set on LEONIDAS side as NEXUS_AUTH_TOKEN.
    # Fail-fast: Pydantic will raise ValidationError at import if not set.
    nexus_auth_token: str

    # ── CRM connection ───────────────────────────────────────────────────────
    crm_webhook_url: str = ""       # https://<region>-<project>.cloudfunctions.net/nexusWebhook
    crm_timeout: float = 15.0

    # ── ALPHA connection ─────────────────────────────────────────────────────
    alpha_base_url: str = "http://127.0.0.1:8101"
    alpha_api_token: str = ""       # ALPHA_API_TOKEN — empty = public health only
    alpha_timeout: float = 15.0

    # ── ZULA connection ──────────────────────────────────────────────────────
    zula_base_url: str = ""         # http://127.0.0.1:4100 — empty = disabled
    zula_timeout: float = 15.0

    # ── NEXUS backend server ─────────────────────────────────────────────────
    nexus_host: str = "127.0.0.1"
    nexus_port: int = 7700
    nexus_env: str = "production"  # Set to 'development' to allow localhost CORS origins

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

    def __repr__(self) -> str:
        # Never expose token in repr/str
        return (
            f"Settings(leonidas_base_url={self.leonidas_base_url!r}, "
            f"nexus_auth_token=<redacted>, nexus_port={self.nexus_port})"
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
