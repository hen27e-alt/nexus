"""
NEXUS MCP Server — STDIO mode (Claude Code).

Exposes:
  - 6 read-only tools (nexus_list_engines, nexus_get_health, etc.)
  - 1 write/destructive tool (nexus_submit_job) — only in STDIO mode

Remote HTTP MCP must NOT include nexus_submit_job without an explicit scope.

Usage:
    python -m nexus.packages.nexus_mcp.server
    # or via CLI: nexus mcp
"""

from __future__ import annotations

import asyncio
import json
import logging
import sys
from typing import Any

from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp.types import TextContent, Tool

from nexus.backend.clients.leonidas import (
    LeonidasAuthError,
    LeonidasUnavailableError,
    LeonidasClient,
)
from nexus.backend.config import get_settings
from nexus.backend.registry.engines import get_registry
from nexus.packages.nexus_mcp.tools.read import READ_ONLY_TOOLS
from nexus.packages.nexus_mcp.tools.write import NEXUS_SUBMIT_JOB

logger = logging.getLogger(__name__)

ALL_TOOLS: list[Tool] = READ_ONLY_TOOLS + [NEXUS_SUBMIT_JOB]

server = Server("nexus-mcp")


# ── Tool listing ──────────────────────────────────────────────────────────────

@server.list_tools()
async def list_tools() -> list[Tool]:
    return ALL_TOOLS


# ── Tool dispatch ─────────────────────────────────────────────────────────────

@server.call_tool()
async def call_tool(name: str, arguments: dict[str, Any]) -> list[TextContent]:
    try:
        result = await _dispatch(name, arguments)
        return [TextContent(type="text", text=json.dumps(result, ensure_ascii=False, indent=2))]
    except LeonidasUnavailableError as exc:
        return [TextContent(type="text", text=json.dumps({"error": "engine_unavailable", "detail": str(exc)}))]
    except LeonidasAuthError as exc:
        return [TextContent(type="text", text=json.dumps({"error": "auth_error", "detail": str(exc)}))]
    except ValueError as exc:
        return [TextContent(type="text", text=json.dumps({"error": "validation_error", "detail": str(exc)}))]


async def _dispatch(name: str, args: dict[str, Any]) -> Any:
    engine_id = args.get("engine_id", "leonidas")

    async with LeonidasClient.from_settings() as client:
        if name == "nexus_list_engines":
            return {"engines": get_registry().list_all()}

        if name == "nexus_get_health":
            result = await client.health()
            get_registry().update_health(engine_id, result.get("status") == "healthy")
            return result

        if name == "nexus_get_status":
            return await client.production_status()

        if name == "nexus_get_diagnostics":
            return await client.diagnostics()

        if name == "nexus_list_jobs":
            return await client.list_jobs(
                channel=args.get("channel"),
                status=args.get("status"),
                limit=args.get("limit", 20),
            )

        if name == "nexus_get_job_status":
            item_id = args.get("item_id")
            if not item_id:
                raise ValueError("item_id is required.")
            return await client.get_job(item_id)

        if name == "nexus_submit_job":
            url = args.get("url")
            channel = args.get("channel")
            if not url or not channel:
                raise ValueError("url and channel are required.")
            return await client.submit_job(
                url=url,
                channel=channel,
                media_type=args.get("media_type", "music"),
                async_mode=args.get("async", True),
            )

    raise ValueError(f"Unknown tool: {name}")


# ── Entry point ───────────────────────────────────────────────────────────────

async def main() -> None:
    # Fail-fast: validate config before accepting any MCP connection
    get_settings()
    async with stdio_server() as (read_stream, write_stream):
        await server.run(read_stream, write_stream, server.create_initialization_options())


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, stream=sys.stderr)
    asyncio.run(main())
