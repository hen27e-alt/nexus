import { getAdminDb } from "@/lib/firebase/admin";
import { createLeonidasAdapter, LEONIDAS_ENGINE_ID } from "@/lib/engines/adapters/leonidas";
import { StandardEngineAdapter } from "@/lib/engines/adapter";
import type { Job, JobDoc, JobSubmission, JobStatus } from "@/types/job";

export async function createJob(submission: JobSubmission): Promise<Job> {
  const db = getAdminDb();
  const correlationId = submission.correlationId ?? crypto.randomUUID();
  const now = new Date();

  const jobData: JobDoc = {
    id: "",
    engineJobId: null,
    engineId: submission.engineId,
    jobType: submission.jobType,
    status: "pending",
    payload: submission.payload,
    requestedBy: submission.requestedBy,
    correlationId,
    progress: null,
    progressMessage: null,
    resultRef: null,
    resultMetadata: null,
    errorCode: null,
    errorMessage: null,
    submittedAt: now.toISOString(),
    startedAt: null,
    completedAt: null,
    cancelledAt: null,
    engineResponse: null,
  };

  const ref = await db.collection("jobs").add(jobData);
  await ref.update({ id: ref.id });

  // Log the submission
  await db.collection("auditLog").add({
    action: "job.submitted",
    jobId: ref.id,
    engineId: submission.engineId,
    jobType: submission.jobType,
    requestedBy: submission.requestedBy,
    correlationId,
    createdAt: now.toISOString(),
  });

  return { ...docToJob(jobData), id: ref.id };
}

export async function submitToEngine(jobId: string): Promise<void> {
  const db = getAdminDb();
  const jobSnap = await db.collection("jobs").doc(jobId).get();
  if (!jobSnap.exists) throw new Error(`Job ${jobId} not found`);

  const jobDoc = jobSnap.data() as JobDoc;
  const engineSnap = await db.collection("engines").doc(jobDoc.engineId).get();
  if (!engineSnap.exists) throw new Error(`Engine ${jobDoc.engineId} not found`);

  const engine = engineSnap.data() as { apiBaseUrl: string };
  const adapter = getAdapterForEngine(jobDoc.engineId, engine.apiBaseUrl);

  try {
    const response = await adapter.submitJob({
      engineId: jobDoc.engineId,
      jobType: jobDoc.jobType,
      payload: jobDoc.payload,
      requestedBy: jobDoc.requestedBy,
      correlationId: jobDoc.correlationId,
    });

    await db.collection("jobs").doc(jobId).update({
      engineJobId: response.engineJobId,
      status: "queued",
      engineResponse: response as Record<string, unknown>,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    await db.collection("jobs").doc(jobId).update({
      status: "failed",
      errorMessage: err instanceof Error ? err.message : String(err),
      completedAt: new Date().toISOString(),
    });
  }
}

export async function syncJobStatus(nexusJobId: string): Promise<JobStatus> {
  const db = getAdminDb();
  const jobSnap = await db.collection("jobs").doc(nexusJobId).get();
  if (!jobSnap.exists) throw new Error(`Job ${nexusJobId} not found`);

  const jobDoc = jobSnap.data() as JobDoc;
  if (!jobDoc.engineJobId) return jobDoc.status as JobStatus;

  const engineSnap = await db.collection("engines").doc(jobDoc.engineId).get();
  if (!engineSnap.exists) return jobDoc.status as JobStatus;

  const engine = engineSnap.data() as { apiBaseUrl: string };
  const adapter = getAdapterForEngine(jobDoc.engineId, engine.apiBaseUrl);

  try {
    const statusResp = await adapter.getJobStatus(jobDoc.engineJobId);
    const updates: Partial<JobDoc> = {
      status: statusResp.status as JobStatus,
      progress: statusResp.progress,
      progressMessage: statusResp.progressMessage,
      resultRef: statusResp.resultRef,
      resultMetadata: statusResp.resultMetadata ?? null,
      errorCode: statusResp.errorCode,
      errorMessage: statusResp.errorMessage,
      startedAt: statusResp.startedAt ?? jobDoc.startedAt,
      completedAt: statusResp.completedAt ?? jobDoc.completedAt,
    };
    await db.collection("jobs").doc(nexusJobId).update(updates);
    return statusResp.status as JobStatus;
  } catch {
    return jobDoc.status as JobStatus;
  }
}

function docToJob(doc: JobDoc): Job {
  return {
    ...doc,
    submittedAt: new Date(doc.submittedAt),
    startedAt: doc.startedAt ? new Date(doc.startedAt) : null,
    completedAt: doc.completedAt ? new Date(doc.completedAt) : null,
    cancelledAt: doc.cancelledAt ? new Date(doc.cancelledAt) : null,
  };
}

function getAdapterForEngine(engineId: string, baseUrl: string) {
  if (engineId === LEONIDAS_ENGINE_ID) {
    return createLeonidasAdapter(baseUrl);
  }
  return new StandardEngineAdapter({
    engineId,
    baseUrl,
    authToken: process.env[`NEXUS_ENGINE_SECRET_${engineId.toUpperCase()}`],
    timeoutMs: 15_000,
  });
}
