"""NEXUS backend configuration — read from environment variables only."""

from __future__ import annotations

from functools import lru_cache

from urllib.parse import urlsplit

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # ── Shared auth token ────────────────────────────────────────────────────
    nexus_auth_token: str

    # ── LEONIDAS connection ──────────────────────────────────────────────────
    leonidas_base_url: str = "http://127.0.0.1:8700"
    leonidas_timeout: float = 30.0

    # ── ALPHA connection ─────────────────────────────────────────────────────
    alpha_base_url: str = "http://127.0.0.1:8101"
    alpha_api_token: str = ""
    alpha_timeout: float = 15.0

    # ── ZULA connection ──────────────────────────────────────────────────────
    zula_base_url: str = "http://127.0.0.1:4100"
    zula_engine_token: str = Field(default="", validation_alias=AliasChoices("NEXUS_ENGINE_SECRET_ZOULA", "ZULA_ENGINE_TOKEN"))
    zula_timeout: float = 15.0

    # ── CRM connection ───────────────────────────────────────────────────────
    crm_webhook_url: str = ""
    crm_timeout: float = 15.0

    # ── Orchestration jobs ───────────────────────────────────────────────────
    nexus_jobs_db_path: str = "./data/nexus-jobs.sqlite3"
    nexus_allow_paid_zula_jobs: bool = False

    # ── NEXUS backend server ─────────────────────────────────────────────────
    nexus_host: str = "127.0.0.1"
    nexus_port: int = 7700
    nexus_env: str = "production"

    @field_validator("zula_base_url")
    @classmethod
    def validate_zula_base_url(cls, value: str) -> str:
        if not value:
            return value
        parsed = urlsplit(value)
        if parsed.scheme != "http" or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}:
            raise ValueError("ZULA_BASE_URL must use an HTTP loopback address.")
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError("ZULA_BASE_URL must not contain credentials, query, or fragment.")
        return value.rstrip("/")

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore", "populate_by_name": True}

    def __repr__(self) -> str:
        return (
            f"Settings(leonidas_base_url={self.leonidas_base_url!r}, "
            f"nexus_auth_token=<redacted>, nexus_port={self.nexus_port})"
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
