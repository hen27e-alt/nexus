import { StandardEngineAdapter } from './adapter';
import { prisma } from '../db/client';

// Runtime registry: engineId → adapter instance
// Built lazily from env vars: NEXUS_ENGINE_SECRET_<ID> and NEXUS_<ID>_URL
const registry = new Map<string, StandardEngineAdapter>();

function buildAdapter(engineId: string, baseUrl: string): StandardEngineAdapter | null {
  const secret = process.env[`NEXUS_ENGINE_SECRET_${engineId.toUpperCase().replace(/-/g, '_')}`];
  if (!secret) return null;
  return new StandardEngineAdapter(engineId, baseUrl, secret);
}

export async function getAdapter(engineId: string): Promise<StandardEngineAdapter | null> {
  if (registry.has(engineId)) return registry.get(engineId)!;

  const engine = await prisma.engine.findUnique({ where: { id: engineId } });
  if (!engine || !engine.apiBaseUrl) return null;

  const adapter = buildAdapter(engineId, engine.apiBaseUrl);
  if (adapter) registry.set(engineId, adapter);
  return adapter;
}

// Call on engine URL/secret changes to force rebuild
export function invalidateAdapter(engineId: string) {
  registry.delete(engineId);
}

// Returns all engines that have a secret configured
export async function listConfiguredEngines(): Promise<string[]> {
  const engines = await prisma.engine.findMany({
    where: { integrationStatus: 'active' },
    select: { id: true },
  });
  return engines
    .map((e) => e.id)
    .filter((id) => !!process.env[`NEXUS_ENGINE_SECRET_${id.toUpperCase().replace(/-/g, '_')}`]);
}
