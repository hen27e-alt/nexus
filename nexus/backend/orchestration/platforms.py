"""Platform registry for independently deployed NEXUS engines and external tools.

Only configured loopback URLs are trusted for local engines. External SaaS
connectors are metadata-only until an explicitly supported adapter is added.
"""
from __future__ import annotations

import os
from dataclasses import asdict, dataclass
from typing import Any


@dataclass(frozen=True)
class Platform:
    platform_id: str
    display_name: str
    platform_type: str
    integration_mode: str
    base_url: str | None
    capabilities: tuple[str, ...]
    status: str
    cost_policy: str
    notes: str

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["capabilities"] = list(self.capabilities)
        return data


class PlatformRegistry:
    """In-memory capability directory; it never assumes a platform is online."""

    def __init__(self) -> None:
        self._platforms: dict[str, Platform] = {}
        self._load_defaults()

    @staticmethod
    def _local_url(env_name: str, default: str | None = None) -> str | None:
        value = os.getenv(env_name, default)
        if not value:
            return None
        # Prevent arbitrary remote targets and SSRF through local-engine config.
        if not value.startswith(("http://127.0.0.1:", "http://localhost:", "http://[::1]:")):
            return None
        return value.rstrip("/")

    def _load_defaults(self) -> None:
        # Derive configuration state from the same validated URL that adapters
        # will use. A present-but-rejected remote URL must not appear configured.
        alpha_url = self._local_url("ALPHA_BASE_URL", "http://127.0.0.1:8101")
        zula_url = self._local_url("ZULA_BASE_URL", "http://127.0.0.1:4100")
        leonidas_url = self._local_url("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")
        definitions = [
            Platform("alpha", "ALPHA Audio Platform", "local_engine", "http_api",
                     alpha_url,
                     ("voice_generation", "voice_library", "audio_editing", "podcasts", "radio", "audio_mastering"),
                     "configured" if alpha_url else "unconfigured",
                     "local_first_zero_external_spend", "Independent audio production platform."),
            Platform("zula", "ZULA Visual Generation Platform", "local_engine", "http_api",
                     zula_url,
                     ("image_generation", "video_generation", "scene_generation", "character_visuals"),
                     "configured" if zula_url else "unconfigured",
                     "local_first_zero_external_spend", "Independent visual and video generation platform."),
            Platform("leonidas", "LEONIDAS Video Production Engine", "local_engine", "http_api",
                     leonidas_url,
                     ("video_composition", "rendering", "batch_production", "content_qa"),
                     "configured" if leonidas_url else "unconfigured", "local_first_zero_external_spend",
                     "Existing NEXUS integration; health and capability probes remain authoritative."),
            Platform("crm_fix", "CRM-FIX", "external_web_app", "iframe_embed",
                     "https://crm-fix-e5ef5.web.app",
                     ("project_management", "social_media", "content_scheduling",
                      "facebook", "instagram", "youtube", "telegram", "whatsapp", "tiktok"),
                     "online", "zero_spend",
                     "CRM ניהול פרויקטים וחיבורי סושיאל. מוטמע ב-NEXUS."),
            Platform("byond_intima", "BYOND INTIMA", "external_web_app", "iframe_embed",
                     "https://byondintima-d1d4e.web.app",
                     ("couple_experiences", "subscription_management", "ai_guide",
                      "member_area", "content_delivery", "ecommerce"),
                     "online", "zero_spend",
                     "פלטפורמת חוויות לזוגות. קופסאות + מרחב דיגיטלי + AI מלווה."),
            Platform("notebooklm", "Google NotebookLM", "external_tool", "manual_or_supported_connector",
                     None, ("source_research", "grounded_summaries", "audio_overviews"),
                     "manual_only", "free_tier_only_no_paid_api",
                     "No unsupported private API or browser automation is assumed."),
            Platform("elevenlabs", "ElevenLabs", "external_provider", "official_api_adapter_required",
                     None, ("text_to_speech", "voice_design", "dubbing", "sound_effects"),
                     "disabled_until_explicit_free_quota_configured", "zero_spend_hard_limit",
                     "Requires an official adapter, explicit free-quota configuration, and a zero-spend guard."),
        ]
        for platform in definitions:
            self.register(platform)

    def register(self, platform: Platform) -> None:
        self._platforms[platform.platform_id] = platform

    def get(self, platform_id: str) -> Platform | None:
        return self._platforms.get(platform_id)

    def list_all(self) -> list[dict[str, Any]]:
        return [item.to_dict() for item in self._platforms.values()]

    def candidates_for(self, capability: str) -> list[dict[str, Any]]:
        return [item.to_dict() for item in self._platforms.values()
                if capability in item.capabilities]


_registry: PlatformRegistry | None = None


def get_platform_registry() -> PlatformRegistry:
    global _registry
    if _registry is None:
        _registry = PlatformRegistry()
    return _registry
