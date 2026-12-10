# NEXUS Workbench — Baseline Inventory

**Reviewed:** 2026-12-10  
**Source branch:** `feature/nexus-workbench-foundation`  
**Review type:** Static source inspection through GitHub. No local runtime, Windows, or automated test execution was available during this review.

## Current application surface

| Area | Current implementation | Status |
|---|---|---|
| Authentication | Firebase email/password sign-in, server session exchange, DEV_MODE shortcut | Implemented; registration flow not present in inspected renderer |
| Home | Server, engines, active jobs and workers summary | Partial; limited activity and recovery guidance |
| Engines | Lists engine health, capabilities, latency and version | Read-only operational view |
| Jobs | Submit, inspect, cancel, history | Functional UI wired to server API; error handling needs QA |
| Channels | Channel list and selection | Partial; verify all actions against server capabilities |
| Network | Home Inspector scan, overview, room assignment | Wired through job API; needs safety and real-device QA |
| Settings | Placeholder route | Not implemented in source snapshot |
| Desktop shell | Electron, tray behavior, context-isolated preload bridge | Implemented baseline; restart IPC is a stub |
| Persistence | Firebase for identity; renderer has no preference center | User preferences not yet defined |

## Verified gaps

- Settings navigation renders a generic “Coming in a future phase” placeholder.
- Main navigation uses text glyphs/emoji rather than a consistent icon system.
- Most screens use isolated inline style objects rather than shared design tokens/components.
- Renderer has no visible language selector or RTL/LTR application behavior.
- Login source contains sign-in only; no registration UI was found in the inspected files.
- The Electron close handler always hides to tray; no user preference currently controls this behavior.
- `server:restart` IPC returns “not yet implemented”; it must not be exposed as a working control.
- Desktop app currently uses a fixed dark theme at startup.

## Security boundaries to preserve

- Electron renderer has `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`.
- Renderer uses the narrow `window.nexusAPI` preload bridge for native capabilities.
- Firebase ID token exchange is performed through the server API; do not store credentials in renderer preferences.
- Server configuration, NODE credentials, and security policy remain outside ordinary UI preferences.

## Workbench implementation sequence

1. Stabilize the integration branch and establish a passing CI baseline.
2. Introduce a shared visual system and accessible shell.
3. Add local user preferences with typed validation and persistence.
4. Implement only server/NODE settings backed by real authenticated APIs.
5. Complete daily-use views and test on Windows at supported window sizes.
6. Add installer/update and registration flows only after confirming the backend contracts.

## Known limitations

This baseline is a static inspection, not a security audit or runtime QA. Hardware detection, service installation, update behavior, notification behavior, and server-side preference persistence were not verified.
