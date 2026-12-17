"""NEXUS backend configuration — read from environment variables only."""

from __future__ import annotations

import os
from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # ── LEONIDAS connection ──────────────────────────────────────────────────
    # Hard-coded loopback default; no dynamic URL from callers (SSRF prevention).
    leonidas_base_url: str = "http://127.0.0.1:8700"
    leonidas_timeout: float = 30.0

    # ── ZULA connection (independent engine; explicit service identity) ─────
    zula_base_url: str = "http://127.0.0.1:4100"
    zula_engine_token: str = Field(default="", validation_alias=AliasChoices("NEXUS_ENGINE_SECRET_ZOULA", "ZULA_ENGINE_TOKEN"))
    zula_timeout: float = 10.0

    # ── Durable NEXUS orchestration jobs ────────────────────────────────────
    nexus_jobs_db_path: str = "./data/nexus-jobs.sqlite3"

    # ── Shared auth token ────────────────────────────────────────────────────
    # Same value must be set on LEONIDAS side as NEXUS_AUTH_TOKEN.
    # Fail-fast: Pydantic will raise ValidationError at import if not set.
    nexus_auth_token: str

    # ── NEXUS backend server ─────────────────────────────────────────────────
    nexus_host: str = "127.0.0.1"
    nexus_port: int = 7700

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
