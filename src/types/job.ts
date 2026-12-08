export type JobStatus =
  | "pending"
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "unknown";

export interface JobSubmission {
  engineId: string;
  jobType: string;
  payload: Record<string, unknown>;
  requestedBy: string;
  correlationId?: string;
  priority?: "low" | "normal" | "high";
}

export interface Job {
  id: string;
  engineJobId: string | null;
  engineId: string;
  jobType: string;
  status: JobStatus;
  payload: Record<string, unknown>;
  requestedBy: string;
  correlationId: string;
  progress: number | null;
  progressMessage: string | null;
  resultRef: string | null;
  resultMetadata: Record<string, unknown> | null;
  errorCode: string | null;
  errorMessage: string | null;
  submittedAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  engineResponse: Record<string, unknown> | null;
}

export interface JobStatusResponse {
  jobId: string;
  engineJobId: string;
  status: JobStatus;
  progress: number | null;
  progressMessage: string | null;
  resultRef: string | null;
  resultMetadata: Record<string, unknown> | null;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export type JobDoc = Omit<Job, "submittedAt" | "startedAt" | "completedAt" | "cancelledAt"> & {
  submittedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
};
