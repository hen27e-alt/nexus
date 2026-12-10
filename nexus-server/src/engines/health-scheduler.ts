import { getActiveEngines, updateEngineHealth } from './registry';
import { StandardEngineAdapter } from './adapter';
import { eventBus } from '../events/bus';
import { writeAuditLog } from '../audit/logger';

const CHECK_INTERVAL_MS = 60_000;

let timer: NodeJS.Timeout | null = null;

export function startHealthScheduler() {
  if (timer) return;
  runChecks();
  timer = setInterval(runChecks, CHECK_INTERVAL_MS);
  console.log('[health-scheduler] started (interval: 60s)');
}

export function stopHealthScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    console.log('[health-scheduler] stopped');
  }
}

async function runChecks() {
  let engines: Awaited<ReturnType<typeof getActiveEngines>>;
  try {
    engines = await getActiveEngines();
  } catch (err) {
    console.error('[health-scheduler] failed to load engines:', err);
    return;
  }

  for (const engine of engines) {
    const secret = process.env[`NEXUS_ENGINE_SECRET_${engine.id.toUpperCase().replace(/-/g, '_')}`];
    if (!secret) {
      console.warn(`[health-scheduler] no secret for engine ${engine.id} — skipping`);
      continue;
    }

    const adapter = new StandardEngineAdapter(engine.id, engine.apiBaseUrl, secret);
    checkEngine(engine.id, adapter);
  }
}

async function checkEngine(engineId: string, adapter: StandardEngineAdapter) {
  try {
    const result = await adapter.checkHealth();
    await updateEngineHealth(engineId, result.status, result.latencyMs, result.version);

    eventBus.publish({
      type: 'engine.health',
      timestamp: new Date().toISOString(),
      payload: {
        engineId,
        status: result.status,
        latencyMs: result.latencyMs,
        version: result.version,
        error: result.error,
      },
    });

    if (result.status !== 'online') {
      await writeAuditLog({
        action: 'engine.health.degraded',
        engineId,
        details: { status: result.status, error: result.error },
      });
    }
  } catch (err) {
    console.error(`[health-scheduler] error checking ${engineId}:`, err);
  }
}
