# NEXUS Authentication and Workspaces

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## 1. Authentication Architecture

### 1.1 Identity Provider

NEXUS uses **Firebase Authentication** as its identity provider.

- Email + password authentication (Phase 1)
- Google OAuth (Phase 3, optional)
- Magic link / passwordless (future)

Firebase Auth issues **ID tokens** (JWT, 1-hour TTL) that NEXUS SERVER verifies server-side using the Firebase Admin SDK. The token is never stored server-side — it is verified on each request and replaced with a session cookie.

### 1.2 Authentication Flow

```
User opens NEXUS DESKTOP
        │
        ▼ (renderer process)
Firebase Auth signIn(email, password)
        │
        ▼
Firebase returns ID token (JWT, 1 hour TTL)
        │
        ▼ (via contextBridge to main process)
Main process holds ID token in Electron safeStorage
        │
        ▼
POST /api/v1/auth/verify
  Authorization: Bearer <firebase-id-token>
        │
        ▼ NEXUS SERVER
Firebase Admin SDK verifyIdToken(token)
        │
        ├── Invalid/expired → 401 Unauthorized
        │
        └── Valid → extract uid, email, claims
                │
                ▼
            Look up NexusUser record (Firestore by uid)
                │
                ├── Not found → create with role=operator
                │
                └── Found → verify user is active
                        │
                        ▼
                    Set session cookie (httpOnly, Secure, SameSite=Strict)
                    Return: { user: NexusUser }
```

### 1.3 Session Management

- Session cookie: `nexus-session` (httpOnly, Secure, SameSite=Strict)
- Session TTL: 8 hours (configurable)
- Session stored in NEXUS SERVER's local SQLite (`UserSession` table)
- Firebase ID token auto-refreshed by main process every 55 minutes
- On session expiry: NEXUS DESKTOP shows re-login dialog
- On logout: session deleted from DB, cookie cleared

### 1.4 WebSocket Authentication

WebSocket connections authenticate using the session cookie.
The session is validated on WebSocket upgrade.
If the session expires mid-connection, the WebSocket is closed and NEXUS DESKTOP reconnects.

---

## 2. User Roles

### 2.1 Role Definitions

| Role | Who | Permissions |
|------|-----|-------------|
| `admin` | Platform owner | Full access: manage users, configure engines, view all jobs, view audit log, restart server |
| `operator` | Trusted user | Submit jobs, view engines, view own jobs, trigger health checks |
| `viewer` | Read-only user | View engine status, view own jobs (read-only) |

**Phase 1:** Single owner = admin. No other users.
**Phase 3:** Multi-user workspace support.

### 2.2 Role Storage

Roles are stored in Cloud Firestore (not in Firebase Auth custom claims, to avoid token re-issuance delays).

```
Firestore: users/{uid} = {
  uid: string,
  email: string,
  displayName: string,
  role: "admin" | "operator" | "viewer",
  workspaceId: string,
  active: boolean,
  createdAt: Timestamp,
  lastLoginAt: Timestamp,
}
```

NEXUS SERVER reads the user's Firestore document on each session creation and caches the role for the session duration. Role changes take effect on the next login.

---

## 3. Authorization

### 3.1 Middleware

Every authenticated API route in NEXUS SERVER:
1. Validates session cookie
2. Loads the `NexusUser` from session
3. Checks role against required permission

```typescript
// Route-level permission guard
app.post('/api/v1/jobs', 
  requireAuth,              // validates session
  requireRole('operator'),  // operator or admin
  submitJobHandler
);

app.get('/api/v1/audit',
  requireAuth,
  requireRole('admin'),
  getAuditLogHandler
);
```

### 3.2 Permission Matrix

| Endpoint | viewer | operator | admin |
|----------|:------:|:--------:|:-----:|
| GET /engines | ✓ | ✓ | ✓ |
| POST /engines/:id/health | — | ✓ | ✓ |
| POST /jobs | — | ✓ | ✓ |
| GET /jobs (own) | ✓ | ✓ | ✓ |
| GET /jobs (all) | — | — | ✓ |
| DELETE /jobs/:id | — | ✓* | ✓ |
| GET /users | — | — | ✓ |
| POST /users | — | — | ✓ |
| PATCH /users/:id/role | — | — | ✓ |
| GET /audit | — | — | ✓ |
| POST /auth/logout | ✓ | ✓ | ✓ |

*operators can cancel only their own jobs

---

## 4. Workspaces

### 4.1 Phase 1: Single Workspace

Phase 1 supports a single workspace owned by a single admin.
All data belongs to `workspaceId: "default"`.

### 4.2 Workspace Data Model

```
Firestore: workspaces/{workspaceId} = {
  id: string,
  name: string,
  ownerId: string,
  plan: "personal" | "team",
  members: { [uid]: "admin" | "operator" | "viewer" },
  settings: WorkspaceSettings,
  createdAt: Timestamp,
}
```

### 4.3 Workspace Settings

```typescript
interface WorkspaceSettings {
  defaultEngineId?: string;
  jobRetentionDays: number;       // default: 30
  auditLogRetentionDays: number;  // default: 90
  notifications: {
    jobComplete: boolean;
    jobFailed: boolean;
    engineOffline: boolean;
  };
  timezone: string;               // IANA timezone
}
```

---

## 5. Secure Secret Storage

Engine adapter tokens and Firebase service account credentials are sensitive secrets.
They must NEVER be:
- Stored in source code
- Stored in `config.json`
- Sent to NEXUS DESKTOP
- Logged

### 5.1 Secret Storage Strategy (Phase 1)

| Secret | Storage | Access |
|--------|---------|--------|
| Firebase service account | `C:\ProgramData\NEXUS\secrets\firebase-sa.json` | NEXUS SERVER only |
| Engine adapter tokens (e.g., `NEXUS_ENGINE_SECRET_LEONIDAS`) | Windows Credential Manager via `keytar` | NEXUS SERVER only |
| Session signing key | Derived at first run, stored in Windows DPAPI-encrypted file | NEXUS SERVER only |

### 5.2 First-Run Secret Setup

The installer creates placeholder secrets.
On first run, NEXUS SERVER prompts the admin (via NEXUS DESKTOP settings) to:
1. Upload the Firebase service account JSON
2. Enter each engine's shared secret

These are stored to Windows Credential Manager via `keytar` and never echoed back.

---

## 6. Audit Logging

All privileged actions are recorded in the audit log.

### 6.1 Audited Actions

- User login (success, failure)
- User login from new device/IP
- Role changes
- Engine registered / updated / deleted
- Job submitted, completed, failed, cancelled
- Health check triggered manually
- Server restarted
- Settings changed

### 6.2 Audit Log Entry

```typescript
interface AuditLogEntry {
  id: string;
  action: string;             // "job.submitted", "user.role_changed"
  userId?: string;
  engineId?: string;
  jobId?: string;
  details: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}
```

### 6.3 Audit Log Storage

- Primary: local SQLite (`AuditLog` table, 90-day rolling retention)
- Mirror: Cloud Firestore (`auditLog/{id}`, for cross-device access by admin)
