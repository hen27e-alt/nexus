"""Deterministic first-stage AI Director planner.

This module deliberately creates plans only. Execution adapters and LLM-based
reasoning are separate future phases; no external call or paid operation occurs.
"""
from __future__ import annotations

from uuid import uuid4
from typing import Any

from nexus.backend.orchestration.platforms import get_platform_registry


KEYWORDS: dict[str, tuple[str, ...]] = {
    "audio": ("audio", "voice", "voiceover", "narration", "music", "podcast", "דרמה", "קריינות", "פודקאסט", "ספר שמע", "רדיו", "קול", "מוזיקה"),
    "video": ("video", "trailer", "film", "וידאו", "סרטון", "טריילר", "קליפ", "סצנה"),
    "visual": ("image", "visual", "design", "תמונה", "עיצוב", "דמות", "כרזה"),
    "research": ("research", "sources", "מחקר", "מקורות", "תחקיר", "מסמך"),
    "publishing": ("publish", "social", "פרסום", "טיקטוק", "אינסטגרם", "הפצה"),
}


def _detect_domains(idea: str) -> list[str]:
    lowered = idea.casefold()
    domains = [domain for domain, terms in KEYWORDS.items()
               if any(term in lowered for term in terms)]
    return domains or ["research"]


def create_production_plan(idea: str, requested_output: str | None = None) -> dict[str, Any]:
    """Create an explainable, zero-spend production plan from a natural-language idea."""
    domains = _detect_domains(idea)
    registry = get_platform_registry()
    steps: list[dict[str, Any]] = []

    def add(step_id: str, title: str, platform: str, capability: str,
            depends_on: list[str] | None = None, mode: str = "prepare") -> None:
        registered = registry.get(platform)
        steps.append({
            "step_id": step_id,
            "title": title,
            "platform_id": platform,
            "capability": capability,
            "platform_status": registered.status if registered else "unknown",
            "execution_mode": mode,
            "depends_on": depends_on or [],
            "requires_user_approval": mode in {"external", "publish", "destructive"},
        })

    if "research" in domains:
        add("research", "Collect and organize source material", "notebooklm",
            "source_research", mode="manual_or_supported_connector")
    if "audio" in domains:
        add("audio_script", "Prepare audio script and speaker plan", "alpha",
            "podcasts")
        add("audio_voice", "Generate voices and dialogue", "alpha",
            "voice_generation", ["audio_script"])
        add("audio_mix", "Edit, mix and master audio", "alpha",
            "audio_mastering", ["audio_voice"])
    if "visual" in domains:
        add("visual_assets", "Prepare visual assets and characters", "zula",
            "character_visuals")
    if "video" in domains:
        dependencies = ["visual_assets"] if "visual" in domains else []
        add("video_render", "Create and render video scenes", "zula",
            "video_generation", dependencies)
        add("video_finish", "Compose and quality-check final video", "leonidas",
            "video_composition", ["video_render"])
    if "publishing" in domains:
        dependencies = [steps[-1]["step_id"]] if steps else []
        add("publish_review", "Prepare publication package for approval", "leonidas",
            "content_qa", dependencies, mode="publish_review")

    return {
        "plan_id": str(uuid4()),
        "status": "draft",
        "idea": idea,
        "requested_output": requested_output,
        "detected_domains": domains,
        "steps": steps,
        "execution_policy": {
            "external_spend_limit": 0,
            "paid_services_enabled": False,
            "automatic_external_calls": False,
            "publishing_requires_approval": True,
            "execution_started": False,
        },
        "limitations": [
            "This first release creates plans only; it does not execute production jobs.",
            "NotebookLM is listed as a knowledge tool, not accessed through an unsupported private API.",
            "ElevenLabs remains disabled until an official adapter and verified free-quota guard exist.",
            "Unconfigured local platforms must be connected and health-checked before execution.",
        ],
    }
