export type NexusEventType =
  | 'job.progress'
  | 'job.started'
  | 'job.completed'
  | 'job.failed'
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

export interface JobProgressPayload {
  jobId: string;
  progress: number;
  message: string;
}

export interface EngineStatusPayload {
  engineId: string;
  version?: string;
  latencyMs?: number;
  error?: string;
}

export interface NotificationPayload {
  title: string;
  body: string;
  level: 'info' | 'warn' | 'error';
  link?: string;
}
