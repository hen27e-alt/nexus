import type { ServerStatus, NexusEvent } from '@nexus/shared';

type StatusCallback = (status: ServerStatus) => void;
type EventCallback = (event: NexusEvent) => void;

export class ServerClient {
  private baseUrl: string;
  private wsUrl: string;
  private ws: WebSocket | null = null;
  private status: ServerStatus = { connected: false, version: null, uptime_sec: null };
  private onStatusChange: StatusCallback | null = null;
  private onEventReceived: EventCallback | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    this.wsUrl = baseUrl.replace('http://', 'ws://') + '/api/v1/events';
  }

  start(onStatusChange: StatusCallback): void {
    this.onStatusChange = onStatusChange;
    this.checkHealth();
    this.pollTimer = setInterval(() => this.checkHealth(), 10_000);
  }

  onEvent(cb: EventCallback): void {
    this.onEventReceived = cb;
  }

  getStatus(): ServerStatus {
    return this.status;
  }

  private async checkHealth(): Promise<void> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/health`, {
        signal: AbortSignal.timeout(5_000),
      });

      if (res.ok) {
        const data = await res.json() as { version: string; uptime_sec: number };
        const wasConnected = this.status.connected;

        this.status = {
          connected: true,
          version: data.version,
          uptime_sec: data.uptime_sec,
        };

        this.onStatusChange?.(this.status);

        if (!wasConnected) {
          this.connectWebSocket();
        }
      } else {
        this.setDisconnected();
      }
    } catch {
      this.setDisconnected();
    }
  }

  private setDisconnected(): void {
    const wasConnected = this.status.connected;
    this.status = { connected: false, version: null, uptime_sec: null };
    if (wasConnected) {
      this.onStatusChange?.(this.status);
      this.ws?.close();
      this.ws = null;
    }
  }

  private connectWebSocket(): void {
    if (this.ws) return;

    try {
      this.ws = new WebSocket(this.wsUrl);

      this.ws.onopen = () => {
        this.ws?.send(JSON.stringify({ type: 'subscribe', topics: ['jobs', 'engines', 'node'] }));
      };

      this.ws.onmessage = (event) => {
        try {
          const nexusEvent = JSON.parse(event.data as string) as NexusEvent;
          this.onEventReceived?.(nexusEvent);
        } catch {
          // ignore malformed
        }
      };

      this.ws.onclose = () => {
        this.ws = null;
        // Reconnect after 5s if still connected via HTTP
        this.reconnectTimer = setTimeout(() => {
          if (this.status.connected) {
            this.connectWebSocket();
          }
        }, 5_000);
      };

      this.ws.onerror = () => {
        this.ws?.close();
      };
    } catch {
      this.ws = null;
    }
  }

  destroy(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }
}
