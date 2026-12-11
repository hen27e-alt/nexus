// In Electron: window.nexusAPI is defined (preload bridge) — use absolute URL.
// In browser via Tailscale: window.nexusAPI is undefined — use relative path
// so Vite's proxy forwards the request to the Windows backend.
const BASE = typeof window !== 'undefined' && 'nexusAPI' in window
  ? 'http://127.0.0.1:7700/api/v1'
  : '/api/v1';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

  if (res.status === 401) throw Object.assign(new Error('Unauthorized'), { status: 401 });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export interface EngineInfo {
  id: string;
  name: string;
  description: string;
  version: string;
  integrationStatus: string;
  operationalStatus: string;
  lastHealthCheck: string | null;
  healthLatencyMs: number | null;
  capabilities: Array<{ id: string; displayName: string; supported: boolean }>;
}

export interface JobInfo {
  id: string;
  engineId: string;
  jobType: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  requestedBy: string;
  correlationId: string;
  progress: number | null;
  progressMessage: string | null;
  resultRef: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  submittedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface SubmitJobRequest {
  engineId: string;
  jobType: string;
  payload?: Record<string, unknown>;
  correlationId?: string;
}

export const serverApi = {
  engines: {
    list: () => apiFetch<{ data: EngineInfo[] }>('/engines').then((r) => r.data),
    get: (id: string) => apiFetch<{ data: EngineInfo }>(`/engines/${id}`).then((r) => r.data),
    healthHistory: (id: string) =>
      apiFetch<{ data: Array<{ status: string; latencyMs: number; checkedAt: string }> }>(
        `/engines/${id}/health`
      ).then((r) => r.data),
  },
  jobs: {
    list: (filters?: { engineId?: string; status?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (filters?.engineId) qs.set('engineId', filters.engineId);
      if (filters?.status) qs.set('status', filters.status);
      if (filters?.limit) qs.set('limit', String(filters.limit));
      const q = qs.toString();
      return apiFetch<{ data: JobInfo[] }>(`/jobs${q ? `?${q}` : ''}`).then((r) => r.data);
    },
    get: (id: string) => apiFetch<{ data: JobInfo }>(`/jobs/${id}`).then((r) => r.data),
    submit: (req: SubmitJobRequest) =>
      apiFetch<{ data: { jobId: string; status: string } }>('/jobs', {
        method: 'POST',
        body: JSON.stringify(req),
      }).then((r) => r.data),
    cancel: (id: string) =>
      apiFetch<{ data: { success: boolean } }>(`/jobs/${id}`, { method: 'DELETE' }).then((r) => r.data),
    stats: () =>
      apiFetch<{ data: Record<string, Record<string, number>> }>('/jobs/stats').then((r) => r.data),
  },
  auth: {
    me: () =>
      apiFetch<{ data: { user: { uid: string; email: string; role: string } } }>('/auth/me').then((r) => r.data.user),
  },
  nodes: {
    list: () =>
      apiFetch<{ data: NodeInfo[] }>('/nodes').then((r) => r.data),
    get: (id: string) =>
      apiFetch<{ data: NodeInfo }>(`/nodes/${id}`).then((r) => r.data),
  },
  channels: {
    list: (filters?: { engineId?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (filters?.engineId) qs.set('engineId', filters.engineId);
      if (filters?.status) qs.set('status', filters.status);
      const q = qs.toString();
      return apiFetch<{ data: ChannelInfo[] }>(`/channels${q ? `?${q}` : ''}`).then((r) => r.data);
    },
    get: (id: string) =>
      apiFetch<{ data: ChannelInfo & { recentEvents: ChannelEventInfo[] } }>(`/channels/${id}`).then((r) => r.data),
    create: (body: { engineId: string; name: string; description?: string; config?: Record<string, unknown> }) =>
      apiFetch<{ data: ChannelInfo }>('/channels', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.data),
    update: (id: string, body: { description?: string; config?: Record<string, unknown>; status?: string }) =>
      apiFetch<{ data: ChannelInfo }>(`/channels/${id}`, { method: 'PATCH', body: JSON.stringify(body) }).then((r) => r.data),
    delete: (id: string) =>
      apiFetch<{ data: { ok: boolean } }>(`/channels/${id}`, { method: 'DELETE' }).then((r) => r.data),
  },
  stats: {
    overview: () =>
      apiFetch<any>('/stats/overview').then((r) => r),
    backups: () =>
      apiFetch<{ data: Array<{ name: string; sizeBytes: number; createdAt: string }> }>('/stats/backups').then((r) => r.data),
    triggerBackup: () =>
      apiFetch<{ ok: boolean }>('/stats/backups', { method: 'POST' }),
  },
};

export interface NodeInfo {
  id: string;
  name: string;
  hostname: string;
  version: string;
  status: 'online' | 'offline' | 'error';
  cpuPercent: number | null;
  memUsedMb: number | null;
  memTotalMb: number | null;
  activeJobs: number;
  registeredAt: string;
  lastSeenAt: string;
}

export interface ChannelInfo {
  id: string;
  engineId: string;
  name: string;
  description: string;
  config: Record<string, unknown>;
  status: 'active' | 'paused' | 'error';
  lastEventAt: string | null;
  eventCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelEventInfo {
  id: string;
  eventType: string;
  payload: Record<string, unknown>;
  source: string | null;
  receivedAt: string;
}
