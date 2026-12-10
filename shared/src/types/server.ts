export interface ServerHealth {
  status: 'ok' | 'degraded' | 'error';
  version: string;
  uptime_sec: number;
}

export interface ServerVersion {
  version: string;
  minDesktopVersion: string;
}

export interface ServerStatus {
  connected: boolean;
  version: string | null;
  uptime_sec: number | null;
}
