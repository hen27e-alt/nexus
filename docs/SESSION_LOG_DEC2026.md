# NEXUS — סיכום עבודה מלא

> תאריך: דצמבר 2026  
> סשן: claude.ai/code/session_013w7c9zrZ4pPaj6J8srg2qG

---

## מה בנינו

### המערכת הכוללת: NEXUS Ecosystem

```
NEXUS (מרכז שליטה)
├── nexus-server        — Backend Fastify, פורט 7700
├── nexus-desktop       — Electron + React (PWA), עברית RTL
├── nexus-home-inspector — סריקת רשת ביתית, פורט 8800
└── nexus-launcher.ps1  — אייקון שולחן עבודה, מפעיל הכל

מנועים מחוברים:
├── LEONIDAS            — FastAPI Python, פורט 8700
├── ZULA                — סטודיו הפקה AI, פורט 4100
│   ├── /api/v1/film    — פרויקטי סרט, דמויות, תסריט, סטוריבורד
│   ├── /api/v1/agents  — סוכני AI (Groq llama-3.3-70b)
│   └── /api/v1/comfy   — ComfyUI bridge (תמונה + וידאו)
└── HOME INSPECTOR      — פורט 8800, Node.js
```

---

## עבודה לפי פרויקט

### 1. NEXUS Server (`nexus-server`)
- **Prisma ORM** עם SQLite ב-`C:\ProgramData\NEXUS\nexus.db`
- **מנועים רשומים**: leonidas, zoula, home-inspector, alpha, crm, nexus-node
- **Health Scheduler**: בדיקת בריאות כל 60 שניות לכל מנוע
- **WebSocket** ב-`/api/v1/events` לעדכונים בזמן אמת
- **Firebase Auth + RBAC** (dev mode עוקף auth)
- **Seed script**: מאכלס את ה-DB בנתוני ברירת מחדל

**קבצי `.env` נדרשים** (`nexus-server/.env`):
```env
NEXUS_DEV_MODE=true
NEXUS_SESSION_SECRET=...
DATABASE_URL=file:C:/ProgramData/NEXUS/nexus.db
NEXUS_LEONIDAS_URL=http://127.0.0.1:8700
NEXUS_ENGINE_SECRET_LEONIDAS=Leon1das@Nexus#2026!
NEXUS_ZOULA_URL=http://127.0.0.1:4100
NEXUS_ENGINE_SECRET_ZOULA=Zula@Nexus#2026!
NEXUS_HOME_INSPECTOR_URL=http://127.0.0.1:8800
NEXUS_ENGINE_SECRET_HOME_INSPECTOR=HomeInspector@Nexus#2026!
```

---

### 2. NEXUS Desktop (`nexus-desktop`)
**דפים** (10 דפים, עברית RTL):
| דף | תיאור |
|----|--------|
| home | Dashboard — סטטוס מנועים, עבודות פעילות |
| engines | ניהול מנועים וחיבורים |
| jobs | עבודות וסטטוסן |
| channels | ערוצי תוכן |
| network | HOME INSPECTOR — מפת רשת ביתית |
| stats | סטטיסטיקות |
| leonidas | ממשק LEONIDAS |
| video | VideoStudio — יצירת וידאו עם ComfyUI |
| **film** | **FilmStudio** — סטודיו סרטים מלא (חדש!) |
| settings | הגדרות |

