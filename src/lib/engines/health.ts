import { getAdminDb } from "@/lib/firebase/admin";
import { createLeonidasAdapter, LEONIDAS_ENGINE_ID } from "./adapters/leonidas";
import { StandardEngineAdapter } from "./adapter";
import type { EngineRegistration, HealthCheckResult } from "@/types/engine";

// Server-side health check logic (runs in API routes / cron)
// Engine URLs and secrets never leave the server.

export async function checkEngineHealth(
  engine: Pick<EngineRegistration, "id" | "apiBaseUrl">
): Promise<HealthCheckResult> {
  const adapter = getAdapterForEngine(engine.id, engine.apiBaseUrl);
  return adapter.healthCheck();
}

export async function checkAllEngines(
  engines: Pick<EngineRegistration, "id" | "apiBaseUrl" | "integrationStatus">[]
): Promise<HealthCheckResult[]> {
  const active = engines.filter(
    (e) => e.integrationStatus !== "planned" && e.apiBaseUrl
  );

  const results = await Promise.allSettled(
    active.map((e) => checkEngineHealth(e))
  );

  return results.map((r, i) => {
    if (r.status === "fulfilled") return r.value;
    return {
      engineId: active[i].id,
      status: "offline" as const,
      latencyMs: 0,
      checkedAt: new Date(),
      version: null,
      error: r.reason instanceof Error ? r.reason.message : String(r.reason),
      rawResponse: null,
    };
  });
}

export async function persistHealthCheck(result: HealthCheckResult): Promise<void> {
  const db = getAdminDb();
  const batch = db.batch();

  // Write health check record
  const checkRef = db.collection("healthChecks").doc();
  batch.set(checkRef, {
    engineId: result.engineId,
    status: result.status,
    latencyMs: result.latencyMs,
    checkedAt: result.checkedAt.toISOString(),
    version: result.version,
    error: result.error,
  });

  // Update engine document
  const engineRef = db.collection("engines").doc(result.engineId);
  batch.update(engineRef, {
    operationalStatus: result.status,
    lastHealthCheck: result.checkedAt.toISOString(),
    lastHealthCheckSuccess: result.status === "online",
    healthCheckLatencyMs: result.latencyMs,
    updatedAt: new Date().toISOString(),
  });

  // Write audit log entry
  const auditRef = db.collection("auditLog").doc();
  batch.set(auditRef, {
    action: "engine.health_check",
    engineId: result.engineId,
    result: result.status,
    createdAt: new Date().toISOString(),
    system: true,
  });

  await batch.commit();
}

function getAdapterForEngine(engineId: string, baseUrl: string) {
  if (engineId === LEONIDAS_ENGINE_ID) {
    return createLeonidasAdapter(baseUrl);
  }
  return new StandardEngineAdapter({
    engineId,
    baseUrl,
    authToken: process.env[`NEXUS_ENGINE_SECRET_${engineId.toUpperCase()}`],
    timeoutMs: 10_000,
  });
}
