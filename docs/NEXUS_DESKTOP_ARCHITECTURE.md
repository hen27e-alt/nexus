# NEXUS DESKTOP Architecture

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## 1. Technology Decision: Electron

**Chosen:** Electron (TypeScript + React)

**Evaluated alternatives:**

| Framework | Pros | Cons | Verdict |
|-----------|------|------|---------|
| **Electron** | Mature; VS Code uses it; TypeScript throughout; great system tray API; proven installer (electron-builder); Firebase JS SDK works; large ecosystem | Large binary (~150MB); high memory usage; ships Chromium | ✅ Recommended |
| Tauri 2.0 | Small binary (<10MB); fast startup; Rust core; system tray in v2 | Requires Rust for backend features; less mature; smaller ecosystem | Revisit in Phase 8 for a slim version |
| WPF / .NET | Windows-native; great performance; NotifyIcon proven | C#/XAML skill set needed; no web tech reuse; slower iteration | Alternative if Electron proves unstable |
| WinUI 3 / MAUI | Modern Windows; good performance | Still maturing; steep learning curve | Not recommended now |

**Decision rationale:**
1. TypeScript is consistent across NEXUS DESKTOP and NEXUS SERVER — shared types, shared libraries.
2. The Firebase JS SDK works natively in Electron's renderer process.
3. Electron's `Tray` class is the most battle-tested Windows system tray implementation available.
4. `electron-builder` with NSIS produces professional Windows installers.
5. `electron-updater` provides auto-update with delta downloads and release signing.
6. VS Code (Electron) demonstrates that a fully professional desktop application is achievable.

---

## 2. Process Architecture

Electron has two process types. NEXUS uses them deliberately:

```
┌────────────────────────────────────────────────────────────────┐
│                    NEXUS DESKTOP                               │
│                                                                │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │               MAIN PROCESS (Node.js)                     │  │
│  │  - Electron app lifecycle                                │  │
│  │  - System tray icon (Tray + Menu)                        │  │
│  │  - Windows toast notifications                           │  │
│  │  - IPC handler (ipcMain)                                 │  │
│  │  - Native OS integrations                                │  │
│  │  - Secure credential storage (keytar / safeStorage)      │  │
│  │  - WebSocket client to NEXUS SERVER                      │  │
│  │  - Auto-updater                                          │  │
│  └──────────────────────┬───────────────────────────────────┘  │
│                         │  contextBridge (IPC)                  │
│  ┌──────────────────────▼───────────────────────────────────┐  │
│  │          RENDERER PROCESS (Chromium + React)             │  │
│  │  - All UI pages (dashboard, engines, jobs, settings)     │  │
│  │  - Firebase Auth client (sign-in, ID token retrieval)    │  │
│  │  - API client (calls NEXUS SERVER via main process)      │  │
│  │  - Real-time UI updates (WebSocket events from main)     │  │
│  │  - No Node.js access (nodeIntegration: false)            │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────┘
```

**Security rule:** `nodeIntegration: false` in all renderer processes.
All privileged operations go through `contextBridge` with an explicit allowlist.

---

## 3. System Tray Design

### 3.1 Tray Icon

The system tray icon is the persistent presence of NEXUS on Windows.

- Icon format: 32×32 ICO (with 16×16 fallback for small taskbar)
- Icon variants: `nexus-ok.ico`, `nexus-warn.ico`, `nexus-error.ico`, `nexus-pulse.ico` (animated for active jobs)
- The icon is set by the main process based on NEXUS SERVER status

### 3.2 System Tray Context Menu

```
NEXUS  v0.1.0
──────────────────────
Open Workspace
──────────────────────
Server:   ● Running  (or ✗ Unreachable)
LEONIDAS: ● Online   (or ○ Offline)
ZOULA:    ○ Planned
──────────────────────
Active Jobs: N
──────────────────────
Notifications: ON
Settings
──────────────────────
Restart Server
──────────────────────
Exit
```

### 3.3 Tray Interaction Model

| User Action | Result |
|-------------|--------|
| Single click | Open or focus main workspace window |
| Right click | Show context menu |
| Close main window (X) | Minimize to tray (do NOT exit) |
| Ctrl+W | Minimize to tray |
| Exit from tray menu | Actually quit NEXUS DESKTOP (server continues) |
| Double click tray | Open or focus main workspace window |

**Important:** Closing the NEXUS DESKTOP window does NOT stop NEXUS SERVER.
The server continues running as a Windows Service.

### 3.4 Windows Notifications

NEXUS DESKTOP uses Windows toast notifications for:
- Job completed (with result reference)
- Job failed (with error summary)
- Engine went offline
- Engine came back online
- Security event (login from new location)
- Server update available

Notifications appear in the Windows Action Center.
The user can mute notification categories in NEXUS Settings.

---

## 4. Main Window Layout

