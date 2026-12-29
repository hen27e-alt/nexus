# NEXUS SESSION LOG — סיכום מלא של כל מה שבנינו

> תאריך: דצמבר 2026  
> סשן: Claude Sonnet 4.6 × hen27e-alt

---

## המערכות שנבנו

### 1. NEXUS — מרכז השליטה
**ריפו:** `hen27e-alt/nexus`  
**פורט:** `7700`  
**נתיב:** `C:\nexus` (ישן) / `C:\Users\Admin\nexus`

**מה נבנה:**
- מרכז שליטה מאוחד — כל המערכות מנוהלות דרכו
- Single-port architecture — NEXUS בלבד חשוף על 7700, כל השאר proxy פנימי
- Firebase integration — `nexus-2f4bc` (Firestore + Analytics)
- Platform registry — רישום ZULA, ALPHA, LEONIDAS, CRM-FIX, BYOND-INTIMA
- Studio dashboard — iframe navigation, real-time status
- Pydantic Settings — `extra="ignore"` למניעת crash על שדות לא מוכרים
- ASCII-only PowerShell scripts — תואמות PS 5.1
- Windows Task Scheduler — הפעלה אוטומטית עם Windows

**בעיות שתוקנו:**
- `nexus_env` missing → הוסף לSettings
- `zoula_base_url` typo → תוקן ל-`zula_base_url`
- Unicode chars ב-PowerShell → הוחלפו ב-ASCII
- Auth headers חסרים → תוקן בכל fetch calls
- `renderPlatforms` חסר → נוסף
- ZULA/ALPHA לא עלו כ-background processes → תוקן

---

### 2. MEGA STUDIO — פלטפורמת הפקה AI
**ריפו:** `hen27e-alt/mega-studio`  
**פורט:** `7800`  
**נתיב:** `C:\Users\Admin\mega-studio`

**מה נבנה:**
- FastAPI backend (`backend/app.py`)
- Warm Obsidian theme — חום/ענבר/זהב, RTL עברית
- System monitor — ring gauges (CPU/RAM/DISK/GPU)
- PWA — manifest.json + service worker + apple-touch-icon
- ComfyUI bridge — workflow runner, polling, image fetch
- TTS — edge-tts, 40+ קולות (עברית/ערבית/אנגלית)
- Story Day — תסריטים TikTok/Reels/Shorts + FFmpeg + ייצוא MP4 (9:16)
- Podcast Builder
- AI Radio
- תרגום + דיבוב
- תמלול
- Character Creator 3D — 4 שלבים: ComfyUI → Mixamo → Three.js r163 → FACE KOMBAT JSON
- Landing Page Builder — 6 תבניות, preview חי, הורדת HTML
- לקוחות + חשבוניות — CRM + מע"מ 18% + הדפסה
- לוח תוכן — לוח חודשי, TikTok/Instagram/YouTube/Podcast, ייצוא CSV
- ספריית תבניות — 12 תבניות מוכנות
- Data layer — JSON files ב-`/data/` (clients.json, landings.json)

**קבצים:**
```
backend/app.py                  — FastAPI, כל ה-routes
backend/static/index.html       — לוח בקרה ראשי
backend/static/calendar.html    — לוח תוכן
backend/static/clients.html     — לקוחות + חשבוניות
backend/static/landing-builder.html  — בונה דפי נחיתה
backend/static/templates.html   — ספריית תבניות
backend/static/char-creator.html     — Character Creator
backend/static/vendor/          — Three.js r163
data/                           — JSON persistence
START-MEGA.bat                  — מפעיל ComfyUI + MEGA STUDIO + דפדפן
CLAUDE.md                       — זיכרון לסשנים עתידיים
```

**הגדרות:**
- Token: `MegaStudio2026!`
- ComfyUI: `D:\claude\ComfyUI_windows_portable_nvidia\ComfyUI_windows_portable`

---

### 3. ZULA — מנוע הפקה יצירתית
**ריפו:** `hen27e-alt/zula`  
**פורט:** `4100`

