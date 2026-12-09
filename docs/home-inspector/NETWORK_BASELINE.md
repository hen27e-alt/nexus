# NEXUS HOME INSPECTOR — Network Baseline

Status: Discovery baseline; no device identity claims beyond observed evidence.

## Environment observed by owner

- Workstation OS: Windows 11 (PowerShell 5.1).
- Workstation IPv4: 192.168.7.13.
- Subnet mask: 255.255.255.0 (/24).
- Default gateway/router: 192.168.7.1.
- Ethernet adapter: Intel(R) Ethernet Connection (7) I219-V.
- Reported link speed: 1 Gbps.
- Router label/model supplied by owner: Sagemcom FAST5670V2IL.
- Router admin UI presented a connected-device list and Wi-Fi band information.

## Observed discovery results

A PowerShell ICMP sweep of 192.168.7.1–192.168.7.254 reported these responders:

| IPv4 | ICMP round-trip (ms) |
|---|---:|
| 192.168.7.1 | 0 |
| 192.168.7.3 | 2 |
| 192.168.7.6 | 2 |
| 192.168.7.8 | 1 |
| 192.168.7.9 | 29 |
| 192.168.7.10 | 40 |
| 192.168.7.11 | 0 |
| 192.168.7.12 | 1 |
| 192.168.7.13 | 0 |
| 192.168.7.14 | 1 |
| 192.168.7.19 | 369 |

The workstation ARP table contained these dynamic IPv4-to-MAC mappings:

| IPv4 | MAC |
|---|---|
| 192.168.7.1 | B0-92-4A-AB-74-E7 |
| 192.168.7.3 | E0-27-6C-22-38-C9 |
| 192.168.7.4 | 88-B8-63-05-C0-F9 |
| 192.168.7.6 | B8-3A-08-22-8F-30 |
| 192.168.7.8 | 90-0E-B3-9D-45-5F |
| 192.168.7.9 | 70-F7-54-4B-76-AC |
| 192.168.7.10 | B8-3A-08-22-8F-E8 |
| 192.168.7.11 | D4-CF-F9-B5-41-68 |
| 192.168.7.12 | D4-CF-F9-23-78-FA |
| 192.168.7.14 | C4-79-05-6A-B6-98 |
| 192.168.7.15 | 14-13-33-31-DB-A9 |
| 192.168.7.19 | B4-0A-D8-9B-33-7A |

Router UI labels provided by owner associated 192.168.7.6 and .10 with Tenda Mesh nodes, and .11 with a TV entry. Treat those as owner-observed labels, not independently fingerprinted identities.

## Interpretation and limitations

- ICMP responders are not necessarily all connected devices; devices that suppress ICMP will be missed.
- ARP is a workstation neighbor cache, not a complete router association table.
- Windows Neighbor Discovery states such as Reachable, Stale, and Unreachable are cache states, not authoritative device power/online status.
- Reverse DNS can be absent even when a device is online. A missing hostname must remain unknown, not be guessed.
- MAC vendor lookup can suggest a manufacturer but does not prove a device model or category. Randomized/private MAC addresses can further reduce certainty.
- The 369 ms response for 192.168.7.19 is an observation to monitor, not proof of a fault.
- The earlier hostname-discovery command returned no rows because Get-NetNeighbor did not contain qualifying IPv4 neighbors at that moment. The subsequent table showed several entries as Stale and only a few as Reachable; this is consistent with cache timing and not evidence of a network failure.

## Safe next implementation boundary

The initial Home Inspector should:
1. Discover the active local IPv4 interface and subnet rather than hard-code 192.168.7.0/24.
2. Perform bounded, user-initiated ICMP/ARP-based discovery on the explicitly selected local subnet only.
3. Preserve observations with timestamps and provenance (ICMP, ARP, router-import/manual label).
4. Separate observed facts from inferred device labels and confidence.
5. Never attempt login, exploit, credential guessing, configuration changes, packet interception, or internet-wide scanning.
6. Provide cancellation, rate limits, clear scope display, and an audit log.
7. Store data locally by default; do not transmit device inventory to cloud services without explicit opt-in.

## Not established yet

- Whether the router exposes a supported local API or export for associated clients.
- Whether the router or PC Wi-Fi hardware/driver exposes CSI.
- Device ownership or precise types for the unidentified MAC addresses.
- Whether NEXUS currently has a runtime, package manager, backend framework, database, authentication layer, or test framework. The repository's main branch contains only the Phase 0 task document; do not infer a stack from absent code.

## Source of observations

Owner-provided PowerShell output and router UI screenshots supplied in the NEXUS conversation on 2026-12-09. This is a recorded baseline, not a fresh scan performed by CI or this repository.
