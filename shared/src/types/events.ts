export type NexusEventType =
  | 'job.created'
  | 'job.started'
  | 'job.progress'
  | 'job.completed'
  | 'job.failed'
  | 'engine.health'
  | 'engine.online'
  | 'engine.offline'
  | 'engine.degraded'
  | 'server.health'
  | 'node.resources'
  | 'notification';

export interface NexusEvent<T = unknown> {
  type: NexusEventType;
  timestamp: string;
  payload: T;
}

export interface JobCreatedPayload {
  jobId: string;
  engineId: string;
  jobType: string;
  requestedBy: string;
}

export interface JobStartedPayload {
  jobId: string;
  engineId: string;
  engineJobId: string;
}

export interface JobProgressPayload {
  jobId: string;
  engineId: string;
  progress: number;
  message: string | null;
}

export interface JobCompletedPayload {
  jobId: string;
  engineId: string;
  resultRef: string | null;
}

export interface JobFailedPayload {
  jobId: string;
  engineId: string;
  errorCode: string;
  errorMessage: string;
}

export interface EngineHealthPayload {
  engineId: string;
  status: string;
  latencyMs: number;
  version: string | null;
  error: string | null;
}

export interface NotificationPayload {
  title: string;
  body: string;
  level: 'info' | 'warn' | 'error';
  link?: string;
}
