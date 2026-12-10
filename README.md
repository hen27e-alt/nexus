# NEXUS

**Central Operations Platform**

NEXUS is the primary platform and control plane for a suite of independent production engines.
It provides authentication, engine registration, health monitoring, job tracking, and a central dashboard.

**Current status:** Phase B — NEXUS CORE implemented. LEONIDAS integration in Phase D.

---

## Architecture

```
nexus/
├── src/
│   ├── app/                  ← Next.js App Router
│   │   ├── (auth)/login/     ← Login page
│   │   ├── (dashboard)/      ← Protected dashboard pages
│   │   │   ├── page.tsx      ← Main dashboard
│   │   │   ├── engines/      ← Engine registry + detail
│   │   │   └── jobs/         ← Job tracker
│   │   └── api/engines/[id]/ ← Secure engine proxy API
│   ├── lib/
│   │   ├── firebase/         ← Firebase client + admin
│   │   ├── auth/             ← Auth context
│   │   ├── engines/          ← Adapter framework + registry
│   │   └── jobs/             ← Job tracking
│   ├── types/                ← TypeScript types
│   └── components/           ← UI components
├── data/seed/                ← Firestore seed data
├── scripts/                  ← Utility scripts
├── docs/                     ← Architecture + API contract
├── firestore.rules           ← Security rules
└── firebase.json             ← Firebase configuration
```

---

## Registered Engines

| Engine | Status | Description |
|--------|--------|-------------|
| **LEONIDAS** | Inactive (integration pending) | Media intelligence and content production |
| **ZOULA** | Planned | Future engine — not yet specified |
| **ALPHA** | Planned | Future engine — not yet specified |

---

## Setup

### 1. Prerequisites

- Node.js 20+
- Firebase project `nexus-2f4bc` (already exists)
- Firebase service account key

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

```bash
cp .env.example .env.local
# Fill in Firebase values from Firebase Console
```

Required variables:
- `NEXT_PUBLIC_FIREBASE_API_KEY` — from Firebase project settings
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID` — `nexus-2f4bc`
- `NEXT_PUBLIC_FIREBASE_APP_ID` — from Firebase web app `nexus-web`
- `FIREBASE_CLIENT_EMAIL` — from service account
- `FIREBASE_PRIVATE_KEY` — from service account

### 4. Seed Firestore

```bash
FIREBASE_CLIENT_EMAIL=... FIREBASE_PRIVATE_KEY=... npx tsx scripts/seed-engines.ts
```

### 5. Create the first admin user

In Firebase Authentication (Firebase Console), create a user manually.
Then run this in Firebase Console → Firestore → Add document:

Collection: `users`, Document ID: `<uid>`, Fields:
```json
{
  "uid": "<uid>",
  "email": "<email>",
  "displayName": "Admin",
  "role": "admin",
  "createdAt": "2026-12-05T00:00:00.000Z",
  "lastLoginAt": null,
  "active": true
}
```

### 6. Run locally

```bash
npm run dev
# → http://localhost:3000
```

### 7. Deploy to Firebase Hosting

```bash
firebase deploy --only hosting
```

---

## LEONIDAS Integration

LEONIDAS integration requires the LEONIDAS adapter server to be running.
See `docs/API_CONTRACT.md` for the protocol.
See `hen27e-alt/leonidas`, branch `feature/nexus-adapter`, file `adapter/README.md`.

**Current state:** LEONIDAS is in Phase 0 (planning). No adapter server exists yet.
When LEONIDAS Phase 1+ is implemented and the adapter server is running:

1. Update LEONIDAS engine record in Firestore:
   - Set `apiBaseUrl` to the adapter server URL
   - Set `integrationStatus` to `active`

2. Set the engine secret:
   ```bash
   export NEXUS_ENGINE_SECRET_LEONIDAS=<shared-secret>
   ```

3. Trigger a health check from the NEXUS dashboard.

---

## Security

- Engine URLs and secrets are **server-side only** — never exposed to the browser
- Firestore security rules enforce role-based access
- All dashboard pages require Firebase Auth
- API routes verify Firebase ID tokens
- Audit log records all significant actions

---

## Firebase Resources

| Resource | ID | Notes |
|----------|-----|-------|
| Project | `nexus-2f4bc` | Existing — do not recreate |
| Project Number | `405385224321` | — |
| Web App | `nexus-web` | Existing |
| Hosting Site | `nexus-2f4bc` | Existing |
| Firestore | default | Created on first use |
| Auth | default | Created on first use |
