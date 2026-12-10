"""
NEXUS MCP — Read-only tools.

All 6 tools here carry read_only_hint=True and do NOT submit jobs.
They proxy read endpoints on LEONIDAS (via NEXUS backend or directly).
"""

from __future__ import annotations

from mcp.types import Tool, ToolAnnotations

# ── Tool definitions (read-only) ──────────────────────────────────────────────

NEXUS_LIST_ENGINES = Tool(
    name="nexus_list_engines",
    description=(
        "List all production engines registered with NEXUS. "
        "Returns engine IDs, display names, base URLs, capabilities, and health status."
    ),
    input_schema={
        "type": "object",
        "properties": {},
        "required": [],
    },
    annotations=ToolAnnotations(
        read_only_hint=True,
        destructive_hint=False,
        open_world_hint=False,
    ),
)

NEXUS_GET_STATUS = Tool(
    name="nexus_get_status",
    description=(
        "Get the production status of a registered engine. "
        "Returns queue depth, active jobs, and pipeline statistics."
    ),
    input_schema={
        "type": "object",
        "properties": {
            "engine_id": {
                "type": "string",
                "description": "Engine ID (e.g. 'leonidas')",
                "default": "leonidas",
            }
        },
        "required": [],
    },
    annotations=ToolAnnotations(
        read_only_hint=True,
        destructive_hint=False,
        open_world_hint=False,
    ),
)

NEXUS_GET_HEALTH = Tool(
    name="nexus_get_health",
    description=(
        "Run a health probe on a registered engine. "
        "Checks DB, FFmpeg, yt-dlp, fpcalc, Redis, disk and API key availability."
    ),
    input_schema={
        "type": "object",
        "properties": {
            "engine_id": {
                "type": "string",
                "description": "Engine ID (e.g. 'leonidas')",
                "default": "leonidas",
            }
        },
        "required": [],
    },
    annotations=ToolAnnotations(
        read_only_hint=True,
        destructive_hint=False,
        open_world_hint=False,
    ),
)

NEXUS_GET_DIAGNOSTICS = Tool(
    name="nexus_get_diagnostics",
    description=(
        "Get detailed diagnostics from a registered engine including "
        "component versions, queue stats, and system info. "
        "Sensitive paths and tokens are redacted."
    ),
    input_schema={
        "type": "object",
        "properties": {
            "engine_id": {
                "type": "string",
                "description": "Engine ID (e.g. 'leonidas')",
                "default": "leonidas",
            }
        },
        "required": [],
    },
    annotations=ToolAnnotations(
        read_only_hint=True,
        destructive_hint=False,
        open_world_hint=False,
    ),
)

NEXUS_LIST_JOBS = Tool(
    name="nexus_list_jobs",
    description=(
        "List production jobs on a registered engine. "
        "Supports filtering by channel (hebrew_tiktok | english_tiktok | english_instagram) "
        "and status (pending | downloaded | analyzed | rendered | ready_for_manual_publish | "
        "manually_published | rejected)."
    ),
    input_schema={
        "type": "object",
        "properties": {
            "engine_id": {
                "type": "string",
                "description": "Engine ID (e.g. 'leonidas')",
                "default": "leonidas",
            },
            "channel": {
                "type": "string",
                "description": "Filter by channel",
                "enum": ["hebrew_tiktok", "english_tiktok", "english_instagram"],
            },
            "status": {
                "type": "string",
                "description": "Filter by job status",
            },
            "limit": {
                "type": "integer",
                "description": "Max results (1–100)",
                "default": 20,
                "minimum": 1,
                "maximum": 100,
            },
        },
        "required": [],
    },
    annotations=ToolAnnotations(
        read_only_hint=True,
        destructive_hint=False,
        open_world_hint=False,
    ),
)

NEXUS_GET_JOB_STATUS = Tool(
    name="nexus_get_job_status",
    description=(
        "Get the status and details of a specific production job by its item ID."
    ),
    input_schema={
        "type": "object",
        "properties": {
            "engine_id": {
                "type": "string",
                "description": "Engine ID (e.g. 'leonidas')",
                "default": "leonidas",
            },
            "item_id": {
                "type": "string",
                "description": "Job / item ID to look up",
            },
        },
        "required": ["item_id"],
    },
    annotations=ToolAnnotations(
        read_only_hint=True,
        destructive_hint=False,
        open_world_hint=False,
    ),
)

READ_ONLY_TOOLS: list[Tool] = [
    NEXUS_LIST_ENGINES,
    NEXUS_GET_STATUS,
    NEXUS_GET_HEALTH,
    NEXUS_GET_DIAGNOSTICS,
    NEXUS_LIST_JOBS,
    NEXUS_GET_JOB_STATUS,
]
