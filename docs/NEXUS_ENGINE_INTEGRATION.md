# NEXUS Engine Integration

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## 1. What an Engine Is

An engine is any independent production system that connects to NEXUS via a versioned HTTP adapter.

An engine:
- Has its own repository
- Has its own runtime (Python, Node.js, etc.)
- Has its own database
- Has its own deployment lifecycle
- Remains fully operational whether NEXUS is running or not

NEXUS connects to an engine through an adapter — a small HTTP server that the engine provides.
NEXUS calls the adapter. The adapter calls into the engine's pipeline.
NEXUS never calls into the engine's internal code directly.
NEXUS never reads the engine's database directly.

---

## 2. Engine Adapter Protocol

### 2.1 Required Endpoints

Every engine adapter MUST implement these four endpoints:

```
GET  /health
GET  /capabilities
POST /jobs
GET  /jobs/{id}
```

One optional endpoint:
```
DELETE /jobs/{id}
```

### 2.2 Authentication

Every request from NEXUS SERVER includes:

```
Authorization: Bearer <NEXUS_ENGINE_SECRET_<ENGINE_ID>>
X-Nexus-Request-Id: <uuid>
X-Nexus-API-Version: 1.0
```

The engine adapter MUST reject requests that:
- Have no `Authorization` header → 401
- Have an incorrect token → 403
- Have an unsupported API version → 400

### 2.3 GET /health

Returns the engine's operational status.

**Request:** No body.

**Response 200:**
```json
{
  "status": "ok",
  "version": "1.0.0",
  "workers_active": 2,
  "workers_max": 4,
  "queue_depth": 0,
  "uptime_sec": 3600
}
```

| Field | Required | Description |
|-------|:--------:|-------------|
| `status` | ✓ | `"ok"` \| `"degraded"` \| `"error"` |
| `version` | ✓ | Engine adapter semver |
| `workers_active` | — | Currently executing workers |
| `workers_max` | — | Maximum concurrent workers |
| `queue_depth` | — | Jobs waiting in engine's queue |
| `uptime_sec` | — | Seconds since adapter started |

### 2.4 GET /capabilities

Returns what the engine can do.

**Request:** No body.

**Response 200:**
```json
{
  "engineId": "leonidas",
  "version": "1.0.0",
  "capabilities": [
    {
      "id": "render_video",
      "displayName": "Render Video",
      "supported": true,
      "description": "Render a full TikTok video from audio + subtitles"
    }
  ],
  "channels": [
    {
      "id": "hebrew_tiktok",
      "displayName": "Hebrew TikTok",
      "platform": "tiktok",
      "language": "he",
      "active": true
    }
  ]
}
```

### 2.5 POST /jobs

Submit a job to the engine.

**Request:**
```json
{
  "jobType": "render_video",
  "nexusJobId": "job_abc123",
  "payload": {
    "channelId": "hebrew_tiktok",
    "sourceFile": "/path/to/audio.mp3",
    "metadata": {}
  }
}
```

**Response 202:**
```json
{
  "engineJobId": "leonidas-job-xyz789",
  "status": "queued"
}
```

**Response 400** — invalid job type or payload:
```json
{
  "error": "UNSUPPORTED_JOB_TYPE",
  "message": "Job type 'unknown_type' is not supported by this engine"
}
```

**Response 503** — engine not ready:
```json
{
  "error": "ENGINE_NOT_READY",
  "message": "Engine pipeline initializing, retry in 30 seconds"
}
```

### 2.6 GET /jobs/{engineJobId}

Poll for job status.

**Response 200:**
```json
{
  "engineJobId": "leonidas-job-xyz789",
  "nexusJobId": "job_abc123",
  "status": "running",
  "progress": 42,
  "progressMessage": "Rendering frame 420/1000",
  "resultRef": null,
  "errorCode": null,
  "errorMessage": null,
  "startedAt": "2026-12-05T10:00:00Z",
  "completedAt": null
}
```

**Status values:**
| Status | Meaning |
|--------|---------|
| `queued` | Accepted, waiting for worker |
| `running` | Worker is executing |
| `completed` | Done, `resultRef` is populated |
| `failed` | Error, `errorCode` and `errorMessage` are set |
| `cancelled` | Cancelled by NEXUS |

### 2.7 DELETE /jobs/{engineJobId}

Cancel a running or queued job.

**Response 200:**
```json
{
  "success": true,
  "message": "Job cancellation requested"
}
```

---

## 3. NEXUS SERVER Engine Adapter (TypeScript)

NEXUS SERVER communicates with engines via typed adapter classes.

