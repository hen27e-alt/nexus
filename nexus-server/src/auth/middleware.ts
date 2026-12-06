import type { FastifyRequest, FastifyReply, FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import { getSession, createSession, type NexusSession } from './session';
import { DEV_MODE, DEV_USER } from './firebase';

declare module 'fastify' {
  interface FastifyRequest {
    user: NexusSession | null;
  }
}

export const authPlugin: FastifyPluginAsync = fp(async (app) => {
  app.decorateRequest('user', null);

  app.addHook('preHandler', async (req, _reply) => {
    const token = req.cookies?.['nexus-session'];
    if (!token) return;

    if (DEV_MODE && token === 'dev-session') {
      req.user = DEV_USER;
      return;
    }

    req.user = await getSession(token);
  });
});

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) {
    return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  }
}

// Not async — returns a handler synchronously so Fastify accepts it in preHandler arrays
export function requireRole(role: 'operator' | 'admin') {
  const rank: Record<string, number> = { viewer: 0, operator: 1, admin: 2 };
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) {
      return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
    }
    if ((rank[req.user.role] ?? 0) < (rank[role] ?? 0)) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: `Requires role: ${role}` } });
    }
  };
}

export async function devLogin(): Promise<string> {
  if (!DEV_MODE) throw new Error('Not in dev mode');
  return createSession(DEV_USER);
}
