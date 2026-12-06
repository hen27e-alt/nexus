import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { submitJob, JobError } from '../../jobs/dispatcher';
import { requireAuth, requireRole } from '../../auth/middleware';
import { prisma } from '../../db/client';

function parseJob(row: {
  id: string; engineId: string; jobType: string; status: string;
  requestedBy: string; correlationId: string;
  progress: number | null; progressMessage: string | null;
  resultRef: string | null; errorCode: string | null; errorMessage: string | null;
  submittedAt: Date; startedAt: Date | null; completedAt: Date | null;
}) {
  return {
    id: row.id,
    engineId: row.engineId,
    jobType: row.jobType,
    status: row.status,
    requestedBy: row.requestedBy,
    correlationId: row.correlationId,
    progress: row.progress,
    progressMessage: row.progressMessage,
    resultRef: row.resultRef,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    submittedAt: row.submittedAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

export const jobRoutes: FastifyPluginAsync = async (app) => {
  // POST /jobs — submit a job to any engine
  app.post(
    '/jobs',
    { preHandler: [requireAuth] },
    async (
      req: FastifyRequest<{
        Body: { engineId: string; jobType: string; payload?: unknown; correlationId?: string };
      }>,
      reply: FastifyReply
    ) => {
      const { engineId, jobType, payload, correlationId } = req.body;

      if (!engineId || !jobType) {
        return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'engineId and jobType are required' } });
      }

      try {
        const result = await submitJob({
          engineId,
          jobType,
          payload: payload ?? {},
          requestedBy: req.user!.uid,
          correlationId,
        });

        return reply.status(202).send({ data: result });
      } catch (err) {
        if (err instanceof JobError) {
          return reply.status(422).send({ error: { code: err.code, message: err.message } });
        }
        throw err;
      }
    }
  );

  // GET /jobs — list jobs with optional filters
  app.get(
    '/jobs',
    { preHandler: [requireAuth] },
    async (
      req: FastifyRequest<{
        Querystring: { engineId?: string; status?: string; limit?: string };
      }>,
      reply: FastifyReply
    ) => {
      const limit = Math.min(parseInt(req.query.limit ?? '50', 10), 200);
      const where: Record<string, unknown> = {};
      if (req.query.engineId) where.engineId = req.query.engineId;
      if (req.query.status) where.status = req.query.status;

      const jobs = await prisma.job.findMany({
        where,
        orderBy: { submittedAt: 'desc' },
        take: limit,
      });

      return reply.send({ data: jobs.map(parseJob) });
    }
  );

  // GET /jobs/:id — single job
  app.get(
    '/jobs/:id',
    { preHandler: [requireAuth] },
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const job = await prisma.job.findUnique({ where: { id: req.params.id } });
      if (!job) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Job not found' } });
      return reply.send({ data: parseJob(job) });
    }
  );

  // DELETE /jobs/:id — cancel job (operator+)
  app.delete(
    '/jobs/:id',
    { preHandler: [requireAuth, requireRole('operator')] },
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const job = await prisma.job.findUnique({ where: { id: req.params.id } });
      if (!job) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Job not found' } });

      if (job.status !== 'pending' && job.status !== 'running') {
        return reply.status(409).send({ error: { code: 'CONFLICT', message: 'Job is already finished' } });
      }

      await prisma.job.update({
        where: { id: req.params.id },
        data: { status: 'cancelled', cancelledAt: new Date() },
      });

      return reply.send({ data: { success: true } });
    }
  );

  // GET /jobs/stats — aggregate counts per engine and status
  app.get(
    '/jobs/stats',
    { preHandler: [requireAuth] },
    async (_req: FastifyRequest, reply: FastifyReply) => {
      const rows = await prisma.job.groupBy({
        by: ['engineId', 'status'],
        _count: { id: true },
      });

      const stats: Record<string, Record<string, number>> = {};
      for (const row of rows) {
        if (!stats[row.engineId]) stats[row.engineId] = {};
        stats[row.engineId][row.status] = row._count.id;
      }

      return reply.send({ data: stats });
    }
  );
};