```
┌─────────────────────────────────────────────────────────────────────┐
│  NEXUS                                             [—] [□] [✕→tray]  │
├──────────┬──────────────────────────────────────────────────────────┤
│          │                                                           │
│  SIDEBAR │  MAIN CONTENT AREA                                       │
│          │                                                           │
│  ◉ Home  │  Varies by selected section                              │
│  ⚙ Engines│                                                          │
│  ▶ Jobs  │                                                           │
│  📋 Logs  │                                                           │
│  > Terminal│                                                         │
│  ⚑ Settings│                                                         │
│          │                                                           │
│  ─────── │                                                           │
│  ● Server│                                                           │
│  connected│                                                          │
│  User    │                                                           │
│  Logout  │                                                           │
└──────────┴──────────────────────────────────────────────────────────┘
```

The window is resizable, with a minimum size of 1024×640.
Window state (position, size) is persisted between sessions.

---

## 5. IPC Contract (Main ↔ Renderer)

The `contextBridge` exposes a typed `nexusAPI` object in the renderer:

```typescript
// Exposed via contextBridge (preload.ts)
interface NexusAPI {
  // Server communication
  api: {
    get(path: string): Promise<ApiResponse>;
    post(path: string, body: unknown): Promise<ApiResponse>;
    delete(path: string): Promise<ApiResponse>;
  };

  // Real-time events from server
  events: {
    on(event: string, callback: (data: unknown) => void): () => void;
    off(event: string, callback: (data: unknown) => void): void;
  };

  // Authentication
  auth: {
    getIdToken(): Promise<string | null>;
    logout(): Promise<void>;
  };

  // Native OS
  native: {
    notify(title: string, body: string): void;
    openExternal(url: string): void;
    getVersion(): string;
    checkForUpdates(): Promise<UpdateInfo | null>;
  };

  // Server management
  server: {
    getStatus(): Promise<ServerStatus>;
    restart(): Promise<void>;
  };
}
```

---

## 6. Authentication Flow in NEXUS DESKTOP

```
Renderer Process                   Main Process               NEXUS SERVER
─────────────                     ────────────               ────────────
1. Firebase signIn(email, pw)
   (Firebase Auth client SDK)

2. Get Firebase ID token
   (auto-refreshed every hour)

3. ipcRenderer.invoke('auth:getToken')
   ──────────────────────────────►
   Main process gets token
   Stores in Electron safeStorage
   ──────────────────────────────►  POST /api/v1/auth/verify
                                     (Firebase ID token)
                                     ◄────────────────────── 200 + session cookie
                                                              (httpOnly, secure)

4. All API calls via main process
   ──────────────────────────────►
   Main appends session cookie
   ──────────────────────────────►  Any /api/v1/* endpoint
                                     ◄────────────────────── Response

Token refresh: main process refreshes the Firebase ID token silently every 55 minutes.
If session expires: renderer shows re-login dialog.
```

---

## 7. Project Structure (Target)

```
nexus-desktop/
├── electron/
│   ├── main.ts              ← App entry point, window lifecycle
│   ├── tray.ts              ← System tray icon and menu
│   ├── preload.ts           ← contextBridge definitions
│   ├── ipc/                 ← IPC handler modules
│   │   ├── api.ts           ← Proxy API calls to NEXUS SERVER
│   │   ├── auth.ts          ← Firebase token management
│   │   ├── server.ts        ← Server start/stop/status
│   │   └── native.ts        ← Notifications, open external
│   ├── server-client.ts     ← HTTP + WebSocket client for NEXUS SERVER
│   ├── updater.ts           ← electron-updater
│   └── config.ts            ← User preferences store
├── renderer/
│   ├── index.html
│   └── src/
│       ├── App.tsx
│       ├── pages/           ← Dashboard, Engines, Jobs, Terminal, Settings
│       ├── components/      ← Shared UI components
│       ├── hooks/           ← useApi, useServerEvents, useAuth
│       ├── store/           ← Zustand state
│       └── styles/          ← Tailwind CSS
├── shared/
│   └── types/               ← TypeScript types shared between electron and renderer
├── package.json
├── electron-builder.yml
└── tsconfig.json
```

---

## 8. Build and Distribution

| Tool | Purpose |
|------|---------|
| Vite | Renderer build (fast HMR, ESM output) |
| electron-builder | Package + NSIS installer for Windows |
| electron-updater | Auto-update mechanism |
| electron-forge | Alternative if builder is insufficient |

**Installer output:** `NEXUS-Setup-0.1.0.exe` (NSIS-based)

**Code signing:** Required to avoid Windows SmartScreen warnings.
Owner needs an Authenticode code-signing certificate (EV certificate preferred).
See `NEXUS_SECURITY.md` for details.

---

## 9. NEXUS Terminal Panel

The NEXUS Terminal panel is a sandboxed, scoped terminal:

- Not a full system shell (no `cmd.exe` or `powershell.exe` passthrough)
- Displays NEXUS CLI command output in a styled terminal view (xterm.js)
- Accepts NEXUS CLI commands (`nexus status`, `nexus jobs`, `nexus engine leonidas health`)
- Job output streams live to the terminal
- Log tailing for engine logs (read-only)

**What it is NOT:** A general-purpose shell. No arbitrary command execution.
