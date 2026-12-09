# NEXUS WORKBENCH — PRODUCT MATURATION & UX FOUNDATION

**Repository:** hen27e-alt/nexus  
**Working branch:** feature/nexus-workbench-foundation  
**Base:** feature/phase-1-bootstrap  
**Owner priority:** Make NEXUS itself a complete, usable, configurable, polished product BEFORE expanding the holding-group platform or building new engines.

## Owner decision — supersedes the immediate build order

NEXUS is currently an immature application. It is missing real system settings and has a rudimentary interface. The owner has explicitly directed that the next priority is to improve NEXUS itself — functionally, operationally, and visually — and only then build the larger NEXUS Group / ALPHA / ZOULA / LEONIDAS ecosystem on top of it.

Do not interpret this as permission to build the whole holding-group system now. This task is about making the NEXUS host application a reliable, configurable daily-use product.

## Current evidence from the implementation branch

Initial inspection of `feature/phase-1-bootstrap` found:

- `nexus-desktop/renderer/src/App.tsx` defines a Settings navigation item, but renders a generic `Placeholder` saying "Coming in a future phase." This confirms Settings is not implemented in this UI snapshot.
- The current navigation contains Home, Engines, Jobs, Channels, Network, and Settings.
- Dashboard, Engines, Login, and several other screens use inline styles and a small set of basic cards/rows.
- The app has a dark navy/cyan visual baseline, but no evident complete design system or user-facing preference center.
- The Desktop shell already uses Electron and exposes a constrained preload bridge. Preserve and strengthen this boundary; do not move secrets into the renderer.
- The current branch is an implementation branch with a substantial app, not an empty starter. Inspect actual source before deciding what to replace.

These are baseline observations, not a full QA result.

## Product principles

1. NEXUS must feel like a finished professional desktop product, not an internal prototype.
2. Every visible control must work. Do not ship fake toggles, placeholder pages, dead buttons, or settings that only change the current screen without persistence.
3. Settings must be saved, validated, restored after restart, and have clear defaults.
4. Settings that require restart must say so and show pending/restart status.
5. Keep a clean separation between user preferences, machine configuration, security policy, and administrator-only settings.
6. Do not expose secrets in UI, renderer state, logs, URLs, or exported preferences.
7. Maintain NEXUS SERVER as the operational authority and NEXUS NODE as the execution layer. Do not bypass them from the renderer.
8. Preserve engine independence. Do not import LEONIDAS, ALPHA, ZOULA, or ComfyUI source into NEXUS.
9. Build a foundation that can later support multiple companies/workspaces, but do not prematurely implement the full holding-group business domain in this task.
10. No destructive changes or broad rewrites without a documented reason, migration plan, tests, and rollback.

## Visual direction

The owner wants a black, impressive, elegant, premium interface.

- Deep black / graphite surfaces, refined contrast, restrained accent color, subtle borders and lighting.
- A distinctive NEXUS identity: prominent "N" mark with the NEXUS name beneath or beside it, applied consistently to login, sidebar, tray assets where applicable, and About.
- Professional typography, deliberate spacing, consistent iconography, polished empty/loading/error states, clear hierarchy.
- Avoid clutter, oversized neon, excessive gradients, and generic dashboard-card overload.
- Use responsive layout behavior for the supported desktop window sizes.
- Provide accessible contrast, visible keyboard focus, sensible hit targets, and readable status indicators.
- Support Hebrew and English. Hebrew must use correct RTL layout and text alignment; English uses LTR. Do not mix directionality incorrectly in forms, paths, IDs, logs, or code-like values.
- Treat the visual direction as a coherent design system, not a one-off CSS repaint.

## Work packages

### W0 — Product and UI baseline

Inspect the complete existing NEXUS Desktop and server surfaces. Record:
- all screens, routes, navigation, dialogs, buttons, actions, and current placeholder content;
- which interactions are functional, partial, stubbed, or dead;
- current persistence mechanisms and where settings can safely live;
- current app startup, close/minimize, tray, restart, update, and failure behavior;
- accessibility, localization, RTL, and responsive-layout gaps.

Produce a concise inventory before changing code. Keep this discovery focused on the NEXUS product experience, not a full group architecture audit.

### W1 — Design system and application shell

Implement a consistent UI foundation:
- shared design tokens for colors, surfaces, borders, typography, spacing, radius, shadows, motion, and status colors;
- reusable components for buttons, inputs, selects, toggles, cards, dialogs, tabs, navigation, tooltips, empty/loading/error states, and confirmation flows;
- consistent icon set; remove emoji/ASCII glyphs used as primary navigation icons;
- polished app shell, sidebar, page header, content grid, user menu, server/node status area;
- cohesive login and first-run/loading experience;
- preserve Electron security and use the existing safe preload/API bridge.

Do not add decorative complexity that reduces operational clarity.

### W2 — Real Settings Center

Replace the Settings placeholder with a complete settings experience. Organize it into clear sections, with search/filter if it materially improves navigation:

