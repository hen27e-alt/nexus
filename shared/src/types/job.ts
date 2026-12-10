export type JobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'interrupted';

export interface Job {
  id: string;
  engineId: string;
  jobType: string;
  status: JobStatus;
  progress: number | null;
  progressMessage: string | null;
  resultRef: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  requestedBy: string;
  submittedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface JobSubmission {
  engineId: string;
  jobType: string;
  payload: Record<string, unknown>;
}

export interface JobCreated {
  jobId: string;
  engineId: string;
  status: JobStatus;
  submittedAt: string;
}
