/**
 * NEXUS NODE — local compute worker.
 * Registers with NEXUS SERVER, polls for jobs, processes built-in job types,
 * and sends periodic heartbeats with CPU/memory metrics.
 */

import os from 'os';
import { execSync } from 'child_process';

const SERVER_URL = process.env.NEXUS_SERVER_URL ?? 'http://127.0.0.1:7700';
const NODE_TOKEN = process.env.NEXUS_NODE_TOKEN ?? '';
const HEARTBEAT_INTERVAL_MS = 30_000;
const POLL_INTERVAL_MS = 5_000;
const ENGINE_ID = 'nexus-node';
const NODE_NAME = process.env.NEXUS_NODE_NAME ?? os.hostname();

const startTime = Date.now();

function log(msg: string): void {
  console.log(`[NEXUS NODE] ${new Date().toISOString()} ${msg}`);
}

function uptimeSec(): number {
  return Math.floor((Date.now() - startTime) / 1000);
}

function getCpuPercent(): number | null {
  try {
    const cpus = os.cpus();
    const totals = cpus.reduce(
      (acc, cpu) => {
        const total = Object.values(cpu.times).reduce((a, b) => a + b, 0);
        acc.total += total;
        acc.idle += cpu.times.idle;
        return acc;
      },
      { total: 0, idle: 0 }
    );
    return totals.total === 0 ? 0 : Math.round(((totals.total - totals.idle) / totals.total) * 100);
  } catch {
    return null;
  }
}

function getMemStats(): { memUsedMb: number; memTotalMb: number } {
  const totalMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeMb = Math.round(os.freemem() / (1024 * 1024));
  return { memTotalMb: totalMb, memUsedMb: totalMb - freeMb };
}

async function apiFetch(path: string, init?: RequestInit): Promise<unknown> {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  if (NODE_TOKEN) headers.set('Authorization', `Bearer ${NODE_TOKEN}`);

  const res = await fetch(`${SERVER_URL}/api/v1${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${body}`);
  }
  return res.json();
}

async function register(): Promise<void> {
  if (!NODE_TOKEN) {
    log('NEXUS_NODE_TOKEN not set — running in standalone mode (no server connection)');
    return;
  }
  await apiFetch('/nodes/register', {
    method: 'POST',
    body: JSON.stringify({ name: NODE_NAME, hostname: os.hostname(), version: '0.1.0' }),
  });
  log(`Registered with NEXUS SERVER as "${NODE_NAME}"`);
}

async function sendHeartbeat(): Promise<void> {
  if (!NODE_TOKEN) return;
  const { memUsedMb, memTotalMb } = getMemStats();
  await apiFetch('/nodes/heartbeat', {
    method: 'POST',
    body: JSON.stringify({
      cpuPercent: getCpuPercent(),
      memUsedMb,
      memTotalMb,
    }),
  });
}

interface PendingJob {
  id: string;
  jobType: string;
  payload: Record<string, unknown>;
  correlationId: string;
}

async function pollForWork(): Promise<PendingJob | null> {
  if (!NODE_TOKEN) return null;
  const res = await apiFetch(`/nodes/work?engineId=${ENGINE_ID}`) as { data: PendingJob | null };
  return res.data;
}

async function completeJob(jobId: string, resultRef?: string): Promise<void> {
  await apiFetch(`/nodes/work/${jobId}/complete`, {
    method: 'POST',
    body: JSON.stringify({ resultRef }),
  });
}

async function failJob(jobId: string, errorCode: string, errorMessage: string): Promise<void> {
  await apiFetch(`/nodes/work/${jobId}/fail`, {
    method: 'POST',
    body: JSON.stringify({ errorCode, errorMessage }),
  });
}

