import { app, BrowserWindow, ipcMain, shell, nativeTheme } from 'electron';
import path from 'path';
import { TrayManager } from './tray';
import { ServerClient } from './server-client';

const isDev = !app.isPackaged || process.env.NODE_ENV === 'development';

// Stable Windows identity is required for correct taskbar grouping and icon display.
app.setAppUserModelId('dev.nexusplatform.desktop');

let mainWindow: BrowserWindow | null = null;
let trayManager: TrayManager | null = null;
let serverClient: ServerClient | null = null;
let activeJobCount = 0;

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

  win.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      win.hide();
      trayManager?.showBalloon('NEXUS', 'NEXUS is running in the system tray.');
    }
  });

  win.once('ready-to-show', () => { win.show(); });

  if (isDev) {
    win.loadURL('http://localhost:5173');
    if (process.env.NEXUS_DEVTOOLS === '1') win.webContents.openDevTools();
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
      if (mainWindow?.isVisible()) mainWindow.focus();
      else { mainWindow?.show(); mainWindow?.focus(); }
    },
    () => { app.isQuitting = true; app.quit(); }
  );

  serverClient.start((status) => {
    if (!status.connected) {
      activeJobCount = 0;
      trayManager?.updateActiveJobs(0);
    }
    trayManager?.updateServerStatus(status.connected);
    mainWindow?.webContents.send('server:status', status);
  });

  serverClient.onEvent((event) => {
    mainWindow?.webContents.send('server:event', event);

    if (event.type === 'engine.health') {
      mainWindow?.webContents.send('engine:health', event.payload);
    }

    if (event.type === 'job.created') {
      activeJobCount++;
      trayManager?.updateActiveJobs(activeJobCount);
    } else if (event.type === 'job.completed' || event.type === 'job.failed') {
      activeJobCount = Math.max(0, activeJobCount - 1);
      trayManager?.updateActiveJobs(activeJobCount);
    }

    if (
      event.type === 'job.created' ||
      event.type === 'job.started' ||
      event.type === 'job.progress' ||
      event.type === 'job.completed' ||
      event.type === 'job.failed'
    ) {
      mainWindow?.webContents.send('job:update', event);
    }

    if (event.type === 'node.resources') {
      mainWindow?.webContents.send('node:resources', event.payload);
    }

    if (event.type === 'channel.event') {
      mainWindow?.webContents.send('channel:event', event.payload);
    }
  });
});

app.on('window-all-closed', () => { /* keep alive in system tray */ });
app.on('activate', () => { mainWindow?.show(); mainWindow?.focus(); });

ipcMain.handle('server:get-status', () => serverClient?.getStatus() ?? { connected: false, version: null, uptime_sec: null });
ipcMain.handle('server:restart', async () => ({ success: false, message: 'Server restart not yet implemented' }));
ipcMain.handle('native:open-external', (_event, url: string) => {
  if (url.startsWith('https://') || url.startsWith('http://localhost')) shell.openExternal(url);
});
ipcMain.handle('native:get-version', () => app.getVersion());

declare global {
  namespace Electron {
    interface App { isQuitting: boolean; }
  }
}
app.isQuitting = false;
