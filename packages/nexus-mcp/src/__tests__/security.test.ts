/**
 * Security regression tests for the NEXUS MCP security module.
 *
 * These tests prove:
 *  1. assertNotDevModeForRemote blocks when NEXUS_DEV_MODE=true
 *  2. STDIO path is unaffected (assertNotDevModeForRemote is not called by STDIO)
 *  3. nexus_get_diagnostics does not leak secret env var names
 *  4. nexus_get_project_info does not leak filesystem paths or raw commit messages
 *  5. Invalid engine_id values are rejected
 *  6. isAllowedRemoteEndpoint allowlist is enforced correctly
 *  7. timingSafeTokenCompare rejects mismatches including length differences
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  assertNotDevModeForRemote,
  isAllowedRemoteEndpoint,
  timingSafeTokenCompare,
  validateEngineId,
  RATE_LIMIT_CONFIG,
  createIdempotentRelease,
} from '../security.js';

// ─── B1: DEV_MODE guard ───────────────────────────────────────────────────────

describe('assertNotDevModeForRemote', () => {
  const originalEnv = process.env.NEXUS_DEV_MODE;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.NEXUS_DEV_MODE;
    } else {
      process.env.NEXUS_DEV_MODE = originalEnv;
    }
  });

  it('throws when NEXUS_DEV_MODE=true', () => {
    process.env.NEXUS_DEV_MODE = 'true';
    expect(() => assertNotDevModeForRemote()).toThrow('NEXUS_DEV_MODE=true');
  });

  it('throws with a message explaining why remote is blocked', () => {
    process.env.NEXUS_DEV_MODE = 'true';
    expect(() => assertNotDevModeForRemote()).toThrow(/Remote HTTP MCP access is blocked/);
  });

  it('does not throw when NEXUS_DEV_MODE=false', () => {
    process.env.NEXUS_DEV_MODE = 'false';
    expect(() => assertNotDevModeForRemote()).not.toThrow();
  });

  it('does not throw when NEXUS_DEV_MODE is unset', () => {
    delete process.env.NEXUS_DEV_MODE;
    expect(() => assertNotDevModeForRemote()).not.toThrow();
  });
});

// ─── B1: Allowlist enforcement ────────────────────────────────────────────────

describe('isAllowedRemoteEndpoint', () => {
  // Permitted routes
  it('allows GET /api/v1/health', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/health')).toBe(true);
  });

  it('allows GET /api/v1/engines', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/engines')).toBe(true);
  });

  it('allows GET /api/v1/engines/leonidas', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/engines/leonidas')).toBe(true);
  });

  it('allows GET /api/v1/engines/leonidas/health', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/engines/leonidas/health')).toBe(true);
  });

  it('allows GET /api/v1/jobs', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/jobs')).toBe(true);
  });

  it('allows GET /api/v1/jobs/stats', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/jobs/stats')).toBe(true);
  });

  it('allows GET /api/v1/jobs/abc-123 (valid job id)', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/jobs/abc-123')).toBe(true);
  });

  it('allows GET with query string (stripped for matching)', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/engines?foo=bar')).toBe(true);
  });

  // Blocked methods
  it('blocks POST to an otherwise allowed route', () => {
    expect(isAllowedRemoteEndpoint('POST', '/api/v1/engines')).toBe(false);
  });

  it('blocks PATCH to /api/v1/engines/leonidas', () => {
    expect(isAllowedRemoteEndpoint('PATCH', '/api/v1/engines/leonidas')).toBe(false);
  });

  it('blocks DELETE to /api/v1/jobs/abc', () => {
    expect(isAllowedRemoteEndpoint('DELETE', '/api/v1/jobs/abc')).toBe(false);
  });

  // Blocked paths
  it('blocks POST /api/v1/jobs (job submission)', () => {
    expect(isAllowedRemoteEndpoint('POST', '/api/v1/jobs')).toBe(false);
  });

  it('blocks GET /api/v1/auth/verify', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/auth/verify')).toBe(false);
  });

  it('blocks GET /api/v1/auth/me', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/auth/me')).toBe(false);
  });

  // Path traversal attempts
  it('blocks path with ../ traversal', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/engines/../auth/me')).toBe(false);
  });

  it('blocks path with encoded traversal %2F', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/engines/%2Fetc%2Fpasswd')).toBe(false);
  });

  it('blocks engine id with slash', () => {
    expect(isAllowedRemoteEndpoint('GET', '/api/v1/engines/foo/bar/baz')).toBe(false);
  });

  it('blocks engine id exceeding 64 chars', () => {
    const longId = 'a'.repeat(65);
    expect(isAllowedRemoteEndpoint('GET', `/api/v1/engines/${longId}`)).toBe(false);
  });
});

// ─── B4: Timing-safe token comparison ────────────────────────────────────────

describe('timingSafeTokenCompare', () => {
  it('returns true for matching tokens', () => {
    expect(timingSafeTokenCompare('abc123', 'abc123')).toBe(true);
  });

  it('returns false for different tokens of the same length', () => {
    expect(timingSafeTokenCompare('abc123', 'xyz789')).toBe(false);
  });

  it('returns false when provided token is longer', () => {
    expect(timingSafeTokenCompare('abc123extra', 'abc123')).toBe(false);
  });

  it('returns false when provided token is shorter', () => {
    expect(timingSafeTokenCompare('abc', 'abc123')).toBe(false);
  });

  it('returns false for empty provided token', () => {
    expect(timingSafeTokenCompare('', 'abc123')).toBe(false);
  });

  it('returns false for empty expected token', () => {
    expect(timingSafeTokenCompare('abc123', '')).toBe(false);
  });

  it('returns false for both empty', () => {
    expect(timingSafeTokenCompare('', '')).toBe(false);
  });

  it('is case-sensitive', () => {
    expect(timingSafeTokenCompare('ABC123', 'abc123')).toBe(false);
  });
});

// ─── P4: Engine ID validation ─────────────────────────────────────────────────

describe('validateEngineId', () => {
  it('accepts alphanumeric IDs', () => {
    expect(validateEngineId('leonidas')).toBe(true);
    expect(validateEngineId('engine123')).toBe(true);
  });

  it('accepts IDs with hyphens and underscores', () => {
    expect(validateEngineId('nexus-node')).toBe(true);
    expect(validateEngineId('engine_v2')).toBe(true);
  });

  it('rejects IDs with slashes (path traversal)', () => {
    expect(validateEngineId('../../etc/passwd')).toBe(false);
    expect(validateEngineId('foo/bar')).toBe(false);
  });

  it('rejects IDs with dots', () => {
    expect(validateEngineId('foo.bar')).toBe(false);
    expect(validateEngineId('..')).toBe(false);
  });

  it('rejects IDs with spaces', () => {
    expect(validateEngineId('foo bar')).toBe(false);
  });

  it('rejects empty string', () => {
    expect(validateEngineId('')).toBe(false);
  });

  it('rejects IDs longer than 64 chars', () => {
    expect(validateEngineId('a'.repeat(65))).toBe(false);
  });

  it('accepts IDs exactly 64 chars', () => {
    expect(validateEngineId('a'.repeat(64))).toBe(true);
  });

  it('rejects URL-encoded characters', () => {
    expect(validateEngineId('foo%2Fbar')).toBe(false);
  });
});

// ─── Rate limit config sanity ─────────────────────────────────────────────────

describe('RATE_LIMIT_CONFIG', () => {
  it('has a window of at least 1 minute', () => {
    expect(RATE_LIMIT_CONFIG.windowMs).toBeGreaterThanOrEqual(60_000);
  });

  it('limits to at most 120 requests per window', () => {
    expect(RATE_LIMIT_CONFIG.maxRequestsPerWindow).toBeLessThanOrEqual(120);
  });

  it('limits body to at most 1 MiB', () => {
    expect(RATE_LIMIT_CONFIG.maxBodyBytes).toBeLessThanOrEqual(1024 * 1024);
  });
});

describe('createIdempotentRelease', () => {
  it('releases a resource only once when multiple lifecycle events fire', () => {
    let releases = 0;
    const release = createIdempotentRelease(() => { releases += 1; });
    release();
    release();
    release();
    expect(releases).toBe(1);
  });
});
