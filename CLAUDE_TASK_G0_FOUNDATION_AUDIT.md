# CLAUDE TASK — G0: NEXUS FOUNDATION SURVEY & INDEPENDENT AUDIT

**Repository:** hen27e-alt/nexus  
**Working branch:** work/g0-foundation-audit  
**Base:** feature/phase-1-bootstrap  
**Stage:** G0 — Survey, measurement, and design reconciliation  
**Mode:** READ-ONLY AUDIT. No implementation in this task.

## Mission

We are building NEXUS as the operating platform for a group of AI-enabled creative and production companies. Build it like a construction project: architect, systems engineer, general contractor, site manager, inspectors, security engineer, infrastructure engineer, integration engineer, QA, and release manager have distinct responsibilities and approval boundaries.

The immediate goal is NOT to start ALPHA, ZOULA, CRM, ERP, or the 30-agent workforce. The immediate goal is to measure and verify the existing NEXUS foundation, identify unsafe or contradictory work, and produce an evidence-based construction plan for the next approved stage.

The owner has explicitly chosen a holding-group architecture. ALPHA, ZOULA, and LEONIDAS must remain independent engines/projects/repositories/runtimes/databases, but must be able to collaborate through NEXUS using explicit, versioned contracts and orchestration. A failure or shutdown of NEXUS must not make an engine unable to run its own native workflows.

Hebrew is the primary product language for the creative systems and the eventual user-facing group platform. Do not translate or redesign the UI in this audit; record localization/RTL requirements for the architecture backlog.

## Absolute boundaries

1. Work ONLY in `hen27e-alt/nexus`, on `work/g0-foundation-audit`.
2. Do not commit to or modify `main`.
3. Do not modify, merge, cherry-pick, copy, import, or otherwise touch LEONIDAS source code, branches, issues, CI, or infrastructure. NEXUS may inspect its own adapter contract and report integration dependencies only.
4. Do not modify ALPHA, ZOULA, ComfyUI Portable, or any other repository or runtime.
5. Do not add or change application code, database schema, Firebase rules/configuration, environment files, secrets, dependencies, lockfiles, workflows, installer settings, or deployment configuration.
6. Do not create, delete, rename, relink, deploy, or change billing/security settings for Firebase, Google Cloud, Vercel, or other cloud resources.
7. Do not expose or print secret values, tokens, private keys, API keys, local credentials, or sensitive environment contents. It is permissible to report only whether a required variable is present/missing, never its value.
8. Do not install packages or run migrations. Do not start long-running services or alter the user's PC configuration.
9. Do not assume that a passing test suite proves production readiness. Separate static inspection, test evidence, and runtime verification.
10. Do not claim a tool, test, service, integration, or security property was verified unless you have evidence from this task's actual execution.

## Starting evidence already observed from GitHub

Treat these as preliminary observations to independently verify:

- `main` currently contains only `CLAUDE_TASK_PHASE0.md`; it is not the current implementation snapshot.
- `feature/phase-1-bootstrap` contains a substantial TypeScript monorepo with NEXUS SERVER, DESKTOP, NODE, MCP package, home-inspector, shared types, Prisma/SQLite, Firebase files, and a Next.js `src/app` tree.
- Separate branches exist for LEONIDAS integration, home sensing, Phase A architecture documents, and the NEXUS Group holding architecture.
- The Phase A product definition and ADR describe a single-owner Windows desktop platform and explicitly defer multi-user/multi-company operation.
- The new approved direction is a NEXUS holding group with multiple companies and independently operating engines. The old single-owner documents therefore need a controlled reconciliation, not silent implementation assumptions.
- Preliminary code observations needing verification:
  - `nexus-server/src/auth/firebase.ts` has a `NEXUS_DEV_MODE=true` bypass that assigns a fixed admin identity.
  - `nexus-server/src/server.ts` has a development fallback cookie secret.
  - `nexus-server/src/routes/v1/jobs.ts` lists and reads jobs after authentication without visible owner/workspace filtering in the inspected excerpts.
  - `nexus-node/src/node.ts` appears to send its node token in query parameters and request bodies; assess leakage risk and recommend a safer contract.
  - `firestore.rules` appears to allow authenticated users broad reads of jobs and engine data, consistent with a single-owner assumption but not yet suitable for company isolation.
  - The repository has both a Fastify/Electron platform and a Next.js `src/app` API/UI tree. Determine whether the Next.js tree is legacy, active, duplicate, or intentionally retained. Do not delete it.
  - The root README and roadmap status statements may not accurately reflect the code and phase acceptance evidence.

These are leads, not final findings. Verify against the actual branch and complete files.

## Required work

### A. Establish the authoritative baseline

1. Record current branch, HEAD SHA, working-tree status, and repository remotes (do not print credential-bearing remote URLs if present).
2. Inspect branch graph / relevant branch tips and identify:
   - the most complete NEXUS implementation branch;
   - which branches are documentation-only;
   - which branches contain experiments or separate subsystems;
   - whether any changes exist only outside `main`.
3. Do not merge branches. Recommend a source-of-truth branch and explain why.
4. Identify whether `work/g0-foundation-audit` starts from the correct code baseline.

### B. Architecture and code inventory

Inspect the actual code and documentation, including at minimum:

