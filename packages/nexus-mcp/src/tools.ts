/**
 * NEXUS MCP — Shared tool definitions and handlers
 * Imported by both STDIO (index.ts) and HTTP (http-server.ts) transports.
 * Single source of truth: tool logic lives here, not duplicated per transport.
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { validateEngineId } from './security.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';

// ─── Config ──────────────────────────────────────────────────────────────────

export const API_BASE = process.env.NEXUS_API_URL ?? 'http://127.0.0.1:7700/api/v1';
const PROJECT_ROOT = process.env.NEXUS_PROJECT_ROOT ?? path.resolve(__dirname, '../../..');

/** Header injected on every backend proxy request so remoteMcpGuard can enforce the allowlist. */
export const REMOTE_MCP_HEADER = { 'X-Nexus-Source': 'remote-mcp' } as const;

// ─── HTTP helper ─────────────────────────────────────────────────────────────

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  status?: number;
}

export async function apiPost<T>(endpoint: string, body: unknown, extraHeaders?: Record<string, string>): Promise<ApiResult<T>> {
  try {
    const url = `${API_BASE}${endpoint}`;
    const res = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}`, status: res.status };
    }
    const data = await res.json() as { data?: T };
    return { ok: true, data: data.data ?? (data as T) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Cannot reach NEXUS server at ${API_BASE}: ${msg}` };
  }
}

