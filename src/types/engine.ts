export type EngineStatus =
  | "online"
  | "offline"
  | "degraded"
  | "starting"
  | "stopped"
  | "unknown"
  | "unconfigured";

export type IntegrationStatus =
  | "active"
  | "inactive"
  | "planned"
  | "deprecated";

export interface EngineCapability {
  id: string;
  name: string;
  description: string;
  supported: boolean;
  version?: string;
}

export interface EngineRegistration {
  id: string;
  name: string;
  description: string;
  version: string;
  apiBaseUrl: string;
  healthCheckPath: string;
  integrationStatus: IntegrationStatus;
  capabilities: EngineCapability[];
  requiredPermissions: string[];
  operationalStatus: EngineStatus;
  lastHealthCheck: Date | null;
  lastHealthCheckSuccess: boolean | null;
  healthCheckLatencyMs: number | null;
  createdAt: Date;
  updatedAt: Date;
  metadata: Record<string, string>;
}

export interface HealthCheckResult {
  engineId: string;
  status: EngineStatus;
  latencyMs: number;
  checkedAt: Date;
  version: string | null;
  error: string | null;
  rawResponse: Record<string, unknown> | null;
}

export interface EngineCapabilitiesResponse {
  engineId: string;
  version: string;
  capabilities: EngineCapability[];
  channels?: ChannelInfo[];
  supportedMediaTypes?: string[];
  batchSupported: boolean;
  maxConcurrentJobs: number;
}

export interface ChannelInfo {
  id: string;
  name: string;
  platform: string;
  language: string;
  active: boolean;
}

// Firestore-serializable version (Dates as ISO strings)
export type EngineRegistrationDoc = Omit<
  EngineRegistration,
  "lastHealthCheck" | "createdAt" | "updatedAt"
> & {
  lastHealthCheck: string | null;
  createdAt: string;
  updatedAt: string;
};
