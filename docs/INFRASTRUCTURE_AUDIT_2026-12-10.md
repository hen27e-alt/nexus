# NEXUS Infrastructure Review — 2026-12-10

**Review branch:** `fix/nexus-infrastructure-hardening`  
**Base:** `feature/nexus-workbench-foundation`  
**Review type:** Static source review and targeted hardening. No claim of runtime verification is made in this report.

## Changes applied in this branch

### 1. MCP concurrency accounting
The HTTP MCP server previously decremented its active-request counter on both the response `finish` and `close` events. Both can fire for the same response, which could reduce the counter twice and weaken the concurrency limit.

- Added an idempotent release helper.
- Both response lifecycle events now share the same one-shot release callback.
- Added a regression test proving the callback runs once.

### 2. NEXUS NODE credential transport
Node credentials were previously sent in URL query strings for work polling and in JSON request bodies for other operations. URLs are commonly captured by access logs and diagnostics.

- Node credentials are now sent using `Authorization: Bearer` headers.
- Registration, heartbeat, polling, completion, and failure routes read credentials from the header.
- The node client no longer places its token in URLs or request bodies.

**Compatibility note:** The updated NEXUS NODE client and NEXUS SERVER routes must be deployed together. Older node clients that send credentials in query strings or JSON bodies will no longer authenticate against these updated routes.

### 3. Node job ownership and accounting
- A node's active-job count now increments only after it successfully claims a job.
- Completion and failure transitions now require the job to still be running and assigned to that node.
- Repeated or foreign completion/failure requests return a conflict instead of changing counters again.
- Engine IDs are validated before being used for work polling.

### 4. Local command execution
The optional `local.exec` worker previously accepted any command prefix when the opt-in flag was enabled and no allowlist was configured.

- Execution now requires a non-empty allowlist.
- The submitted command must exactly match an allowlist entry; executable-prefix matching has been removed.

This remains a privileged feature and should stay disabled unless the owner explicitly configures a narrow allowlist.

### 5. Production startup guard
NEXUS SERVER now refuses production startup when:
- `NEXUS_DEV_MODE=true`;
- `NEXUS_SESSION_SECRET` is missing or shorter than 32 characters; or
- the configured bind host is not localhost/loopback.

The development fallback cookie secret remains available only outside production.

## Additional risks identified — not changed in this pass

1. **WebSocket authorization:** `/api/v1/events` currently accepts local WebSocket connections without an explicit authenticated session check. Securing it requires coordinated changes to the Desktop client handshake and should be handled as a dedicated change.
2. **Windows service secret provisioning:** the NEXUS NODE service definition does not yet provision its node token through a protected credential store. Do not solve this by writing the token in plaintext to service configuration or committed files. Implement Credential Manager/DPAPI-backed provisioning before production use.
3. **At-rest token protection:** the SQLite WorkerNode record stores the node token directly. A future migration should store a cryptographic token hash and compare incoming credentials safely. This requires a database migration and a planned token-rotation path.
4. **Session persistence and role refresh:** session cache/database behavior should be reviewed with role changes, revocation, and restart scenarios in mind.
5. **Runtime verification:** this review was performed through repository source access. Build, typecheck, tests, Electron launch, Windows service install, and live server/node integration still need to run in a real development environment.

## Required verification before merge

- Install dependencies with the committed pnpm lockfile.
- Run workspace typechecks and builds.
- Run NEXUS SERVER, MCP, and HOME INSPECTOR test suites.
- Verify node registration and heartbeat with the new Bearer header.
- Verify job claim, completion, failure, duplicate completion, and cross-node ownership.
- Verify `local.exec` is rejected without an exact allowlist match.
- Verify production startup fails for each unsafe configuration listed above.
- Verify existing Desktop sign-in and event streaming after the authentication follow-up.

## Scope boundary

This branch does not merge to `main`, deploy services, modify Firebase, change database schemas, or touch LEONIDAS/ALPHA/ZOULA repositories.

## CI findings during this review

The first CI attempt exposed a pre-existing lockfile mismatch: `nexus-home-inspector/package.json` declared `dotenv`, but the workspace importer in `pnpm-lock.yaml` did not. The lockfile importer has now been synchronized.

The next CI attempt passed dependency installation but exposed that the Desktop typecheck expects the `@nexus/shared` package declarations to have been built first. The workflow now generates the Prisma client and builds `@nexus/shared` before running workspace typechecks.

**The updated workflow has not yet produced a successful run.** The earlier run stopped at Desktop typechecking before build and test steps could execute. Do not merge this branch until a fresh run on the latest commit completes successfully and any remaining failures are fixed.
