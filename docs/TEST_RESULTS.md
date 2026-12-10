# NEXUS — Test Results
Generated: 2026-12-10

## Summary

| Package | Test Files | Tests | Result |
|---------|-----------|-------|--------|
| `packages/nexus-mcp` | 2 | 66 | ✅ All pass |
| `nexus-home-inspector` | 2 | 14 | ✅ All pass |
| `nexus-server` | 1 | 19 | ✅ All pass |
| `nexus-sensing` | 0 | — | ❌ No tests |
| `nexus-node` | 0 | — | ❌ No tests |
| `nexus-desktop` | 0 | — | ❌ No tests |

**Total: 99 tests, all passing.**

---

## nexus-mcp (66 tests)

### http-server.test.ts (24 tests) ✅
- T01–T06: HTTP protocol (health probe, auth, rate limiting, body size, DNS rebinding)
- T07: `tools/list` returns exactly the 16 approved read-only tools *(fixed this session)*
- T08–T09: tool call succeeds / fails correctly
- T10: DEV_MODE blocks remote MCP
- T11–T16: Security (bearer timing, path traversal, SQL injection, oversized params)
- T17–T24: LEONIDAS integration (skipped when LEONIDAS offline)

### security.test.ts (42 tests) ✅
- Token comparison timing safety
- DEV_MODE detection
- Input sanitisation

---

## nexus-home-inspector (14 tests)

### discovery.test.ts (11 tests) ✅
- Network interface parsing
- ARP cache parsing
- Subnet detection
- Device merging

### diagnostics.test.ts (3 tests) ✅
- Ping parsing
- Port scan logic
- Result formatting

---

## nexus-server (19 tests)

### remote-mcp.test.ts (19 tests) ✅
- Remote MCP auth middleware
- DEV_MODE guard
- Token validation

---

## Missing Test Coverage

| Area | Risk | Priority |
|------|------|---------|
| nexus-sensing | Medium — no tests for collectors or store | High |
| nexus-node | Low — rarely used | Low |
| nexus-desktop renderer | Medium — no component tests | Medium |
| nexus-server jobs API | High — core feature untested | High |
| nexus-server channels API | Medium | Medium |
| LEONIDAS adapter (server-side) | High — health logic is complex | High |
