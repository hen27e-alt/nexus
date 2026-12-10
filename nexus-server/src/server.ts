import Fastify from 'fastify';
import fastifyWebsocket from '@fastify/websocket';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import type { SocketStream } from '@fastify/websocket';
import { config } from './config';
import { healthRoute } from './routes/health';
import { versionRoute } from './routes/version';
import { authRoutes } from './routes/v1/auth';
import { engineRoutes } from './routes/v1/engines';
import { jobRoutes } from './routes/v1/jobs';
import { nodeRoutes } from './routes/v1/nodes';
import { channelRoutes } from './routes/v1/channels';
import { authPlugin } from './auth/middleware';
import { remoteMcpGuard } from './auth/remote-mcp';
import { startHealthScheduler, stopHealthScheduler } from './engines/health-scheduler';
import { eventBus } from './events/bus';

export async function buildServer() {
  const sessionSecret = process.env.NEXUS_SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (process.env.NEXUS_DEV_MODE === 'true') {
      throw new Error('NEXUS_DEV_MODE must be disabled in production.');
    }
    if (!sessionSecret || sessionSecret.length < 32) {
      throw new Error('NEXUS_SESSION_SECRET must be configured with at least 32 characters in production.');
    }
    if (!['127.0.0.1', '::1', 'localhost'].includes(config.host)) {
      throw new Error('NEXUS SERVER is configured for localhost-only access. Do not bind to a public network interface.');
    }
  }

  const app = Fastify({
    logger: {
      level: config.logLevel,
      transport:
        process.env.NODE_ENV !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
  });

  await app.register(fastifyCors, {
    origin: ['app://nexus-desktop', 'http://localhost:5173'],
    credentials: true,
  });

  await app.register(fastifyCookie, {
    secret: sessionSecret ?? 'nexus-dev-secret-change-in-production',
  });

  await app.register(fastifyWebsocket);

  // Remote MCP guard — must run before auth plugin so DEV_MODE block fires first.
  // No-op for all requests that do not carry X-Nexus-Source: remote-mcp.
  app.addHook('preHandler', remoteMcpGuard);

  // Auth plugin — decorates req.user on every request
  await app.register(authPlugin);

  // Routes
  await app.register(healthRoute, { prefix: '/api/v1' });
  await app.register(versionRoute, { prefix: '/api/v1' });
  await app.register(authRoutes, { prefix: '/api/v1' });
  await app.register(engineRoutes, { prefix: '/api/v1' });
  await app.register(jobRoutes, { prefix: '/api/v1' });
  await app.register(nodeRoutes, { prefix: '/api/v1' });
  await app.register(channelRoutes, { prefix: '/api/v1' });

  // WebSocket events endpoint
  await app.register(async (wsApp) => {
    wsApp.get('/api/v1/events', { websocket: true }, (connection: SocketStream) => {
      const ws = connection.socket;
      app.log.info('WebSocket client connected');

      ws.send(
        JSON.stringify({
          type: 'server.health',
          timestamp: new Date().toISOString(),
          payload: { status: 'ok', version: config.version },
        })
      );

      const unsubscribe = eventBus.subscribe((event) => {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify(event));
        }
      });

      ws.on('close', () => {
        unsubscribe();
        app.log.info('WebSocket client disconnected');
      });

      ws.on('message', (raw: Buffer) => {
        try {
          const msg = JSON.parse(raw.toString()) as { type: string };
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
          }
        } catch {
          // ignore malformed messages
        }
      });
    });
  });

  return app;
}

async function main() {
  const app = await buildServer();
  try {
    await app.listen({ port: config.port, host: config.host });
    app.log.info(`NEXUS SERVER listening on ${config.host}:${config.port}`);
    startHealthScheduler();
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal} — shutting down`);
    stopHealthScheduler();
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
