# NEXUS — Developer Setup

## Prerequisites

- Node.js 20+ — https://nodejs.org/en/download
- pnpm 9+
- Windows 10/11 (required for system tray + Windows Service features)
- Administrator access (for Windows Service registration)

> **PowerShell note:** These instructions work with PowerShell 5.1 (the Windows default).
> `&&` is not supported in PS 5.1 — run each command separately on its own line.
> PowerShell 7+ or Windows Terminal are recommended for a better experience.

## First-time setup

```powershell
# Install pnpm (once, as Administrator if needed)
npm install -g pnpm

# Clone the repository
git clone https://github.com/hen27e-alt/nexus.git
cd nexus
git checkout feature/phase-1-bootstrap

# Install all workspace dependencies
pnpm install
```

## Configuration

### 1. Server environment file

Copy `nexus-server/.env.example` to `nexus-server/.env` and fill in:

```powershell
# In nexus-server/.env:

# DEV_MODE=true bypasses Firebase — no credentials needed for local dev
NEXUS_DEV_MODE=true

# Generate a secure secret:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
NEXUS_SESSION_SECRET=<generated-value>

# Database (create C:\ProgramData\NEXUS first if it does not exist)
DATABASE_URL=file:C:/ProgramData/NEXUS/nexus.db

# --- For production (NEXUS_DEV_MODE=false) ---
# Option A: service account key file
GOOGLE_APPLICATION_CREDENTIALS=C:\ProgramData\NEXUS\service-account.json

# Option B: gcloud application-default credentials
# (run: gcloud auth application-default login — no config needed here)
```

### 2. Renderer environment file

Copy `nexus-desktop/renderer/.env.example` to `nexus-desktop/renderer/.env` and fill in:

```powershell
# In nexus-desktop/renderer/.env:

# DEV_MODE=true bypasses Firebase client auth
VITE_DEV_MODE=true

# --- For production (VITE_DEV_MODE=false) ---
# Get these from: Firebase Console → Project Settings → Your apps → nexus-web → Config
VITE_FIREBASE_API_KEY=<from-firebase-console>
VITE_FIREBASE_AUTH_DOMAIN=nexus-2f4bc.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=nexus-2f4bc
VITE_FIREBASE_STORAGE_BUCKET=nexus-2f4bc.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=405385224321
VITE_FIREBASE_APP_ID=<from-firebase-console>
```

### 3. Database initialisation (first run only)

```powershell
# Create the data directory
mkdir C:\ProgramData\NEXUS

cd nexus-server
pnpm db:generate   # generate Prisma client
pnpm db:migrate    # create database tables
pnpm db:seed       # seed engines (LEONIDAS, nexus-node)
```

## Running in development

**Terminal 1 — NEXUS SERVER:**
```powershell
cd nexus-server
pnpm dev
# Server listens on http://127.0.0.1:7700
# GET http://127.0.0.1:7700/api/v1/health → { "status": "ok" }
```

**Terminal 2 — NEXUS DESKTOP:**
```powershell
cd nexus-desktop
pnpm dev
# Opens Electron with system tray icon
# Connects to NEXUS SERVER automatically
```

**Terminal 3 — NEXUS NODE (optional):**
```powershell
cd nexus-node

# Set node token (must be at least 32 characters)
$env:NEXUS_NODE_TOKEN = "my-secure-node-token-at-least-32chars"
$env:NEXUS_NODE_NAME  = "my-pc"

pnpm dev
# Worker registers, sends heartbeats, polls for jobs
```

## Build

```powershell
# Full monorepo build
pnpm build
```

## Windows Installer (requires Windows + electron-builder)

```powershell
cd nexus-desktop
pnpm dist:win
# Output: out/NEXUS-Setup-0.1.0.exe
```

The installer:
1. Installs NEXUS DESKTOP (Electron app)
2. Registers NEXUS SERVER as a Windows Service (`NEXUS Server`)
3. Registers NEXUS NODE as a Windows Service (`NEXUS Node`)
4. Creates `C:\ProgramData\NEXUS` and adds Windows Firewall rules

## Windows Service Management (after install)

```powershell
# Check service status
Get-Service "NEXUS Server"
Get-Service "NEXUS Node"

# Manual start/stop
Start-Service "NEXUS Server"
Stop-Service "NEXUS Server"
```

## Firebase credentials (production)

1. Go to **Firebase Console** → `nexus-2f4bc` → Project Settings → Service Accounts
2. Click **Generate new private key** → save the JSON as `C:\ProgramData\NEXUS\service-account.json`
3. In `nexus-server/.env` set `NEXUS_DEV_MODE=false` and `GOOGLE_APPLICATION_CREDENTIALS=C:\ProgramData\NEXUS\service-account.json`
4. Go to **Project Settings** → **Your apps** → `nexus-web` → **Config** (SDK setup and config)
5. Copy `apiKey` and `appId` values into `nexus-desktop/renderer/.env`
6. Set `VITE_DEV_MODE=false`

## Firestore seed (run once after Firebase credentials are configured)

```powershell
# From repo root — seeds engine definitions into Firestore
$env:FIREBASE_PROJECT_ID    = "nexus-2f4bc"
$env:FIREBASE_CLIENT_EMAIL  = "<service-account-email>"
$env:FIREBASE_PRIVATE_KEY   = "<private-key>"
npx tsx scripts/seed-engines.ts
```

## Security Notes

- **Never commit `.env` files or service account keys**
- The server listens on `127.0.0.1` only — no external exposure
- Engine adapter tokens go in `.env` only — never reach the browser
- `NEXUS_DEV_MODE=true` is for local development only — never use in production