export async function apiGet<T>(endpoint: string, extraHeaders?: Record<string, string>): Promise<ApiResult<T>> {
  try {
    const url = `${API_BASE}${endpoint}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: extraHeaders,
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}`, status: res.status };
    }
    const body = await res.json() as { data?: T };
    return { ok: true, data: body.data ?? (body as T) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Cannot reach NEXUS server at ${API_BASE}: ${msg}` };
  }
}

export function text(value: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

export function errorText(msg: string): { content: Array<{ type: 'text'; text: string }>; isError: true } {
  return { content: [{ type: 'text', text: msg }], isError: true };
}

// ─── Tool definitions ─────────────────────────────────────────────────────────

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
} as const;

export const TOOLS: Tool[] = [
  {
    name: 'nexus_get_status',
    description: 'Get overall NEXUS platform status: backend availability, version and uptime.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: 'nexus_list_engines',
    description: 'List all registered AI engines with their configuration and health status.',
    inputSchema: {
      type: 'object',
      properties: {
        status_filter: {
          type: 'string',
          description: 'Filter by operationalStatus: online | offline | unconfigured | all (default: all)',
          enum: ['all', 'online', 'offline', 'unconfigured'],
        },
      },
      required: [],
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: 'nexus_list_jobs',
    description: 'List jobs with optional filters. Returns current, completed and failed jobs.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          description: 'Filter by job status: pending | running | completed | failed | cancelled | all (default: all)',
        },
        engine_id: {
          type: 'string',
          description: 'Filter by engine ID (alphanumeric, hyphen, underscore; max 64 chars)',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of jobs to return (default: 50, max: 200)',
        },
      },
      required: [],
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: 'nexus_get_health',
    description: 'Get health status for all engines or a specific engine. Includes Health Scheduler status.',
    inputSchema: {
      type: 'object',
      properties: {
        engine_id: {
          type: 'string',
          description: 'Engine ID to get detailed health history for (alphanumeric, hyphen, underscore; max 64 chars)',
        },
      },
      required: [],
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: 'nexus_get_logs',
    description: 'Get recent audit log entries. Includes actions, errors and authentication events.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          description: 'Number of log entries to return (default: 30, max: 100)',
        },
        action_filter: {
          type: 'string',
          description: 'Filter by action prefix e.g. "auth.", "job.", "engine."',
        },
      },
      required: [],
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: 'nexus_get_project_info',
    description: 'Get repository information: active branch, recent commit count, project structure and development phase.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: 'nexus_get_diagnostics',
    description: 'Run diagnostics: check connectivity, configuration problems, engine integration status and known issues.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: READ_ONLY_ANNOTATIONS,
  },

  // ─── Home Network tools ──────────────────────────────────────────────────────
  {
    name: 'home_network_scan',
    description: 'Scan the local home network and return all discovered devices with vendor, type, and room assignment. Triggers a live discovery (ping + ARP + SSDP). Takes up to 60 seconds.',
    inputSchema: {
      type: 'object',
      properties: {
        subnet: { type: 'string', description: 'Subnet to scan e.g. 192.168.7.0/24 (auto-detected if omitted)' },
      },
      required: [],
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'home_network_devices',
    description: 'Return current network overview (interfaces, gateway, rooms) without triggering a full scan.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'home_network_topology',
    description: 'Return the home network topology: local interfaces, gateway IP, and all room assignments.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'home_network_device_details',
    description: 'Get full details for a specific device: open ports, services, DNS hostname and ping diagnostics.',
    inputSchema: {
      type: 'object',
      properties: {
        ip: { type: 'string', description: 'IP address of the device e.g. 192.168.7.1' },
        include_traceroute: { type: 'boolean', description: 'Include traceroute (slower, default false)' },
      },
      required: ['ip'],
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'home_network_health',
    description: 'Get the health status of the HOME INSPECTOR engine.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'home_network_assign_room',
    description: 'Assign a network device (by IP) to a named room. Pass empty string to clear the assignment.',
    inputSchema: {
      type: 'object',
      properties: {
        ip: { type: 'string', description: 'IP address of the device' },
        room: { type: 'string', description: 'Room name e.g. Living Room, Bedroom, Kids Room (empty to remove)' },
      },
      required: ['ip', 'room'],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'sensing_status',
    description: 'Get the status of the HOME SENSING agent (running, devices discovered, link quality).',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'sensing_start',
    description: 'Start the live HOME SENSING agent (network traffic + device discovery).',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: { readOnlyHint: false },
  },
  {
    name: 'sensing_stop',
    description: 'Stop the HOME SENSING agent.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: { readOnlyHint: false },
  },
  {
    name: 'sensing_devices',
    description: 'Get a list of discovered devices on the home network.',
    inputSchema: { type: 'object', properties: {}, required: [] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'sensing_traffic',
    description: 'Get real-time network traffic data (bytes/rates per interface).',
    inputSchema: {
      type: 'object',
      properties: {
        interface: { type: 'string', description: 'Network interface name (optional)' },
        limit: { type: 'number', description: 'Number of samples (default 60)' },
      },
      required: [],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'sensing_events',
    description: 'Get the recent sensing event log (device joined/left, link quality changes).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of events (default 50)' },
      },
      required: [],
    },
    annotations: { readOnlyHint: true },
  },
];

/** Names of all approved read-only tools — the HTTP transport enforces this list server-side. */
export const READ_ONLY_TOOL_NAMES = new Set(
  TOOLS.filter((t) => t.annotations && (t.annotations as { readOnlyHint?: boolean }).readOnlyHint !== false).map((t) => t.name),
);

// ─── Tool handlers ────────────────────────────────────────────────────────────

export async function handleGetStatus(extraHeaders?: Record<string, string>) {
  const result = await apiGet<{
    status: string;
    version: string;
    uptime_sec: number;
  }>('/health', extraHeaders);

  if (!result.ok) {
    return errorText(`NEXUS server unreachable: ${result.error}`);
  }

  const versionResult = await apiGet<{ version: string; minDesktopVersion: string }>('/version', extraHeaders);

  return text({
    platform: 'NEXUS',
    backend: {
      url: API_BASE,
      reachable: true,
      status: result.data?.status,
      version: result.data?.version,
      uptime_seconds: result.data?.uptime_sec,
    },
    ...(versionResult.ok ? { build: versionResult.data } : {}),
  });
}

export async function handleListEngines(args: { status_filter?: string }, extraHeaders?: Record<string, string>) {
  const result = await apiGet<Array<{
    id: string;
    name: string;
    description: string;
    version: string;
    integrationStatus: string;
    operationalStatus: string;
    lastHealthCheck: string | null;
    healthLatencyMs: number | null;
    capabilities: unknown[];
  }>>('/engines', extraHeaders);

  if (!result.ok) return errorText(result.error!);

  let engines = result.data ?? [];
  const filter = args.status_filter ?? 'all';
  if (filter !== 'all') {
    engines = engines.filter((e) => e.operationalStatus === filter);
  }

  return text({
    total: result.data?.length ?? 0,
    filtered: engines.length,
    filter,
    engines: engines.map((e) => ({
      id: e.id,
      name: e.name,
      description: e.description,
      version: e.version,
      integration_status: e.integrationStatus,
      operational_status: e.operationalStatus,
      last_health_check: e.lastHealthCheck,
      health_latency_ms: e.healthLatencyMs,
      capabilities_count: Array.isArray(e.capabilities) ? e.capabilities.length : 0,
    })),
  });
}

export async function handleListJobs(args: { status?: string; engine_id?: string; limit?: number }, extraHeaders?: Record<string, string>) {
  if (args.engine_id !== undefined && !validateEngineId(args.engine_id)) {
    return errorText('Invalid engine_id: must contain only alphanumeric characters, hyphens or underscores (max 64 chars)');
  }

  const qs = new URLSearchParams();
  if (args.status && args.status !== 'all') qs.set('status', args.status);
  if (args.engine_id) qs.set('engineId', args.engine_id);
  qs.set('limit', String(Math.min(args.limit ?? 50, 200)));

  const result = await apiGet<Array<{
    id: string;
    engineId: string;
    jobType: string;
    status: string;
    requestedBy: string;
    progress: number | null;
    errorCode: string | null;
    errorMessage: string | null;
    submittedAt: string;
    completedAt: string | null;
  }>>(`/jobs?${qs.toString()}`, extraHeaders);

  if (!result.ok) return errorText(result.error!);

  const jobs = result.data ?? [];
  const byStatus: Record<string, number> = {};
  for (const j of jobs) {
    byStatus[j.status] = (byStatus[j.status] ?? 0) + 1;
  }

  return text({
    total: jobs.length,
    by_status: byStatus,
    jobs: jobs.map((j) => ({
      id: j.id,
      engine_id: j.engineId,
      type: j.jobType,
      status: j.status,
      requested_by: j.requestedBy,
      progress: j.progress,
      error: j.errorCode ? `${j.errorCode}: ${j.errorMessage}` : null,
      submitted_at: j.submittedAt,
      completed_at: j.completedAt,
    })),
  });
}

export async function handleGetHealth(args: { engine_id?: string }, extraHeaders?: Record<string, string>) {
  if (args.engine_id !== undefined) {
    if (!validateEngineId(args.engine_id)) {
      return errorText('Invalid engine_id: must contain only alphanumeric characters, hyphens or underscores (max 64 chars)');
    }

    const history = await apiGet<Array<{
      status: string;
      latencyMs: number;
      checkedAt: string;
      error: string | null;
    }>>(`/engines/${args.engine_id}/health`, extraHeaders);
    if (!history.ok) return errorText(history.error!);
    const checks = history.data ?? [];
    return text({
      engine_id: args.engine_id,
      checks_returned: checks.length,
      latest: checks[0] ?? null,
      history: checks,
    });
  }

  const engines = await apiGet<Array<{
    id: string;
    name: string;
    operationalStatus: string;
    lastHealthCheck: string | null;
    healthLatencyMs: number | null;
  }>>('/engines', extraHeaders);

  if (!engines.ok) return errorText(engines.error!);
  const list = engines.data ?? [];

  return text({
    health_scheduler: 'running (60s interval)',
    engines: list.map((e) => ({
      id: e.id,
      name: e.name,
      status: e.operationalStatus,
      last_check: e.lastHealthCheck,
      latency_ms: e.healthLatencyMs,
    })),
  });
}

export async function handleGetLogs(args: { limit?: number; action_filter?: string }, extraHeaders?: Record<string, string>) {
  const statsResult = await apiGet<Record<string, Record<string, number>>>('/jobs/stats', extraHeaders);
  const healthResult = await apiGet<{ status: string; version: string; uptime_sec: number }>('/health', extraHeaders);

  const logs: Array<{ source: string; message: string }> = [];

  if (healthResult.ok && healthResult.data) {
    logs.push({
      source: 'health',
      message: `Server status: ${healthResult.data.status}, uptime: ${healthResult.data.uptime_sec}s`,
    });
  }

  if (statsResult.ok && statsResult.data) {
    const limit = Math.min(args.limit ?? 30, 100);
    for (const [engine, counts] of Object.entries(statsResult.data).slice(0, limit)) {
      const filter = args.action_filter;
      if (filter && !engine.includes(filter)) continue;
      logs.push({ source: `jobs.${engine}`, message: JSON.stringify(counts) });
    }
  }

  return text({
    note: 'Audit log API not yet exposed as HTTP endpoint — returning available telemetry',
    log_entries: logs,
    total: logs.length,
  });
}

export function handleGetProjectInfo() {
  const info: Record<string, unknown> = {
    project: 'NEXUS Platform',
    // B3: filesystem path omitted — do not expose local paths
  };

  try {
    info.git = {
      branch: execSync('git rev-parse --abbrev-ref HEAD', { cwd: PROJECT_ROOT, encoding: 'utf8' }).trim(),
      commit: execSync('git rev-parse --short HEAD', { cwd: PROJECT_ROOT, encoding: 'utf8' }).trim(),
      recent_commits_count: execSync('git rev-list --count HEAD', { cwd: PROJECT_ROOT, encoding: 'utf8' }).trim(),
      status: execSync('git status --short', { cwd: PROJECT_ROOT, encoding: 'utf8' }).trim() || 'clean',
    };
  } catch {
    info.git = { error: 'git not available or not a git repository' };
  }

  try {
    const wsYaml = fs.readFileSync(path.join(PROJECT_ROOT, 'pnpm-workspace.yaml'), 'utf8');
    info.workspace = {
      packages: wsYaml.match(/- '([^']+)'/g)?.map((m) => m.replace(/- '|'/g, '')) ?? [],
    };
  } catch {
    info.workspace = null;
  }

  try {
    const readme = fs.readFileSync(path.join(PROJECT_ROOT, 'README.md'), 'utf8');
    const phaseMatch = readme.match(/phase[:\s]+([^\n]+)/i);
    if (phaseMatch) info.current_phase = phaseMatch[1].trim();
  } catch {
    info.current_phase = 'unknown';
  }

  info.config_files = [
    'pnpm-workspace.yaml',
    'tsconfig.base.json',
    '.gitignore',
    'firebase.json',
    'DEVELOPER_SETUP.md',
  ].filter((f) => {
    try { fs.accessSync(path.join(PROJECT_ROOT, f)); return true; } catch { return false; }
  });

  return text(info);
}

export async function handleGetDiagnostics(extraHeaders?: Record<string, string>) {
  const diagnostics: Array<{
    check: string;
    status: 'ok' | 'warn' | 'error';
    detail: string;
  }> = [];

  const health = await apiGet<{ status: string }>('/health', extraHeaders);
  diagnostics.push({
    check: 'backend_connectivity',
    status: health.ok ? 'ok' : 'error',
    detail: health.ok ? 'Server reachable' : (health.error ?? 'unreachable'),
  });

  if (health.ok) {
    const engines = await apiGet<Array<{ id: string; operationalStatus: string; integrationStatus: string }>>('/engines', extraHeaders);
    if (engines.ok && engines.data) {
      const unconfigured = engines.data.filter((e) => e.operationalStatus === 'unconfigured');
      const planned = engines.data.filter((e) => e.integrationStatus === 'planned');
      diagnostics.push({
        check: 'engine_configuration',
        status: unconfigured.length > 0 ? 'warn' : 'ok',
        detail: unconfigured.length === 0
          ? `All ${engines.data.length} engines configured`
          : `${unconfigured.length} of ${engines.data.length} engine(s) not yet configured`,
      });
      if (planned.length > 0) {
        diagnostics.push({
          check: 'engine_integration_planned',
          status: 'warn',
          detail: `${planned.length} engine(s) in planned state — requires API URL and secret`,
        });
      }
    }
  }

  const missingRequired = (['NEXUS_SESSION_SECRET', 'NEXUS_DEV_MODE'] as const)
    .filter((k) => !process.env[k]);
  diagnostics.push({
    check: 'required_env_vars',
    status: missingRequired.length > 0 ? 'warn' : 'ok',
    detail: missingRequired.length === 0
      ? 'All required env vars present'
      : 'Some required env vars missing (server may still work in dev mode)',
  });

  // B2: count only — no names or values of secret vars
  const secretVarCount = 3;
  const configuredSecrets = (['NEXUS_ENGINE_SECRET_LEONIDAS', 'NEXUS_ENGINE_SECRET_ZOULA', 'NEXUS_ENGINE_SECRET_ALPHA'] as const)
    .filter((k) => !!process.env[k]).length;
  diagnostics.push({
    check: 'engine_secrets',
    status: configuredSecrets === secretVarCount ? 'ok' : 'warn',
    detail: `${configuredSecrets} of ${secretVarCount} engine secrets configured`,
  });

  const firebaseConfigured = !!process.env['NEXUS_FIREBASE_PROJECT_ID'] || !!process.env['NEXUS_FIREBASE_SA_PATH'];
  diagnostics.push({
    check: 'firebase_config',
    status: firebaseConfigured ? 'ok' : 'warn',
    detail: firebaseConfigured ? 'Firebase config present' : 'Firebase config not set (dev mode only)',
  });

  const devMode = process.env.NEXUS_DEV_MODE === 'true';
  diagnostics.push({
    check: 'dev_mode',
    status: devMode ? 'warn' : 'ok',
    detail: devMode ? 'DEV_MODE enabled — remote HTTP MCP access is blocked' : 'Production auth mode',
  });

  if (health.ok) {
    const stats = await apiGet<Record<string, Record<string, number>>>('/jobs/stats', extraHeaders);
    if (stats.ok && stats.data) {
      let totalFailed = 0;
      for (const counts of Object.values(stats.data)) {
        totalFailed += counts['failed'] ?? 0;
      }
      diagnostics.push({
        check: 'failed_jobs',
        status: totalFailed > 0 ? 'warn' : 'ok',
        detail: totalFailed === 0 ? 'No failed jobs' : `${totalFailed} failed job(s) in database`,
      });
    }
  }

  const errors = diagnostics.filter((d) => d.status === 'error');
  const warnings = diagnostics.filter((d) => d.status === 'warn');

  return text({
    summary: {
      total_checks: diagnostics.length,
      errors: errors.length,
      warnings: warnings.length,
      ok: diagnostics.length - errors.length - warnings.length,
      overall: errors.length > 0 ? 'ERROR' : warnings.length > 0 ? 'WARN' : 'OK',
    },
    diagnostics,
  });
}


// ─── Home Network handlers ───────────────────────────────────────────────────

interface HomeJobResult {
  id: string;
  status: string;
  resultRef?: string | null;
  errorMessage?: string | null;
}

async function submitAndPoll(engineId: string, jobType: string, payload: Record<string, unknown>, extraHeaders?: Record<string, string>, maxWaitMs = 90000): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const submit = await apiPost<{ jobId: string }>('/jobs', { engineId, jobType, payload }, extraHeaders);
  if (!submit.ok || !submit.data) return { ok: false, error: submit.error ?? 'Failed to submit job' };
  const jobId = submit.data.jobId;
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000));
    const status = await apiGet<HomeJobResult>(`/jobs/${jobId}`, extraHeaders);
    if (!status.ok || !status.data) return { ok: false, error: status.error ?? 'Failed to poll job' };
    const job = status.data;
    if (job.status === 'completed') {
      return { ok: true, data: job.resultRef ? JSON.parse(job.resultRef) : {} };
    }
    if (job.status === 'failed' || job.status === 'cancelled') {
      return { ok: false, error: job.errorMessage ?? `Job ${job.status}` };
    }
  }
  return { ok: false, error: `Timed out waiting for job ${jobId}` };
}

export async function handleHomeNetworkScan(args: { subnet?: string }, extraHeaders?: Record<string, string>) {
  const result = await submitAndPoll('home-inspector', 'network.discover', { subnet: args.subnet }, extraHeaders);
  if (!result.ok) return errorText(result.error);
  return text(result.data);
}

export async function handleHomeNetworkDevices(extraHeaders?: Record<string, string>) {
  const result = await submitAndPoll('home-inspector', 'network.overview', {}, extraHeaders, 10000);
  if (!result.ok) return errorText(result.error);
  return text(result.data);
}

export async function handleHomeNetworkTopology(extraHeaders?: Record<string, string>) {
  const result = await submitAndPoll('home-inspector', 'network.overview', {}, extraHeaders, 10000);
  if (!result.ok) return errorText(result.error);
  return text(result.data);
}

export async function handleHomeNetworkDeviceDetails(args: { ip: string; include_traceroute?: boolean }, extraHeaders?: Record<string, string>) {
  if (!args.ip) return errorText('ip is required');
  const [inspectResult, diagResult] = await Promise.all([
    submitAndPoll('home-inspector', 'device.inspect', { ip: args.ip }, extraHeaders, 30000),
    submitAndPoll('home-inspector', 'device.diagnose', { ip: args.ip, includeTraceroute: args.include_traceroute ?? false }, extraHeaders, 60000),
  ]);
  return text({
    ip: args.ip,
    ports: inspectResult.ok ? inspectResult.data : { error: (inspectResult as { ok: false; error: string }).error },
    diagnostics: diagResult.ok ? diagResult.data : { error: (diagResult as { ok: false; error: string }).error },
  });
}

export async function handleHomeNetworkHealth(extraHeaders?: Record<string, string>) {
  const result = await apiGet('/engines/home-inspector/health', extraHeaders);
  if (!result.ok) return errorText(result.error ?? 'Failed to get health');
  return text(result.data);
}

export async function handleHomeNetworkAssignRoom(args: { ip: string; room: string }, extraHeaders?: Record<string, string>) {
  if (!args.ip) return errorText('ip is required');
  const result = await submitAndPoll('home-inspector', 'room.assign', { ip: args.ip, room: args.room }, extraHeaders, 10000);
  if (!result.ok) return errorText(result.error);
  return text(result.data);
}


// ─── Sensing tools ────────────────────────────────────────────────────────────

export async function handleSensingStatus(extraHeaders?: Record<string, string>) {
  const result = await apiGet('/sensing/status', extraHeaders);
  if (!result.ok) return errorText(result.error ?? 'Sensing engine unreachable');
  return text(result.data);
}

export async function handleSensingStart(extraHeaders?: Record<string, string>) {
  const result = await apiPost('/sensing/start', {}, extraHeaders);
  if (!result.ok) return errorText(result.error ?? 'Failed to start sensing');
  return text({ ok: true, message: 'Sensing started' });
}

export async function handleSensingStop(extraHeaders?: Record<string, string>) {
  const result = await apiPost('/sensing/stop', {}, extraHeaders);
  if (!result.ok) return errorText(result.error ?? 'Failed to stop sensing');
  return text({ ok: true, message: 'Sensing stopped' });
}

export async function handleSensingDevices(extraHeaders?: Record<string, string>) {
  const result = await apiGet('/sensing/devices', extraHeaders);
  if (!result.ok) return errorText(result.error ?? 'Sensing engine unreachable');
  return text(result.data);
}

export async function handleSensingTraffic(args: { interface?: string; limit?: number }, extraHeaders?: Record<string, string>) {
  const qs = new URLSearchParams();
  if (args.interface) qs.set('interface', args.interface);
  if (args.limit) qs.set('limit', String(args.limit));
  const path = `/sensing/traffic${qs.toString() ? '?' + qs.toString() : ''}`;
  const result = await apiGet(path, extraHeaders);
  if (!result.ok) return errorText(result.error ?? 'Sensing engine unreachable');
  return text(result.data);
}

export async function handleSensingEvents(args: { limit?: number }, extraHeaders?: Record<string, string>) {
  const path = `/sensing/events${args.limit ? '?limit=' + args.limit : ''}`;
  const result = await apiGet(path, extraHeaders);
  if (!result.ok) return errorText(result.error ?? 'Sensing engine unreachable');
  return text(result.data);
}

// ─── Unified dispatch ─────────────────────────────────────────────────────────

/**
 * Dispatch a tool call by name.
 * extraHeaders is injected on backend requests (used by HTTP transport to tag requests as remote-mcp).
 */
export async function callTool(name: string, args: Record<string, unknown>, extraHeaders?: Record<string, string>): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: true }> {
  switch (name) {
    case 'nexus_get_status':
      return handleGetStatus(extraHeaders);
    case 'nexus_list_engines':
      return handleListEngines(args as { status_filter?: string }, extraHeaders);
    case 'nexus_list_jobs':
      return handleListJobs(args as { status?: string; engine_id?: string; limit?: number }, extraHeaders);
    case 'nexus_get_health':
      return handleGetHealth(args as { engine_id?: string }, extraHeaders);
    case 'nexus_get_logs':
      return handleGetLogs(args as { limit?: number; action_filter?: string }, extraHeaders);
    case 'nexus_get_project_info':
      return handleGetProjectInfo();
    case 'nexus_get_diagnostics':
      return handleGetDiagnostics(extraHeaders);
    case 'home_network_scan':
      return handleHomeNetworkScan(args as { subnet?: string }, extraHeaders);
    case 'home_network_devices':
      return handleHomeNetworkDevices(extraHeaders);
    case 'home_network_topology':
      return handleHomeNetworkTopology(extraHeaders);
    case 'home_network_device_details':
      return handleHomeNetworkDeviceDetails(args as { ip: string; include_traceroute?: boolean }, extraHeaders);
    case 'home_network_health':
      return handleHomeNetworkHealth(extraHeaders);
    case 'home_network_assign_room':
      return handleHomeNetworkAssignRoom(args as { ip: string; room: string }, extraHeaders);
    case 'sensing_status':
      return handleSensingStatus(extraHeaders);
    case 'sensing_start':
      return handleSensingStart(extraHeaders);
    case 'sensing_stop':
      return handleSensingStop(extraHeaders);
    case 'sensing_devices':
      return handleSensingDevices(extraHeaders);
    case 'sensing_traffic':
      return handleSensingTraffic(args as { interface?: string; limit?: number }, extraHeaders);
    case 'sensing_events':
      return handleSensingEvents(args as { limit?: number }, extraHeaders);
    default:
      return errorText(`Unknown tool: ${name}`);
  }
}
