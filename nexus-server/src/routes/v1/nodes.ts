import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../../db/client';
import { requireAuth, requireRole } from '../../auth/middleware';
import { eventBus } from '../../events/bus';
import { writeAuditLog } from '../../audit/logger';
import os from 'os';

const NODE_OFFLINE_THRESHOLD_MS = 90_000; // 90s without heartbeat = offline

function parseNode(row: {
  id: string; name: string; hostname: string; version: string; status: string;
  cpuPercent: number | null; memUsedMb: number | null; memTotalMb: number | null;
  activeJobs: number; registeredAt: Date; lastSeenAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    hostname: row.hostname,
    version: row.version,
    status: row.status,
    cpuPercent: row.cpuPercent,
    memUsedMb: row.memUsedMb,
    memTotalMb: row.memTotalMb,
    activeJobs: row.activeJobs,
    registeredAt: row.registeredAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}

export const nodeRoutes: FastifyPluginAsync = async (app) => {

  // POST /nodes/register — node self-registers
  app.post(
    '/nodes/register',
    async (
      req: FastifyRequest<{ Body: { name: string; hostname: string; version?: string; token: string } }>,
      reply: FastifyReply
    ) => {
      const { name, hostname, version = '0.1.0', token } = req.body ?? {};
      if (!name || !hostname || !token) {
        return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'name, hostname and token are required' } });
      }
      if (token.length < 32) {
        return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'token must be at least 32 characters' } });
      }
      if (name.length > 128 || hostname.length > 253) {
        return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'name or hostname too long' } });
      }

      // Upsert by token — same token = same node re-registering after restart
      const node = await prisma.workerNode.upsert({
        where: { token },
        update: { name, hostname, version, status: 'online', lastSeenAt: new Date() },
        create: { name, hostname, version, token, status: 'online' },
      });

      eventBus.publish({
        type: 'node.resources',
        timestamp: new Date().toISOString(),
        payload: { nodeId: node.id, name: node.name, status: 'online', cpuPercent: null, memUsedMb: null, memTotalMb: null },
      });

      await writeAuditLog({ action: 'node.register', details: { nodeId: node.id, name, hostname } });
      return reply.status(201).send({ data: parseNode(node) });
    }
  );

  // GET /nodes — list all nodes (auth required)
  app.get(
    '/nodes',
    { preHandler: [requireAuth] },
    async (_req: FastifyRequest, reply: FastifyReply) => {
      const nodes = await prisma.workerNode.findMany({ orderBy: { registeredAt: 'desc' } });

      // Auto-mark stale nodes as offline
      const now = Date.now();
      const updated = nodes.map((n) => {
        const isStale = now - n.lastSeenAt.getTime() > NODE_OFFLINE_THRESHOLD_MS;
        return { ...n, status: isStale && n.status === 'online' ? 'offline' : n.status };
      });

      return reply.send({ data: updated.map(parseNode) });
    }
  );

  // GET /nodes/:id — single node
  app.get(
    '/nodes/:id',
    { preHandler: [requireAuth] },
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const node = await prisma.workerNode.findUnique({ where: { id: req.params.id } });
      if (!node) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Node not found' } });
      return reply.send({ data: parseNode(node) });
    }
  );

  // POST /nodes/heartbeat — node sends periodic status
  app.post(
    '/nodes/heartbeat',
    async (
      req: FastifyRequest<{
        Body: {
          token: string;
          cpuPercent?: number;
          memUsedMb?: number;
          memTotalMb?: number;
          activeJobs?: number;
        };
      }>,
      reply: FastifyReply
    ) => {
      const { token, cpuPercent, memUsedMb, memTotalMb, activeJobs = 0 } = req.body ?? {};
      if (!token) return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'token required' } });

      const node = await prisma.workerNode.update({
        where: { token },
        data: { status: 'online', lastSeenAt: new Date(), cpuPercent, memUsedMb, memTotalMb, activeJobs },
      }).catch(() => null);

      if (!node) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Node not registered' } });

      eventBus.publish({
        type: 'node.resources',
        timestamp: new Date().toISOString(),
        payload: {
          nodeId: node.id,
          name: node.name,
          status: 'online',
          cpuPercent: cpuPercent ?? null,
          memUsedMb: memUsedMb ?? null,
          memTotalMb: memTotalMb ?? null,
          activeJobs,
        },
      });

      return reply.send({ data: { ok: true } });
    }
  );

  // GET /nodes/work — node polls for a pending job
  app.get(
    '/nodes/work',
    async (
      req: FastifyRequest<{ Querystring: { token: string; engineId?: string } }>,
      reply: FastifyReply
    ) => {
      const { token, engineId = 'nexus-node' } = req.query;
      if (!token) return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'token required' } });

      const node = await prisma.workerNode.findUnique({ where: { token } });
      if (!node) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Unknown node token' } });

      // Atomically claim one pending job
      const job = await prisma.job.findFirst({
        where: { engineId, status: 'pending', nodeId: null },
        orderBy: { submittedAt: 'asc' },
      });

      if (!job) return reply.send({ data: null });

      // Claim it
      const claimed = await prisma.job.updateMany({
        where: { id: job.id, status: 'pending', nodeId: null },
        data: { nodeId: node.id, status: 'running', startedAt: new Date() },
      });

      if (claimed.count === 0) return reply.send({ data: null }); // race condition — another node grabbed it

      const full = await prisma.job.findUniqueOrThrow({ where: { id: job.id } });
      eventBus.publish({
        type: 'job.started',
        timestamp: new Date().toISOString(),
        payload: { jobId: job.id, engineId, engineJobId: job.id },
      });

      return reply.send({
        data: {
          id: full.id,
          jobType: full.jobType,
          payload: JSON.parse(full.payload),
          correlationId: full.correlationId,
        },
      });
    }
  );

  // POST /nodes/work/:jobId/complete — node reports job done
  app.post(
    '/nodes/work/:jobId/complete',
    async (
      req: FastifyRequest<{
        Params: { jobId: string };
        Body: { token: string; resultRef?: string; resultMetadata?: string };
      }>,
      reply: FastifyReply
    ) => {
      const { token, resultRef, resultMetadata } = req.body ?? {};
      if (!token) return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'token required' } });

      const node = await prisma.workerNode.findUnique({ where: { token } });
      if (!node) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Unknown node token' } });

      await prisma.job.updateMany({
        where: { id: req.params.jobId, nodeId: node.id },
        data: { status: 'completed', progress: 100, resultRef: resultRef ?? null, resultMetadata: resultMetadata ?? null, completedAt: new Date() },
      });

      await prisma.workerNode.update({
        where: { id: node.id },
        data: { activeJobs: { decrement: 1 } },
      });

      eventBus.publish({
        type: 'job.completed',
        timestamp: new Date().toISOString(),
        payload: { jobId: req.params.jobId, engineId: 'nexus-node', resultRef: resultRef ?? null },
      });

      return reply.send({ data: { ok: true } });
    }
  );

  // POST /nodes/work/:jobId/fail — node reports job failure
  app.post(
    '/nodes/work/:jobId/fail',
    async (
      req: FastifyRequest<{
        Params: { jobId: string };
        Body: { token: string; errorCode: string; errorMessage: string };
      }>,
      reply: FastifyReply
    ) => {
      const { token, errorCode = 'NODE_ERROR', errorMessage = 'Unknown error' } = req.body ?? {};
      if (!token) return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'token required' } });

      const node = await prisma.workerNode.findUnique({ where: { token } });
      if (!node) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Unknown node token' } });

      await prisma.job.updateMany({
        where: { id: req.params.jobId, nodeId: node.id },
        data: { status: 'failed', errorCode, errorMessage, completedAt: new Date() },
      });

      await prisma.workerNode.update({
        where: { id: node.id },
        data: { activeJobs: { decrement: 1 } },
      });

      eventBus.publish({
        type: 'job.failed',
        timestamp: new Date().toISOString(),
        payload: { jobId: req.params.jobId, engineId: 'nexus-node', errorCode, errorMessage },
      });

      return reply.send({ data: { ok: true } });
    }
  );

  // DELETE /nodes/:id — deregister node (admin)
  app.delete(
    '/nodes/:id',
    { preHandler: [requireAuth, requireRole('admin')] },
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      await prisma.workerNode.update({
        where: { id: req.params.id },
        data: { status: 'offline' },
      });
      return reply.send({ data: { ok: true } });
    }
  );
};
