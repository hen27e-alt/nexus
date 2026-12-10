# NEXUS Implementation Roadmap

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## Overview

8 implementation phases from bootstrap to full LEONIDAS integration.

Each phase has a clear scope, deliverables, and acceptance criteria.
No phase begins until the previous phase's acceptance criteria are met.
Implementation does not begin until Phase A documentation is approved by the owner.

---

## Phase 1 — Platform Bootstrap

**Goal:** A minimal, working NEXUS platform that starts up, shows the tray icon, and talks to itself.

**Scope:**
- Repository structure: `nexus-server/`, `nexus-desktop/`, `nexus-node/`, `nexus-cli/`, `shared/`
- NEXUS SERVER: Fastify + TypeScript; SQLite/Prisma schema; `/health` and `/version` endpoints; Windows Service install script
- NEXUS NODE: Node.js TypeScript; BullMQ consumer; worker registry (empty); Windows Service install script
- NEXUS DESKTOP: Electron shell; system tray icon with 3 states (OK/warn/error); "Open Workspace" window (empty placeholder); `contextBridge` wired but minimal
- Installer: `NEXUS-Setup.exe` via electron-builder; installs all three services

**Acceptance Criteria:**
- [ ] Running the installer on Windows installs NEXUS SERVER as a Windows Service
- [ ] NEXUS SERVER starts on boot without manual intervention
- [ ] NEXUS DESKTOP appears in system tray after user login
- [ ] Right-clicking the tray icon shows the context menu with server status
- [ ] Closing the main window does NOT exit NEXUS DESKTOP (minimizes to tray)
- [ ] `GET http://localhost:7700/health` returns `{ "status": "ok" }`
- [ ] NEXUS DESKTOP connects to NEXUS SERVER via WebSocket after launch
- [ ] Uninstaller removes services cleanly

---

## Phase 2 — Authentication and User System

**Goal:** Secure login with Firebase Auth, role-based access control, audit log.

**Scope:**
- Firebase Auth integration in NEXUS DESKTOP (renderer: Firebase JS SDK)
- NEXUS SERVER token verification via Firebase Admin SDK
- Session management (session cookie, TTL, refresh)
- User profile in Firestore (`users/{uid}` document)
- Role-based middleware in NEXUS SERVER
- Audit log (local SQLite + Firestore mirror)
- NEXUS DESKTOP: login screen, auth guard on workspace, user menu with logout

**Acceptance Criteria:**
- [ ] Sign in with email + password from NEXUS DESKTOP
- [ ] Invalid credentials show error; valid credentials open the workspace
- [ ] Session persists across NEXUS DESKTOP restarts (until TTL)
- [ ] Logout invalidates session on NEXUS SERVER and clears NEXUS DESKTOP state
- [ ] Attempting to call API without session returns 401
- [ ] Attempting an admin-only endpoint as `operator` returns 403
- [ ] Every login (success + failure) appears in the audit log
- [ ] Admin user can view the audit log in NEXUS DESKTOP

---

## Phase 3 — Engine Registry and Health Monitoring

**Goal:** NEXUS SERVER knows which engines exist and monitors their health.

**Scope:**
- Engine registry CRUD in NEXUS SERVER (Prisma model + API routes)
- Automatic health check scheduler (60-second interval)
- Health check results persisted locally + synced to Firestore
- NEXUS DESKTOP: Engines page (list + status badges), Engine detail page, manual health check trigger
- Real-time engine status updates via WebSocket (tray icon updates)
- LEONIDAS adapter in `feature/nexus-adapter` branch of `hen27e-alt/leonidas` already built — verify it starts and passes health check

**Acceptance Criteria:**
- [ ] NEXUS DESKTOP Engines page shows LEONIDAS, ZOULA, ALPHA with correct statuses
- [ ] LEONIDAS shows as "online" when its adapter is running
- [ ] LEONIDAS shows as "offline" when its adapter is not running
- [ ] Manual health check button triggers immediate check and updates UI
- [ ] Tray icon changes to yellow when any active engine goes offline
- [ ] Health check results visible in Engine detail page
- [ ] LEONIDAS adapter independence verified: CLI still works with adapter stopped

---

## Phase 4 — Job Management (UI + Tracking)

**Goal:** Users can submit jobs, see their progress, and view results.

**Scope:**
- Job submission API in NEXUS SERVER
- Job state machine (pending → running → completed/failed/cancelled)
- Job progress tracking via polling or webhook
- NEXUS DESKTOP: Jobs page (list + filters), job detail page, real-time progress
- WebSocket job events (progress, completed, failed)
- Windows toast notifications on job completion/failure
- LEONIDAS adapter: job stub returns real job IDs (but pipeline not yet connected)

**Acceptance Criteria:**
- [ ] Submit a job to LEONIDAS from NEXUS DESKTOP Jobs page
- [ ] Job appears in jobs list with `pending` status
- [ ] Job status updates to `running` and progress bar moves (stub OK)
- [ ] Toast notification fires on job completion (even stub completion)
- [ ] Job detail page shows full timeline (submitted, started, completed timestamps)
- [ ] Cancel button on running job sends DELETE request and updates status
- [ ] Jobs list supports filter by engine and by status

---

## Phase 5 — NEXUS NODE Workers (Phase 1 Capabilities)