**FilmStudio** (`renderer/src/pages/FilmStudio.tsx`):
- 5 תצוגות: פרויקטים, תסריט, דמויות, סטוריבורד, סוכני AI
- מחובר ל-ZULA API ב-`http://127.0.0.1:4100`
- עיצוב קולנועי: שחור/פחם/זהב (#d4af37)
- RTL מלא

---

### 3. ZULA (`C:\zula`, ענף: `feature/zula-foundation`)
**מונורפו pnpm עם:**
- `apps/api` — Fastify 5, Node 24
- `packages/contracts` — טיפוסי TypeScript משותפים
- `engines/` — 7 מנועי הפקה (story, image, video, voice, lipsync, editing, quality)

**נתיבי API חדשים שנוספו:**

#### `/api/v1/film` — פרויקטי סרט
```
GET/POST   /api/v1/film/projects
GET/PUT    /api/v1/film/projects/:id
DELETE     /api/v1/film/projects/:id
POST       /api/v1/film/projects/:id/characters
POST       /api/v1/film/projects/:id/scenes
POST       /api/v1/film/projects/:id/storyboard
```

#### `/api/v1/agents` — סוכני AI (Groq)
```
POST /api/v1/agents/screenplay    — כתיבת תסריט אוטומטית
POST /api/v1/agents/characters    — יצירת דמויות
POST /api/v1/agents/storyboard    — סטוריבורד
POST /api/v1/agents/prompts       — פרומפטים לקומפי
POST /api/v1/agents/pipeline/storyboard-all — פייפליין מלא
```

#### `/api/v1/comfy` — ComfyUI Bridge
```
GET  /api/v1/comfy/health         — סטטוס GPU, VRAM, תור
GET  /api/v1/comfy/models         — כל המודלים
GET  /api/v1/comfy/queue          — תור פעיל
GET  /api/v1/comfy/history/:id    — תוצאת עבודה
POST /api/v1/comfy/generate/image — יצירת תמונה (z_image_turbo_bf16)
POST /api/v1/comfy/generate/video — יצירת וידאו (Wan 2.2 I2V)
POST /api/v1/comfy/interrupt      — ביטול עבודה
```

**קבצי `.env` נדרשים** (`apps/api/.env`):
```env
API_HOST=127.0.0.1
API_PORT=4100
ZULA_API_SECRET=Zula@Nexus#2026!
GROQ_API_KEY=gsk_...              ← נדרש ל-/agents (חינם: console.groq.com)
COMFY_URL=http://127.0.0.1:8188
ZULA_DB_PATH=C:\ProgramData\ZULA\zula.db
LOG_LEVEL=info
```

**ComfyUI** (`D:\ComfyUI_windows_portable_nvidia\ComfyUI_windows_portable`):
- GPU: RTX 3060, 12GB VRAM
- מודלים: `wan2.2_i2v_high/low_noise_14B_fp8_scaled`, `z_image_turbo_bf16.safetensors`
- Custom nodes: WanVideoWrapper, VideoHelperSuite, KJNodes, Manager

---

### 4. LEONIDAS (Python FastAPI, `C:\Users\Admin\leonidas`)
- פורט: 8700
- Auth: Bearer token (`NEXUS_AUTH_TOKEN`)
- `/health` — בדיקת בריאות מורחבת (DB, ffmpeg, yt-dlp, fpcalc, redis, chromadb)
- סטטוס: **degraded** (Redis לא רץ — לא חוסם, רק צהוב)

---

### 5. HOME INSPECTOR (`nexus-home-inspector`)
- פורט: 8800
- סריקת רשת ביתית (nmap, ping)
- `/health`, `/scan`, `/devices`

---

### 6. NEXUS Launcher (`nexus-launcher.ps1`)
לחיצה כפולה על האייקון בשולחן העבודה מפעילה:
1. NEXUS Server (7700)
2. LEONIDAS (8700) — אם `NEXUS_AUTH_TOKEN` מוגדר
3. HOME INSPECTOR (8800) — אם הסוד מוגדר
4. **ZULA API (4100)** — אוטומטית מ-`C:\zula`
5. NEXUS Desktop (Electron)

**התקנת האייקון** (פעם אחת):
```powershell
PowerShell -ExecutionPolicy Bypass -File C:\nexus\install-shortcut.ps1
```

---

## הפעלה ידנית (סדר חובה)

```powershell
# 1. LEONIDAS
$env:NEXUS_AUTH_TOKEN = "Leon1das@Nexus#2026!"
leonidas serve --host 127.0.0.1 --port 8700

# 2. HOME INSPECTOR
cd C:\nexus\nexus-home-inspector
$env:NEXUS_ENGINE_SECRET_HOME_INSPECTOR = "HomeInspector@Nexus#2026!"
node dist/http-server.js

# 3. ZULA
cd C:\zula
node apps\api\dist\server.js

# 4. NEXUS
cd C:\nexus\nexus-server
pnpm dev
```

---

## ענפי Git

| פרויקט | ענף עבודה |
|--------|-----------|
| `hen27e-alt/nexus` | `claude/nexus-leonidas-integration-vqi1vo` |
| `hen27e-alt/zula` | `feature/zula-foundation` |
| `hen27e-alt/bi` (CRM) | `main` |

---

## בעיות ידועות שנפתרו

| בעיה | פתרון |
|------|--------|
| ZULA crashes silently | תיקנו `server.ts` לשימוש ב-`process.loadEnvFile()` |
| `.env` לא נטען אוטומטית | הוספנו `process.loadEnvFile()` לתחילת `server.ts` |
| Merge conflicts בין שני סשנים | `git merge --abort && git reset --hard origin/...` |
| `pnpm approve-builds` חוסם | הרצנו `pnpm approve-builds` ואישרנו `esbuild` |
| LEONIDAS degraded | Redis לא רץ — לא קריטי, מנוע עובד בלי Redis |
| NEXUS Launcher לא הפעיל ZULA | הוספנו בלוק ZULA ב-`nexus-launcher.ps1` |

---

## מה עדיין חסר

- [ ] **Redis** — נדרש ל-LEONIDAS (לביצועים מלאים) ו-ZULA Worker
- [ ] **GROQ_API_KEY** — נדרש לסוכני AI (`/api/v1/agents/*`)
- [ ] **CRM** — `hen27e-alt/crm-fix` לא מחובר ל-NEXUS עדיין
- [ ] **Firebase** — Auth אמיתי (עכשיו `DEV_MODE=true`)
- [ ] **ZULA Worker** — BullMQ worker לא פעיל (ניתן להפעיל עם Redis)
- [ ] **Engines** — image-engine, video-engine (Python) לא פעילים

---

## כלי עזר

```powershell
# בדיקת כל השירותים
Invoke-RestMethod http://127.0.0.1:7700/api/v1/health   # NEXUS
Invoke-RestMethod http://127.0.0.1:4100/health           # ZULA
Invoke-RestMethod http://127.0.0.1:8800/health           # HOME INSPECTOR
Invoke-RestMethod -Uri http://127.0.0.1:8700/health -Headers @{Authorization="Bearer Leon1das@Nexus#2026!"}  # LEONIDAS

# עצירת פורט תפוס
Get-NetTCPConnection -LocalPort 4100 | ForEach-Object { taskkill /F /PID $_.OwningProcess }

# Git pull הכל
cd C:\nexus; git pull
cd C:\zula; git pull

# בנייה מחדש של ZULA
cd C:\zula
pnpm --filter @zula/contracts build
pnpm --filter @zula/api build
```
