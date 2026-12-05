import Fastify from 'fastify';
import fastifyWebsocket from '@fastify/websocket';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import { config } from './config';
import { healthRoute } from './routes/health';
import { versionRoute } from './routes/version';
import { eventBus } from './events/bus';

export async function buildServer() {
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
    secret: process.env.NEXUS_SESSION_SECRET ?? 'nexus-dev-secret-change-in-production',
  });

  await app.register(fastifyWebsocket);

  // Routes
  await app.register(healthRoute, { prefix: '/api/v1' });
  await app.register(versionRoute, { prefix: '/api/v1' });

  // WebSocket events endpoint
  await app.register(async (wsApp) => {
    wsApp.get('/api/v1/events', { websocket: true }, (socket) => {
      app.log.info('WebSocket client connected');

      socket.send(
        JSON.stringify({
          type: 'server.health',
          timestamp: new Date().toISOString(),
          payload: { status: 'ok', version: config.version },
        })
      );

      const unsubscribe = eventBus.subscribe((event) => {
        if (socket.readyState === socket.OPEN) {
          socket.send(JSON.stringify(event));
        }
      });

      socket.on('close', () => {
        unsubscribe();
        app.log.info('WebSocket client disconnected');
      });

      socket.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as { type: string };
          if (msg.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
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
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