**Goal:** NEXUS NODE executes real local jobs — FFmpeg transcoding and media probing.

**Scope:**
- FFmpeg transcoding worker (`ffmpeg:transcode`)
- FFmpeg media probe worker (`ffmpeg:probe`)
- Hardware monitoring (CPU, RAM, disk) — no GPU requirement in Phase 1
- NEXUS DESKTOP: NODE resources panel (CPU usage, active workers, queue depth)
- BullMQ queue properly connected between SERVER and NODE
- FFmpeg binary bundled in installer (no dependency on system FFmpeg)

**Acceptance Criteria:**
- [ ] Submit an FFmpeg transcode job from NEXUS DESKTOP
- [ ] Job runs on NEXUS NODE (not an engine adapter)
- [ ] Live progress updates during transcoding
- [ ] Output file written to `C:\ProgramData\NEXUS\results\`
- [ ] Hardware metrics visible in NEXUS DESKTOP NODE panel
- [ ] Transcode job cancellation aborts FFmpeg and cleans up temp files

---

## Phase 6 — CLI Tool

**Goal:** NEXUS operations usable from a Windows terminal.

**Scope:**
- `nexus` CLI tool, registered in PATH by installer
- Commands: `nexus status`, `nexus engines`, `nexus jobs`, `nexus engine <id> health`, `nexus job <id>`, `nexus job submit`
- CLI authenticates with NEXUS SERVER using a local service token (not Firebase ID token — CLI cannot do browser-based auth)
- Autocomplete for PowerShell and cmd

**Acceptance Criteria:**
- [ ] `nexus status` shows server status and engine summary
- [ ] `nexus engines` lists engines with health icons
- [ ] `nexus engine leonidas health` triggers a health check and shows result
- [ ] `nexus jobs --status running` lists active jobs
- [ ] `nexus job <id>` shows job detail including live progress
- [ ] CLI works without NEXUS DESKTOP running

---

## Phase 7 — LEONIDAS Full Pipeline Integration

**Goal:** NEXUS can submit real render jobs to LEONIDAS and track them to completion.

**Prerequisites:** LEONIDAS Phase N (render_video implemented in LEONIDAS pipeline — tracked separately in LEONIDAS repo)

**Scope:**
- LEONIDAS adapter updated to connect job submission to RQ workers (in LEONIDAS repo)
- NEXUS SERVER polling for LEONIDAS job status at appropriate interval
- LEONIDAS result reference propagated back to NEXUS (output file path or storage URL)
- NEXUS DESKTOP result panel shows completed job reference with open/copy action
- End-to-end test: submit render job → job runs in LEONIDAS → result available in NEXUS

**Acceptance Criteria:**
- [ ] Submit `render_video` job from NEXUS DESKTOP to LEONIDAS
- [ ] Job status updates from LEONIDAS RQ worker reach NEXUS DESKTOP in real-time
- [ ] Completed job shows result reference (output file path)
- [ ] LEONIDAS CLI still works independently during and after NEXUS integration
- [ ] If NEXUS SERVER goes down mid-job, LEONIDAS continues processing; job status syncs on SERVER restart

---

## Phase 8 — Hardening and Distribution

**Goal:** NEXUS is ready for daily production use with proper installer, signing, and updates.

**Scope:**
- Code signing (Authenticode EV certificate)
- Auto-update via `electron-updater`
- Installer: uninstall/upgrade path
- Error reporting (local crash dumps — no external service without owner approval)
- Performance tuning (NEXUS SERVER cold start under 3 seconds)
- Security audit: `npm audit`, dependency pin, CSP review
- Documentation: user guide

**Acceptance Criteria:**
- [ ] `NEXUS-Setup.exe` runs without SmartScreen warning (EV certificate signed)
- [ ] In-app update check shows available version
- [ ] Applying update does not lose job history or engine configuration
- [ ] `npm audit` shows zero high/critical vulnerabilities
- [ ] NEXUS SERVER starts in under 3 seconds on a 4-core machine with 8GB RAM
- [ ] All Phase 1–7 acceptance criteria still pass after Phase 8 changes

---

## Dependency Map

```
Phase 1 (Bootstrap)
  └── Phase 2 (Auth)
        └── Phase 3 (Engine Registry)
              ├── Phase 4 (Job Management)
              │     ├── Phase 5 (NODE Workers) ← parallel with Phase 4
              │     └── Phase 7 (LEONIDAS Full) ← requires LEONIDAS pipeline phases
              └── Phase 6 (CLI) ← parallel with Phase 4
Phase 8 (Hardening) ← depends on all prior phases
```

---

## What Is Not In This Roadmap

| Capability | Reason |
|------------|--------|
| Multi-user workspace | Phase 1 is single-owner; multi-user is a future major feature |
| Remote access (non-local NEXUS SERVER) | Requires network security design; Phase 8+ |
| ZOULA engine integration | ZOULA is not yet designed; placeholder in registry only |
| ALPHA engine integration | ALPHA is not yet designed; placeholder in registry only |
| Social media auto-publishing | Requires platform App Review; tracked in LEONIDAS roadmap |
| GPU workers in NEXUS NODE | Phase 5 covers CPU only; GPU is a Phase 5+ extension |
| Mobile app | Out of scope for NEXUS platform; not planned |
