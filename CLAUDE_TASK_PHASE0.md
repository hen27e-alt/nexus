## NEXUS — Phase 0: Repository Discovery & Core Architecture

Repository: https://github.com/hen27e-alt/nexus

### Mission
Start NEXUS as a fully independent project, in parallel with LEONIDAS Phase 8. The GitHub repository is currently empty, but an existing Firebase/Google Cloud project and Firebase Web app are already registered (verified from the owner's screenshot). Do not assume product requirements from the project name alone. Begin with discovery, architecture, and a concrete implementation proposal.

### Hard separation rules
- NEXUS and LEONIDAS are separate projects, repositories, working directories, branches, and change histories.
- Never copy, move, import, or modify LEONIDAS source code as part of this task.
- Do not touch LEONIDAS branches, PRs, CI, files, or infrastructure.
- Do not introduce ZOULA, ALPHA, CRM, ClinicMate, or any other project as a dependency or codebase integration unless the owner explicitly approves it later.
- Do not provision paid services, deploy production, create cloud resources, or add secrets.
- An existing Firebase project is already present: project name `nexus`, project ID `nexus-2f4bc`, project number `405385224321`.
- An existing Firebase Web app named `nexus-web` is registered and linked to Firebase Hosting site `nexus-2f4bc`.
- Firebase environment type currently appears as `Unspecified`.
- Treat this Firebase project, Web app registration, and Hosting site as existing owner resources. Inspect configuration/read-only metadata if access is available, but do not create, delete, rename, relink, reconfigure, deploy to, or change billing/security settings for them during Phase 0. Do not expose or commit Firebase config values, API keys, tokens, or secrets. If Firebase configuration files or credentials are not available in the repo/workspace, report that as an open question; do not fabricate them.
- Do not commit to `main`.

### Phase 0 — required work (discovery only)
1. Inspect the empty repository and report its current state.
2. Record the existing Firebase project/app/Hosting facts above as owner-provided evidence; distinguish them from anything independently verified through Google Cloud access.
3. Inspect the available project context and any local NEXUS notes/specifications supplied in the current working environment. Do not search unrelated repositories or infer product requirements without evidence.
3. Produce a concise product/technical discovery report:
   - What NEXUS is intended to be (only facts supported by supplied project context).
   - Users, primary workflows, and system boundaries.
   - Functional and non-functional requirements; label unknowns explicitly.
   - Proposed high-level architecture and deployment model, with alternatives and tradeoffs.
   - Security, privacy, authentication/authorization, auditability, observability, backup/recovery, and operational concerns.
   - Integration boundaries and explicit non-goals.
4. Produce an Architecture Decision Record (ADR) for the recommended initial stack. Keep decisions provisional where requirements are unknown.
5. Produce a phased implementation roadmap with measurable acceptance criteria, tests, risks, and dependencies.
6. Identify the minimum safe NEXUS CORE foundation. Do not build speculative features.

### Deliverables
Create these documents on a dedicated branch named `docs/nexus-phase0-discovery`:
- `README.md` — project purpose, current status, and how decisions are governed.
- `docs/PRODUCT_DISCOVERY.md`
- `docs/ARCHITECTURE.md`
- `docs/ADR-0001-initial-architecture.md`
- `docs/ROADMAP.md`
- `docs/RISKS_AND_OPEN_QUESTIONS.md`

Each statement must distinguish verified fact, assumption, and open question. Cite the local files/notes that support project-specific claims. If there is insufficient source context to define what NEXUS actually does, say so clearly and request only the single most important missing input in the report; do not invent a product definition.

### Validation and quality gate
- Ensure Markdown is readable and internally consistent.
- Check that every proposed component has a stated responsibility and justification.
- Check that no project cross-contamination or paid/deployment action is introduced.
- Include a traceability matrix mapping known requirements to architecture decisions and roadmap phases.
- Report exactly what was inspected, what remains unknown, and the branch/commit/changed files.

### Stop condition
Stop after the documentation is complete and self-reviewed. Do not scaffold application code, create Firebase/Vercel/cloud infrastructure, install dependencies, add secrets, deploy, merge, or modify `main`. Wait for Hen's explicit review and approval before Phase 1 implementation.

### Collaboration protocol
- Work only in `hen27e-alt/nexus`.
- Keep all changes on `docs/nexus-phase0-discovery`.
- Make a focused commit and open a draft PR to `main` only if the branch and docs are complete.
- Do not claim another agent has reviewed the work unless a real review is recorded.
- Leave LEONIDAS Phase 8 untouched while doing this work.