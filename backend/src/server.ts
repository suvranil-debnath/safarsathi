import cors from '@fastify/cors';
import Fastify from 'fastify';

import { isUsingUpstashRedis } from '../lib/redis.ts';
import { registerKycRoutes } from './domains/kyc/kyc.routes.ts';
import { registerRouteDomainRoutes } from './domains/routes/routes.routes.ts';
import { registerTelemetryRoutes } from './domains/telemetry/telemetry.routes.ts';
import { createTelemetrySocketServer } from './domains/telemetry/telemetry.socket.ts';
import { startTelemetryWorkers } from './domains/telemetry/telemetry.worker.ts';
import { registerUserRoutes } from './domains/users/users.routes.ts';
import { env } from './lib/env.ts';
import { prisma } from './lib/prisma.ts';
import { isPostgisAvailable } from './shared/spatial.ts';

function resolveCorsOrigin(): boolean | string[] {
  if (!env.CORS_ORIGINS || env.CORS_ORIGINS.trim() === '*') {
    return true;
  }
  const list = env.CORS_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : true;
}

export async function buildSafarSathiServer() {
  const app = Fastify({
    logger: env.NODE_ENV === 'test' ? false : { level: env.LOG_LEVEL },
  });

  await app.register(cors, {
    origin: resolveCorsOrigin(),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  app.setErrorHandler((err, request, reply) => {
    const statusCode =
      typeof (err as { statusCode?: number }).statusCode === 'number' &&
      (err as { statusCode: number }).statusCode >= 400 &&
      (err as { statusCode: number }).statusCode < 500
        ? (err as { statusCode: number }).statusCode
        : 500;

    if (statusCode >= 500) {
      request.log.error(err, 'Unhandled backend error');
    }

    const message =
      statusCode >= 500 && env.NODE_ENV === 'production'
        ? 'Internal server error.'
        : err instanceof Error
          ? err.message
          : 'Request failed.';

    return reply.code(statusCode).send({ message, statusCode });
  });

  app.get('/', async (_request, reply) => {
    return reply.code(200).send({
      ok: true,
      service: 'safarsathi-backend',
      health: '/health',
      endpoints: [
        '/health',
        '/api/routes/catalog',
        '/api/routes/search',
        '/api/driver/register',
        '/api/driver/login',
      ],
    });
  });

  app.get('/health', async (_request, reply) => {
    let databaseConnected = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      databaseConnected = true;
    } catch {
      databaseConnected = false;
    }

    const postgisEnabled = databaseConnected
      ? await isPostgisAvailable(prisma)
      : false;
    const status = databaseConnected ? 200 : 503;

    return reply.code(status).send({
      ok: databaseConnected,
      service: 'safarsathi-backend',
      databaseConnected,
      postgisEnabled,
      upstashRedisConfigured: isUsingUpstashRedis,
      timestamp: new Date().toISOString(),
    });
  });

  // Strict Vertical-Slice Domain Routes
  await app.register(registerTelemetryRoutes);
  await app.register(registerRouteDomainRoutes);
  await app.register(registerUserRoutes);
  await app.register(registerKycRoutes);

  // High-throughput WebSocket layer isolated inside telemetry domain (disabled on stateless Vercel)
  const isServerless = process.env.VERCEL === '1';
  const io = isServerless ? null : createTelemetrySocketServer(app.server);
  const runWorkers = env.NODE_ENV !== 'test' && !isServerless && io !== null;
  const stopWorkers = runWorkers && io ? startTelemetryWorkers(io) : () => {};

  app.addHook('onClose', async () => {
    stopWorkers();
    if (io) {
      await io.close();
    }
    await prisma.$disconnect();
  });

  return { app, io };
}

const isEntrypoint =
  process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js');

if (isEntrypoint) {
  const { app } = await buildSafarSathiServer();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down SafarSathi server...');
    await app.close();
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({ port: env.PORT, host: env.HOST });
}
