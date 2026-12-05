# NEXUS — Product Definition

**Version:** Phase A — Architecture  
**Date:** 2026-12-05  
**Status:** Authoritative — supersedes all earlier planning documents

---

## 1. What NEXUS Is

NEXUS is a complete personal operations platform for a Windows computer.

It is not a monitoring dashboard, a terminal wrapper, or a collection of web links.

NEXUS gives its owner a single, coherent interface to manage, run, monitor and control an ecosystem of independent production engines — most importantly, the first engine: LEONIDAS.

The owner interacts with NEXUS through a dedicated Windows desktop application.
That application communicates with a local server that runs continuously on the same computer.
The server orchestrates compute workers that execute the actual work.
Independent engines (LEONIDAS, ZOULA, ALPHA) remain separate software projects, connecting to NEXUS through versioned adapters.

---

## 2. The Four Components

### 2.1 NEXUS DESKTOP

The user-facing application.

Downloaded and installed as `NEXUS-Setup.exe`.  
Runs as a Windows desktop application.  
**Lives in the Windows system tray** (notification area, near the clock).

The user clicks the tray icon to open the NEXUS workspace window.  
The workspace provides the complete interface: dashboard, engine management, job queue, terminal, settings.

NEXUS DESKTOP communicates with NEXUS SERVER over a local authenticated API.  
It does not contain privileged secrets.  
It does not operate without a connected NEXUS SERVER.

### 2.2 NEXUS SERVER

The central backend and operational authority.

Runs continuously as a Windows Service on the owner's always-on PC.  
Remains running when NEXUS DESKTOP is closed.

Responsible for:
- Authenticated API for NEXUS DESKTOP
- Application and engine registry
- User and workspace authorization
- Job scheduling and lifecycle management
- Worker coordination (via NEXUS NODE)
- Event and audit logging
- Integration adapters for independent engines
- Secure communication with external services (Firebase, engine adapters)

Designed so that future migration to dedicated server hardware requires no rewrite — only configuration changes and service relocation.

### 2.3 NEXUS NODE

The internal compute and worker subsystem.

Runs as a Windows background service, managed by NEXUS SERVER.  
Executes authorized workloads on behalf of NEXUS SERVER.

Contains:
- CPU worker pool
- GPU worker pool
- FFmpeg / video-processing worker pool
- Approved local AI workers
- Hardware and resource monitor
- Job executor with recovery
- Worker registry with capability declarations

NEXUS NODE does not expose a user interface.  
It does not execute arbitrary commands.  
It runs jobs from an explicit, pre-defined capability registry.

### 2.4 NEXUS CLOUD SERVICES

Supporting cloud services that augment the platform.

Currently:
- **Firebase Auth** — user identity and authentication tokens
- **Cloud Firestore** — workspace data, user profiles, audit logs (cloud-synced)
- **GitHub** — source control and release management

These services support NEXUS; they do not replace NEXUS SERVER.  
The platform must remain usable if cloud services are temporarily unavailable, for core local operations.

---

## 3. The User Journey

### 3.1 First Launch

1. User downloads and runs `NEXUS-Setup.exe`.
2. Installer sets up NEXUS DESKTOP, NEXUS SERVER (Windows Service), NEXUS NODE (background service), and NEXUS CLI.
3. NEXUS DESKTOP opens to the welcome screen.
4. User registers an account (email + password, stored via Firebase Auth).
5. Email verification email sent.
6. User verifies email, sets up workspace.
7. First-time setup: pairing with local NEXUS SERVER.
8. NEXUS DESKTOP is pinned to the system tray.

### 3.2 Daily Use

1. PC starts up — NEXUS SERVER and NEXUS NODE start automatically as Windows Services.
2. NEXUS DESKTOP is in the system tray, showing a status indicator.
3. User clicks the tray icon to open the workspace.
4. User submits a production job to LEONIDAS (or another engine).
5. NEXUS SERVER dispatches the job to NEXUS NODE / engine adapter.
6. Live job progress shown in NEXUS DESKTOP.
7. Notification appears in the tray when the job completes.
8. User views the result reference and proceeds with the output.

### 3.3 System Tray Behavior

The system tray icon is the persistent presence of NEXUS on the desktop.

| Tray State | Icon Indicator | Meaning |
|------------|---------------|---------|
| All systems operational | Solid cyan | Server running, all engines healthy |
| Server running, some engines offline | Cyan with dot | Partial engine availability |
| Server running, jobs active | Animated pulse | Active job execution |
| Server reachable, action required | Yellow | Manual attention needed |
| Server unreachable | Red | Connection lost |
| Starting | Spinner | Service initializing |

Right-click context menu:
```
NEXUS v0.1.0
─────────────
Open NEXUS Workspace
─────────────
Server Status:  ● Running
LEONIDAS:       ● Online
ZOULA:          ○ Planned
─────────────
Active Jobs: 1
─────────────
Settings
─────────────
Restart Server
Exit NEXUS Desktop
```

Clicking "Open NEXUS Workspace" opens the main window (or brings it to focus if already open).

---

## 4. What NEXUS Is Not

| Not | Reason |
|-----|--------|
| A monitoring dashboard only | NEXUS manages and operates; it doesn't just observe |
| A web application | The core experience is a native Windows desktop app |
| A replacement for LEONIDAS | LEONIDAS is an independent engine; NEXUS is its control plane |
| A terminal emulator | NEXUS has a terminal panel, but it is scoped and sandboxed |
| A remote desktop / RDP replacement | NEXUS provides structured access to the platform, not raw PC control |
| A multi-tenant SaaS | NEXUS is a personal platform, though the architecture supports future team use |

---

## 5. Existing Resources (Verified Facts)

| Resource | Value | Source |
|----------|-------|--------|
| Firebase project ID | `nexus-2f4bc` | Owner screenshot |
| Firebase project number | `405385224321` | Owner screenshot |
| Firebase web app name | `nexus-web` | Owner screenshot |
| Firebase Hosting site | `nexus-2f4bc` | Owner screenshot |
| Owner OS | Windows | Stated in architecture |
| NEXUS repo | `hen27e-alt/nexus` | GitHub |
| LEONIDAS repo | `hen27e-alt/leonidas` | GitHub |

**Open questions:**
1. What Windows version is the owner's machine? (affects service APIs and installer choices)
2. Does the owner have a GPU? (affects NEXUS NODE worker design)
3. Is Redis available or should NEXUS use a self-contained queue?
4. Is the Firebase Hosting site expected to host a web version of NEXUS in addition to the desktop app?
5. Should NEXUS DESKTOP be signed with a code-signing certificate? (required to avoid SmartScreen warnings)
