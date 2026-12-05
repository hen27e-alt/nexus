export type EngineIntegrationStatus = 'planned' | 'active' | 'deprecated';
export type EngineOperationalStatus = 'online' | 'offline' | 'degraded' | 'unconfigured';

export interface EngineCapability {
  id: string;
  displayName: string;
  supported: boolean;
  description?: string;
}

export interface EngineChannel {
  id: string;
  displayName: string;
  platform: string;
  language: string;
  active: boolean;
}

export interface Engine {
  id: string;
  name: string;
  description: string;
  version: string;
  integrationStatus: EngineIntegrationStatus;
  operationalStatus: EngineOperationalStatus;
  lastHealthCheck: string | null;
  healthLatencyMs: number | null;
  capabilities: EngineCapability[];
  channels?: EngineChannel[];
}

export interface HealthCheckResult {
  engineId: string;
  status: EngineOperationalStatus;
  latencyMs: number;
  version: string | null;
  error: string | null;
  checkedAt: string;
}
