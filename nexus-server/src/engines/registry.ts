import { prisma } from '../db/client';
import type { Engine } from '@nexus/shared';

function parseEngine(row: {
  id: string; name: string; description: string; version: string;
  integrationStatus: string; operationalStatus: string;
  lastHealthCheck: Date | null; healthLatencyMs: number | null;
  capabilities: string;
}): Engine {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    version: row.version,
    integrationStatus: row.integrationStatus as Engine['integrationStatus'],
    operationalStatus: row.operationalStatus as Engine['operationalStatus'],
    lastHealthCheck: row.lastHealthCheck?.toISOString() ?? null,
    healthLatencyMs: row.healthLatencyMs,
    capabilities: JSON.parse(row.capabilities) as Engine['capabilities'],
  };
}

export async function getAllEngines(): Promise<Engine[]> {
  const rows = await prisma.engine.findMany({ orderBy: { name: 'asc' } });
  return rows.map(parseEngine);
}

export async function getEngine(id: string): Promise<Engine | null> {
  const row = await prisma.engine.findUnique({ where: { id } });
  return row ? parseEngine(row) : null;
}

export async function getActiveEngines() {
  return prisma.engine.findMany({
    where: { integrationStatus: 'active', NOT: { apiBaseUrl: '' } },
  });
}

export async function updateEngineHealth(
  engineId: string,
  status: string,
  latencyMs: number,
  version: string | null
) {
  await prisma.engine.update({
    where: { id: engineId },
    data: {
      operationalStatus: status,
      lastHealthCheck: new Date(),
      lastHealthSuccess: status === 'online',
      healthLatencyMs: latencyMs,
      ...(version ? { version } : {}),
    },
  });

  await prisma.healthCheck.create({
    data: { engineId, status, latencyMs, version },
  });
}
