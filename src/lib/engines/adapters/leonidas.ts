/**
 * LEONIDAS Engine Adapter
 *
 * Connects NEXUS to the LEONIDAS media production engine.
 * LEONIDAS is a Python-based pipeline (MoviePy, librosa, RQ + Redis).
 *
 * Integration status: PLANNED — LEONIDAS is in Phase 0 (planning).
 * This adapter is ready to connect once LEONIDAS's Phase 1+ adapter
 * server is running. See docs/API_CONTRACT.md for the protocol.
 *
 * API base: NEXT_PUBLIC_LEONIDAS_API_URL (or Firestore engine record)
 * Auth: NEXUS_ENGINE_SECRET_LEONIDAS (bearer token, server-side only)
 */

import { StandardEngineAdapter } from "../adapter";
import type { EngineCapabilitiesResponse, HealthCheckResult } from "@/types/engine";

export const LEONIDAS_ENGINE_ID = "leonidas";
export const LEONIDAS_ENGINE_VERSION = "0.1.0-planned";

export class LeonidasAdapter extends StandardEngineAdapter {
  async healthCheck(): Promise<HealthCheckResult> {
    const result = await super.healthCheck();

    // LEONIDAS-specific: a healthy response also includes pipeline worker status
    if (result.status === "online" && result.rawResponse) {
      const raw = result.rawResponse as Record<string, unknown>;
      if (raw.workers_active === 0) {
        return { ...result, status: "degraded" };
      }
    }

    return result;
  }

  async getCapabilities(): Promise<EngineCapabilitiesResponse> {
    const caps = await super.getCapabilities();

    // Normalize LEONIDAS capability IDs to NEXUS contract
    return {
      ...caps,
      engineId: LEONIDAS_ENGINE_ID,
      batchSupported: caps.batchSupported ?? true,
      maxConcurrentJobs: caps.maxConcurrentJobs ?? 1,
    };
  }
}

export function createLeonidasAdapter(baseUrl: string, authToken?: string) {
  return new LeonidasAdapter({
    engineId: LEONIDAS_ENGINE_ID,
    baseUrl,
    authToken: authToken ?? process.env.NEXUS_ENGINE_SECRET_LEONIDAS ?? "",
    timeoutMs: 15_000,
    retries: 2,
  });
}
