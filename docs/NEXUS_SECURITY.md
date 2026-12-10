# NEXUS Security Architecture

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## 1. Threat Model

### 1.1 Assets to Protect

| Asset | Classification | Risk if Exposed |
|-------|---------------|-----------------|
| Firebase service account key | Critical | Full admin access to Firebase project |
| Engine adapter secrets | Critical | Unauthorized job submission to engines |
| User credentials | High | Account takeover |
| Session tokens | High | Impersonation of user |
| Audit log | Medium | Privacy, compliance |
| Job payloads and results | Medium | Business data exposure |
| Engine URLs and configurations | Medium | Knowledge of internal infrastructure |

### 1.2 Threat Actors

| Actor | Description | Primary Mitigation |
|-------|-------------|-------------------|
| Local malware on owner's PC | Runs with user privileges, can read filesystem | Secrets in Windows Credential Manager (DPAPI-protected); no plaintext secrets on disk |
| Remote attacker | No inbound ports exposed by default | Localhost-only server; no network exposure |
| Malicious engine code | Engine adapter could attempt to reach NEXUS internals | Engines never call NEXUS; adapters only answer inbound calls from SERVER |
| Compromised NEXUS DESKTOP renderer | Chromium renderer with XSS or malicious page | nodeIntegration: false; contextBridge whitelist; no secrets in renderer |
| Insider / unauthorized user | Someone with access to the PC | Role-based access control; audit logging |

### 1.3 Out of Scope (Phase 1)

- Network-level attacks (firewall, DDoS) — NEXUS SERVER is localhost-only
- Physical hardware access — OS-level protection, not NEXUS's scope
- Side-channel attacks — Not applicable for a personal operations platform

---

## 2. Trust Boundaries

```
╔══════════════════════════════════════════════════════╗
║  TRUST ZONE 1: NEXUS SERVER PROCESS                  ║
║  - Owns all secrets (Firebase SA, engine tokens)     ║
║  - Communicates with Firebase Admin SDK             ║
║  - Communicates with engine adapters                ║
║  - Writes local SQLite + syncs to Firestore         ║
║  - Only trusts: Firebase ID tokens, local session   ║
╚══════════════════════════════════════════════════════╝
         ↕ BullMQ over SQLite (same host)
╔══════════════════════════════════════════════════════╗
║  TRUST ZONE 2: NEXUS NODE PROCESS                    ║
║  - No secrets                                        ║
║  - No external network access                        ║
║  - Only reads from internal job queue               ║
║  - Only executes pre-registered capability workers  ║
╚══════════════════════════════════════════════════════╝
         ↕ contextBridge (explicit allowlist only)
╔══════════════════════════════════════════════════════╗
║  TRUST ZONE 3: NEXUS DESKTOP RENDERER                ║
║  - No secrets                                        ║
║  - No direct DB access                               ║
║  - Firebase Auth ID token only (not SA key)         ║
║  - All privileged calls go through contextBridge    ║
╚══════════════════════════════════════════════════════╝
         ↕ HTTPS + Bearer token (engine-specific)
╔══════════════════════════════════════════════════════╗
║  TRUST ZONE 4: INDEPENDENT ENGINES                   ║
║  - Each isolated from others                         ║
║  - Only NEXUS SERVER holds their tokens             ║
║  - Engines cannot call each other through NEXUS     ║
║  - Engines cannot read NEXUS's DB                   ║
╚══════════════════════════════════════════════════════╝
```

---

## 3. Secret Management

### 3.1 Storage Rules

**NEVER:**
- Store secrets in source code
- Store secrets in `config.json` or any committed file
- Log secrets (even partially)
- Send secrets to NEXUS DESKTOP
- Send secrets over WebSocket
- Store secrets in Electron `localStorage` or `sessionStorage`

**ALWAYS:**
- Store secrets in Windows Credential Manager via `keytar`
- Derive encryption keys using Windows DPAPI for file-based fallback
- Rotate engine secrets on request (via NEXUS DESKTOP settings, requires admin role)

### 3.2 Secret Inventory

| Secret Name | Stored In | Used By |
|-------------|-----------|---------|
| `nexus_firebase_sa_json` | Keytar / DPAPI file | NEXUS SERVER (Firebase Admin SDK) |
| `nexus_engine_secret_<engine_id>` | Keytar per engine | NEXUS SERVER (engine adapter auth) |
| `nexus_session_signing_key` | Keytar | NEXUS SERVER (session cookie signing) |

### 3.3 Session Security

- Session cookie: `httpOnly`, `Secure`, `SameSite=Strict`
- Session signed with HMAC-SHA256 (signing key from Keytar)
- Session TTL: 8 hours (configurable by admin)
- Session invalidated on logout (deleted from local DB)
- Maximum 5 concurrent sessions per user (configurable)

