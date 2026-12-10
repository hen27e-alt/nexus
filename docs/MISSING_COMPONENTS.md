# NEXUS — Missing Components
Generated: 2026-12-10

Components required for a production-ready NEXUS that are not yet implemented.

---

## Critical (blocks core use)

### 1. Hebrew UI (i18n)
- **What's missing**: All UI text is English. No i18n system.
- **Impact**: User experience; owner explicitly requested Hebrew.
- **Effort**: Medium — add react-i18next + translate ~150 strings.

### 2. Settings Page
- **What's missing**: `/settings` route is a placeholder.
- **Impact**: No way to configure NEXUS from the UI (engine tokens, URLs, etc.).
- **Effort**: Medium.

### 3. LEONIDAS Fast Health Check
- **What's missing**: LEONIDAS `/health` takes 11+ seconds (yt-dlp check).
- **Impact**: Shows "Degraded" (yellow) instead of "Online" (green) in NEXUS UI.
- **Fix location**: `C:\Users\Admin\leonidas\src\leonidas\api\routes\health.py`
- **Fix**: Cache yt-dlp/ffmpeg check results in background thread; return cached status.
- **Effort**: Low (30 lines of Python).

### 4. nexus-sensing Tests
- **What's missing**: Zero test files in `nexus-sensing/`.
- **Impact**: No confidence in network collector correctness.
- **Effort**: Low–medium.

### 5. Jobs API Tests
- **What's missing**: `nexus-server/src/routes/v1/jobs.ts` has no test file.
- **Impact**: Core feature (job submission, status tracking) untested.
- **Effort**: Medium.

---

## Important (significant gaps)

### 6. CRM Integration
- The `crm-fix` repository has not been integrated into NEXUS.
- Currently a separate app with its own Firebase project.
- No NEXUS engine adapter for CRM exists.

### 7. Persistent Device Store (Home Inspector)
- Devices are stored in memory only; lost on restart.
- Needs SQLite persistence (same pattern as nexus-sensing).

### 8. LEONIDAS Channels (Full Implementation)
- `channels.ts` route exists on nexus-server but LEONIDAS channel integration is stubbed.
- Actual channel management (create, list, assign job) not wired.

### 9. Firebase Admin Integration
- `nexus-server/src/auth/firebase.ts` exists but requires a service account key.
- DEV_MODE bypasses this entirely; production auth not tested.

### 10. System Tray Icon
- Uses a 16x16 blank fallback image.
- Real NEXUS icon (`nexus.ico`) not committed to `nexus-desktop/build/`.

---

## Lower Priority

### 11. NEXUS NODE Tests
- `nexus-node` has no test files.

### 12. Desktop Component Tests
- No Vitest/React Testing Library tests for renderer components.

### 13. Mobile Push Notifications
- Planned but not started.

### 14. CRM as NEXUS Engine
- CRM should run as a NEXUS engine (registered, health-checked, jobs dispatched).
- Currently a completely separate app.

### 15. Cloudflare Tunnel (External Access)
- Approved for future phase but NOT yet implemented.
- Blocked on: security review passed, Phase 2 implementation plan.
