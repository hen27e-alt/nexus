import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { getAllEngines, getEngine } from '../../engines/registry';
import { requireAuth, requireRole } from '../../auth/middleware';
import { writeAuditLog } from '../../audit/logger';
import { prisma } from '../../db/client';

export const engineRoutes: FastifyPluginAsync = async (app) => {
  // GET /engines — list all engines
  app.get('/engines', { preHandler: [requireAuth] }, async (req: FastifyRequest, reply: FastifyReply) => {
    const engines = await getAllEngines();
    return reply.send({ data: engines });
  });

  // GET /engines/:id — single engine
  app.get(
    '/engines/:id',
    { preHandler: [requireAuth] },
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const engine = await getEngine(req.params.id);
      if (!engine) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Engine not found' } });
      }
      return reply.send({ data: engine });
    }
  );

  // GET /engines/:id/health — last 20 health checks
  app.get(
    '/engines/:id/health',
    { preHandler: [requireAuth] },
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const engine = await getEngine(req.params.id);
      if (!engine) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Engine not found' } });
      }

      const history = await prisma.healthCheck.findMany({
        where: { engineId: req.params.id },
        orderBy: { checkedAt: 'desc' },
        take: 20,
      });

      return reply.send({ data: history });
    }
  );

  // PATCH /engines/:id — update engine config (admin only)
  app.patch(
    '/engines/:id',
    { preHandler: [requireAuth, requireRole('admin')] },
    async (
      req: FastifyRequest<{
        Params: { id: string };
        Body: { integrationStatus?: string; description?: string; version?: string };
      }>,
      reply: FastifyReply
    ) => {
      const engine = await getEngine(req.params.id);
      if (!engine) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Engine not found' } });
      }

      const VALID_INTEGRATION_STATUSES = ['active', 'planned', 'deprecated', 'disabled'];
      if (req.body.integrationStatus !== undefined && !VALID_INTEGRATION_STATUSES.includes(req.body.integrationStatus)) {
        return reply.status(400).send({
          error: { code: 'VALIDATION_ERROR', message: `integrationStatus must be one of: ${VALID_INTEGRATION_STATUSES.join(', ')}` },
        });
      }

      const allowedFields = ['integrationStatus', 'description', 'version'] as const;
      const updateData: Record<string, unknown> = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          updateData[field] = req.body[field];
        }
      }

      const updated = await prisma.engine.update({
        where: { id: req.params.id },
        data: updateData,
      });

      await writeAuditLog({
        action: 'engine.config.updated',
        userId: req.user?.uid,
        engineId: req.params.id,
        details: { changes: updateData },
      });

      return reply.send({ data: updated });
    }
  );
};
