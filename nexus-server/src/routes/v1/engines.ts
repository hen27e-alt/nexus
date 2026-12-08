import type { FastifyPluginAsync } from 'fastify';
import { getAllEngines, getEngine } from '../../engines/registry';
import { requireAuth, requireRole } from '../../auth/middleware';
import { writeAuditLog } from '../../audit/logger';
import { prisma } from '../../db/client';

export const engineRoutes: FastifyPluginAsync = async (app) => {
  // GET /engines — list all engines
  app.get('/engines', { preHandler: [requireAuth] }, async (_req, reply) => {
    const engines = await getAllEngines();
    return reply.send({ data: engines });
  });

  // GET /engines/:id — single engine
  app.get('/engines/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const engine = await getEngine(id);
    if (!engine) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Engine not found' } });
    }
    return reply.send({ data: engine });
  });

  // GET /engines/:id/health — last 20 health checks
  app.get('/engines/:id/health', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const engine = await getEngine(id);
    if (!engine) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Engine not found' } });
    }

    const history = await prisma.healthCheck.findMany({
      where: { engineId: id },
      orderBy: { checkedAt: 'desc' },
      take: 20,
    });

    return reply.send({ data: history });
  });

  // PATCH /engines/:id — update engine config (admin only)
  app.patch('/engines/:id', { preHandler: [requireAuth, requireRole('admin')] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const engine = await getEngine(id);
    if (!engine) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Engine not found' } });
    }

    const { integrationStatus, description, version } = (req.body ?? {}) as {
      integrationStatus?: string; description?: string; version?: string;
    };

    const VALID_INTEGRATION_STATUSES = ['active', 'planned', 'deprecated', 'disabled'];
    if (integrationStatus !== undefined && !VALID_INTEGRATION_STATUSES.includes(integrationStatus)) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: `integrationStatus must be one of: ${VALID_INTEGRATION_STATUSES.join(', ')}` },
      });
    }

    const updateData: Record<string, unknown> = {};
    if (integrationStatus !== undefined) updateData.integrationStatus = integrationStatus;
    if (description !== undefined) updateData.description = description;
    if (version !== undefined) updateData.version = version;

    const updated = await prisma.engine.update({ where: { id }, data: updateData });

    await writeAuditLog({
      action: 'engine.config.updated',
      userId: req.user?.uid,
      engineId: id,
      details: { changes: updateData },
    });

    return reply.send({ data: updated });
  });
};
