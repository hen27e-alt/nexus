import type { FastifyPluginAsync } from 'fastify';
import type { ServerHealth } from '@nexus/shared';
import { config } from '../config';

const startTime = Date.now();

export const healthRoute: FastifyPluginAsync = async (app) => {
  app.get<{ Reply: ServerHealth }>('/health', {
    schema: {
      response: {
        200: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            version: { type: 'string' },
            uptime_sec: { type: 'number' },
          },
        },
      },
    },
  }, async (_req, reply) => {
    return reply.send({
      status: 'ok',
      version: config.version,
      uptime_sec: Math.floor((Date.now() - startTime) / 1000),
    });
  });
};
