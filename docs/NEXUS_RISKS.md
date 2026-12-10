# NEXUS Risk Register

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## Risk Rating Scale

| Impact × Likelihood | Rating |
|---------------------|--------|
| High × High | 🔴 Critical |
| High × Medium | 🟠 High |
| Medium × High | 🟠 High |
| High × Low | 🟡 Medium |
| Medium × Medium | 🟡 Medium |
| Low × Any | 🟢 Low |

---

## Technical Risks

### T-1: Electron Binary Size and Performance
**Rating:** 🟡 Medium  
**Description:** Electron ships Chromium (~120MB). NEXUS DESKTOP may feel heavy on older machines. High memory usage (200–400MB) may be noticeable.  
**Mitigation:**
- Phase 1: Measure startup time and memory on target hardware
- Phase 8: Optimize renderer bundle size with Vite tree-shaking
- Phase 8+: Evaluate Tauri if Electron footprint becomes a blocker
**Trigger to escalate:** Startup time > 5 seconds or memory > 500MB on 8GB RAM machine.

---

### T-2: Windows Service Reliability
**Rating:** 🟡 Medium  
**Description:** `node-windows` Service wrappers can be less robust than native .NET services. Recovery on crash, clean stop/restart, and permission issues are known rough edges.  
**Mitigation:**
- Use `node-windows` v1.x (mature)
- Configure service recovery: restart on failure × 3
- Implement NEXUS DESKTOP watchdog that detects server unreachability and shows user a restart prompt
- Phase 5: Evaluate migrating to a native .NET Worker Service host if stability issues arise
**Trigger to escalate:** More than 1 unrecoverable crash per week in testing.

---

### T-3: SQLite Concurrency Limits
**Rating:** 🟡 Medium  
**Description:** SQLite has limited concurrent write performance. Under heavy job loads (many jobs simultaneously), write queuing may cause latency.  
**Mitigation:**
- Phase 1: Use WAL mode (`PRAGMA journal_mode=WAL`) for concurrent readers
- Phase 1: Keep write transactions short
- Phase 5+: If job throughput exceeds SQLite capacity, migrate BullMQ to Redis (self-hosted) with Prisma staying on SQLite
**Trigger to escalate:** Write latency > 100ms observed in Phase 5 load testing.

---

