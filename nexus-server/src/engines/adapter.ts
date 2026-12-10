export interface AdapterHealthResult {
  status: 'online' | 'offline' | 'degraded';
  latencyMs: number;
  version: string | null;
  error: string | null;
}

export interface AdapterCapabilities {
  engineId: string;
  capabilities: Array<{ id: string; displayName: string; supported: boolean }>;
  channels?: Array<{ id: string; displayName: string; platform: string; language: string; active: boolean }>;
}

export interface AdapterJobRef {
  engineJobId: string;
  status: string;
}

export interface AdapterJobStatus {
  engineJobId: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number | null;
  progressMessage: string | null;
  resultRef: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

const NEXUS_API_VERSION = '1.0';

export abstract class BaseEngineAdapter {
  constructor(
    protected readonly engineId: string,
    protected readonly baseUrl: string,
    protected readonly secret: string
  ) {}

  protected async request<T>(
    method: string,
    path: string,
    body?: unknown,
    timeoutMs = 10_000
  ): Promise<T> {
    const correlationId = crypto.randomUUID();
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.secret}`,
        'Content-Type': 'application/json',
        'X-Nexus-Request-Id': correlationId,
        'X-Nexus-API-Version': NEXUS_API_VERSION,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new EngineRequestError(this.engineId, response.status, text);
    }

    return response.json() as Promise<T>;
  }

  async checkHealth(): Promise<AdapterHealthResult> {
    const start = Date.now();
    try {
      // Use direct fetch (not this.request) so we can handle 503 "degraded" responses
      // without throwing. Timeout 20s — some engines (LEONIDAS) probe external deps.
      const response = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.secret}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(20_000),
      });
      const latencyMs = Date.now() - start;

      // 200 or 503 both carry a JSON body with { status }
      if (response.status === 200 || response.status === 503) {
        const data = await response.json() as { status?: string; version?: string };
        const s = data.status ?? '';
        const status = s === 'ok' ? 'online' : s === 'degraded' ? 'degraded' : 'offline';
        return { status, latencyMs, version: data.version ?? null, error: null };
      }

      // 401 / 403 → misconfigured token, report as degraded (not offline) with reason
      if (response.status === 401 || response.status === 403) {
        return { status: 'degraded', latencyMs, version: null, error: `HTTP ${response.status} — check engine token` };
      }

      return { status: 'offline', latencyMs, version: null, error: `HTTP ${response.status}` };
    } catch (err) {
      return {
        status: 'offline',
        latencyMs: Date.now() - start,
        version: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async getCapabilities(): Promise<AdapterCapabilities> {
    return this.request<AdapterCapabilities>('GET', '/capabilities');
  }

  async submitJob(nexusJobId: string, jobType: string, payload: unknown): Promise<AdapterJobRef> {
    return this.request<AdapterJobRef>('POST', '/jobs', { jobType, nexusJobId, payload });
  }

  async getJobStatus(engineJobId: string): Promise<AdapterJobStatus> {
    return this.request<AdapterJobStatus>('GET', `/jobs/${engineJobId}`);
  }

  async cancelJob(engineJobId: string): Promise<void> {
    await this.request('DELETE', `/jobs/${engineJobId}`);
  }
}

export class EngineRequestError extends Error {
  constructor(
    public readonly engineId: string,
    public readonly statusCode: number,
    public readonly body: string
  ) {
    super(`Engine ${engineId} returned HTTP ${statusCode}: ${body}`);
    this.name = 'EngineRequestError';
  }
}

export class StandardEngineAdapter extends BaseEngineAdapter {}
