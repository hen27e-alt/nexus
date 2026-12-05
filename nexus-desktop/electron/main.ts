import { app, BrowserWindow, ipcMain, shell, nativeTheme } from 'electron';
import path from 'path';
import { TrayManager } from './tray';
import { ServerClient } from './server-client';

const isDev = process.env.NODE_ENV === 'development';

let mainWindow: BrowserWindow | null = null;
let trayManager: TrayManager | null = null;
let serverClient: ServerClient | null = null;

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 760,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    frame: true,
    backgroundColor: '#0a0f1e',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Minimize to tray instead of closing
  win.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      win.hide();
      trayManager?.showBalloon('NEXUS', 'NEXUS is running in the system tray.');
    }
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  if (isDev) {
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, '..', 'renderer', 'dist', 'index.html'));
  }

  return win;
}

app.on('ready', async () => {
  nativeTheme.themeSource = 'dark';

  serverClient = new ServerClient('http://127.0.0.1:7700');

  mainWindow = createWindow();

  trayManager = new TrayManager(
    path.join(__dirname, '..', 'build'),
    () => {
      // Open or focus main window
      if (mainWindow?.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow?.show();
        mainWindow?.focus();
      }
    },
    () => {
      // Exit NEXUS DESKTOP (not server — server continues)
      app.isQuitting = true;
      app.quit();
    }
  );

  // Connect to server and start watching status
  serverClient.start((status) => {
    trayManager?.updateServerStatus(status.connected);
    mainWindow?.webContents.send('server:status', status);
  });

  // Forward server events to renderer
  serverClient.onEvent((event) => {
    mainWindow?.webContents.send('server:event', event);

    // Forward engine health events on a dedicated channel for the Engines page
    if (event.type === 'engine.health') {
      mainWindow?.webContents.send('engine:health', event.payload);
    }
  });
});

app.on('window-all-closed', (e: Event) => {
  // Keep running — tray is still active
  e.preventDefault();
});

app.on('activate', () => {
  mainWindow?.show();
  mainWindow?.focus();
});

// IPC handlers
ipcMain.handle('server:get-status', () => serverClient?.getStatus() ?? { connected: false, version: null, uptime_sec: null });

ipcMain.handle('server:restart', async () => {
  return { success: false, message: 'Server restart not yet implemented' };
});

ipcMain.handle('native:open-external', (_event, url: string) => {
  // Only allow http/https
  if (url.startsWith('https://') || url.startsWith('http://localhost')) {
    shell.openExternal(url);
  }
});

ipcMain.handle('native:get-version', () => app.getVersion());

// Extend app type to track quit intent
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Electron {
    interface App {
      isQuitting: boolean;
    }
  }
}

app.isQuitting = false;
