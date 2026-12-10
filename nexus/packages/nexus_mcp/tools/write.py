"""
NEXUS MCP — Write tool (destructive).

nexus_submit_job is the ONLY write tool.
It is explicitly annotated as destructive and must NOT be bundled with
read-only tools in a Remote HTTP MCP server without a dedicated scope.

Security: triggers real yt-dlp download + FFmpeg render on LEONIDAS.
"""

from __future__ import annotations

from mcp.types import Tool, ToolAnnotations

NEXUS_SUBMIT_JOB = Tool(
    name="nexus_submit_job",
    description=(
        "Submit a new video production job to LEONIDAS. "
        "DESTRUCTIVE: triggers yt-dlp download and FFmpeg rendering. "
        "Requires NEXUS_AUTH_TOKEN in the Authorization header. "
        "Only available in STDIO (Claude Code) mode — NOT exposed via Remote HTTP MCP by default."
    ),
    input_schema={
        "type": "object",
        "properties": {
            "url": {
                "type": "string",
                "description": "Media URL to process (YouTube, etc.)",
            },
            "channel": {
                "type": "string",
                "description": "Target production channel",
                "enum": ["hebrew_tiktok", "english_tiktok", "english_instagram"],
            },
            "media_type": {
                "type": "string",
                "description": "Media type",
                "enum": ["music", "podcast", "other"],
                "default": "music",
            },
            "async": {
                "type": "boolean",
                "description": "Run asynchronously (recommended)",
                "default": True,
            },
        },
        "required": ["url", "channel"],
    },
    annotations=ToolAnnotations(
        read_only_hint=False,
        destructive_hint=True,
        open_world_hint=False,
    ),
)

WRITE_TOOLS: list[Tool] = [NEXUS_SUBMIT_JOB]
