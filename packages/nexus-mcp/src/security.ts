/**
 * NEXUS MCP Security Module
 *
 * Guards for the future remote HTTP transport.
 * This file is imported by both the STDIO server (unused at runtime)
 * and the future HTTP server (enforced on every request).
 *
 * Nothing here starts a server or opens a port.
 */

import crypto from 'crypto';

// ─── B1: DEV_MODE guard ───────────────────────────────────────────────────────

/**
 * Throws if NEXUS_DEV_MODE=true.
 * Call this in the HTTP server entry point before accepting any connection.
 * STDIO ignores this — local dev workflow is preserved.
 */
export function assertNotDevModeForRemote(): never | void {
  if (process.env.NEXUS_DEV_MODE === 'true') {
    throw new Error(
      'NEXUS_DEV_MODE=true: Remote HTTP MCP access is blocked.\n' +
        'DEV_MODE bypasses all backend authentication. ' +
        'Set NEXUS_DEV_MODE=false and configure Firebase auth before exposing remote endpoints.',
    );
  }
}

// ─── B1: Explicit read-only endpoint allowlist ────────────────────────────────

/**
 * Every route reachable from the remote HTTP MCP server.
 * Defined as [METHOD, RegExp] pairs — the RegExp matches the raw URL path
 * (no query string). Anchored to prevent prefix attacks.
 *
 * "Read-only" means: only GET, only these paths, no write side-effects.
 * This is intentionally more restrictive than "block POST/PATCH/DELETE":
 * it also blocks GET routes that trigger side-effects (none exist today,
 * but the allowlist prevents accidental future exposure).
 */
export const REMOTE_MCP_ALLOWLIST: ReadonlyArray<[string, RegExp]> = [
  ['GET', /^\/api\/v1\/health$/],
  ['GET', /^\/api\/v1\/version$/],
  ['GET', /^\/api\/v1\/engines$/],
  ['GET', /^\/api\/v1\/engines\/[a-zA-Z0-9_-]{1,64}$/],
  ['GET', /^\/api\/v1\/engines\/[a-zA-Z0-9_-]{1,64}\/health$/],
  ['GET', /^\/api\/v1\/jobs$/],
  ['GET', /^\/api\/v1\/jobs\/stats$/],
  ['GET', /^\/api\/v1\/jobs\/[a-zA-Z0-9_-]{1,64}$/],
  ['GET', /^\/api\/v1\/audit-logs$/],
];

/** Returns true only if the method+path is on the explicit allowlist. */
export function isAllowedRemoteEndpoint(method: string, rawUrl: string): boolean {
  const normalizedMethod = method.toUpperCase();
  // Strip query string and trailing slash
  const pathOnly = rawUrl.split('?')[0].replace(/\/$/, '') || '/';

  return REMOTE_MCP_ALLOWLIST.some(
    ([m, pattern]) => m === normalizedMethod && pattern.test(pathOnly),
  );
}

// ─── B4: Timing-safe bearer token comparison ─────────────────────────────────

/**
 * Compare a provided bearer token against the expected value
 * in constant time to prevent timing-oracle attacks.
 *
 * Returns false immediately when lengths differ (length is not secret —
 * the token format is documented), but still executes a dummy comparison
 * to consume a consistent amount of time.
 */
export function timingSafeTokenCompare(provided: string, expected: string): boolean {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  // Reject empty tokens regardless — an empty bearer token is never valid
  if (provided.length === 0 || expected.length === 0) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    // Consume time proportional to expected length to prevent length oracle
    crypto.timingSafeEqual(b, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

// ─── B4: Rate limit and resource-protection configuration ─────────────────────

/**
 * Authoritative rate-limit and resource-protection values for the HTTP server.
 * All limits are intentionally conservative for a single-user local gateway.
 *
 * Enforcement point: HTTP MCP server entry (express-rate-limit middleware),
 * applied before request parsing to prevent body-based DoS.
 */
export const RATE_LIMIT_CONFIG = {
  /** Sliding window length in milliseconds. */
  windowMs: 60_000,
  /** Maximum requests per IP per window. 60 req/min ≈ 1 req/s average. */
  maxRequestsPerWindow: 60,
  /** Hard cap on concurrent in-flight requests (not per-IP). */
  maxConcurrent: 10,
  /** Maximum request body size in bytes (64 KiB). MCP payloads are JSON-RPC; well under this. */
  maxBodyBytes: 64 * 1024,
  /** Abort a backend proxy request after this many ms of no response. */
  backendTimeoutMs: 10_000,
} as const;

// ─── P4: Engine ID validation regex ──────────────────────────────────────────

/**
 * Shared validation for engine_id parameters.
 * Used by both the MCP tool handlers (index.ts) and the backend middleware.
 * Prevents path-traversal segments like "..", "/", "%" from reaching the backend URL.
 */
export const ENGINE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

export function validateEngineId(engineId: string): boolean {
  return ENGINE_ID_RE.test(engineId);
}

/** Create an idempotent cleanup callback for resources released by multiple response events. */
export function createIdempotentRelease(onRelease: () => void): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    onRelease();
  };
}
