# NEXUS Engine API Contract

**Version:** 1.0  
**Date:** 2026-12-05  
**Status:** Canonical — all engines must implement this interface.

---

## Overview

NEXUS communicates with independent engines via a versioned HTTP REST API.
Every engine registers its `apiBaseUrl` in the NEXUS engine registry.
NEXUS calls the engine's endpoints server-side — the engine URL and
authentication token never reach the browser.

---

## Authentication

All requests from NEXUS to an engine carry:

```
Authorization: Bearer <NEXUS_ENGINE_SECRET_<ENGINE_ID>>
X-Nexus-Engine-ID: <engine-id>
X-Nexus-Correlation-ID: <uuid>
X-Nexus-API-Version: 1.0
```

The engine must reject requests without a valid `Authorization` header.
The secret value is set in NEXUS's environment as `NEXUS_ENGINE_SECRET_<ENGINE_ID>`.

---

## Required Endpoints

### GET /health

Returns the current health status of the engine.

**Response 200:**
```json
{
  "status": "ok",
  "version": "1.2.3",
  "workers_active": 2,
  "workers_idle": 1,
  "uptime_seconds": 3600
}
```

`status` must be `"ok"` or `"degraded"`. Any other value or a non-200 response
causes NEXUS to mark the engine `offline`.

---

### GET /capabilities

Returns the engine's supported capabilities and configuration.

**Response 200:**
```json
{
  "engineId": "leonidas",
  "version": "1.2.3",
  "batchSupported": true,
  "maxConcurrentJobs": 4,
  "capabilities": [
    {
      "id": "rendering.video",
      "name": "Video Rendering",
      "description": "MoviePy + FFmpeg branded video assembly",
      "supported": true
    }
  ],
  "channels": [
    {
      "id": "hebrew_tiktok",
      "name": "Hebrew TikTok",
      "platform": "tiktok",
      "language": "he",
      "active": true
    }
  ],
  "supportedMediaTypes": ["music", "movie", "tv"]
}
```

---

### POST /jobs

Submits a production job to the engine.

**Request body:**
```json
{
  "jobType": "render_video",
  "payload": {
    "channel": "hebrew_tiktok",
    "sourceItemId": "...",
    "priority": "normal"
  },
  "correlationId": "uuid-v4",
  "priority": "normal"
}
```

**Response 202:**
```json
{
  "engineJobId": "engine-internal-job-id",
  "status": "queued",
  "estimatedStartTime": "2026-12-05T10:30:00Z"
}
```

---

### GET /jobs/{engineJobId}

Returns the current status of a job.

**Response 200:**
```json
{
  "jobId": "engine-internal-job-id",
  "engineJobId": "engine-internal-job-id",
  "status": "running",
  "progress": 42,
  "progressMessage": "Rendering frame 420/1000",
  "resultRef": null,
  "resultMetadata": null,
  "errorCode": null,
  "errorMessage": null,
  "startedAt": "2026-12-05T10:30:05Z",
  "completedAt": null
}
```

`status` values: `queued`, `running`, `completed`, `failed`, `cancelled`.

---

### DELETE /jobs/{engineJobId}

Cancels a running or queued job. Engines may return 405 if cancellation
is not supported — NEXUS will mark the capability as unsupported.

**Response 200:**
```json
{
  "success": true,
  "message": "Job cancelled"
}
```

---

## Job Result Reference Format

When a job completes, `resultRef` holds a reference to the output.
Format depends on engine and job type:

| Format | Example | Meaning |
|--------|---------|---------|
| `file://path` | `file:///renders/out.mp4` | Local file path on engine host |
| `gs://bucket/path` | `gs://nexus-renders/job123.mp4` | Google Cloud Storage |
| `s3://bucket/path` | `s3://my-bucket/renders/job.mp4` | AWS S3 |
| `http://...` | `https://cdn.example.com/out.mp4` | Direct URL |

NEXUS stores the `resultRef` and displays it to the operator. For manual
publishing workflows, the operator uses this reference to locate the
rendered file.

---

## Manual Publishing Status

For engines that support manual publishing (like LEONIDAS), `resultMetadata`
may include:

```json
{
  "manualPublishReady": true,
  "manualPublishChannel": "hebrew_tiktok",
  "manualPublishPlatform": "tiktok",
  "manualPublishedAt": null,
  "manualPublishedBy": null
}
```

NEXUS displays this state in the job detail view. The operator marks a job
as manually published via the NEXUS UI, which updates `manualPublishedAt`
and `manualPublishedBy` in the NEXUS job record.

---

## Error Codes

Standard error codes engines should return:

| Code | Meaning |
|------|---------|
| `ENGINE_UNAVAILABLE` | Engine cannot process requests now |
| `JOB_REJECTED` | Job was rejected (invalid payload, missing source) |
| `JOB_FAILED` | Job failed during execution |
| `RESOURCE_NOT_FOUND` | Referenced item, channel, or file not found |
| `AUTH_FAILED` | Invalid or missing authentication token |
| `RATE_LIMITED` | Too many requests |

---

## LEONIDAS Implementation Notes

LEONIDAS uses Python + FastAPI for the adapter server. The adapter wraps
the existing RQ job queue and surfaces the NEXUS contract.

See `adapter/README.md` in the LEONIDAS repository for the reference
implementation (`hen27e-alt/leonidas`, branch `feature/nexus-adapter`).

The adapter is a thin proxy layer — it does NOT replace the existing
LEONIDAS pipeline. It only exposes the pipeline through the NEXUS protocol.

---

## Versioning

The `X-Nexus-API-Version` header carries the contract version.
NEXUS currently supports version `1.0`.

When NEXUS sends `X-Nexus-API-Version: 1.0`, the engine should respond
with capabilities that match this version. Future versions will be
documented here.
