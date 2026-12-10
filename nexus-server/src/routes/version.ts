import type { FastifyPluginAsync } from 'fastify';
import type { ServerVersion } from '@nexus/shared';
import { config } from '../config';

export const versionRoute: FastifyPluginAsync = async (app) => {
  app.get<{ Reply: ServerVersion }>('/version', async (_req, reply) => {
    return reply.send({
      version: config.version,
      minDesktopVersion: config.minDesktopVersion,
    });
  });
};
