"""
Tests for NEXUS MCP tool definitions.

Verifies annotations, schema structure, and tool separation.
No server startup needed — tests the tool objects directly.
"""

from __future__ import annotations

import os

os.environ.setdefault("NEXUS_AUTH_TOKEN", "test-token-nexus")
os.environ.setdefault("LEONIDAS_BASE_URL", "http://127.0.0.1:8700")

from nexus.packages.nexus_mcp.tools.read import READ_ONLY_TOOLS
from nexus.packages.nexus_mcp.tools.write import NEXUS_SUBMIT_JOB, WRITE_TOOLS


def test_read_only_tools_count():
    assert len(READ_ONLY_TOOLS) == 6


def test_all_read_tools_have_read_only_hint():
    for tool in READ_ONLY_TOOLS:
        assert tool.annotations is not None, f"{tool.name} missing annotations"
        assert tool.annotations.read_only_hint is True, f"{tool.name} should be read_only_hint=True"
        assert tool.annotations.destructive_hint is False, f"{tool.name} should be destructive_hint=False"
        assert tool.annotations.open_world_hint is False, f"{tool.name} should be open_world_hint=False"


def test_write_tool_annotations():
    assert NEXUS_SUBMIT_JOB.annotations.read_only_hint is False
    assert NEXUS_SUBMIT_JOB.annotations.destructive_hint is True
    assert NEXUS_SUBMIT_JOB.annotations.open_world_hint is False


def test_write_tool_separated_from_read_tools():
    read_names = {t.name for t in READ_ONLY_TOOLS}
    write_names = {t.name for t in WRITE_TOOLS}
    # No overlap
    assert read_names.isdisjoint(write_names)


def test_read_tool_names():
    names = {t.name for t in READ_ONLY_TOOLS}
    expected = {
        "nexus_list_engines",
        "nexus_get_status",
        "nexus_get_health",
        "nexus_get_diagnostics",
        "nexus_list_jobs",
        "nexus_get_job_status",
    }
    assert names == expected


def test_submit_job_has_required_fields():
    schema = NEXUS_SUBMIT_JOB.input_schema
    required = schema.get("required", [])
    assert "url" in required
    assert "channel" in required


def test_submit_job_channel_enum():
    schema = NEXUS_SUBMIT_JOB.input_schema
    channel_enum = schema["properties"]["channel"]["enum"]
    assert "hebrew_tiktok" in channel_enum
    assert "english_tiktok" in channel_enum
    assert "english_instagram" in channel_enum


def test_list_jobs_channel_filter():
    tool = next(t for t in READ_ONLY_TOOLS if t.name == "nexus_list_jobs")
    props = tool.input_schema["properties"]
    assert "channel" in props
    assert "status" in props
    assert "limit" in props


def test_get_job_status_requires_item_id():
    tool = next(t for t in READ_ONLY_TOOLS if t.name == "nexus_get_job_status")
    assert "item_id" in tool.input_schema.get("required", [])
