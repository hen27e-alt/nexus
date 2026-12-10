# NEXUS MCP Server — Windows Setup

## Prerequisites

- NEXUS Server running (`cd C:\nexus\nexus-server && pnpm dev`)
- Node.js 20+ installed
- MCP package built (`cd C:\nexus && pnpm --filter @nexus/mcp build`)

## Claude Code (automatic)

The `.mcp.json` at the repository root configures Claude Code automatically.
When you open Claude Code inside `C:\nexus`, the MCP server starts with it.

Verify it works:

```
/mcp
```

You should see `nexus` listed as a connected server with 7 tools.

## OpenAI Codex

Add to your Codex MCP configuration:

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

## Troubleshooting

**"Cannot reach NEXUS server"** — Start the NEXUS server first:
```powershell
cd C:\nexus\nexus-server
pnpm dev
```

**"Module not found"** — Build the MCP package:
```powershell
cd C:\nexus
pnpm --filter @nexus/mcp build
```

**After a git pull** — Rebuild if `packages/nexus-mcp/src/` changed:
```powershell
cd C:\nexus
pnpm --filter @nexus/mcp build
```