- root package/workspace scripts and lockfile;
- NEXUS SERVER: bootstrap, config, auth, authorization, routes, jobs, engine registry/adapters, events, audit, DB, migrations;
- NEXUS NODE: registration, authentication, polling/queue, worker registry, execution boundaries, heartbeat, shutdown/recovery;
- NEXUS DESKTOP: Electron main/preload security, renderer auth, server client, system tray, installer;
- MCP server: transport, bearer auth, rate limiting, route allowlist, tool permissions, read/write separation;
- Next.js `src/app` tree: determine whether duplicate backend/UI functionality exists;
- Firebase rules and config files (never print secret values);
- tests and CI workflows;
- current engine seed/config and adapter contracts.

Create a component inventory with: component, responsibility, location, runtime, data store, inbound/outbound interfaces, auth boundary, tests, and status (implemented / partial / stub / planned / unknown).

### C. Verify safety and foundation risks

At minimum inspect and report:

1. DEV_MODE behavior and how production startup fails safely if it is enabled or accidentally configured.
2. Default/fallback secrets and cookie/session configuration.
3. Node token transport, token rotation, node identity, replay protection, and authorization on every NODE route.
4. Job visibility/ownership filtering and whether user/workspace/company boundaries are enforced server-side.
5. Firestore rules versus Admin SDK access patterns; do not change rules.
6. WebSocket authentication and authorization per event.
7. MCP authentication, rate limiting, read-only/write tool separation, and DEV_MODE exposure.
8. SSRF, URL validation, filesystem path validation, payload limits, timeouts, retry policy, and secret redaction in engine adapters.
9. Audit event completeness and tamper resistance.
10. Queue durability, duplicate delivery/idempotency, job recovery after process restart, cancellation, and dead-letter handling.
11. Service shutdown/restart behavior, health checks, logging, backup and restore.
12. Electron context isolation, preload allowlist, CSP, navigation restrictions, external URL handling, and secret exposure.
13. Installer/uninstaller service lifecycle and privilege boundaries.

For each finding use severity Critical / High / Medium / Low / Info, cite exact file and line numbers, describe exploit/failure scenario, impact, and recommended remediation. Do not fix anything in G0.

### D. Reconcile the approved group architecture

Compare current code/docs with `docs/NEXUS_GROUP_HOLDING_ARCHITECTURE.md` from branch `docs/nexus-holding-group-architecture` (read-only).

Produce a gap matrix for:
- Group / Company / Department / Team / Cost Center model;
- tenant/company-scoped authorization and data isolation;
- shared group-level services versus company-specific records;
- internal service orders between companies;
- AI Agent identity, registry, role, skill, tool allowlists, budgets/quotas, and approval policies;
- workflow orchestration and inter-engine collaboration;
- asset/version/license/provenance management;
- client portal and external client roles;
- Hebrew-first UX, RTL, Unicode, fonts, speech text, subtitles, and document rendering;
- independent ALPHA / ZOULA / LEONIDAS lifecycle and adapter contracts;
- local ComfyUI Portable as an optional execution provider, not a dependency of the core;
- GPU worker capability discovery and hardware verification (do not assume reported GPU model/VRAM is correct).

Important: Do not equate each company with a separate engine. Companies are business boundaries; ALPHA, ZOULA, LEONIDAS and ComfyUI are independent execution systems/providers.

### E. Run only safe existing checks

- First inspect available scripts and whether dependencies are already installed.
- Do NOT install dependencies.
- If dependencies are already present, run read-only checks that do not migrate or mutate persistent data: typecheck, unit tests, lint, Prisma schema validation (without migrate), and workspace build if safe.
- Record exact commands, exit codes, counts, warnings, and skipped checks.
- Do not claim runtime checks if services were not actually started.
- Confirm tracked working tree remains clean except for the task/report files.

### F. Deliverables

Create on this branch:

1. `docs/G0_FOUNDATION_AUDIT.md` — executive summary, baseline, component inventory, findings with file/line references, test evidence, architecture gap matrix, unresolved questions, and recommendation.
2. `docs/G0_CONSTRUCTION_PLAN.md` — ordered construction sequence from foundations to skeleton, systems, engines, fit-out, and commissioning. Each work package must have:
   - owner role (architect / general contractor / site manager / security / infrastructure / integration / QA / release);
   - scope and explicit non-scope;
   - dependencies;
   - changed components;
   - acceptance criteria;
   - tests and evidence;
   - rollback/recovery plan;
   - approval gate.
3. `CLAUDE_HANDOFF_G1.md` — proposed next-stage task for the general contractor. It must be a proposal only, not execution authorization. Recommend the smallest safe next implementation package based on evidence.
4. Update no existing product code or configuration.

### G. Self-review and report

- Cross-check every finding against the cited source lines.
- Distinguish VERIFIED, INFERRED, OWNER-PROVIDED, and UNKNOWN.
- Resolve contradictory status claims in README/roadmap by recording the discrepancy; do not silently rewrite them.
- Verify all deliverables exist and are internally consistent.
- Commit only the three new report/task files on `work/g0-foundation-audit`.
- Open a DRAFT PR to the implementation branch only if the report is complete. Do not merge it.
- Final response must include branch, commit SHA, files, exact tests run, top risks, and the single recommended next construction package.

## Definition of Done

G0 is complete only when the owner can answer, from evidence:
- What exactly exists today, and on which branch?
- Which parts are real, partial, stubbed, or only described in documents?
- What must be repaired before building higher layers?
- What is the smallest safe next implementation stage?
- How will the owner inspect and approve each stage?

**Stop after G0. Do not begin G1 implementation until the owner explicitly approves the handoff.**
