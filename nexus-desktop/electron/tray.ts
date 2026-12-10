import { Tray, Menu, nativeImage, Notification } from 'electron';
import path from 'path';

type TrayState = 'ok' | 'warn' | 'error' | 'starting';

export class TrayManager {
  private tray: Tray;
  private state: TrayState = 'starting';
  private serverConnected = false;
  private activeJobs = 0;
  private buildDir: string;
  private onOpen: () => void;
  private onExit: () => void;

  constructor(buildDir: string, onOpen: () => void, onExit: () => void) {
    this.buildDir = buildDir;
    this.onOpen = onOpen;
    this.onExit = onExit;

    const icon = this.loadIcon('starting');
    this.tray = new Tray(icon);
    this.tray.setToolTip('NEXUS — Starting...');

    this.tray.on('click', () => this.onOpen());
    this.tray.on('double-click', () => this.onOpen());

    this.refresh();
  }

  updateServerStatus(connected: boolean): void {
    this.serverConnected = connected;
    this.state = connected ? 'ok' : 'error';
    this.refresh();
  }

  updateActiveJobs(count: number): void {
    this.activeJobs = count;
    if (this.serverConnected) {
      this.state = count > 0 ? 'ok' : 'ok'; // pulse icon handled separately
    }
    this.refresh();
  }

  showBalloon(title: string, content: string): void {
    if (Notification.isSupported()) {
      new Notification({ title, body: content, silent: true }).show();
    }
  }

  private loadIcon(state: TrayState | 'pulse'): Electron.NativeImage {
    const iconMap: Record<string, string> = {
      ok: 'tray-ok.ico',
      warn: 'tray-warn.ico',
      error: 'tray-error.ico',
      starting: 'tray-starting.ico',
      pulse: 'tray-pulse.ico',
    };
    const filename = iconMap[state] ?? iconMap['starting'];
    const iconPath = path.join(this.buildDir, 'tray', filename);
    // Per-state artwork is optional. Always fall back to the branded app icon
    // so Windows never receives an invisible system-tray image.
    const stateIcon = nativeImage.createFromPath(iconPath);
    if (!stateIcon.isEmpty()) return stateIcon;

    const appIcon = nativeImage.createFromPath(path.join(this.buildDir, 'icon.ico'));
    if (!appIcon.isEmpty()) return appIcon.resize({ width: 32, height: 32 });

    // Last resort only; packaging should always include build/icon.ico.
    return nativeImage.createEmpty();
  }

  private refresh(): void {
    // Update icon
    const iconState = this.activeJobs > 0 ? 'pulse' : this.state;
    this.tray.setImage(this.loadIcon(iconState));

    // Update tooltip
    const statusText = this.serverConnected ? '● Running' : '✗ Unreachable';
    const tooltip = `NEXUS v0.1.0\nServer: ${statusText}${this.activeJobs > 0 ? `\nJobs: ${this.activeJobs} active` : ''}`;
    this.tray.setToolTip(tooltip);

    // Update context menu
    this.tray.setContextMenu(this.buildMenu());
  }

  private buildMenu(): Menu {
    const serverStatus = this.serverConnected ? '● Running' : '✗ Unreachable';

    return Menu.buildFromTemplate([
      {
        label: 'NEXUS  v0.1.0',
        enabled: false,
      },
      { type: 'separator' },
      {
        label: 'Open Workspace',
        click: () => this.onOpen(),
      },
      { type: 'separator' },
      {
        label: `Server:   ${serverStatus}`,
        enabled: false,
      },
      {
        label: `Active Jobs: ${this.activeJobs}`,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: 'Settings',
        click: () => {
          this.onOpen();
          // Phase 2: navigate to settings page
        },
      },
      { type: 'separator' },
      {
        label: 'Restart Server',
        enabled: this.serverConnected,
        click: () => {
          // Phase 2: implement
        },
      },
      { type: 'separator' },
      {
        label: 'Exit NEXUS Desktop',
        click: () => this.onExit(),
      },
    ]);
  }
}
