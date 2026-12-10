# NEXUS — Next Development Phase
Generated: 2026-12-10

## Current State

Phase A is **functionally complete** (all core engines run, Electron app works, MCP works, Tailscale mobile access works) but has gaps in polish, tests, and Hebrew UI.

---

## Recommended Phase B Tasks (Priority Order)

### B1 — LEONIDAS Green (1 hour)
Fix `C:\Users\Admin\leonidas\src\leonidas\api\routes\health.py`:
- Cache yt-dlp/ffmpeg check in background thread (run every 60s)
- Return cached `status: "ok"` instantly on health requests
- Result: LEONIDAS shows green in NEXUS Engines page

### B2 — Hebrew UI (1 day)
- Add `react-i18next` to `nexus-desktop/renderer`
- Create `public/locales/he/translation.json`
- Translate all UI strings (~150 strings)
- Set `dir="rtl"` and Hebrew font (Heebo or Assistant from Google Fonts)

### B3 — Settings Page (0.5 day)
- Engine URL configuration
- Token management (masked display)
- System info display
- DEV_MODE indicator

### B4 — nexus-sensing Tests (0.5 day)
- Unit tests for `collectors/interfaces.ts` and `collectors/arp.ts`
- Integration test for `store.ts` with SQLite

### B5 — Jobs API Tests (0.5 day)
- Test `POST /api/v1/jobs`, `GET /api/v1/jobs/:id`, `DELETE /api/v1/jobs/:id`
- Test engine dispatch flow

### B6 — Persistent Home Inspector Store (0.5 day)
- Add SQLite to `nexus-home-inspector` (same pattern as nexus-sensing)
- Room assignments survive restart

### B7 — CRM Engine Integration (2–3 days)
- Register `crm-fix` as a NEXUS engine
- Create `NEXUS_ENGINE_SECRET_CRM` and adapter
- CRM health endpoint at `/health`
- Jobs: create_contact, update_contact, list_contacts

---

## Phase C (Future)

- Cloudflare Tunnel for external NEXUS access (requires explicit approval)
- Mobile notifications
- NEXUS GROUP / ALPHA / ZOULA (after NEXUS core is stable)

---

## Do Not Start Until Phase B is Mostly Done

- Do not build new engines until existing gaps are tested
- Do not expose NEXUS externally until security review of Phase B
- Do not merge to `main` until Phase B milestone is reached