**מה נבנה:**
- monorepo — pnpm workspaces
- Fastify API + SQLite + BullMQ/Redis worker
- Story/scene/character/dialogue engine
- Job API + durable queue
- NEXUS adapter (v1.0, Bearer auth)
- Image generation (ComfyUI workflows)
- Video generation (WAN workflows)
- Web workbench — Hebrew-first writers room
- Obsidian theme (amber accent #F59E0B)

**מה עוד לא מוכן:**
- Voice/lip-sync → placeholder (HTTP 501)
- Full screenplay pipeline → roadmap

---

### 4. LEONIDAS — מנוע מדיה נוסטלגי
**ריפו:** ב-`/home/user/leonidas`  

**מה נבנה:**
- מערכת לתוכן short-form מהשנים 1970–2000
- 3 ערוצים: TikTok עברי, TikTok אנגלי, Instagram אנגלי
- FFmpeg composition engine
- Three-layer composition (video + audio + subtitles)
- Heebo font support
- CLAUDE.md קיים

---

### 5. FACE KOMBAT — משחק לחימה 3D
**ריפו:** `hen27e-alt/bi`  
**ענף:** `claude/lucid-dirac-4kyeht`

**מה נבנה:**
- Three.js r163 משחק לחימה
- glTF character loading (skeleton + skin + animations)
- AnimationMixer — blending אנימציות
- CesiumMan demo (CC-BY 4.0) כהוכחת צינרת
- character.json format לייבוא דמויות
- CI ירוק + Chromium headless tests

---

### 6. CRM-FIX
**ריפו:** `hen27e-alt/crm-fix`  
**URL:** `crm-fix.vercel.app`  
מחובר ל-NEXUS כ-external platform

---

### 7. BYOND INTIMA
**ריפו:** `hen27e-alt/BYOND-INTIMA`  
**URL:** `byondintima-d1d4e.web.app`  
מחובר ל-NEXUS כ-external platform

---

## תשתית משותפת

| רכיב | גרסה | נתיב |
|------|------|------|
| Python | 3.12 | `C:\Users\Admin\AppData\Local\Programs\Python\Python312` |
| Node.js | v24.13.1 | Windows global |
| ComfyUI | portable | `D:\claude\ComfyUI_windows_portable_nvidia\...` |
| GPU | RTX 3060 12GB | CUDA |
| Firebase | nexus-2f4bc | Firestore + Analytics |
| Three.js | r163 | vendored locally |

---

## Windows Task Scheduler
```powershell
# MEGA STUDIO — מופעל אוטומטי עם Windows (SYSTEM account)
Register-ScheduledTask -TaskName "MEGA STUDIO" ...
```

---

## Firebase Config — NEXUS
```js
apiKey: "AIzaSyCZumjMLLnr1Cjg7r1Nt0PXwswsnSBgg1o"
authDomain: "nexus-2f4bc.firebaseapp.com"
projectId: "nexus-2f4bc"
storageBucket: "nexus-2f4bc.firebasestorage.app"
messagingSenderId: "405385224321"
appId: "1:405385224321:web:d56625f726874e25f16d80"
```

---

## ארכיטקטורת הפורטים

```
127.0.0.1:7700  — NEXUS (ישן, לא בשימוש עיקרי)
127.0.0.1:7800  — MEGA STUDIO (ראשי)
127.0.0.1:8188  — ComfyUI (GPU generation)
127.0.0.1:4100  — ZULA API
```

---

## עקרונות שהוחלטו

1. **MEGA STUDIO = הבית** — כל הכלים תחת גג אחד
2. **Single port** — רק 7800 חשוף, הכל עובר דרכו
3. **ללא Docker** — הכל מקומי, ללא containers
4. **ללא NSSM** — Task Scheduler במקום
5. **ASCII only** ב-PowerShell scripts (PS 5.1)
6. **RTL עברית** בכל ה-UI
7. **Warm Obsidian theme** — חום/ענבר/זהב
8. **ComfyUI = מנוע GPU** — תמונה, וידאו, דמויות

---

## מה נשאר לבנות

- [ ] Brand Kit — צבעים/לוגו לכל לקוח
- [ ] ComfyUI nodes אוטומטיים (רשימה טרם נקבעה)
- [ ] Voice/lip-sync ב-ZULA
- [ ] Series Manager מלא ב-MEGA STUDIO
- [ ] Story Day — ייצוא ישיר ל-TikTok
- [ ] FACE KOMBAT — דמויות אמיתיות (מ-Mixamo)
