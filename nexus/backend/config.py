"""NEXUS backend configuration — read from environment variables only."""

from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ── Shared auth token ────────────────────────────────────────────────────
    nexus_auth_token: str

    # ── NEXUS backend server ─────────────────────────────────────────────────
    nexus_host: str = "127.0.0.1"
    nexus_port: int = 7700

    # ── LEONIDAS connection ──────────────────────────────────────────────────
    leonidas_base_url: str = "http://127.0.0.1:8700"
    leonidas_timeout: float = 30.0

    # ── ZULA connection ──────────────────────────────────────────────────────
    zula_base_url: str = "http://127.0.0.1:4100"
    zula_timeout: float = 30.0

    # ── ALPHA connection ─────────────────────────────────────────────────────
    alpha_base_url: str = "http://127.0.0.1:8101"
    alpha_timeout: float = 30.0

    # ── Jobs DB ──────────────────────────────────────────────────────────────
    nexus_jobs_db_path: str = "./data/nexus-jobs.sqlite3"

    # ── Service tokens (optional — engines work without them) ────────────────
    alpha_api_token: str = ""
    zula_engine_token: str = ""

    # ── App directories (set → ServiceManager starts the engine automatically) ─
    leonidas_app_dir: str = ""
    alpha_app_dir: str = ""
    zula_app_dir: str = ""

    # ── Firebase (nexus-2f4bc project) ──────────────────────────────────────
    firebase_api_key: str = ""
    firebase_auth_domain: str = "nexus-2f4bc.firebaseapp.com"
    firebase_project_id: str = "nexus-2f4bc"
    firebase_storage_bucket: str = "nexus-2f4bc.firebasestorage.app"
    firebase_messaging_sender_id: str = "405385224321"
    firebase_app_id: str = ""

    # ── Feature flags ────────────────────────────────────────────────────────
    nexus_env: str = "production"
    nexus_allow_paid_zula_jobs: bool = False

    # ── Legacy / extra fields (ignored gracefully) ───────────────────────────
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",          # never crash on unknown .env keys
    )

    def __repr__(self) -> str:
        return (
            f"Settings(leonidas={self.leonidas_base_url!r}, "
            f"zula={self.zula_base_url!r}, "
            f"alpha={self.alpha_base_url!r}, "
            f"nexus_port={self.nexus_port})"
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
