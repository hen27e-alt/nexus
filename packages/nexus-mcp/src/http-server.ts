#!/usr/bin/env node
/**
 * NEXUS MCP — Streamable HTTP transport (127.0.0.1:3001)
 *
 * Security gates (all enforced before any MCP logic):
 *  1. assertNotDevModeForRemote — exits if NEXUS_DEV_MODE=true
 *  2. NEXUS_MCP_BEARER_TOKEN required at startup
 *  3. DNS-rebinding protection (localhost-only Host header)
 *  4. Rate limiting (60 req/min per IP, 10 concurrent, 64 KiB body)
 *  5. Bearer token auth (timing-safe compare) on every request
 *  6. Read-only tool enforcement — nexus_submit_job and any unknown tool rejected server-side
 *  7. X-Nexus-Source: remote-mcp injected on every backend proxy request
 *
 * Never listens on 0.0.0.0. Never starts if DEV_MODE active.
 */

import express, { type Request, type Response, type NextFunction, type Express } from 'express';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  assertNotDevModeForRemote,
  timingSafeTokenCompare,
  RATE_LIMIT_CONFIG,
  createIdempotentRelease,
} from './security.js';
import { TOOLS, READ_ONLY_TOOL_NAMES, callTool, REMOTE_MCP_HEADER } from './tools.js';

// ─── Startup guards ───────────────────────────────────────────────────────────

assertNotDevModeForRemote(); // throws if NEXUS_DEV_MODE=true

const BEARER_TOKEN = process.env.NEXUS_MCP_BEARER_TOKEN;
if (!BEARER_TOKEN || BEARER_TOKEN.length < 32) {
  console.error('[nexus-mcp-http] NEXUS_MCP_BEARER_TOKEN is required (min 32 chars). Exiting.');
  process.exit(1);
}

const HTTP_HOST = '127.0.0.1'; // never 0.0.0.0
const HTTP_PORT = parseInt(process.env.NEXUS_MCP_HTTP_PORT ?? '3001', 10);
const SERVER_VERSION = '0.1.0';

// ─── Express app ──────────────────────────────────────────────────────────────

const app: Express = express();

// DNS-rebinding protection: only allow 127.0.0.1 and localhost Host headers
app.use((req: Request, res: Response, next: NextFunction) => {
  const host = req.headers.host ?? '';
  const hostname = host.split(':')[0];
  if (hostname !== '127.0.0.1' && hostname !== 'localhost' && hostname !== '[::1]') {
    res.status(403).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Invalid Host header — only 127.0.0.1 is accepted' },
      id: null,
    });
    return;
  }
  next();
});

// Content-Length body size guard — rejects oversized requests before body is parsed
app.use((req: Request, res: Response, next: NextFunction) => {
  const contentLength = parseInt(req.headers['content-length'] ?? '0', 10);
  if (contentLength > RATE_LIMIT_CONFIG.maxBodyBytes) {
    res.status(413).json({
      jsonrpc: '2.0',
      error: { code: -32700, message: `Request body exceeds ${RATE_LIMIT_CONFIG.maxBodyBytes} bytes` },
      id: null,
    });
    return;
  }
  next();
});

// Rate limiting — per IP, applied before body parsing
app.use(rateLimit({
  windowMs: RATE_LIMIT_CONFIG.windowMs,
  max: RATE_LIMIT_CONFIG.maxRequestsPerWindow,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Rate limit exceeded. Max 60 requests per minute.' },
      id: null,
    });
  },
}));

// Health probe — BEFORE auth (does not expose data)
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'nexus-mcp-http', version: SERVER_VERSION });
});

// JSON body parser with size limit (belt-and-suspenders alongside Content-Length check)
app.use(express.json({ limit: `${RATE_LIMIT_CONFIG.maxBodyBytes}b` }));

// Bearer token authentication — never log the token value
app.use((req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'] ?? '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!timingSafeTokenCompare(provided, BEARER_TOKEN)) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Unauthorized — valid Bearer token required' },
      id: null,
    });
    return;
  }
  next();
});

// Concurrent request limiter
let activeRequests = 0;
app.use((_req: Request, res: Response, next: NextFunction) => {
  if (activeRequests >= RATE_LIMIT_CONFIG.maxConcurrent) {
    res.status(503).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Server busy — too many concurrent requests' },
      id: null,
    });
    return;
  }
  activeRequests++;
  const releaseSlot = createIdempotentRelease(() => {
    activeRequests = Math.max(0, activeRequests - 1);
  });
  // Both events may fire for one response. Release the slot exactly once.
  res.once('finish', releaseSlot);
  res.once('close', releaseSlot);
  next();
});

// ─── MCP server factory (stateless: new instance per request) ────────────────
// In stateless Streamable HTTP, each request creates a fresh transport+server.
// Handler logic lives in tools.ts — no business logic is duplicated here.

function createMcpServerForRequest(): { server: Server; transport: StreamableHTTPServerTransport } {
  const server = new Server(
    { name: 'nexus-mcp-http', version: SERVER_VERSION },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const safeArgs = (args ?? {}) as Record<string, unknown>;

    // Server-side read-only enforcement
    if (!READ_ONLY_TOOL_NAMES.has(name) || name === 'nexus_submit_job') {
      return {
        content: [{ type: 'text' as const, text: `Tool '${name}' is not available via Remote MCP. Only read-only tools are permitted.` }],
        isError: true,
      };
    }

    try {
      return await callTool(name, safeArgs, REMOTE_MCP_HEADER as unknown as Record<string, string>);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { content: [{ type: 'text' as const, text: `Tool ${name} failed: ${msg}` }], isError: true };
    }
  });

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless — no session tracking
  });

  return { server, transport };
}

// MCP route — handles POST (JSON-RPC), GET (SSE), DELETE (session end)
// New server+transport per request — required by the stateless Streamable HTTP spec.
app.all('/mcp', async (req: Request, res: Response) => {
  const { server, transport } = createMcpServerForRequest();
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// Reject everything else
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

// ─── Entry point ──────────────────────────────────────────────────────────────

function main() {
  const httpServer = createServer(app);
  httpServer.listen(HTTP_PORT, HTTP_HOST, () => {
    console.error(`[nexus-mcp-http] started v${SERVER_VERSION} → http://${HTTP_HOST}:${HTTP_PORT}/mcp`);
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main();

export { app }; // exported for testing
