# NEXUS — Approved Skills Installation Guide

Run all commands **inside Claude Code** (not in PowerShell), from `C:\nexus`.

## 1. Superpowers (Priority 1)

```
/plugin install superpowers@claude-plugins-official
```

After install, new slash commands available:
- `/plan` — structured planning before coding
- `/tdd` — test-driven development workflow
- `/review` — two-stage code review (spec + quality)
- `/worktree` — git worktree feature development
- `/finish` — branch finishing workflow

## 2. Matt Pocock Skills (Priority 2)

```
claude plugin install mattpocock-skills@claude-plugins-official
```

After install, run once per active package:
```
/skill setup-matt-pocock-skills
```

Key skills for NEXUS:
- `/tdd` — TypeScript TDD workflow
- `/diagnosing-bugs` — systematic bug investigation
- `/to-prd` — converts a discussion to a requirements doc
- `/research` — structured research before implementation
- `/grill-with-docs` — validates implementation against official docs
- `/improve-codebase-architecture` — architectural analysis

## 3. Remotion Skills (when LEONIDAS development begins)

```
claude plugin install remotion@claude-plugins-official
```

Scope to LEONIDAS package only.

## Verification

After installing, run `/skills` in Claude Code to list all active skills.

## Notes

- Both plugins are from the **official Anthropic marketplace** — safe, reviewed, auto-updating
- Install **project-scoped** (from `C:\nexus`) so they apply to NEXUS only
- Do not install globally unless you want them in every project
