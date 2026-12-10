import type {
  EngineCapabilitiesResponse,
  HealthCheckResult,
  JobStatusResponse,
} from "@/types/engine";
import type { JobSubmission } from "@/types/job";

export const NEXUS_ENGINE_API_VERSION = "1.0";

export interface EngineAdapterConfig {
  engineId: string;
  baseUrl: string;
  authToken?: string;
  timeoutMs?: number;
  retries?: number;
}

export interface SubmitJobResponse {
  engineJobId: string;
  status: string;
  estimatedStartTime?: string;
}

export interface CancelJobResponse {
  success: boolean;
  message?: string;
}

export class EngineRequestError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly engineId: string,
    public readonly correlationId?: string
  ) {
    super(message);
    this.name = "EngineRequestError";
  }
}

export class EngineTimeoutError extends Error {
  constructor(public readonly engineId: string, timeoutMs: number) {
    super(`Engine ${engineId} timed out after ${timeoutMs}ms`);
    this.name = "EngineTimeoutError";
  }
}

export abstract class BaseEngineAdapter {
  protected readonly config: Required<EngineAdapterConfig>;

  constructor(config: EngineAdapterConfig) {
    this.config = {
      timeoutMs: 10_000,
      retries: 1,
      authToken: "",
      ...config,
    };
  }

  protected async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.config.baseUrl}${path}`;
    const correlationId = crypto.randomUUID();

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      this.config.timeoutMs
    );

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Nexus-Engine-ID": this.config.engineId,
        "X-Nexus-Correlation-ID": correlationId,
        "X-Nexus-API-Version": NEXUS_ENGINE_API_VERSION,
        ...(this.config.authToken
          ? { Authorization: `Bearer ${this.config.authToken}` }
          : {}),
        ...(options.headers as Record<string, string> | undefined),
      };

      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new EngineRequestError(
          `Engine returned ${response.status}: ${body}`,
          response.status,
          this.config.engineId,
          correlationId
        );
      }

      return response.json() as Promise<T>;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new EngineTimeoutError(this.config.engineId, this.config.timeoutMs);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  abstract healthCheck(): Promise<HealthCheckResult>;
  abstract getCapabilities(): Promise<EngineCapabilitiesResponse>;
  abstract submitJob(submission: JobSubmission): Promise<SubmitJobResponse>;
  abstract getJobStatus(engineJobId: string): Promise<JobStatusResponse>;
  abstract cancelJob(engineJobId: string): Promise<CancelJobResponse>;
}

// Standard NEXUS engine HTTP API adapter — works with any engine that
// implements the NEXUS Engine API contract (see docs/API_CONTRACT.md)
export class StandardEngineAdapter extends BaseEngineAdapter {
  async healthCheck(): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const data = await this.request<{
        status: string;
        version: string;
      }>(this.getHealthPath());

      return {
        engineId: this.config.engineId,
        status: data.status === "ok" ? "online" : "degraded",
        latencyMs: Date.now() - start,
        checkedAt: new Date(),
        version: data.version ?? null,
        error: null,
        rawResponse: data as Record<string, unknown>,
      };
    } catch (err) {
      return {
        engineId: this.config.engineId,
        status: "offline",
        latencyMs: Date.now() - start,
        checkedAt: new Date(),
        version: null,
        error: err instanceof Error ? err.message : String(err),
        rawResponse: null,
      };
    }
  }

  async getCapabilities(): Promise<EngineCapabilitiesResponse> {
    return this.request<EngineCapabilitiesResponse>("/capabilities");
  }

  async submitJob(submission: JobSubmission): Promise<SubmitJobResponse> {
    return this.request<SubmitJobResponse>("/jobs", {
      method: "POST",
      body: JSON.stringify({
        jobType: submission.jobType,
        payload: submission.payload,
        correlationId: submission.correlationId ?? crypto.randomUUID(),
        priority: submission.priority ?? "normal",
      }),
    });
  }

  async getJobStatus(engineJobId: string): Promise<JobStatusResponse> {
    return this.request<JobStatusResponse>(`/jobs/${engineJobId}`);
  }

  async cancelJob(engineJobId: string): Promise<CancelJobResponse> {
    return this.request<CancelJobResponse>(`/jobs/${engineJobId}`, {
      method: "DELETE",
    });
  }

  protected getHealthPath(): string {
    return "/health";
  }
}
