# NEXUS — Branch Inventory
Generated: 2026-12-10

## Active Branch

**`feature/home-sensing-foundation`** — this is the working branch.
All development should continue here until Phase A is complete.

## Branch History

```
main (b83215f)
 └── docs/nexus-phase-a-architecture (1d181ea)  — Phase A architecture docs only
 └── feature/phase-1-bootstrap → feature/nexus-workbench-foundation (ced2d71)
      └── feature/home-sensing-foundation (af672f6)  ← CURRENT
```

## Branch Descriptions

| Branch | Purpose | State |
|--------|---------|-------|
| `main` | Stable baseline (Phase 0 scaffold) | No feature code |
| `docs/nexus-phase-a-architecture` | 12 architecture docs for Phase A | Complete |
| `feature/phase-1-bootstrap` | Phase 1 server + desktop scaffold | Superseded by home-sensing |
| `feature/nexus-workbench-foundation` | Same as phase-1-bootstrap | Identical tip |
| `feature/home-sensing-foundation` | All Phase 1–7 + HOME SENSING + fixes | **Active** |
| `feature/nexus-core` | Identical to main | Empty / unused |

## Recommendation for Next Phase

When Phase A is fully complete:
1. Open a PR from `feature/home-sensing-foundation` → `main`
2. After merge, create `feature/phase-b-<topic>` from main
3. Archive stale branches (`feature/nexus-core`, `feature/nexus-workbench-foundation`)
