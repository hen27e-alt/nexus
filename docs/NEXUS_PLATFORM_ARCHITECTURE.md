# NEXUS Platform Architecture

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## 1. System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                       OWNER'S WINDOWS PC                            │
│                                                                     │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │                     NEXUS DESKTOP (Electron)                   │ │
│  │  System tray ● Dashboard ● Engines ● Jobs ● Terminal ● Logs   │ │
│  └───────────────────────┬────────────────────────────────────────┘ │
│                           │  Local HTTP + WebSocket                  │
│                           │  (localhost:7700, auth required)         │
│  ┌────────────────────────▼───────────────────────────────────────┐ │
│  │               NEXUS SERVER  (Windows Service)                  │ │
│  │  API ● Engine Registry ● Job Scheduler ● Audit Log ● Auth     │ │
│  └───────────────────────┬────────────────────────────────────────┘ │
│                           │  Internal RPC / job queue               │
│  ┌────────────────────────▼───────────────────────────────────────┐ │
│  │               NEXUS NODE  (Windows Background Service)         │ │
│  │  CPU Workers ● GPU Workers ● FFmpeg Workers ● AI Workers       │ │
│  └────────────────────────────────────────────────────────────────┘ │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────── ┐ │
│  │                    INDEPENDENT ENGINES                          │ │
│  │  LEONIDAS (Python) ← adapter → NEXUS SERVER                   │ │
│  │  ZOULA (future)    ← adapter → NEXUS SERVER                   │ │
│  │  ALPHA (future)    ← adapter → NEXUS SERVER                   │ │
│  └────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │  HTTPS (outbound only)
         ┌─────────────────────────▼──────────────────────────────┐
         │                NEXUS CLOUD SERVICES                     │
         │  Firebase Auth ● Cloud Firestore ● GitHub               │
         └────────────────────────────────────────────────────────┘
```

---

## 2. Component Responsibilities

### NEXUS DESKTOP
- Presents the user interface (Electron, TypeScript/React)
- System tray icon and notification area
- Communicates exclusively with NEXUS SERVER
- Never holds privileged secrets (no service account keys, engine tokens)
- Authenticates via Firebase Auth ID tokens, forwarded to NEXUS SERVER
- Provides real-time job progress via WebSocket subscription

### NEXUS SERVER
- The single authority for all operations
- Verifies Firebase Auth ID tokens for every request
- Maintains engine registry (what engines exist, their capabilities)
- Owns the job lifecycle: submit → schedule → execute → complete
- Calls engine adapters over HTTP (server-side: engine URLs and tokens never reach the browser or desktop)
- Manages NEXUS NODE via internal job queue
- Writes audit log to Firestore
- Syncs workspace data to Firestore

### NEXUS NODE
- Receives jobs from NEXUS SERVER via internal queue
- Executes jobs using registered capability workers
- Reports progress and results back to NEXUS SERVER
- Hardware monitoring (CPU, GPU, memory, disk)
- Does NOT accept external connections — only internal from NEXUS SERVER

### Independent Engines (LEONIDAS etc.)
- Each is a fully independent project, repository, and runtime
- Communicates with NEXUS SERVER via a versioned HTTP adapter API
- NEXUS SERVER calls the engine's adapter; the engine never calls NEXUS SERVER unsolicited
- Engine source code is never imported into NEXUS

---

## 3. Data Flow: Job Submission to Completion

```
User clicks "Submit Job" in NEXUS DESKTOP
  │
  ▼  POST /api/v1/jobs  (Firebase ID token in Authorization header)
NEXUS SERVER API
  │  verifies token with Firebase Admin SDK
  │  looks up engine in registry
  │  creates job record (local DB + Firestore)
  │
  ├─ [if NEXUS NODE job] ──────────────────────────────────────►
  │                        enqueue to NODE job queue (BullMQ)
  │                            │
  │                        NEXUS NODE picks up job
  │                            │  executes worker
  │                            │  reports progress events
  │                        NEXUS NODE reports completion
  │
  └─ [if engine job] ──────────────────────────────────────────►
                           POST /jobs to engine adapter (e.g., LEONIDAS)
                               │  with NEXUS_ENGINE_SECRET_<ID>
                           engine returns engineJobId
                           NEXUS SERVER polls or receives webhooks
                           NEXUS SERVER updates job record