1. **General:** app startup behavior, launch at Windows login (only if safely supported), close-to-tray behavior, confirmation preferences, default landing page.
2. **Appearance:** dark/light/system theme where supported, accent choice within approved palette, compact/comfortable density, font scaling if safe.
3. **Language & Region:** Hebrew / English, automatic RTL/LTR, date/time and number formatting.
4. **Notifications:** job completion/failure, engine/node offline, system warnings; in-app and Windows notifications with test action.
5. **Server & Connection:** current server status, address/port visibility, connection diagnostics, reconnect behavior. Do not permit unsafe network exposure through a casual toggle.
6. **NEXUS NODE & Compute:** detected CPU/RAM/GPU/disk information where available, worker enablement, safe concurrency/resource limits, and clear capability status. Do not assume hardware model/VRAM; detect and label unknown values.
7. **Engines & Integrations:** engine status, health check, version/capabilities, connection test, enable/disable only where supported. Secret values must never be displayed; provide safe configure/rotate workflows only if already supported by secure backend APIs.
8. **Storage & Backups:** current data/output locations, available disk space, backup status and retention policy. Do not change paths or move data without a validated migration and explicit confirmation.
9. **Security & Session:** current account/session information, session expiry, lock/logout actions, security status. Do not offer a setting that weakens security without explicit owner approval.
10. **Logs & Diagnostics:** readable system events, filters, export of sanitized diagnostics, copy support, clear distinction between user-visible logs and sensitive internal logs.
11. **About & Updates:** app/server/node versions, build information, update status, license/credits where applicable.

The exact categories may be adjusted after inspecting real backend capabilities. Do not display settings that cannot be implemented safely.

### W3 — Preference persistence contract

Before implementing persistence, decide and document which settings are:
- per-user preferences;
- per-machine settings;
- server-wide operational configuration;
- security/administrator policy.

Choose a storage approach consistent with the existing NEXUS architecture. Preferences must:
- have typed schemas and validation;
- have documented defaults;
- survive app and machine restarts;
- support safe migrations/versioning;
- avoid secrets in ordinary preference storage;
- be accessible only to the appropriate user/role;
- support reset-to-defaults with confirmation;
- support import/export only for non-secret preferences, with schema validation.

Do not store authoritative security policy solely in the renderer.

### W4 — Core daily-use experience

Polish and complete:
- Home / Overview: clear system health, server, NODE, engines, running jobs, recent activity, actionable warnings.
- Engines: clear connection/configuration states and useful detail pages.
- Jobs: filters, search, detail/timeline, understandable errors, retry/cancel only where safely supported.
- Channels: clear configuration/status and empty states.
- Network / Home Inspector: clear device inventory, scan state, room assignment, safe action boundaries.
- System activity / logs: operational visibility without leaking secrets.
- User/account area: profile, session, logout, role display.
- Empty states that guide the user to the next legitimate setup action.

Avoid building new production-engine features in this package.

### W5 — Functional QA and release readiness

For every setting and control:
- prove it changes the intended behavior;
- prove it persists after restart;
- test invalid input and permission denial;
- test defaults and reset;
- test Hebrew RTL and English LTR;
- test supported window sizes;
- test disconnected server, offline engine, offline NODE, and failed operations;
- test that secrets do not appear in renderer, logs, exported settings, or error messages.

Provide screenshots or recorded evidence for key screens, plus exact test commands/results. Do not claim tests that were not run.

## Execution rules

1. First inspect the repository and this branch. Confirm the base commit and current working tree.
2. Prepare a short W0 findings report and proposed screen map.
3. Then implement in small reviewable commits on this branch, starting with W1 design system and app shell, followed by W2/W3 settings foundations, then W4 surfaces.
4. Keep code changes focused; no unrelated backend or group architecture expansion.
5. Before changing database schema, authentication, security policy, network exposure, service installation, or secrets handling, document the impact and request owner approval.
6. Do not modify `main`, merge, deploy, provision cloud resources, change billing, or touch other repositories.
7. Do not alter LEONIDAS source or runtime.
8. Keep existing behavior working unless a documented defect requires a change.
9. Run available tests/typechecks/builds after each logical package; do not install dependencies without approval.
10. Maintain a changelog of implemented features, known limitations, and settings that are intentionally unavailable.

## Deliverables

- `docs/WORKBENCH_BASELINE.md` — W0 inventory and current-state findings.
- `docs/WORKBENCH_DESIGN_SYSTEM.md` — design tokens, components, navigation, visual and localization rules.
- `docs/SETTINGS_ARCHITECTURE.md` — settings taxonomy, ownership, persistence, validation, security and migrations.
- Working implementation of the approved W1–W4 packages, with small commits and tests.
- `docs/WORKBENCH_QA_REPORT.md` — evidence, tests, screenshots, known limitations, and acceptance status.
- Updated README status only if supported by completed work; do not claim full completion prematurely.

## Acceptance gate

NEXUS Workbench is ready for owner review when:
- Settings is a real screen, not a placeholder.
- Every exposed setting works and persists after restart.
- The visual system is consistent across all primary screens.
- Hebrew and English directionality work correctly.
- The dashboard explains system health and provides actionable next steps.
- Server, NODE, engines, and jobs states are understandable.
- No secrets are exposed through UI/logs/exports.
- Existing core flows continue to pass tests.
- A user can operate NEXUS without relying on undocumented manual configuration.

Stop for owner review at the acceptance gate. Do not start the holding-group implementation, ALPHA, or ZOULA until the owner approves the NEXUS Workbench baseline.
