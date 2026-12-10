# NEXUS API Contract

**Version:** 1.0  
**Date:** 2026-12-05  
**Status:** Phase A — Architecture (not yet implemented)

---

## 1. Overview

This document defines:
- The API between NEXUS DESKTOP and NEXUS SERVER (Internal API)
- The API between NEXUS SERVER and Engine Adapters (Engine API)

Both APIs are versioned at `v1`. Breaking changes require a version increment.

---

## 2. Internal API (NEXUS DESKTOP → NEXUS SERVER)

### 2.1 Base URL and Transport

```
Base URL:    http://localhost:7700/api/v1
WebSocket:   ws://localhost:7700/api/v1/events
```

The server listens only on localhost. No external access.

### 2.2 Authentication

All endpoints except `/health` and `/version` require authentication.

```
Cookie: nexus-session=<session-token>
```

The session token is set by `POST /auth/verify` and cleared by `POST /auth/logout`.

### 2.3 Standard Response Shape

**Success:**
```json
{
  "data": { ... },
  "meta": { "requestId": "...", "timestamp": "..." }
}
```

**Error:**
```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Engine with id 'unknown' not found",
    "details": {}
  },
  "meta": { "requestId": "...", "timestamp": "..." }
}
```

### 2.4 Authentication Routes

#### POST /auth/verify
Verify Firebase ID token and establish a session.

**Request:**
```json
{ "idToken": "<firebase-id-token>" }
```

**Response 200:**
```json
{
  "data": {
    "user": {
      "uid": "abc123",
      "email": "owner@example.com",
      "displayName": "Owner",
      "role": "admin",
      "workspaceId": "default"
    }
  }
}
```
Sets `nexus-session` cookie.

**Response 401:** Invalid or expired Firebase ID token.

---

#### POST /auth/logout
Clear session.

**Response 200:** `{ "data": { "success": true } }`

---

#### GET /auth/me
Get current user.

**Response 200:**
```json
{
  "data": {
    "uid": "abc123",
    "email": "owner@example.com",
    "role": "admin",
    "workspaceId": "default"
  }
}
```

---

### 2.5 Engine Routes

#### GET /engines
List all registered engines.

**Query params:**
- `status=online|offline|planned` (optional filter)

**Response 200:**
```json
{
  "data": {
    "engines": [
      {
        "id": "leonidas",
        "name": "LEONIDAS",
        "description": "Media production pipeline",
        "version": "0.1.0",
        "integrationStatus": "active",
        "operationalStatus": "online",
        "lastHealthCheck": "2026-12-05T10:00:00Z",
        "healthLatencyMs": 23,
        "capabilities": [...]
      }
    ]
  }
}
```

---

#### GET /engines/:id
Get single engine with full detail.

**Response 200:** Single engine object (same schema as above).  
**Response 404:** Engine not found.

---

#### POST /engines/:id/health
Trigger an immediate health check.

**Request:** No body.

**Response 200:**
```json
{
  "data": {
    "engineId": "leonidas",
    "status": "online",
    "latencyMs": 18,
    "version": "0.1.0",
    "checkedAt": "2026-12-05T10:01:00Z"
  }
}
```

**Response 503:** Engine unreachable (error details in response).

---

#### GET /engines/:id/capabilities
Get live capabilities from engine.

**Response 200:**
```json
{
  "data": {
    "engineId": "leonidas",
    "capabilities": [...],
    "channels": [...]
  }
}
```

---

### 2.6 Job Routes

#### POST /jobs
Submit a job.

**Request:**
```json
{
  "engineId": "leonidas",
  "jobType": "render_video",
  "payload": {
    "channelId": "hebrew_tiktok",
    "sourceFile": "/media/audio.mp3"
  }
}
```

**Response 202:**
```json
{
  "data": {
    "jobId": "job_abc123",
    "engineId": "leonidas",
    "status": "pending",
    "submittedAt": "2026-12-05T10:00:00Z"
  }
}
```

**Response 400:** Invalid payload.  
**Response 404:** Engine not found.  
**Response 503:** Engine offline.

---

#### GET /jobs
List jobs.

**Query params:**
- `engineId=leonidas` (optional)
- `status=pending|running|completed|failed|cancelled`
- `page=1`, `limit=50` (default)

