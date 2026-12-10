import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { prisma } from '../../db/client';
import { requireAuth, requireRole } from '../../auth/middleware';
import { eventBus } from '../../events/bus';
import { writeAuditLog } from '../../audit/logger';

const NODE_OFFLINE_THRESHOLD_MS = 90_000; // 90s without heartbeat = offline

// Node credentials are accepted only in the Authorization header so they never
// appear in query strings, browser history, proxy logs, or request URLs.
function getNodeToken(req: FastifyRequest): string {
  const header = req.headers.authorization;
  return typeof header === 'string' && header.startsWith('Bearer ')
    ? header.slice('Bearer '.length)
    : '';
}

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
  app.post('/nodes/register', async (req, reply) => {
    const { name, hostname, version = '0.1.0' } = (req.body ?? {}) as {
      name: string; hostname: string; version?: string;
    };
    const token = getNodeToken(req);
    if (!name || !hostname || !token) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'name and hostname are required' } });
    }
    if (!token) {
      return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Node Bearer token is required' } });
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
  });

  // GET /nodes — list all nodes (auth required)
  app.get('/nodes', { preHandler: [requireAuth] }, async (_req, reply) => {
    const nodes = await prisma.workerNode.findMany({ orderBy: { registeredAt: 'desc' } });

    // Auto-mark stale nodes as offline
    const now = Date.now();
    const updated = nodes.map((n) => {
      const isStale = now - n.lastSeenAt.getTime() > NODE_OFFLINE_THRESHOLD_MS;
      return { ...n, status: isStale && n.status === 'online' ? 'offline' : n.status };
    });

    return reply.send({ data: updated.map(parseNode) });
  });

  // GET /nodes/:id — single node
  app.get('/nodes/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const node = await prisma.workerNode.findUnique({ where: { id } });
    if (!node) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Node not found' } });
    return reply.send({ data: parseNode(node) });
  });

  // POST /nodes/heartbeat — node sends periodic status
  app.post('/nodes/heartbeat', async (req, reply) => {
    const { cpuPercent, memUsedMb, memTotalMb, activeJobs = 0 } = (req.body ?? {}) as {
      cpuPercent?: number; memUsedMb?: number; memTotalMb?: number; activeJobs?: number;
    };
    const token = getNodeToken(req);
    if (!token) return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Node Bearer token is required' } });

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
  });

  // GET /nodes/work — node polls for a pending job
  app.get('/nodes/work', async (req, reply) => {
    const { engineId = 'nexus-node' } = req.query as { engineId?: string };
    const token = getNodeToken(req);
    if (!token) return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Node Bearer token is required' } });
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(engineId)) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Invalid engineId' } });
    }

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

    if (claimed.count === 0) return reply.send({ data: null }); // race — another node grabbed it

    await prisma.workerNode.update({
      where: { id: node.id },
      data: { activeJobs: { increment: 1 }, lastSeenAt: new Date(), status: 'online' },
    });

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
  });

  // POST /nodes/work/:jobId/complete — node reports job done
  app.post('/nodes/work/:jobId/complete', async (req, reply) => {
    const { jobId } = req.params as { jobId: string };
    const { resultRef, resultMetadata } = (req.body ?? {}) as {
      resultRef?: string; resultMetadata?: string;
    };
    const token = getNodeToken(req);
    if (!token) return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Node Bearer token is required' } });

    const node = await prisma.workerNode.findUnique({ where: { token } });
    if (!node) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Unknown node token' } });

    const completed = await prisma.job.updateMany({
      where: { id: jobId, nodeId: node.id, status: 'running' },
      data: { status: 'completed', progress: 100, resultRef: resultRef ?? null, resultMetadata: resultMetadata ?? null, completedAt: new Date() },
    });
    if (completed.count === 0) {
      return reply.status(409).send({ error: { code: 'JOB_NOT_OWNED_OR_FINISHED', message: 'Job is not running on this node.' } });
    }

    await prisma.workerNode.update({
      where: { id: node.id },
      data: { activeJobs: { decrement: 1 } },
    });

    eventBus.publish({
      type: 'job.completed',
      timestamp: new Date().toISOString(),
      payload: { jobId, engineId: 'nexus-node', resultRef: resultRef ?? null },
    });

    return reply.send({ data: { ok: true } });
  });

  // POST /nodes/work/:jobId/fail — node reports job failure
  app.post('/nodes/work/:jobId/fail', async (req, reply) => {
    const { jobId } = req.params as { jobId: string };
    const { errorCode = 'NODE_ERROR', errorMessage = 'Unknown error' } = (req.body ?? {}) as {
      errorCode: string; errorMessage: string;
    };
    const token = getNodeToken(req);
    if (!token) return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Node Bearer token is required' } });

    const node = await prisma.workerNode.findUnique({ where: { token } });
    if (!node) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Unknown node token' } });

    const failed = await prisma.job.updateMany({
      where: { id: jobId, nodeId: node.id, status: 'running' },
      data: { status: 'failed', errorCode, errorMessage, completedAt: new Date() },
    });
    if (failed.count === 0) {
      return reply.status(409).send({ error: { code: 'JOB_NOT_OWNED_OR_FINISHED', message: 'Job is not running on this node.' } });
    }

    await prisma.workerNode.update({
      where: { id: node.id },
      data: { activeJobs: { decrement: 1 } },
    });

    eventBus.publish({
      type: 'job.failed',
      timestamp: new Date().toISOString(),
      payload: { jobId, engineId: 'nexus-node', errorCode, errorMessage },
    });

    return reply.send({ data: { ok: true } });
  });

  // DELETE /nodes/:id — deregister node (admin)
  app.delete('/nodes/:id', { preHandler: [requireAuth, requireRole('admin')] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.workerNode.update({
      where: { id },
      data: { status: 'offline' },
    });
    return reply.send({ data: { ok: true } });
  });
};
