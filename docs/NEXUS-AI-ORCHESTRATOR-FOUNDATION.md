# NEXUS AI Orchestrator — Foundation

## Purpose

NEXUS is the central control plane. ALPHA, ZULA, and LEONIDAS remain independent
production platforms with their own repositories, runtime dependencies, data,
and release cycles. NEXUS discovers their declared capabilities and coordinates
cross-platform work through explicit adapters.

## First foundation release

- Platform Registry for ALPHA, ZULA, LEONIDAS, NotebookLM, and ElevenLabs.
- Normalized capability directory.
- AI Director planning endpoint that turns a natural-language idea into an
  explainable dependency-ordered production plan.
- Hard zero-spend policy in generated plans.
- No automatic external calls, publishing, or destructive actions.

## API

- `GET /orchestrator/platforms` — known platforms and configuration status.
- `GET /orchestrator/capabilities` — capability-to-platform directory.
- `POST /orchestrator/plans` — authenticated plan creation; requires
  `Authorization: Bearer <NEXUS_AUTH_TOKEN>`.

Example request:

```json
{
  "idea": "Create a cinematic trailer with Hebrew narration, music and AI scenes",
  "requested_output": "vertical 9:16 trailer"
}
```

The endpoint returns a draft plan only. It does not execute jobs.

### Durable job lifecycle (ZULA adapter v1.0)

- `POST /orchestrator/jobs` — create a durable NEXUS job record. Requires
  `Authorization: Bearer <NEXUS_AUTH_TOKEN>`. Jobs start in `awaiting_approval`;
  no engine is called until explicit approval. Optional `Idempotency-Key` avoids
  duplicate NEXUS records for retried create requests.
- `POST /orchestrator/jobs/{job_id}/approve` — dispatch the approved job to ZULA.
  NEXUS sends `X-Nexus-API-Version: 1.0` and the dedicated
  `NEXUS_ENGINE_SECRET_ZOULA` service identity, never the ALPHA token.
- `GET /orchestrator/jobs` and `GET /orchestrator/jobs/{job_id}` — list and
  inspect persisted jobs; detail reads synchronize active job state from ZULA.
- `GET /orchestrator/jobs/{job_id}/events` — append-only lifecycle event history.
- `POST /orchestrator/jobs/{job_id}/cancel` — cancel an awaiting-approval or
  confirmed queued job. Running jobs cannot be force-cancelled through this
  adapter contract.
- The local Hebrew Studio uses matching `/orchestrator/local/jobs` endpoints.
  These are protected by the existing loopback-client and trusted-Origin guard;
  the browser never receives or stores the NEXUS bearer token.

NEXUS persists job state and correlation IDs in a local SQLite database. A
network timeout during dispatch is recorded as `dispatch_unknown`; NEXUS does
not automatically retry because ZULA may already have accepted the work. Manual
reconciliation is required before another dispatch.

The zero-spend guard is enforced separately from per-job approval:
`NEXUS_ALLOW_PAID_ZULA_JOBS` defaults to `false`. Because ZULA may use paid
OpenAI/Gemini providers, approval alone does not enable dispatch. The owner must
explicitly review provider pricing and set this environment variable to `true`
before NEXUS will dispatch ZULA jobs. CI enables this only in isolated test
fixtures. This first execution adapter
supports ZULA creative story/scene/character/dialogue jobs only. LEONIDAS keeps
its existing `/engines/leonidas/jobs` API; ALPHA remains an independent audio
service and is not falsely represented as an asynchronous job queue.

## Platform integration rules

1. Local engines are contacted only through explicitly configured loopback
   addresses until a separately reviewed network-security design is approved.
2. Engine health and capability declarations must be verified before dispatch.
3. NotebookLM is represented as a knowledge workflow. No undocumented/private
   API or brittle browser automation is assumed.
4. ElevenLabs is disabled by default. It may only be enabled after an official
   API adapter, verified free-tier allowance, quota accounting, and hard
   zero-spend enforcement are implemented.
5. External spend limit is always zero unless the owner explicitly changes policy.
6. Publish, delete, purchase, and other irreversible operations require approval.

## Next implementation phases

- Adapter contract and authenticated health/capability discovery for ALPHA and ZULA.
- Persisted projects, plans, tasks, and execution events.
- Approval queue and task dispatch with idempotency and retries.
- Provider quota ledger and local fallback selection.
- LLM-backed intent analysis behind a provider-neutral interface, with local
  model support and deterministic fallback.
- Shared project assets and audit trail without merging platform databases.


## Local Live Studio

The NEXUS backend serves its own Hebrew RTL control center at `/studio`.
It polls `/health`, `/orchestrator/platforms`, and
`/orchestrator/capabilities` every 10 seconds and displays the live
configuration/health state. The idea composer calls the loopback-only
`POST /orchestrator/local/plans` endpoint, so the browser does not need
the NEXUS bearer token embedded in HTML.

The Studio endpoint is restricted to loopback clients and the local Studio
origin. The AI Director panel currently produces draft plans only; it does not
dispatch production work or claim that unconfigured engines are connected.
