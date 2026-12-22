"""
Engine Registry — tracks registered production engines in NEXUS.

Built-in adapters currently cover LEONIDAS and ZULA.
Designed for future multi-engine expansion without structural changes.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any


@dataclass
class EngineRegistration:
    engine_id: str
    display_name: str
    base_url: str
    capabilities: list[str] = field(default_factory=list)
    registered_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    last_seen: datetime | None = None
    healthy: bool | None = None
    reachable: bool | None = None
    last_health: dict = field(default_factory=dict)

    @property
    def online(self) -> bool:
        """True if engine is reachable (even if degraded)."""
        return self.reachable is True

    @property
    def status(self) -> str:
        if self.reachable is None:
            return "unknown"
        if not self.reachable:
            return "offline"
        if self.healthy is False:
            return "degraded"
        return "online"

    def to_dict(self) -> dict[str, Any]:
        return {
            "engine_id": self.engine_id,
            "display_name": self.display_name,
            "base_url": self.base_url,
            "capabilities": self.capabilities,
            "registered_at": self.registered_at.isoformat(),
            "last_seen": self.last_seen.isoformat() if self.last_seen else None,
            "healthy": self.healthy,
            "reachable": self.reachable,
            "status": self.status,
            "last_health": self.last_health,
        }


class EngineRegistry:
    """In-memory registry of production engines known to NEXUS."""

    def __init__(self) -> None:
        self._engines: dict[str, EngineRegistration] = {}

    def register(self, registration: EngineRegistration) -> None:
        self._engines[registration.engine_id] = registration

    def get(self, engine_id: str) -> EngineRegistration | None:
        return self._engines.get(engine_id)

    def list_all(self) -> list[dict]:
        return [e.to_dict() for e in self._engines.values()]

    def update_health(
        self,
        engine_id: str,
        healthy: bool,
        reachable: bool = True,
        last_health: dict | None = None,
    ) -> None:
        if engine := self._engines.get(engine_id):
            engine.healthy = healthy
            engine.reachable = reachable
            engine.last_seen = datetime.now(timezone.utc)
            if last_health is not None:
                engine.last_health = last_health

    def update_capabilities(self, engine_id: str, capabilities: list[str]) -> None:
        if engine := self._engines.get(engine_id):
            engine.capabilities = capabilities


def build_default_registry() -> EngineRegistry:
    """Build the default registry with all known engines pre-registered."""
    from nexus.backend.config import get_settings

    s = get_settings()
    registry = EngineRegistry()

    registry.register(
        EngineRegistration(
            engine_id="leonidas",
            display_name="LEONIDAS Video Production Engine",
            base_url=s.leonidas_base_url,
            capabilities=[
                "health_check",
                "diagnostics",
                "capabilities",
                "production_status",
                "list_jobs",
                "get_job",
                "submit_job",
                "discovery_search",
                "discovery_import",
            ],
        )
    )
    # ALPHA — always registered (loopback default)
    registry.register(
        EngineRegistration(
            engine_id="alpha",
            display_name="ALPHA AI Production Engine",
            base_url=s.alpha_base_url,
            capabilities=[
                "health_check",
                "capabilities",
                "tts",
                "transcription",
                "submit_job",
                "get_job",
            ],
        )
    )

    # ZULA — optional, only when URL is configured
    if s.zula_base_url:
        registry.register(
            EngineRegistration(
                engine_id="zula",
                display_name="ZULA Creative Production Engine",
                base_url=s.zula_base_url,
                capabilities=[
                    "health_check",
                    "capabilities",
                    "creative.story",
                    "creative.scene",
                    "creative.character",
                    "creative.dialogue",
                    "submit_job",
                    "get_job",
                    "cancel_queued_job",
                ],
            )
        )

    # CRM — optional, only when webhook URL is configured
    if s.crm_webhook_url:
        registry.register(
            EngineRegistration(
                engine_id="crm",
                display_name="CRM Integration",
                base_url=s.crm_webhook_url,
                capabilities=[
                    "health_check",
                    "leads",
                    "notify",
                ],
            )
        )

    return registry


# Module-level singleton
_registry: EngineRegistry | None = None


def get_registry() -> EngineRegistry:
    global _registry
    if _registry is None:
        _registry = build_default_registry()
    return _registry
