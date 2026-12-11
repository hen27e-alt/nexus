import type { FastifyPluginAsync } from 'fastify';
import { requireAuth, requireRole } from '../../auth/middleware';
import { prisma } from '../../db/client';
import { backupService } from '../../services/backup';

export const statsRoutes: FastifyPluginAsync = async (app) => {
  // GET /stats/overview — aggregate counts + recent activity
  app.get('/stats/overview', { preHandler: [requireAuth] }, async (_req, reply) => {
    const [totalJobs, completedJobs, failedJobs, engines, recentJobs] = await Promise.all([
      prisma.job.count(),
      prisma.job.count({ where: { status: 'completed' } }),
      prisma.job.count({ where: { status: 'failed' } }),
      prisma.engine.findMany({ select: { id: true, name: true, operationalStatus: true } }),
      prisma.job.findMany({
        orderBy: { submittedAt: 'desc' },
        take: 50,
        select: { id: true, jobType: true, status: true, engineId: true, submittedAt: true, completedAt: true, startedAt: true },
      }),
    ]);

    const durationMs = recentJobs
      .filter((j) => j.startedAt && j.completedAt)
      .map((j) => j.completedAt!.getTime() - j.startedAt!.getTime());
    const avgDurationMs = durationMs.length > 0 ? Math.round(durationMs.reduce((a, b) => a + b, 0) / durationMs.length) : null;

    // jobs per day (last 7 days)
    const now = Date.now();
    const dailyBuckets: Record<string, { completed: number; failed: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now - i * 86_400_000);
      dailyBuckets[d.toISOString().slice(0, 10)] = { completed: 0, failed: 0 };
    }
    for (const job of recentJobs) {
      const day = job.submittedAt.toISOString().slice(0, 10);
      if (dailyBuckets[day]) {
        if (job.status === 'completed') dailyBuckets[day].completed++;
        if (job.status === 'failed') dailyBuckets[day].failed++;
      }
    }

    return reply.send({
      totals: { total: totalJobs, completed: completedJobs, failed: failedJobs, running: totalJobs - completedJobs - failedJobs },
      avgDurationMs,
      engines: engines.map((e) => ({ id: e.id, name: e.name, status: e.operationalStatus })),
      daily: Object.entries(dailyBuckets).map(([date, counts]) => ({ date, ...counts })),
      recent: recentJobs.slice(0, 20),
    });
  });

  // GET /stats/backups — list DB backups
  app.get('/stats/backups', { preHandler: [requireAuth] }, async (_req, reply) => {
    return reply.send({ data: backupService.list() });
  });

  // POST /stats/backups — trigger manual backup (admin)
  app.post('/stats/backups', { preHandler: [requireAuth, requireRole('admin')] }, async (_req, reply) => {
    backupService.run();
    return reply.send({ ok: true, message: 'Backup triggered' });
  });
};
