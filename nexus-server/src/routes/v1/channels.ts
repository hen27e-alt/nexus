import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../db/client';
import { requireAuth, requireRole } from '../../auth/middleware';
import { eventBus } from '../../events/bus';
import { writeAuditLog } from '../../audit/logger';

function parseChannel(row: {
  id: string; engineId: string; name: string; description: string;
  config: string; status: string; lastEventAt: Date | null;
  createdAt: Date; updatedAt: Date;
  _count?: { events: number };
}) {
  return {
    id: row.id,
    engineId: row.engineId,
    name: row.name,
    description: row.description,
    config: JSON.parse(row.config),
    status: row.status,
    lastEventAt: row.lastEventAt?.toISOString() ?? null,
    eventCount: row._count?.events ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const channelRoutes: FastifyPluginAsync = async (app) => {

  // GET /channels — list all channels
  app.get('/channels', { preHandler: [requireAuth] }, async (req, reply) => {
    const { engineId, status } = req.query as { engineId?: string; status?: string };
    const where: Record<string, unknown> = {};
    if (engineId) where.engineId = engineId;
    if (status) where.status = status;

    const channels = await prisma.channel.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { events: true } } },
    });

    return reply.send({ data: channels.map(parseChannel) });
  });

  // POST /channels — create channel (admin)
  app.post('/channels', { preHandler: [requireAuth, requireRole('admin')] }, async (req, reply) => {
    const { engineId, name, description = '', config = {} } = (req.body ?? {}) as {
      engineId: string; name: string; description?: string; config?: Record<string, unknown>;
    };
    if (!engineId || !name) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'engineId and name are required' } });
    }

    const engine = await prisma.engine.findUnique({ where: { id: engineId } });
    if (!engine) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Engine not found' } });

    try {
      const channel = await prisma.channel.create({
        data: { engineId, name, description, config: JSON.stringify(config), status: 'active' },
        include: { _count: { select: { events: true } } },
      });

      await writeAuditLog({ action: 'channel.create', engineId, details: { channelId: channel.id, name } });

      eventBus.publish({
        type: 'channel.event',
        timestamp: new Date().toISOString(),
        payload: { channelId: channel.id, engineId, channelName: name, eventType: 'channel.created', data: {} },
      });

      return reply.status(201).send({ data: parseChannel(channel) });
    } catch {
      return reply.status(409).send({ error: { code: 'CONFLICT', message: `Channel "${name}" already exists for this engine` } });
    }
  });

  // GET /channels/:id — single channel with recent events
  app.get('/channels/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const channel = await prisma.channel.findUnique({
      where: { id },
      include: {
        _count: { select: { events: true } },
        events: { orderBy: { receivedAt: 'desc' }, take: 50 },
      },
    });
    if (!channel) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Channel not found' } });

    return reply.send({
      data: {
        ...parseChannel(channel),
        recentEvents: channel.events.map((e) => ({
          id: e.id,
          eventType: e.eventType,
          payload: JSON.parse(e.payload),
          source: e.source,
          receivedAt: e.receivedAt.toISOString(),
        })),
      },
    });
  });

  // PATCH /channels/:id — update channel (admin)
  app.patch('/channels/:id', { preHandler: [requireAuth, requireRole('admin')] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { description, config, status } = (req.body ?? {}) as {
      description?: string; config?: Record<string, unknown>; status?: string;
    };
    const data: Record<string, unknown> = { updatedAt: new Date() };
    if (description !== undefined) data.description = description;
    if (config !== undefined) data.config = JSON.stringify(config);
    if (status !== undefined) {
      const valid = ['active', 'paused', 'error'];
      if (!valid.includes(status)) {
        return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: `status must be one of: ${valid.join(', ')}` } });
      }
      data.status = status;
    }

    const channel = await prisma.channel.update({
      where: { id },
      data,
      include: { _count: { select: { events: true } } },
    }).catch(() => null);

    if (!channel) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Channel not found' } });
    return reply.send({ data: parseChannel(channel) });
  });

  // DELETE /channels/:id — delete channel (admin)
  app.delete('/channels/:id', { preHandler: [requireAuth, requireRole('admin')] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await prisma.channel.delete({ where: { id } }).catch(() => null);
    return reply.send({ data: { ok: true } });
  });

  // POST /channels/:id/events — engine or node posts an event into a channel
  // Auth: valid user session (operator+) OR a valid node token in X-Node-Token header
  app.post('/channels/:id/events', async (req, reply) => {
    const { id } = req.params as { id: string };

    // Allow authenticated users (operator+) OR a registered node token
    const nodeToken = req.headers['x-node-token'] as string | undefined;
    const hasUserAuth = req.user && ['operator', 'admin'].includes(req.user.role);
    if (!hasUserAuth && nodeToken) {
      const node = await prisma.workerNode.findUnique({ where: { token: nodeToken } });
      if (!node) {
        return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid node token' } });
      }
    } else if (!hasUserAuth) {
      return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
    }

    const { eventType, payload = {}, source } = (req.body ?? {}) as {
      eventType: string; payload?: Record<string, unknown>; source?: string;
    };
    if (!eventType) return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'eventType required' } });

    const channel = await prisma.channel.findUnique({ where: { id } });
    if (!channel) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Channel not found' } });
    if (channel.status !== 'active') {
      return reply.status(409).send({ error: { code: 'CHANNEL_PAUSED', message: 'Channel is not active' } });
    }

    const event = await prisma.channelEvent.create({
      data: { channelId: channel.id, eventType, payload: JSON.stringify(payload), source },
    });

    await prisma.channel.update({
      where: { id: channel.id },
      data: { lastEventAt: new Date() },
    });

    eventBus.publish({
      type: 'channel.event',
      timestamp: new Date().toISOString(),
      payload: { channelId: channel.id, engineId: channel.engineId, channelName: channel.name, eventType, data: payload },
    });

    return reply.status(201).send({ data: { id: event.id, receivedAt: event.receivedAt.toISOString() } });
  });
};
