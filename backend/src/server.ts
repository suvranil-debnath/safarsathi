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

export async function buildSafarSathiServer() {
  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
  });

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  app.get('/health', async () => {
    const postgisEnabled = await isPostgisAvailable(prisma);
    return {
      ok: true,
      service: 'safarsathi-backend',
      postgisEnabled,
      upstashRedisConfigured: isUsingUpstashRedis,
      timestamp: new Date().toISOString(),
    };
  });

  // Strict Vertical-Slice Domain Routes
  await app.register(registerTelemetryRoutes);
  await app.register(registerRouteDomainRoutes);
  await app.register(registerUserRoutes);
  await app.register(registerKycRoutes);

  // High-throughput WebSocket layer isolated inside telemetry domain
  const io = createTelemetrySocketServer(app.server);
  const stopWorkers = env.NODE_ENV === 'test' ? () => {} : startTelemetryWorkers(io);

  app.addHook('onClose', async () => {
    stopWorkers();
    await io.close();
    await prisma.$disconnect();
  });

  return { app, io };
}

const isEntrypoint =
  process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js');

if (isEntrypoint) {
  const { app } = await buildSafarSathiServer();
  await app.listen({ port: env.PORT, host: env.HOST });
}
