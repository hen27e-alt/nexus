import { prisma } from '../db/client';
import { getAdapter } from '../engines/adapter-registry';
import { eventBus } from '../events/bus';
import { writeAuditLog } from '../audit/logger';

const POLL_INTERVAL_MS = 3_000;
const POLL_MAX_ATTEMPTS = 200; // 10 minutes max

export interface SubmitJobRequest {
  engineId: string;
  jobType: string;
  payload: unknown;
  requestedBy: string;
  correlationId?: string;
}

export interface SubmitJobResult {
  jobId: string;
  status: string;
}

export async function submitJob(req: SubmitJobRequest): Promise<SubmitJobResult> {
  const correlationId = req.correlationId ?? crypto.randomUUID();

  // Verify engine exists and is active
  const engine = await prisma.engine.findUnique({ where: { id: req.engineId } });
  if (!engine) throw new JobError('ENGINE_NOT_FOUND', `Engine ${req.engineId} not found`);
  if (engine.integrationStatus !== 'active') {
    throw new JobError('ENGINE_NOT_ACTIVE', `Engine ${req.engineId} is not active`);
  }

  // nexus-node jobs are picked up by polling worker nodes — no adapter dispatch needed
  if (req.engineId === 'nexus-node') {
    const job = await prisma.job.create({
      data: {
        engineId: req.engineId,
        jobType: req.jobType,
        status: 'pending',
        payload: JSON.stringify(req.payload),
        requestedBy: req.requestedBy,
        correlationId,
      },
    });

    eventBus.publish({
      type: 'job.created',
      timestamp: new Date().toISOString(),
      payload: { jobId: job.id, engineId: req.engineId, jobType: req.jobType, requestedBy: req.requestedBy },
    });

    await writeAuditLog({
      action: 'job.submit',
      userId: req.requestedBy,
      engineId: req.engineId,
      jobId: job.id,
      details: { jobType: req.jobType, correlationId },
    });

    return { jobId: job.id, status: 'pending' };
  }

  const adapter = await getAdapter(req.engineId);
  if (!adapter) {
    throw new JobError('ENGINE_NOT_CONFIGURED', `No credentials configured for engine ${req.engineId}`);
  }

  // Create job record
  const job = await prisma.job.create({
    data: {
      engineId: req.engineId,
      jobType: req.jobType,
      status: 'pending',
      payload: JSON.stringify(req.payload),
      requestedBy: req.requestedBy,
      correlationId,
    },
  });

  eventBus.publish({
    type: 'job.created',
    timestamp: new Date().toISOString(),
    payload: { jobId: job.id, engineId: req.engineId, jobType: req.jobType, requestedBy: req.requestedBy },
  });

  await writeAuditLog({
    action: 'job.submit',
    userId: req.requestedBy,
    engineId: req.engineId,
    jobId: job.id,
    details: { jobType: req.jobType, correlationId },
  });

  // Dispatch asynchronously — don't await
  dispatchAsync(job.id, adapter, req.engineId).catch((err) => {
    console.error(`[dispatcher] unhandled error for job ${job.id}:`, err);
  });

  return { jobId: job.id, status: 'pending' };
}

async function dispatchAsync(
  jobId: string,
  adapter: Awaited<ReturnType<typeof getAdapter>>,
  engineId: string
) {
  if (!adapter) return;

  // Submit to engine
  let engineJobId: string;
  try {
    const ref = await adapter.submitJob(jobId, await getJobType(jobId), await getJobPayload(jobId));
    engineJobId = ref.engineJobId;

    await prisma.job.update({
      where: { id: jobId },
      data: { engineJobId, status: 'running', startedAt: new Date() },
    });

    eventBus.publish({
      type: 'job.started',
      timestamp: new Date().toISOString(),
      payload: { jobId, engineId, engineJobId },
    });
  } catch (err) {
    await failJob(jobId, engineId, 'SUBMIT_FAILED', err instanceof Error ? err.message : String(err));
    return;
  }

  // Poll for completion
  for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt++) {
    await sleep(POLL_INTERVAL_MS);

    try {
      const statusRes = await adapter.getJobStatus(engineJobId);

      if (statusRes.progress != null) {
        await prisma.job.update({
          where: { id: jobId },
          data: { progress: statusRes.progress, progressMessage: statusRes.progressMessage },
        });

        eventBus.publish({
          type: 'job.progress',
          timestamp: new Date().toISOString(),
          payload: { jobId, engineId, progress: statusRes.progress, message: statusRes.progressMessage },
        });
      }

      if (statusRes.status === 'completed') {
        await prisma.job.update({
          where: { id: jobId },
          data: {
            status: 'completed',
            progress: 100,
            resultRef: statusRes.resultRef,
            completedAt: new Date(),
          },
        });

        eventBus.publish({
          type: 'job.completed',
          timestamp: new Date().toISOString(),
          payload: { jobId, engineId, resultRef: statusRes.resultRef },
        });

        await writeAuditLog({ action: 'job.completed', engineId, jobId });
        return;
      }

      if (statusRes.status === 'failed' || statusRes.status === 'cancelled') {
        await failJob(jobId, engineId, statusRes.errorCode ?? statusRes.status.toUpperCase(), statusRes.errorMessage ?? '');
        return;
      }
    } catch (err) {
      console.error(`[dispatcher] poll error for job ${jobId} attempt ${attempt}:`, err);
    }
  }

  // Timed out
  await failJob(jobId, engineId, 'TIMEOUT', 'Job exceeded maximum polling time');
}

async function failJob(jobId: string, engineId: string, errorCode: string, errorMessage: string) {
  await prisma.job.update({
    where: { id: jobId },
    data: { status: 'failed', errorCode, errorMessage, completedAt: new Date() },
  });

  eventBus.publish({
    type: 'job.failed',
    timestamp: new Date().toISOString(),
    payload: { jobId, engineId, errorCode, errorMessage },
  });

  await writeAuditLog({ action: 'job.failed', engineId, jobId, details: { errorCode, errorMessage } });
}

async function getJobType(jobId: string): Promise<string> {
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId }, select: { jobType: true } });
  return job.jobType;
}

async function getJobPayload(jobId: string): Promise<unknown> {
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId }, select: { payload: true } });
  return JSON.parse(job.payload);
}

function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

export class JobError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'JobError';
  }
}
