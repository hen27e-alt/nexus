# NEXUS HOME INSPECTOR

**Local network discovery and Hisense TV detection via MCP**

A Model Context Protocol (MCP) server that lets Claude inspect your home network — discovering devices, detecting Hisense TVs (VIDAA), and running diagnostics — all read-only from your local machine.

---

## Features (Phase 1)

| Tool | Description |
|------|-------------|
| `get_network_overview` | Local interfaces, IPs, subnets |
| `discover_devices` | Ping sweep + ARP + SSDP discovery |
| `inspect_device` | Port scan + banner grab on a specific IP |
| `discover_hisense_tv` | VIDAA / DIAL / port-8080 Hisense detection |
| `run_network_diagnostics` | Ping, DNS, traceroute for a device |
| `generate_network_report` | Full report combining all engines |

## Security

- **Read-only** — no config changes, no pairing, no commands
- **Local subnet only** — refuses to scan outside your own subnet
- **STDIO transport** — no listening port, runs as a child process
- **No credential collection** — zero secrets required
- **No sensitive data in Git** — `.env` is gitignored

---

## Setup (Windows 11)

### Prerequisites

- Node.js 20+
- pnpm 9+

### Install

```powershell
# From the repo root
pnpm install

# Build the inspector
cd nexus-home-inspector
pnpm build
```

### Run tests

```powershell
pnpm test
```

---

## Connecting to Claude Code

Add to your Claude Code MCP configuration (`claude_desktop_config.json` or `.claude/mcp.json`):

```json
{
  "mcpServers": {
    "nexus-home-inspector": {
      "command": "node",
      "args": ["C:\\path\\to\\nexus\\nexus-home-inspector\\dist\\index.js"]
    }
  }
}
```

Or with ts-node for development:

```json
{
  "mcpServers": {
    "nexus-home-inspector": {
      "command": "ts-node",
      "args": [
        "--transpile-only",
        "--project", "C:\\path\\to\\nexus\\nexus-home-inspector\\tsconfig.json",
        "C:\\path\\to\\nexus\\nexus-home-inspector\\src\\index.ts"
      ]
    }
  }
}
```

---

## Usage (Claude)

Once configured, ask Claude:

- *"What devices are on my network?"*
- *"Find any Hisense TVs on my network"*
- *"Check if 192.168.1.50 is reachable and what ports it has open"*
- *"Generate a full network report"*

---

## Architecture

```
nexus-home-inspector/
├── src/
│   ├── index.ts              MCP server + tool registration
│   ├── types.ts              TypeScript interfaces
│   ├── discovery/
│   │   ├── network.ts        OS interface detection, subnet math
│   │   ├── arp.ts            Ping sweep
│   │   ├── ssdp.ts           SSDP/UPnP multicast discovery
│   │   ├── hisense.ts        Hisense VIDAA + DIAL detection
│   │   └── port-scanner.ts   TCP port scan + banner grab
│   ├── diagnostics/
│   │   └── index.ts          Ping, DNS, traceroute
│   └── reporting/
│       └── index.ts          Report builder + text formatter
└── tests/
    ├── discovery.test.ts
    └── diagnostics.test.ts
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `INSPECTOR_SCAN_TIMEOUT_MS` | `2000` | Per-host scan timeout in ms |
| `INSPECTOR_PORT_CONCURRENCY` | `50` | Max concurrent TCP port checks |

---

## Phase Roadmap

- **Phase 1 (current):** Read-only local discovery, Hisense TV detection, MCP/STDIO
- **Phase 2:** Live TV status polling, app detection, network topology map
- **Phase 3:** Integration with NEXUS SERVER events and dashboard widget
