const BASE = 'http://127.0.0.1:7700/api/v1';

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
};
