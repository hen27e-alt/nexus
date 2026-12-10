# NEXUS Settings Architecture

## Preference ownership

| Setting | Owner | Persistence | Current status |
|---|---|---|---|
| Language | Per-user UI preference | Renderer localStorage | Implemented |
| Theme | Per-user UI preference | Renderer localStorage | Implemented |
| Accent | Per-user UI preference | Renderer localStorage | Implemented |
| Density | Per-user UI preference | Renderer localStorage | Implemented |
| Default landing page | Per-user UI preference | Renderer localStorage | Implemented |
| Close-to-tray | Per-machine desktop behavior | Electron main process required | Not exposed |
| Launch at Windows login | Per-machine OS integration | Electron main process required | Not exposed |
| Server address / bind | Server operational configuration | Server config | Not exposed |
| NODE worker / concurrency | NODE operational configuration | Authenticated server API required | Not exposed |
| Secrets / tokens | Security credentials | Secure OS/server secret store | Never stored in UI preferences |
| Security policy | Server/admin policy | Server-side authoritative storage | Not exposed |

## Preference contract

- Storage key: `nexus.workbench.preferences.v1`.
- Values are parsed against explicit allowlists; unknown or invalid values fall back to safe defaults.
- Preferences are written on change and restored on next renderer startup.
- Reset returns all UI preferences to documented defaults.
- Storage failure does not prevent the UI from starting.
- No passwords, API keys, session tokens or machine secrets are stored here.

## Defaults

- Language: Hebrew.
- Theme: dark.
- Accent: cyan.
- Density: comfortable.
- Landing page: Home.

## Security and future expansion

Server, NODE, integration, backup and security settings must only be added when backed by authenticated APIs with explicit authorization and validation. Renderer state is never authoritative for server security policy. Secret entry and rotation must use a dedicated secure flow and must never echo secret values back to the renderer after submission.

Machine-level settings such as launch-at-login and close-to-tray require a typed IPC contract, validation in Electron main, and tests for restart persistence. They are intentionally omitted until implemented end-to-end.