async function processJob(job: PendingJob): Promise<void> {
  log(`Processing job ${job.id} type=${job.jobType}`);

  try {
    switch (job.jobType) {
      case 'local.echo': {
        const message = (job.payload.message as string) ?? '(no message)';
        const result = JSON.stringify({ echo: message, timestamp: new Date().toISOString() });
        await completeJob(job.id, result);
        break;
      }

      case 'local.health': {
        const result = JSON.stringify({
          status: 'ok',
          uptimeSec: uptimeSec(),
          hostname: os.hostname(),
          platform: process.platform,
          nodeVersion: process.version,
        });
        await completeJob(job.id, result);
        break;
      }

      case 'local.info': {
        const { memUsedMb, memTotalMb } = getMemStats();
        const result = JSON.stringify({
          hostname: os.hostname(),
          platform: process.platform,
          arch: os.arch(),
          release: os.release(),
          cpuModel: os.cpus()[0]?.model ?? 'unknown',
          cpuCount: os.cpus().length,
          cpuPercent: getCpuPercent(),
          memUsedMb,
          memTotalMb,
          nodeVersion: process.version,
          uptimeSec: uptimeSec(),
          cwd: process.cwd(),
        });
        await completeJob(job.id, result);
        break;
      }

      case 'local.exec': {
        // Execute a shell command — requires explicit opt-in AND command allowlist
        if (process.env.NEXUS_NODE_ALLOW_EXEC !== '1') {
          await failJob(job.id, 'NOT_ALLOWED', 'local.exec requires NEXUS_NODE_ALLOW_EXEC=1');
          break;
        }
        const cmd = job.payload.command as string;
        if (!cmd || typeof cmd !== 'string') {
          await failJob(job.id, 'INVALID_PAYLOAD', 'command must be a non-empty string');
          break;
        }
        // Reject shell metacharacters to prevent injection — only simple commands allowed
        if (/[;&|`$<>\\!\n\r]/.test(cmd)) {
          await failJob(job.id, 'INVALID_COMMAND', 'command contains disallowed characters (shell metacharacters not permitted)');
          break;
        }
        // Restrict to an allowlist when NEXUS_NODE_EXEC_ALLOWLIST is set
        const allowlist = (process.env.NEXUS_NODE_EXEC_ALLOWLIST ?? '')
          .split(',')
          .map((entry) => entry.trim())
          .filter(Boolean);
        // Exact-command allowlisting only. Prefix matching would let an approved
        // executable (for example PowerShell) run arbitrary arguments.
        if (allowlist.length === 0 || !allowlist.includes(cmd)) {
          await failJob(job.id, 'NOT_ALLOWED', 'Command must exactly match an entry in NEXUS_NODE_EXEC_ALLOWLIST');
          break;
        }
        const output = execSync(cmd, { timeout: 30_000, encoding: 'utf8' });
        await completeJob(job.id, JSON.stringify({ output, exitCode: 0 }));
        break;
      }

      default:
        await failJob(job.id, 'UNSUPPORTED_JOB_TYPE', `Unknown job type: ${job.jobType}`);
    }

    log(`Job ${job.id} completed`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log(`Job ${job.id} failed: ${msg}`);
    await failJob(job.id, 'EXECUTION_ERROR', msg).catch(() => {});
  }
}

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let isPolling = false;

async function pollLoop(): Promise<void> {
  if (isPolling || !NODE_TOKEN) return;
  isPolling = true;
  try {
    const job = await pollForWork();
    if (job) await processJob(job);
  } catch (err) {
    // Server may be starting up — log quietly
    if (process.env.DEBUG === '1') log(`Poll error: ${err instanceof Error ? err.message : err}`);
  } finally {
    isPolling = false;
  }
}

async function main(): Promise<void> {
  log(`Starting NEXUS NODE v0.1.0 — name="${NODE_NAME}" server=${SERVER_URL}`);

  if (!NODE_TOKEN) {
    log('Running without server token. Set NEXUS_NODE_TOKEN to connect to NEXUS SERVER.');
  } else {
    // Attempt initial registration with retry
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        await register();
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log(`Registration attempt ${attempt}/5 failed: ${msg}`);
        if (attempt < 5) await new Promise((r) => setTimeout(r, 5_000));
        else log('Could not register — will retry on next restart.');
      }
    }

    heartbeatTimer = setInterval(async () => {
      try {
        await sendHeartbeat();
      } catch (err) {
        log(`Heartbeat failed: ${err instanceof Error ? err.message : err}`);
      }
    }, HEARTBEAT_INTERVAL_MS);

    pollTimer = setInterval(() => { pollLoop().catch(() => {}); }, POLL_INTERVAL_MS);
    log(`Polling for jobs every ${POLL_INTERVAL_MS / 1000}s, heartbeat every ${HEARTBEAT_INTERVAL_MS / 1000}s`);
  }

  log('NEXUS NODE ready.');
}

const shutdown = async (signal: string): Promise<void> => {
  log(`Received ${signal} — shutting down`);
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  if (pollTimer) clearInterval(pollTimer);
  process.exit(0);
};

process.on('SIGTERM', () => { shutdown('SIGTERM').catch(() => process.exit(0)); });
process.on('SIGINT', () => { shutdown('SIGINT').catch(() => process.exit(0)); });

main().catch((err) => {
  console.error('[NEXUS NODE] Fatal error:', err);
  process.exit(1);
});
