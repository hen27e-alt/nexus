import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../auth/middleware.js';
import { eventBus } from '../../events/bus.js';
import { getAdapter } from '../../engines/adapter-registry.js';
import type { NexusEventType } from '@nexus/shared';

const SENSING_ENGINE_ID = 'nexus-sensing';

async function getSensingAdapter() {
  return getAdapter(SENSING_ENGINE_ID);
}

export const sensingRoutes: FastifyPluginAsync = async (app) => {
  // GET /sensing/status
  app.get('/sensing/status', { preHandler: [requireAuth] }, async (_req, reply) => {
    const adapter = await getSensingAdapter();
    if (!adapter) return reply.status(503).send({ error: { code: 'ENGINE_OFFLINE', message: 'Sensing engine not configured' } });
    try {
      const data = await (adapter as unknown as { request: (m: string, p: string) => Promise<unknown> }).request('GET', '/status');
      return reply.send({ data });
    } catch {
      return reply.status(503).send({ error: { code: 'ENGINE_UNREACHABLE', message: 'Sensing engine unreachable' } });
    }
  });

  // POST /sensing/start
  app.post('/sensing/start', { preHandler: [requireAuth] }, async (_req, reply) => {
    const adapter = await getSensingAdapter();
    if (!adapter) return reply.status(503).send({ error: { code: 'ENGINE_OFFLINE', message: 'Sensing engine not configured' } });
    try {
      const data = await (adapter as unknown as { request: (m: string, p: string) => Promise<unknown> }).request('POST', '/start');
      eventBus.publish({ type: 'sensing.started', payload: {}, timestamp: new Date().toISOString() });
      return reply.send({ data });
    } catch {
      return reply.status(503).send({ error: { code: 'ENGINE_UNREACHABLE', message: 'Sensing engine unreachable' } });
    }
  });

  // POST /sensing/stop
  app.post('/sensing/stop', { preHandler: [requireAuth] }, async (_req, reply) => {
    const adapter = await getSensingAdapter();
    if (!adapter) return reply.status(503).send({ error: { code: 'ENGINE_OFFLINE', message: 'Sensing engine not configured' } });
    try {
      const data = await (adapter as unknown as { request: (m: string, p: string) => Promise<unknown> }).request('POST', '/stop');
      eventBus.publish({ type: 'sensing.stopped', payload: {}, timestamp: new Date().toISOString() });
      return reply.send({ data });
    } catch {
      return reply.status(503).send({ error: { code: 'ENGINE_UNREACHABLE', message: 'Sensing engine unreachable' } });
    }
  });

  // GET /sensing/devices
  app.get('/sensing/devices', { preHandler: [requireAuth] }, async (_req, reply) => {
    const adapter = await getSensingAdapter();
    if (!adapter) return reply.status(503).send({ error: { code: 'ENGINE_OFFLINE', message: 'Sensing engine not configured' } });
    try {
      const data = await (adapter as unknown as { request: (m: string, p: string) => Promise<unknown> }).request('GET', '/devices');
      return reply.send({ data });
    } catch {
      return reply.status(503).send({ error: { code: 'ENGINE_UNREACHABLE', message: 'Sensing engine unreachable' } });
    }
  });

  // GET /sensing/traffic
  app.get('/sensing/traffic', { preHandler: [requireAuth] }, async (req, reply) => {
    const adapter = await getSensingAdapter();
    if (!adapter) return reply.status(503).send({ error: { code: 'ENGINE_OFFLINE', message: 'Sensing engine not configured' } });
    const { interface: iface, limit } = req.query as { interface?: string; limit?: string };
    const qs = new URLSearchParams();
    if (iface) qs.set('interface', iface);
    if (limit) qs.set('limit', limit);
    const path = `/traffic${qs.toString() ? '?' + qs.toString() : ''}`;
    try {
      const data = await (adapter as unknown as { request: (m: string, p: string) => Promise<unknown> }).request('GET', path);
      return reply.send({ data });
    } catch {
      return reply.status(503).send({ error: { code: 'ENGINE_UNREACHABLE', message: 'Sensing engine unreachable' } });
    }
  });

  // GET /sensing/events
  app.get('/sensing/events', { preHandler: [requireAuth] }, async (req, reply) => {
    const adapter = await getSensingAdapter();
    if (!adapter) return reply.status(503).send({ error: { code: 'ENGINE_OFFLINE', message: 'Sensing engine not configured' } });
    const { limit } = req.query as { limit?: string };
    const path = `/events${limit ? '?limit=' + limit : ''}`;
    try {
      const data = await (adapter as unknown as { request: (m: string, p: string) => Promise<unknown> }).request('GET', path);
      return reply.send({ data });
    } catch {
      return reply.status(503).send({ error: { code: 'ENGINE_UNREACHABLE', message: 'Sensing engine unreachable' } });
    }
  });

  // POST /sensing/ingest — receives events from the sensing agent (authenticated by engine secret)
  app.post('/sensing/ingest', async (req, reply) => {
    const authHeader = req.headers.authorization ?? '';
    const token = authHeader.replace('Bearer ', '');
    const expected = process.env.NEXUS_ENGINE_SECRET_SENSING;
    if (!expected || token !== expected) {
      return reply.status(401).send({ error: { code: 'UNAUTHORIZED' } });
    }
    const { type, payload } = req.body as { type: string; payload: unknown };
    if (type) {
      eventBus.publish({ type: type as NexusEventType, payload, timestamp: new Date().toISOString() });
    }
    return reply.send({ ok: true });
  });
};