---

## 4. Electron Security

### 4.1 Mandatory Electron Security Settings

```typescript
// All BrowserWindow instances
const win = new BrowserWindow({
  webPreferences: {
    nodeIntegration: false,          // No Node.js in renderer
    contextIsolation: true,          // contextBridge required
    sandbox: true,                   // Chromium sandbox enabled
    webSecurity: true,               // No CORS bypass
    allowRunningInsecureContent: false,
    experimentalFeatures: false,
    preload: path.join(__dirname, 'preload.js'),
  }
});
```

### 4.2 Content Security Policy

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: https:;
  connect-src 'self' http://localhost:7700 ws://localhost:7700 https://*.firebaseapp.com https://*.googleapis.com;
  font-src 'self' data:;
  object-src 'none';
  frame-src 'none';
```

### 4.3 contextBridge Allowlist

Only these functions are exposed to the renderer:
- `nexusAPI.api.get/post/delete` — proxy to NEXUS SERVER
- `nexusAPI.events.on/off` — WebSocket event subscription
- `nexusAPI.auth.getIdToken/logout` — Firebase ID token management
- `nexusAPI.native.notify/openExternal/getVersion/checkForUpdates`
- `nexusAPI.server.getStatus/restart`

No arbitrary Node.js, no `eval`, no shell execution.

---

## 5. Network Security

### 5.1 NEXUS SERVER Network Exposure

- Listens ONLY on `127.0.0.1:7700` (not `0.0.0.0`)
- No inbound internet exposure
- CORS allowed origins: `['app://nexus-desktop']` (Electron app:// protocol)
- No WebSocket from external origins

### 5.2 Outbound HTTPS

NEXUS SERVER makes outbound HTTPS connections to:
- `https://firebaseapp.com` — Firebase Auth token verification
- `https://googleapis.com` — Firestore operations
- Engine adapter URLs (configurable, defaults to localhost for LEONIDAS)

TLS verification is ALWAYS enabled. No `rejectUnauthorized: false`.

### 5.3 Future Remote Access (Post-Phase 4)

If the owner wants to access NEXUS from another device:
- Recommended: Cloudflare Tunnel or Tailscale (no open ports)
- Not recommended: Port forwarding (exposes server to internet)
- Authentication remains required even on private tunnels

---

## 6. Code Signing

### 6.1 Why Code Signing is Required

Without a code-signing certificate, Windows SmartScreen will show:
"Windows protected your PC — The publisher is unknown."

This requires the user to click "More info → Run anyway" on every install.

### 6.2 Certificate Requirements

| Certificate Type | Cost | SmartScreen Behavior |
|-----------------|------|---------------------|
| Standard OV (Organization Validation) | ~$300/year | Reputation builds over time (~few months) |
| Extended Validation (EV) | ~$500/year | Immediate SmartScreen trust (recommended) |
| Self-signed | Free | Always blocked/warned (not acceptable for distribution) |

**Recommendation:** EV certificate for production releases.

### 6.3 Signing Integration

```yaml
# electron-builder.yml
win:
  certificateSubjectName: "NEXUS Platform"
  signingHashAlgorithms: ["sha256"]
  sign: "scripts/sign.js"  # integrates with Windows signtool.exe
```

---

## 7. Update Security

### 7.1 Auto-Update Verification

NEXUS DESKTOP uses `electron-updater` with:
- Signed release artifacts (same code-signing certificate)
- SHA-256 checksum verification before applying update
- HTTPS-only update server
- Staged rollout support

### 7.2 Update Channel

```
Stable:  https://releases.nexusplatform.dev/stable/
Preview: https://releases.nexusplatform.dev/preview/
```

The installer sets the channel. Users can switch in NEXUS Settings.

---

## 8. Audit Trail Requirements

Security-relevant events that MUST appear in the audit log:

- `auth.login.success` — user, IP, device fingerprint
- `auth.login.failed` — email attempted, IP, reason
- `auth.logout` — user
- `auth.session.expired` — user
- `user.role.changed` — target user, old role, new role, changed by
- `engine.secret.rotated` — engineId, changed by
- `server.restarted` — by whom
- `job.submitted` — user, engine, job type
- `job.cancelled` — user, job ID
- `config.changed` — changed field (not new value for secret fields)

---

## 9. Dependency Security

- Run `npm audit` before each release
- Pin dependencies to exact versions (`package-lock.json` committed)
- No wildcard `*` or `latest` in production dependencies
- Review transitive dependencies for known CVEs quarterly
- Use `npm audit fix` for automatic non-breaking fixes; review breaking fixes manually
