/**
 * Backend remote-mcp middleware tests.
 *
 * Tests prove:
 *  1. Requests without the header are not affected (existing clients unchanged)
 *  2. DEV_MODE + header → 403 with REMOTE_ACCESS_BLOCKED_DEV_MODE
 *  3. Allowlisted GET routes are permitted (in production mode)
 *  4. Non-allowlisted routes are blocked with OPERATION_NOT_PERMITTED
 *  5. Write methods (POST/PATCH/DELETE) are blocked even on allowlisted paths
 *  6. Path traversal attempts are blocked
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// We test the allowlist logic and DEV_MODE guard directly, without spinning up Fastify.
// The middleware itself is tested via its exported helpers + integration-style mock.

import {
  REMOTE_MCP_HEADER,
  REMOTE_MCP_VALUE,
  ALLOWED_ROUTES,
} from '../auth/remote-mcp.js';

// ─── Header constants ─────────────────────────────────────────────────────────

describe('REMOTE_MCP header constants', () => {
  it('header name is lowercase (HTTP spec)', () => {
    expect(REMOTE_MCP_HEADER).toBe('x-nexus-source');
  });

  it('header value identifies remote mcp', () => {
    expect(REMOTE_MCP_VALUE).toBe('remote-mcp');
  });
});

// ─── Allowlist correctness ────────────────────────────────────────────────────

function matchesAllowlist(method: string, path: string): boolean {
  const m = method.toUpperCase();
  const pathOnly = path.split('?')[0].replace(/\/$/, '') || '/';
  return ALLOWED_ROUTES.some(([am, re]) => am === m && re.test(pathOnly));
}

describe('ALLOWED_ROUTES', () => {
  // All entries are GET-only
  it('contains only GET entries', () => {
    for (const [method] of ALLOWED_ROUTES) {
      expect(method).toBe('GET');
    }
  });

  // Every regex is anchored
  it('every pattern is anchored with ^ and $', () => {
    for (const [, pattern] of ALLOWED_ROUTES) {
      expect(pattern.source).toMatch(/^\^/);
      expect(pattern.source).toMatch(/\$$/);
    }
  });

  it('allows GET /api/v1/health', () => {
    expect(matchesAllowlist('GET', '/api/v1/health')).toBe(true);
  });

  it('allows GET /api/v1/engines/leonidas', () => {
    expect(matchesAllowlist('GET', '/api/v1/engines/leonidas')).toBe(true);
  });

  it('blocks POST /api/v1/jobs (job submission — write operation)', () => {
    expect(matchesAllowlist('POST', '/api/v1/jobs')).toBe(false);
  });

  it('blocks PATCH /api/v1/engines/leonidas (engine update)', () => {
    expect(matchesAllowlist('PATCH', '/api/v1/engines/leonidas')).toBe(false);
  });

  it('blocks DELETE /api/v1/jobs/abc (job cancellation)', () => {
    expect(matchesAllowlist('DELETE', '/api/v1/jobs/abc')).toBe(false);
  });

  it('blocks GET /api/v1/auth/verify', () => {
    expect(matchesAllowlist('GET', '/api/v1/auth/verify')).toBe(false);
  });

  it('blocks GET /api/v1/auth/me', () => {
    expect(matchesAllowlist('GET', '/api/v1/auth/me')).toBe(false);
  });

  it('blocks path traversal in engine id', () => {
    expect(matchesAllowlist('GET', '/api/v1/engines/../auth/me')).toBe(false);
  });

  it('blocks engine id with special chars', () => {
    expect(matchesAllowlist('GET', '/api/v1/engines/foo;rm -rf')).toBe(false);
  });

  it('blocks route not on allowlist: /api/v1/nodes', () => {
    expect(matchesAllowlist('GET', '/api/v1/nodes')).toBe(false);
  });

  it('blocks route not on allowlist: /api/v1/channels', () => {
    expect(matchesAllowlist('GET', '/api/v1/channels')).toBe(false);
  });
});

// ─── Middleware behaviour (mock FastifyRequest/Reply) ─────────────────────────

import { remoteMcpGuard } from '../auth/remote-mcp.js';

function makeReq(headers: Record<string, string>, method = 'GET', url = '/api/v1/health') {
  return { headers, method, url } as unknown as Parameters<typeof remoteMcpGuard>[0];
}

type SentResponse = { status: number; body: unknown };
function makeReply(): [Parameters<typeof remoteMcpGuard>[1], () => SentResponse | null] {
  let sent: SentResponse | null = null;
  const reply = {
    status(code: number) {
      return {
        send(body: unknown) {
          sent = { status: code, body };
          return Promise.resolve();
        },
      };
    },
  } as unknown as Parameters<typeof remoteMcpGuard>[1];
  return [reply, () => sent];
}

describe('remoteMcpGuard middleware', () => {
  const originalDevMode = process.env.NEXUS_DEV_MODE;

  afterEach(() => {
    if (originalDevMode === undefined) delete process.env.NEXUS_DEV_MODE;
    else process.env.NEXUS_DEV_MODE = originalDevMode;
  });

  it('is a no-op for requests without the remote-mcp header', async () => {
    const req = makeReq({});
    const [reply, getSent] = makeReply();
    await remoteMcpGuard(req, reply);
    expect(getSent()).toBeNull();
  });

  it('blocks in DEV_MODE with 403 REMOTE_ACCESS_BLOCKED_DEV_MODE', async () => {
    process.env.NEXUS_DEV_MODE = 'true';
    const req = makeReq({ [REMOTE_MCP_HEADER]: REMOTE_MCP_VALUE });
    const [reply, getSent] = makeReply();
    await remoteMcpGuard(req, reply);
    const sent = getSent();
    expect(sent?.status).toBe(403);
    expect((sent?.body as { error: { code: string } }).error.code).toBe('REMOTE_ACCESS_BLOCKED_DEV_MODE');
  });

  it('blocks a non-allowlisted route with 403 OPERATION_NOT_PERMITTED', async () => {
    process.env.NEXUS_DEV_MODE = 'false';
    const req = makeReq(
      { [REMOTE_MCP_HEADER]: REMOTE_MCP_VALUE },
      'POST',
      '/api/v1/jobs',
    );
    const [reply, getSent] = makeReply();
    await remoteMcpGuard(req, reply);
    const sent = getSent();
    expect(sent?.status).toBe(403);
    expect((sent?.body as { error: { code: string } }).error.code).toBe('OPERATION_NOT_PERMITTED');
  });

  it('allows an allowlisted route in production mode (no sent response)', async () => {
    process.env.NEXUS_DEV_MODE = 'false';
    const req = makeReq(
      { [REMOTE_MCP_HEADER]: REMOTE_MCP_VALUE },
      'GET',
      '/api/v1/health',
    );
    const [reply, getSent] = makeReply();
    await remoteMcpGuard(req, reply);
    expect(getSent()).toBeNull(); // Guard passed — route handler continues
  });
});