```typescript
abstract class BaseEngineAdapter {
  protected readonly engineId: string;
  protected readonly baseUrl: string;
  protected readonly secret: string;

  abstract checkHealth(): Promise<HealthCheckResult>;
  abstract getCapabilities(): Promise<CapabilitiesResponse>;
  abstract submitJob(payload: JobSubmission): Promise<EngineJobRef>;
  abstract getJobStatus(engineJobId: string): Promise<EngineJobStatus>;
  abstract cancelJob(engineJobId: string): Promise<void>;

  protected async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const correlationId = crypto.randomUUID();
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        'Authorization': `Bearer ${this.secret}`,
        'Content-Type': 'application/json',
        'X-Nexus-Request-Id': correlationId,
        'X-Nexus-API-Version': '1.0',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      throw new EngineRequestError(this.engineId, response.status, await response.text());
    }

    return response.json() as Promise<T>;
  }
}
```

---

## 4. LEONIDAS Adapter (Phase 1)

The LEONIDAS adapter is in `hen27e-alt/leonidas`, branch `feature/nexus-adapter`.

```
leonidas/
└── adapter/
    ├── server.py         ← FastAPI app, port 8700
    ├── routes/
    │   ├── health.py
    │   ├── capabilities.py
    │   └── jobs.py
    ├── models.py         ← Pydantic models
    └── requirements.txt
```

**Current state (Phase 0):**
- Adapter server starts and responds to all endpoints
- All 9 capabilities declared as `supported: false` (pipeline not yet implemented)
- Job submission returns a stub response (in-memory, not connected to RQ workers)
- `/health` returns `status: "ok"` with 0 active workers

**Future state (Phase 9):**
- Adapter connects to LEONIDAS RQ workers via Redis
- Job submission creates a real RQ job
- Progress polling returns live status from Redis
- `resultRef` points to output file path or storage URL

**Independence guarantee:**
LEONIDAS CLI must work whether or not the adapter is running:
```bash
python -m leonidas.cli render --channel hebrew_tiktok --source /path/audio.mp3
```
The adapter is a sidecar. LEONIDAS's core pipeline does not depend on NEXUS.

---

## 5. Adding a New Engine

Steps to integrate a new engine (e.g., ZOULA):

1. **Register in NEXUS:** Create engine record in Firestore via NEXUS DESKTOP settings
   - Set `integrationStatus: "planned"` initially
2. **Define shared secret:** Generate a random token, store in both NEXUS SERVER (Credential Manager) and ZOULA config
3. **Build ZOULA adapter:** Implement the 4 required endpoints in ZOULA's repo
4. **Configure adapter URL:** Update NEXUS engine record with `apiBaseUrl`
5. **Change to active:** Set `integrationStatus: "active"` — NEXUS SERVER starts health-checking
6. **Test:** Trigger health check from NEXUS DESKTOP, verify engine shows as online

---

## 6. Engine Registry (Firestore)

```
Firestore: engines/{engineId} = {
  id: "leonidas",
  name: "LEONIDAS",
  description: "Media production pipeline",
  version: "0.1.0",
  apiBaseUrl: "http://localhost:8700",   ← only on NEXUS SERVER, never to Desktop
  integrationStatus: "active",           ← "planned" | "active" | "deprecated"
  operationalStatus: "online",           ← "online" | "offline" | "degraded"
  lastHealthCheck: Timestamp,
  lastHealthSuccess: true,
  healthLatencyMs: 23,
  capabilities: [...],
  requiredPerms: [],
  metadata: {},
}
```

**Security note:** The `apiBaseUrl` field is only read by NEXUS SERVER.
NEXUS DESKTOP never receives engine URLs or tokens.

---

## 7. Versioning and Backward Compatibility

The engine adapter contract is versioned via `X-Nexus-API-Version`.

| Version | Status | Notes |
|---------|--------|-------|
| `1.0` | Current | Phase 1 contract |

When NEXUS SERVER adds a new required capability:
1. It increments the minor version (`1.1`)
2. It still supports `1.0` adapters (capabilities simply show as unavailable)
3. Adapters can upgrade at their own pace
4. Breaking changes require major version increment (`2.0`) with deprecation notice

NEXUS SERVER sends `X-Nexus-API-Version` in every request.
Adapters that don't recognize the version should still respond to known endpoints.


## 8. ZOULA Engine (registered)

ZOULA is registered under engine ID `zoula` and remains an independent repository/runtime/database.

Default local API base URL:
```
http://127.0.0.1:4100
```

Configure the same independently generated secret in:
- NEXUS SERVER: `NEXUS_ENGINE_SECRET_ZOULA`
- ZULA API: `NEXUS_ENGINE_SECRET_ZOULA`

ZOULA implements Engine Adapter API version `1.0`:
- `GET /health`
- `GET /capabilities`
- `POST /jobs`
- `GET /jobs/{id}`
- `GET /jobs/{id}/result`
- `DELETE /jobs/{id}` (queued jobs only)

Supported creative job types:
- `creative.story`
- `creative.scene`
- `creative.character`
- `creative.dialogue`

The registry entry is deliberately seeded as `planned` / `unconfigured`. Activate it only after ZULA is running, the shared secret is configured, and the live health + capability + submit/status/result round-trip succeeds. Provider keys are configured inside ZULA and are never sent to NEXUS.
