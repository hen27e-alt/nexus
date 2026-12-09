# NEXUS HOME INSPECTOR — Implementation Specification

Status: Proposed first implementation slice; requires Phase 1 approval before executable code is introduced.

## Purpose

Provide a local, opt-in inventory and health view of devices visible on the owner's home LAN. The initial feature is network inventory and diagnostics, not Wi-Fi sensing. CSI experiments remain a separate Home Sensing capability and require explicit hardware/driver capability verification.

## Runtime placement

Home Inspector is a capability hosted by NEXUS NODE on the Windows workstation. It must not be a standalone cloud service and must not require router admin credentials for its baseline functionality.

The repository currently has no confirmed application runtime, package configuration, backend framework, persistence layer, or test harness on `main`. Therefore, this document intentionally does not prescribe a language or invent integration paths. During Phase 1, inspect the actual approved Node runtime and select the native implementation boundary.

## Functional requirements

### HI-001 — Interface discovery
- Enumerate active local IPv4 interfaces.
- Derive CIDR/subnet from interface address and prefix length.
- Show the selected interface, local IP, subnet, and scan range before starting.
- Reject loopback, link-local, public, or non-local ranges unless a separately approved feature explicitly permits them.

### HI-002 — Bounded discovery
- User initiates a scan and can cancel it.
- Scan only the selected local subnet.
- Use bounded concurrency, per-target timeout, and global rate limits.
- Use ICMP echo as a discovery signal, not as the sole definition of online status.
- Collect ARP/neighbor data only from the local OS neighbor table or normal OS resolution triggered by discovery.
- Do not perform port scans in the initial release.

### HI-003 — Device observations
Each observation records:
- IPv4 address;
- MAC address when available;
- source (ICMP, OS neighbor cache, router import, manual);
- timestamp;
- response latency where measured;
- raw neighbor state where available.

### HI-004 — Device registry
- Keep stable device records separate from time-series observations.
- A device's name/type is user-editable.
- Inferred vendor/type must include source and confidence; never treat OUI as definitive identity.
- Support unknown devices without fabricating labels.

### HI-005 — History and status
- Track first-seen and last-seen timestamps.
- Distinguish `responding`, `observed-in-neighbor-cache`, `not-seen-in-current-scan`, and `unknown`.
- Do not declare a device offline solely because ICMP did not respond.

### HI-006 — Dashboard
- Summary counts by status and source.
- Search/filter by IP, MAC, user label, and status.
- Device details show provenance and last observation.
- Display the scan scope and last scan time prominently.

### HI-007 — Security and privacy
- Bind local service endpoints to loopback by default.
- If remote LAN access is later required, require explicit opt-in, authenticated pairing, authorization, and TLS or a documented secure tunnel.
- Never expose router passwords, Wi-Fi passwords, tokens, or secrets in logs.
- Keep inventory local by default. Cloud synchronization requires explicit opt-in.
- Maintain an audit log for scans, exports, manual edits, and remote access.
- Respect household consent; provide a visible scanning state and clear pause/disable controls.

## Non-goals for initial slice

- Router administration or configuration changes.
- Credential collection or login attempts.
- Vulnerability scanning, exploitation, packet interception, or traffic content inspection.
- Internet-wide scanning.
- Person identification, occupancy inference, or behavioral profiling.
- CSI capture or motion classification. Those belong to a separate Home Sensing milestone after hardware/driver verification and consent safeguards.

## Data model (logical, implementation-neutral)

### Device
- id (generated internal identifier)
- mac (nullable; normalized)
- current_ip (nullable)
- display_name (nullable user label)
- device_type (nullable user label)
- classification_source (manual/vendor/unknown)
- classification_confidence (0..1; nullable)
- first_seen_at
- last_seen_at

### Observation
- id
- device_id (nullable until correlated)
- ip
- mac (nullable)
- source
- observed_at
- latency_ms (nullable)
- neighbor_state (nullable)
- scan_id

### Scan
- id
- interface_id
- local_address
- cidr
- started_at
- completed_at (nullable)
- status (running/completed/cancelled/failed)
- targets_checked
- responders_found

Data retention and storage technology remain open until Phase 1 discovers the NEXUS persistence choice. Avoid collecting payloads or unrelated user data.

## API contract (logical)

- `GET /home-inspector/interfaces` — list eligible local interfaces.
- `POST /home-inspector/scans` — start a scan for an explicitly selected interface/CIDR.
- `GET /home-inspector/scans/:id` — scan progress/result.
- `POST /home-inspector/scans/:id/cancel` — cancel a running scan.
- `GET /home-inspector/devices` — current inventory.
- `GET /home-inspector/devices/:id` — detail and observations.
- `PATCH /home-inspector/devices/:id` — update only user-managed labels.
- `GET /home-inspector/health` — capability health and permission status.

These are logical routes, not currently implemented endpoints. Authentication and transport must follow the NEXUS NODE security architecture once verified.

## Reliability requirements

- Scanner must never block the UI or the Node control plane.
- Cancellation must stop scheduling new targets and wait for in-flight probes to settle.
- A failed scan must retain diagnostic error details without exposing secrets.
- Repeated scans must not create duplicate device identities solely due to changed IP addresses.
- MAC randomization and missing MAC must be handled explicitly.
- Handle subnet sizes safely; default maximum scope should be a /24 until broader local scopes are specifically reviewed.
- All time values use UTC internally and are localized only in the UI.

## Test plan

Unit:
- CIDR calculation and validation, including /24 and malformed inputs.
- Local/private range enforcement.
- MAC normalization and null MAC handling.
- Classification confidence and provenance.
- Status transitions without equating ICMP silence to offline.
- Stable identity correlation when IP changes.

Integration:
- Interface enumeration on supported Windows 11.
- ICMP timeout, permission, unreachable, and cancellation behavior.
- Neighbor cache parsing/normalization independent of localized PowerShell output.
- Persistence transaction and history retrieval.

Security:
- Reject public/loopback/link-local targets.
- Verify scan scope cannot be widened by malformed input.
- Verify default loopback binding.
- Verify secrets are absent from logs and exports.
- Verify no scan starts without explicit user action.

Acceptance:
1. UI shows active interface and exact subnet before scan.
2. User starts and cancels a scan.
3. Devices responding to ICMP appear with latency and timestamp.
4. Neighbor-cache records are shown as a separate evidence source.
5. Unresponsive devices are not automatically labeled offline.
6. Scan history persists locally.
7. Automated tests cover all validation and status rules.
8. No router settings or device credentials are changed or requested.

## Dependencies and open questions for Phase 1

- Confirm NEXUS Node runtime and code layout (the current main branch has no application source).
- Confirm existing local storage/database choice.
- Confirm whether Node runs with permissions sufficient for ICMP and network interface enumeration on Windows.
- Determine whether Windows Defender Firewall requires a user-approved inbound rule; do not open ports automatically.
- Determine whether the router has a documented local client-list API; do not reverse engineer login/session behavior for initial scope.
- Decide whether the dashboard is served by existing NEXUS UI or an isolated Node capability view.

## Relationship to HOME SENSING

Home Inspector discovers and monitors network devices. Home Sensing analyzes Wi-Fi CSI samples for consent-based motion/presence experiments. Neither capability implies the other. The FAST5670V2IL router's CSI exposure is unverified; no CSI capability is claimed by this specification.
