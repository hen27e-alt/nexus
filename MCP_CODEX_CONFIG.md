# NEXUS MCP — OpenAI Codex Configuration

## Codex MCP configuration (`codex.json` or Codex settings)

```json
{
  "mcpServers": {
    "nexus": {
      "command": "node",
      "args": ["C:\\nexus\\packages\\nexus-mcp\\dist\\index.js"],
      "env": {
        "NEXUS_API_URL": "http://127.0.0.1:7700/api/v1",
        "NEXUS_PROJECT_ROOT": "C:\\nexus"
      }
    }
  }
}
```

## macOS / Linux path variant

```json
{
  "mcpServers": {
    "nexus": {
      "command": "node",
      "args": ["/path/to/nexus/packages/nexus-mcp/dist/index.js"],
      "env": {
        "NEXUS_API_URL": "http://127.0.0.1:7700/api/v1",
        "NEXUS_PROJECT_ROOT": "/path/to/nexus"
      }
    }
  }
}
```

## Claude Code (auto-configured via `.mcp.json`)

No manual configuration needed — Claude Code reads `.mcp.json` from the repository root automatically.

Verify connection in Claude Code:
```
/mcp
```

Expected output: `nexus` server with 7 tools listed.

## Available tools

| Tool | Description |
|------|-------------|
| `nexus_get_status` | Backend availability, version, uptime |
| `nexus_list_engines` | Registered engines + health status |
| `nexus_list_jobs` | Current, completed and failed jobs |
| `nexus_get_health` | Per-engine health, scheduler status |
| `nexus_get_logs` | Recent audit log entries |
| `nexus_get_project_info` | Git branch, commits, project structure |
| `nexus_get_diagnostics` | Connectivity and configuration checks |

## Prerequisites

1. NEXUS Server must be running: `cd C:\nexus\nexus-server && pnpm dev`
2. MCP package must be built: `cd C:\nexus && pnpm --filter @nexus/mcp build`
3. Run after any `git pull` that changes `packages/nexus-mcp/src/`

## Notes

- Transport: STDIO (local only — no network port opened)
- Auth: DEV_MODE — all API calls auto-authenticated as dev-admin
- Read-only — no write operations, no shell execution, no secrets exposed