### T-4: Firebase Admin SDK Initialization on Windows Service
**Rating:** 🟡 Medium  
**Description:** Firebase Admin SDK requires a service account key. Loading it from Windows Credential Manager in a service context (not user context) may require extra DPAPI configuration.  
**Mitigation:**
- Use `NEXUS_FIREBASE_SA_PATH` environment variable pointing to an encrypted file in `C:\ProgramData\NEXUS\secrets\`
- Fallback to Application Default Credentials (ADC) if service account is not configured
- Test specifically in a Windows Service context (non-interactive session) in Phase 2
**Trigger to escalate:** Firebase SDK fails to initialize in service context.

---

### T-5: LEONIDAS Adapter Tight Coupling via Port 8700
**Rating:** 🟢 Low  
**Description:** NEXUS currently assumes LEONIDAS adapter runs on `localhost:8700`. If LEONIDAS moves to another machine or port, the configuration update path must be clear.  
**Mitigation:**
- Engine `apiBaseUrl` is fully configurable per-engine in NEXUS settings
- No hardcoded ports in NEXUS SERVER (only defaults)
- Document configuration change procedure in user guide

---

### T-6: BullMQ Without Redis (SQLite Backend)
**Rating:** 🟡 Medium  
**Description:** BullMQ is designed for Redis. SQLite-backed queue alternatives (e.g., `bullmq-sqlite`) are less mature. Job persistence and recovery across NEXUS NODE restarts is critical.  
**Mitigation:**
- Phase 1: Evaluate `@taskforcesh/bullmq-pro` SQLite support or use a simple custom queue backed by Prisma
- Fallback: Run Redis locally (Windows port available, low overhead)
- Decision to be made in Phase 1 implementation
**Trigger to escalate:** If a proven SQLite-backed queue solution is not found in Phase 1.

---

## Operational Risks

### O-1: Code Signing Certificate Procurement
**Rating:** 🟠 High  
**Description:** EV code-signing certificates require legal identity verification (1–2 weeks). Without one, SmartScreen blocks the installer. This blocks Phase 8.  
**Mitigation:**
- Begin certificate procurement process BEFORE Phase 8 starts
- For internal testing (Phases 1–7): use a test certificate (self-signed, install manually)
- Target: Certificate ready before Phase 8 acceptance testing
**Trigger to escalate:** Certificate not in hand 2 weeks before Phase 8 start.

---

### O-2: NEXUS SERVER Localhost Assumption
**Rating:** 🟡 Medium  
**Description:** Phase 1 assumes NEXUS DESKTOP and NEXUS SERVER run on the same machine. If the owner later wants remote access, the architecture must extend cleanly.  
**Mitigation:**
- Architecture already designed for remote NEXUS SERVER (see `NEXUS_PLATFORM_ARCHITECTURE.md` section 7)
- Authentication is session-based (not tied to localhost)
- Future: Cloudflare Tunnel or Tailscale for secure remote access without port forwarding
**Trigger to escalate:** Owner requests remote access before Phase 4 is complete.

---

### O-3: Windows Auto-Update Conflicts with Running Jobs
**Rating:** 🟡 Medium  
**Description:** Windows Update may restart the PC mid-job, interrupting NEXUS NODE workers.  
**Mitigation:**
- NEXUS NODE marks in-progress jobs as `interrupted` on abnormal shutdown (SIGTERM handler)
- On restart, NEXUS SERVER checks for `interrupted` jobs and re-queues them (idempotent job design)
- Phase 4: Implement job resumption for interruptible job types
- Document: Windows Update active hours configuration recommended for production use

---

### O-4: Single Point of Failure (One Machine)
**Rating:** 🟡 Medium  
**Description:** Phase 1 runs everything on one machine. If that machine is unavailable, all NEXUS operations stop.  
**Mitigation:**
- Architecture designed from the start to separate components (server on a dedicated machine is a config change)
- Offline-capable design: NEXUS SERVER local DB means no data loss if Firebase is temporarily unreachable
- Future: Multi-machine topology documented in `NEXUS_PLATFORM_ARCHITECTURE.md` section 7

---

## Integration Risks

### I-1: LEONIDAS Pipeline Not Ready for Phase 7
**Rating:** 🟠 High  
**Description:** Phase 7 (Full LEONIDAS Integration) requires LEONIDAS's render pipeline to be implemented and tested. LEONIDAS has its own roadmap. If LEONIDAS phases slip, Phase 7 is blocked.  
**Mitigation:**
- NEXUS adapter stub (Phase 3) is built now and can be tested immediately
- Phases 4–6 do not depend on LEONIDAS pipeline being ready
- Phase 7 is explicitly gated on LEONIDAS readiness
- Monitor LEONIDAS roadmap; adjust Phase 7 start date accordingly
**Trigger to escalate:** LEONIDAS phases are more than 60 days behind NEXUS Phase 6.

---

### I-2: Firebase Project Configuration Changes
**Rating:** 🟡 Medium  
**Description:** Incorrect Firestore rules, missing indexes, or project configuration changes could break NEXUS SERVER operations.  
**Mitigation:**
- `firestore.rules` and `firestore.indexes.json` are version-controlled in NEXUS repo
- Changes require explicit deployment step (not automatic) — owner approves
- NEXUS SERVER handles Firestore errors gracefully (local SQLite is primary; Firestore is secondary)
**Trigger to escalate:** Any required Firestore rule change.

---

## Schedule Risks

### S-1: Phase A Approval Delay
**Rating:** 🟡 Medium  
**Description:** If the owner requests significant changes to the Phase A architecture documents, Phase 1 implementation is delayed.  
**Mitigation:**
- Phase A documents are detailed and cover all major decisions
- Open questions in `NEXUS_PRODUCT_DEFINITION.md` are pre-identified
- If only minor adjustments are needed, Phase 1 can start while final documents are updated

---

### S-2: Electron/Windows Service Complexity Underestimated
**Rating:** 🟡 Medium  
**Description:** Electron system tray + Windows Service integration has many edge cases (DPI scaling, multi-monitor, service context, installer edge cases). Phase 1 may take longer than anticipated.  
**Mitigation:**
- Phase 1 scope is intentionally minimal (no features, only infrastructure)
- Build a working system tray prototype first (1–2 days) before the full implementation
- Use electron-forge for quick prototyping if electron-builder causes issues

---

## Risk Summary

| ID | Risk | Rating | Phase |
|----|------|--------|-------|
| T-1 | Electron binary size/performance | 🟡 Medium | 1, 8 |
| T-2 | Windows Service reliability | 🟡 Medium | 1 |
| T-3 | SQLite concurrency | 🟡 Medium | 5 |
| T-4 | Firebase Admin in service context | 🟡 Medium | 2 |
| T-5 | LEONIDAS port coupling | 🟢 Low | 3 |
| T-6 | BullMQ without Redis | 🟡 Medium | 1 |
| O-1 | Code signing procurement | 🟠 High | 8 |
| O-2 | Localhost assumption | 🟡 Medium | 4+ |
| O-3 | Windows Update interrupting jobs | 🟡 Medium | 4 |
| O-4 | Single machine SPOF | 🟡 Medium | ongoing |
| I-1 | LEONIDAS pipeline readiness | 🟠 High | 7 |
| I-2 | Firebase configuration changes | 🟡 Medium | 2 |
| S-1 | Phase A approval delay | 🟡 Medium | now |
| S-2 | Phase 1 complexity underestimated | 🟡 Medium | 1 |