NEXUS SERVER pushes progress update over WebSocket to NEXUS DESKTOP
NEXUS DESKTOP updates live progress display
Job completes → tray notification dispatched
```

---

## 4. Communication Protocols

| Link | Protocol | Auth | Notes |
|------|----------|------|-------|
| NEXUS DESKTOP → NEXUS SERVER | HTTP/REST | Firebase ID token | Versioned API v1 |
| NEXUS DESKTOP → NEXUS SERVER | WebSocket | Firebase ID token | Real-time events |
| NEXUS SERVER → NEXUS NODE | Internal (BullMQ over SQLite or Redis) | No auth — same process boundary | Never exposed externally |
| NEXUS SERVER → Engine adapters | HTTPS | Bearer token (engine secret, server-side) | Per-engine secret |
| NEXUS SERVER → Firebase | HTTPS | Service account / ADC | Admin SDK |
| NEXUS DESKTOP → Firebase Auth | HTTPS | — | Client SDK for sign-in |
| NEXUS SERVER → GitHub | HTTPS | PAT | For release checks |

---

## 5. Data Stores

| Store | Technology | Used By | Contents |
|-------|-----------|---------|---------|
| Local platform DB | SQLite (via Prisma) | NEXUS SERVER | Jobs, engine registry, workers, local audit events |
| Cloud workspace DB | Cloud Firestore | NEXUS SERVER (write), NEXUS DESKTOP (read) | User profiles, workspace config, cloud audit log |
| Job queue | BullMQ + SQLite (or Redis) | NEXUS SERVER, NEXUS NODE | Job payloads, progress, state |
| Engine databases | Each engine's own (e.g., LEONIDAS SQLite) | Each engine only | Strictly isolated — NEXUS never reads directly |

---

## 6. Trust Boundaries

```
TRUST ZONE 1 — NEXUS SERVER process
  Can access: local DB, job queue, engine secrets (env vars), Firebase Admin SDK
  Must NOT be accessible from internet without explicit future design decision

TRUST ZONE 2 — NEXUS NODE process
  Can access: local hardware, local job queue (read), result storage
  Must NOT be accessible from NEXUS DESKTOP directly
  Must NOT execute arbitrary code — only registered capability workers

TRUST ZONE 3 — NEXUS DESKTOP renderer process
  Can access: NEXUS SERVER API (authenticated), Firebase Auth (client SDK)
  Must NOT have: engine secrets, service account credentials, direct DB access
  Must NOT be able to escalate to privileged operations without server-side authorization

TRUST ZONE 4 — Independent Engines
  Isolated from each other and from NEXUS internals
  NEXUS SERVER holds the engine adapter token; engines never hold NEXUS secrets
  Engines cannot access each other's databases through NEXUS

INTERNET BOUNDARY
  No inbound ports on the owner's PC by default
  Outbound HTTPS only (Firebase, GitHub, engine APIs if remote)
  Future: optional secure tunnel (Cloudflare Tunnel, Tailscale) for remote access
```

---

## 7. Deployment Topology — Phase 1

```
Single Windows PC (owner's always-on machine):
  ├── NEXUS SERVER  (Windows Service, starts at boot)
  ├── NEXUS NODE    (Windows Service, starts at boot, managed by NEXUS SERVER)
  ├── NEXUS DESKTOP (Electron, starts on user login, lives in system tray)
  ├── NEXUS CLI     (CLI tool, registered in PATH)
  └── LEONIDAS      (Python + RQ + Redis — independent process, same PC)
```

### Future topology (design must not prevent this)
```
NEXUS SERVER on dedicated server or VPS
NEXUS NODE on separate compute machine
NEXUS DESKTOP as client-only install on any PC
LEONIDAS on its own machine
```

---

## 8. Versioning Strategy

All APIs are versioned at `/api/v1/`.

The NEXUS DESKTOP binary carries a `MIN_SERVER_VERSION` constant.
On connection, NEXUS SERVER returns its version.
If the server is below `MIN_SERVER_VERSION`, NEXUS DESKTOP shows an upgrade prompt.

Engine adapters are independently versioned via the `X-Nexus-API-Version` header
(see `NEXUS_ENGINE_INTEGRATION.md` and `NEXUS_API_CONTRACT.md`).
