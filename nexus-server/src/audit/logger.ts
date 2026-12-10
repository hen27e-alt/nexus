import { prisma } from '../db/client';

interface AuditEntry {
  action: string;
  userId?: string;
  engineId?: string;
  jobId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: entry.action,
        userId: entry.userId,
        engineId: entry.engineId,
        jobId: entry.jobId,
        details: JSON.stringify(entry.details ?? {}),
        ipAddress: entry.ipAddress,
      },
    });
  } catch {
    // Audit log failure must never crash the server
  }
}