**Response 200:**
```json
{
  "data": {
    "jobs": [...],
    "total": 42,
    "page": 1,
    "limit": 50
  }
}
```

---

#### GET /jobs/:id
Get job detail + live status.

**Response 200:**
```json
{
  "data": {
    "id": "job_abc123",
    "engineId": "leonidas",
    "jobType": "render_video",
    "status": "running",
    "progress": 65,
    "progressMessage": "Rendering frame 650/1000",
    "resultRef": null,
    "errorCode": null,
    "errorMessage": null,
    "requestedBy": "uid_abc",
    "submittedAt": "2026-12-05T10:00:00Z",
    "startedAt": "2026-12-05T10:00:05Z",
    "completedAt": null
  }
}
```

---

#### DELETE /jobs/:id
Cancel a job.

**Response 200:** `{ "data": { "success": true } }`  
**Response 404:** Job not found.  
**Response 409:** Job already completed or cancelled.

---

### 2.7 Node Routes

#### GET /node/status
NODE health summary.

**Response 200:**
```json
{
  "data": {
    "status": "healthy",
    "workersActive": 1,
    "workersMax": 4,
    "jobsQueued": 2,
    "uptime_sec": 86400
  }
}
```

---

#### GET /node/resources
Current hardware resource usage.

**Response 200:**
```json
{
  "data": {
    "cpu": { "usagePercent": 45, "cores": 8, "model": "Intel Core i7-12700" },
    "memory": { "totalMb": 16384, "usedMb": 8192, "freeMb": 8192 },
    "gpu": { "available": false },
    "disk": { "totalGb": 512, "usedGb": 128, "freeGb": 384 }
  }
}
```

---

### 2.8 Server Routes

#### GET /health
Server health (no auth required).

**Response 200:**
```json
{ "status": "ok", "version": "0.1.0", "uptime_sec": 86400 }
```

---

#### GET /version
Server version.

**Response 200:**
```json
{ "version": "0.1.0", "minDesktopVersion": "0.1.0" }
```

---

### 2.9 WebSocket Events

After connecting to `ws://localhost:7700/api/v1/events` (session cookie required):

**Subscribe:**
```json
{ "type": "subscribe", "topics": ["jobs", "engines", "node"] }
```

**Received events:**
```json
{ "type": "job.progress",    "payload": { "jobId": "...", "progress": 65, "message": "..." } }
{ "type": "job.completed",   "payload": { "jobId": "...", "resultRef": "..." } }
{ "type": "job.failed",      "payload": { "jobId": "...", "errorCode": "...", "errorMessage": "..." } }
{ "type": "engine.online",   "payload": { "engineId": "...", "version": "..." } }
{ "type": "engine.offline",  "payload": { "engineId": "...", "error": "..." } }
{ "type": "node.resources",  "payload": { ... HardwareStatus ... } }
{ "type": "notification",    "payload": { "title": "...", "body": "...", "level": "info|warn|error" } }
```

---

## 3. Engine API Contract

For the full Engine API contract (GET /health, GET /capabilities, POST /jobs, etc.),
see `NEXUS_ENGINE_INTEGRATION.md`.

---

## 4. Error Codes

| Code | HTTP | Description |
|------|------|-------------|
| `UNAUTHORIZED` | 401 | Missing or invalid session |
| `FORBIDDEN` | 403 | Insufficient role |
| `RESOURCE_NOT_FOUND` | 404 | Entity not found |
| `VALIDATION_ERROR` | 400 | Request body invalid |
| `ENGINE_OFFLINE` | 503 | Engine unreachable |
| `ENGINE_UNSUPPORTED_JOB` | 400 | Engine doesn't support job type |
| `JOB_NOT_CANCELLABLE` | 409 | Job already completed/cancelled |
| `INTERNAL_ERROR` | 500 | Unexpected server error |
| `VERSION_MISMATCH` | 400 | NEXUS DESKTOP too old for this server |

---

## 5. Versioning Policy

- Current version: `v1`
- Base path: `/api/v1/`
- Additive changes (new optional fields, new endpoints) are non-breaking — no version increment
- Removing fields, changing types, or changing required fields requires a new version (`v2`)
- Both versions are supported for at least one release cycle
- `GET /version` returns `minDesktopVersion` — if DESKTOP is below this, it shows an upgrade prompt
