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

export const serverApi = {
  engines: {
    list: () => apiFetch<{ data: EngineInfo[] }>('/engines').then((r) => r.data),
    get: (id: string) => apiFetch<{ data: EngineInfo }>(`/engines/${id}`).then((r) => r.data),
    healthHistory: (id: string) =>
      apiFetch<{ data: Array<{ status: string; latencyMs: number; checkedAt: string }> }>(
        `/engines/${id}/health`
      ).then((r) => r.data),
  },
  auth: {
    me: () => apiFetch<{ data: { user: { uid: string; email: string; role: string } } }>('/auth/me').then((r) => r.data.user),
  },
};
