import type { FastifyPluginAsync } from 'fastify';
import { verifyIdToken, DEV_MODE, DEV_USER } from '../../auth/firebase';
import { createSession, deleteSession } from '../../auth/session';
import { requireAuth } from '../../auth/middleware';
import { prisma } from '../../db/client';
import { writeAuditLog } from '../../audit/logger';

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: 8 * 60 * 60, // 8 hours in seconds
};

export const authRoutes: FastifyPluginAsync = async (app) => {
  // POST /auth/verify — exchange Firebase ID token for session cookie
  app.post<{ Body: { idToken?: string } }>('/auth/verify', async (req, reply) => {
    // Dev mode shortcut
    if (DEV_MODE) {
      const token = await createSession(DEV_USER);
      return reply
        .setCookie('nexus-session', token, COOKIE_OPTS)
        .send({ data: { user: DEV_USER } });
    }

    const { idToken } = req.body;
    if (!idToken) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'idToken required' } });
    }

    let decoded;
    try {
      decoded = await verifyIdToken(idToken);
    } catch {
      return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
    }

    // Upsert user record
    let userRecord = await prisma.userSession.findFirst({
      where: { firebaseUid: decoded.uid },
    });

    const VALID_ROLES = ['admin', 'operator', 'viewer'] as const;
    const claimedRole = decoded['nexus_role'] as string | undefined;
    const role = VALID_ROLES.includes(claimedRole as typeof VALID_ROLES[number]) ? claimedRole! : 'viewer';
    const sessionUser = {
      uid: decoded.uid,
      email: decoded.email ?? '',
      role: role as 'admin' | 'operator' | 'viewer',
      displayName: decoded.name ?? decoded.email ?? decoded.uid,
      workspaceId: 'default',
    };

    const token = await createSession(sessionUser);

    await writeAuditLog({
      action: 'auth.login.success',
      userId: decoded.uid,
      details: { email: decoded.email, ip: req.ip },
    });

    return reply
      .setCookie('nexus-session', token, COOKIE_OPTS)
      .send({ data: { user: sessionUser } });
  });

  // POST /auth/logout
  app.post('/auth/logout', { preHandler: [requireAuth] }, async (req, reply) => {
    const token = req.cookies?.['nexus-session'];
    if (token) await deleteSession(token);
    return reply
      .clearCookie('nexus-session', { path: '/' })
      .send({ data: { success: true } });
  });

  // GET /auth/me
  app.get('/auth/me', { preHandler: [requireAuth] }, async (req, reply) => {
    return reply.send({ data: { user: req.user } });
  });
};
