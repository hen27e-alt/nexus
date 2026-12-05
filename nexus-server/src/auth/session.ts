import crypto from 'crypto';
import { prisma } from '../db/client';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export interface NexusSession {
  uid: string;
  email: string;
  role: 'admin' | 'operator' | 'viewer';
  displayName: string;
  workspaceId: string;
}

export async function createSession(user: NexusSession): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.userSession.create({
    data: {
      firebaseUid: user.uid,
      token,
      expiresAt,
    },
  });

  // Cache in memory for fast lookups
  sessionCache.set(token, { session: user, expiresAt });

  return token;
}

export async function getSession(token: string): Promise<NexusSession | null> {
  // Memory cache first
  const cached = sessionCache.get(token);
  if (cached) {
    if (cached.expiresAt > new Date()) return cached.session;
    sessionCache.delete(token);
    return null;
  }

  const record = await prisma.userSession.findFirst({
    where: { token, expiresAt: { gt: new Date() } },
  });

  if (!record) return null;

  // Rebuild session from Firestore user doc (Phase 2 simplified: role from DB)
  const session: NexusSession = {
    uid: record.firebaseUid,
    email: '',
    role: 'operator',
    displayName: '',
    workspaceId: 'default',
  };

  sessionCache.set(token, { session, expiresAt: record.expiresAt });
  return session;
}

export async function deleteSession(token: string): Promise<void> {
  sessionCache.delete(token);
  await prisma.userSession.deleteMany({ where: { token } }).catch(() => {});
}

export async function purgeExpiredSessions(): Promise<void> {
  await prisma.userSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  for (const [token, entry] of sessionCache.entries()) {
    if (entry.expiresAt <= new Date()) sessionCache.delete(token);
  }
}

// In-memory cache
const sessionCache = new Map<string, { session: NexusSession; expiresAt: Date }>();

// Purge every hour
setInterval(purgeExpiredSessions, 60 * 60 * 1000);
