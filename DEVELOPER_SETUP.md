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

## Development (no installer, no service)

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
pnpm dev
# Starts worker node (Phase 1 stub — no workers yet)
```

## Build

```powershell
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

## Windows Service Management (after install)

```powershell
# Check service status
Get-Service "NEXUS Server"
Get-Service "NEXUS Node"

# Manual start/stop
Start-Service "NEXUS Server"
Stop-Service "NEXUS Server"
```

## Database Setup

```powershell
cd nexus-server
# Set DATABASE_URL in .env:
# DATABASE_URL="file:C:/ProgramData/NEXUS/nexus.db"
pnpm db:generate
pnpm db:migrate
```

## Environment Variables

Copy `.env.example` to `.env` in `nexus-server/`:

```
NEXUS_PORT=7700
NEXUS_HOST=127.0.0.1
NEXUS_DATA_DIR=C:\ProgramData\NEXUS
DATABASE_URL=file:C:\ProgramData\NEXUS\nexus.db
NODE_ENV=development
NEXUS_FIREBASE_PROJECT_ID=nexus-2f4bc
NEXUS_FIREBASE_SA_PATH=       # path to Firebase service account JSON
NEXUS_SESSION_SECRET=         # random secret, min 32 chars
```

## Security Notes

- **Never commit `.env` files or service account keys**
- Engine adapter secrets go in Windows Credential Manager (Phase 2+)
- The server listens on `127.0.0.1` only — no external exposure
