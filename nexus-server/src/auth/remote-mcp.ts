/**
 * Backend guard for requests originating from the future remote HTTP MCP server.
 *
 * HOW IT WORKS:
 *   The remote HTTP MCP server sets "X-Nexus-Source: remote-mcp" on every
 *   proxied request to localhost:7700. This Fastify preHandler intercepts those
 *   requests and enforces two independent controls:
 *
 *   1. DEV_MODE block — if NEXUS_DEV_MODE=true, remote access is rejected (403)
 *      regardless of any other auth. DEV_MODE auto-authenticates every request
 *      as admin; that must never be reachable from an external caller.
 *
 *   2. Read-only allowlist — only the explicit set of GET routes below are
 *      permitted. Any other method or path returns 403, even if it is a valid
 *      backend route. Blocking by method alone ("deny POST/PATCH/DELETE") is
 *      not sufficient — the allowlist also covers GET routes that could
 *      trigger side-effects or expose sensitive data beyond what the MCP tools
 *      require.
 *
 * REQUESTS WITHOUT THE HEADER are not affected — existing Desktop, browser,
 * and STDIO-proxied traffic continues to work exactly as before.
 *
 * This guard is intentionally registered as a global preHandler so it cannot
 * be bypassed by plugin order or route-level handler precedence.
 */

import type { FastifyRequest, FastifyReply } from 'fastify';

/** The header the remote HTTP MCP server MUST set on every proxied request. */
export const REMOTE_MCP_HEADER = 'x-nexus-source' as const;
export const REMOTE_MCP_VALUE = 'remote-mcp' as const;

/**
 * Explicit allowlist of backend routes reachable from remote MCP.
 * Format: [HTTP_METHOD, anchored_RegExp_matching_pathname_only].
 *
 * The RegExp anchors (^ and $) are mandatory — a prefix match would allow
 * crafted paths to reach unlisted routes.
 */
const ALLOWED_ROUTES: ReadonlyArray<[string, RegExp]> = [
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

function isAllowed(method: string, rawUrl: string): boolean {
  const m = method.toUpperCase();
  const pathOnly = rawUrl.split('?')[0].replace(/\/$/, '') || '/';
  return ALLOWED_ROUTES.some(([am, re]) => am === m && re.test(pathOnly));
}

/**
 * Fastify preHandler — register as a global hook in server.ts:
 *   app.addHook('preHandler', remoteMcpGuard);
 *
 * No-op for every request that does not carry the remote-mcp header.
 */
export async function remoteMcpGuard(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (req.headers[REMOTE_MCP_HEADER] !== REMOTE_MCP_VALUE) {
    return; // Not a remote MCP request — do nothing
  }

  // Control 1: Block entirely if DEV_MODE is active.
  // Read from process.env at runtime — not a module-load constant — so that
  // the check reflects the actual runtime value and is testable.
  if (process.env.NEXUS_DEV_MODE === 'true') {
    await reply.status(403).send({
      error: {
        code: 'REMOTE_ACCESS_BLOCKED_DEV_MODE',
        message:
          'Remote MCP access is not permitted when NEXUS_DEV_MODE=true. ' +
          'DEV_MODE grants admin privileges to every request. ' +
          'Disable DEV_MODE and configure Firebase authentication before exposing remote endpoints.',
      },
    });
    return;
  }

  // Control 2: Enforce read-only allowlist
  if (!isAllowed(req.method, req.url)) {
    await reply.status(403).send({
      error: {
        code: 'OPERATION_NOT_PERMITTED',
        message: `Remote MCP: ${req.method} ${req.url.split('?')[0]} is not on the read-only allowlist.`,
      },
    });
    return;
  }

  // Allowed — continue to route handler (normal auth still applies)
}

// Export the allowlist for tests
export { ALLOWED_ROUTES };
