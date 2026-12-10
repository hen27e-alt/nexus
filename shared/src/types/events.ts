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
  | 'channel.event'
  | 'notification'
  | 'sensing.started'
  | 'sensing.stopped'
  | 'sensing.device.joined'
  | 'sensing.device.left'
  | 'sensing.device.returned'
  | 'sensing.traffic.sample'
  | 'sensing.link.quality';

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

export interface NodeResourcesPayload {
  nodeId: string;
  name: string;
  status: 'online' | 'offline' | 'error';
  cpuPercent: number | null;
  memUsedMb: number | null;
  memTotalMb: number | null;
  activeJobs?: number;
}

export interface ChannelEventPayload {
  channelId: string;
  engineId: string;
  channelName: string;
  eventType: string;
  data: unknown;
}

export interface NotificationPayload {
  title: string;
  body: string;
  level: 'info' | 'warn' | 'error';
  link?: string;
}

// ─── HOME SENSING events ──────────────────────────────────────────────────────

export type SensingEventType =
  | 'sensing.started'
  | 'sensing.stopped'
  | 'sensing.device.joined'
  | 'sensing.device.left'
  | 'sensing.device.returned'
  | 'sensing.traffic.sample'
  | 'sensing.link.quality';

export interface SensingDevicePayload {
  ip: string;
  mac: string | null;
  hostname: string | null;
  vendor: string | null;
  discoveredVia: string;
  source: 'arp' | 'mdns' | 'ssdp' | 'ping';
}

export interface SensingTrafficSample {
  interfaceName: string;
  source: 'host-interface';
  bytesIn: number;
  bytesOut: number;
  rateInBps: number;
  rateOutBps: number;
  sampledAt: string;
}

export interface SensingLinkQuality {
  gatewayIp: string;
  reachable: boolean;
  latencyMs: number | null;
  dnsResolutionMs: number | null;
  source: 'host-interface';
}
