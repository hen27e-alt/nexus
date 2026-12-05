# ADR-0002: NEXUS Platform Architecture

**Status:** Accepted  
**Date:** 2026-12-05  
**Supersedes:** ADR-0001 (web application architecture — rejected)

---

## Context

NEXUS must be a personal operations platform for a Windows computer.

The platform manages an ecosystem of independent production engines (starting with LEONIDAS).
It must run continuously, start automatically on boot, and be persistently accessible to the owner.
The key UX requirement is: "צמוד לשעון התחתית המסך" — attached to the Windows system tray (notification area, near the clock).

Earlier design proposed a Next.js web application hosted on Firebase Hosting.
That design was rejected because a web application:
- Cannot live in the Windows system tray
- Cannot run as a Windows Service
- Cannot access local hardware (GPU, FFmpeg, local filesystem) without additional infrastructure
- Cannot provide the always-available, persistent background presence required

---

## Decision

**NEXUS is a Windows desktop platform consisting of four components:**

1. **NEXUS DESKTOP** — Electron application, TypeScript + React, system tray icon
2. **NEXUS SERVER** — Node.js + Fastify, Windows Service, local backend
3. **NEXUS NODE** — Node.js, Windows background service, compute workers
4. **NEXUS CLOUD SERVICES** — Firebase Auth + Firestore + GitHub (supporting role only)

---

## Options Evaluated

### Option A: Web Application (Next.js + Firebase Hosting)

**Decision: Rejected**

Pros:
- Familiar web tech stack
- No installer
- Cross-platform by default

Cons:
- Cannot live in Windows system tray
- Cannot run as a Windows Service (always-on background process)
- Dependent on internet connectivity for every operation
- Cannot access local hardware directly
- Does not meet the stated "צמוד לשעון" requirement

---

### Option B: Electron Desktop App + Windows Service Backend (Chosen)

**Decision: Accepted**

NEXUS DESKTOP (Electron) provides the user-facing interface and lives in the system tray.
NEXUS SERVER (Windows Service) is the operational backend, running independently of the UI.
NEXUS NODE (Windows background service) is the compute worker pool.
Firebase/Cloud services play a supporting role only (auth, cloud backup, audit log mirror).

Pros:
- Fully meets the system tray requirement
- Runs on boot without user action
- Local-first: works without internet for most operations
- Access to local hardware (GPU, FFmpeg, filesystem)
- Engines connect via HTTP adapters — no code integration required
- Architecture can extend to multi-machine topology without redesign

Cons:
- Windows installer required (Inno Setup / electron-builder)
- Code-signing certificate required (EV certificate, ~$500/year)
- More complex deployment than a web app
- Electron binary is large (~150MB)

---

### Option C: Tauri (Rust) Desktop App

**Decision: Deferred to Phase 8+ evaluation**

Pros:
- Very small binary (<10MB)
- Lower memory footprint than Electron
- Rust core for performance

Cons:
- Requires Rust knowledge for backend functionality
- Less mature ecosystem than Electron
- System tray API in Tauri v2 is new and less tested
- Cannot use Firebase JS SDK directly (requires Rust bridge)
- Would require different language stack from NEXUS SERVER (Node.js)

Revisit if Electron footprint becomes unacceptable.

---

### Option D: WPF + .NET Worker Service

**Decision: Alternative if Electron proves unstable**

Pros:
- Native Windows performance
- NotifyIcon (system tray) is mature and battle-tested
- .NET Worker Service is excellent for Windows background services
- True multithreading for NEXUS NODE GPU workers

Cons:
- C#/XAML skill set required (different from TypeScript/React)
- No type sharing with NEXUS SERVER (TypeScript)
- Longer iteration cycle for UI development

This is the fallback option if Electron introduces unacceptable instability or performance issues.

---

## Consequences

### Positive
1. The platform genuinely lives in the system tray as designed.
2. NEXUS SERVER and NEXUS NODE run as Windows Services, starting at boot without user action.
3. Local SQLite gives NEXUS a fully functional offline mode.
4. TypeScript throughout (SERVER + DESKTOP) means shared types and reduced context switching.
5. Firebase plays a supporting, optional role — the platform works without it for local operations.
6. Engine adapters are HTTP-only contracts — LEONIDAS, ZOULA, ALPHA can each be implemented in any language.

### Negative / Accepted Tradeoffs
1. **Installer required.** A Windows installer adds complexity but is necessary for proper service registration.
2. **Code signing required.** SmartScreen warnings are unacceptable for production use; EV certificate procurement must be planned before Phase 8.
3. **Windows-only initially.** The platform is explicitly Windows-first. Cross-platform is a future consideration (Electron supports macOS/Linux, but NEXUS NODE GPU integration and Windows Service APIs are Windows-specific in Phase 1).
4. **Electron footprint.** The ~150MB binary and ~300MB RAM footprint is accepted as a reasonable cost for the developer experience and ecosystem benefits.

---

## Related Documents

- `NEXUS_PRODUCT_DEFINITION.md` — Product overview and user journey
- `NEXUS_PLATFORM_ARCHITECTURE.md` — System architecture diagram and component responsibilities
- `NEXUS_SERVER_ARCHITECTURE.md` — NEXUS SERVER technology decisions and structure
- `NEXUS_DESKTOP_ARCHITECTURE.md` — NEXUS DESKTOP Electron design and system tray spec
- `NEXUS_NODE_ARCHITECTURE.md` — NEXUS NODE worker architecture
- `NEXUS_SECURITY.md` — Security architecture and threat model
- `NEXUS_ROADMAP.md` — 8-phase implementation plan

---

## Reviewers

- Owner (required approval before implementation begins)
