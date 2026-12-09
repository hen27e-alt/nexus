#!/usr/bin/env node
/**
 * NEXUS MCP Server — STDIO transport entry point
 *
 * Local-only. Never pipe stdin/stdout to a network socket.
 * Remote HTTP transport lives in http-server.ts.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { TOOLS, callTool } from './tools.js';

const SERVER_VERSION = '0.1.0';

const server = new Server(
  { name: 'nexus-mcp', version: SERVER_VERSION },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const safeArgs = (args ?? {}) as Record<string, unknown>;
  // STDIO transport: no extra headers needed (local dev only, no remote-mcp guard)
  try {
    return await callTool(name, safeArgs);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { content: [{ type: 'text' as const, text: `Tool ${name} failed: ${msg}` }], isError: true };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[nexus-mcp] started v${SERVER_VERSION} (STDIO)`);
}

main().catch((err) => {
  console.error('[nexus-mcp] fatal:', err);
  process.exit(1);
});
