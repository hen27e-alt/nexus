# @nexus/mcp — NEXUS MCP Server

Shared AI development bridge for Claude Code and OpenAI Codex.

## What it does

Exposes 7 read-only MCP tools over STDIO transport so any MCP-compatible AI agent can inspect the running NEXUS platform without direct database or filesystem access.

## Tools

| Tool | Description |
|------|-------------|
| `nexus_get_status` | Backend availability, version, uptime |
| `nexus_list_engines` | Registered AI engines with health status |
| `nexus_list_jobs` | Current, completed and failed jobs |
| `nexus_get_health` | Per-engine health, Health Scheduler status |
| `nexus_get_logs` | Recent audit log entries |
| `nexus_get_project_info` | Active branch, recent commits, project structure |
| `nexus_get_diagnostics` | Configuration problems, integration failures |

## Requirements

- NEXUS Server running on `http://127.0.0.1:7700` with `NEXUS_DEV_MODE=true`
- Node.js 20+

## Build

```bash
pnpm --filter @nexus/mcp build
```

## Claude Code integration

The `.mcp.json` at the repository root configures Claude Code automatically.

```bash
# From the NEXUS root directory:
claude  # Claude Code picks up .mcp.json and starts the MCP server
```

## Manual start

```bash
NEXUS_API_URL=http://127.0.0.1:7700/api/v1 node packages/nexus-mcp/dist/index.js
```

## Security

- Read-only: no write operations
- Never exposes secret values, only key names
- No shell execution
- No filesystem writes
- Input validated via Zod
- Errors returned as structured MCP error responses

See `MCP_SECURITY.md` for the full security model.
