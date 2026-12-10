import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { apiRateLimiter, checkRateLimit } from '../../../lib/redis.ts';
import { generateAnywhereStopsLive } from './anywhereStop.service.ts';
import { searchExistingRoutes } from './routeCatalog.service.ts';
import { getActiveVehicleById, searchActiveVehicles } from './routes.service.ts';

const catalogQuerySchema = z.object({
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const searchQuerySchema = z.object({
  origin: z.string().optional(),
  destination: z.string().optional(),
  vehicleType: z
    .enum(['all', 'bus', 'minibus', 'auto', 'magic_van', 'ferry'])
    .default('all'),
  vehicleCategory: z.enum(['all', 'private', 'govt']).default('all'),
});

const anywhereStopBodySchema = z.object({
  startName: z.string().min(2),
  endName: z.string().min(2),
  intermediateStops: z.array(z.string().min(2)).optional(),
  startCoord: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
  endCoord: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
});

export async function registerRouteDomainRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/routes/catalog', async (request, reply) => {
    const rate = await checkRateLimit(apiRateLimiter, request.ip);
    if (!rate.success) {
      return reply.code(429).send({ message: 'Rate limit exceeded.' });
    }

    const parsed = catalogQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Invalid route catalog query.' });
    }

    const result = await searchExistingRoutes({
      query: parsed.data.q,
      limit: parsed.data.limit,
    });
    return reply.code(200).send(result);
  });

  app.get('/api/routes/search', async (request, reply) => {
    const rate = await checkRateLimit(apiRateLimiter, request.ip);
    if (!rate.success) {
      return reply.code(429).send({ message: 'Rate limit exceeded.' });
    }

    const parsed = searchQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Invalid route search query.' });
    }

    const vehicles = await searchActiveVehicles(parsed.data);
    return reply.code(200).send({ vehicles });
  });

  app.get<{ Params: { vehicleId: string } }>(
    '/api/vehicles/:vehicleId',
    async (request, reply) => {
      const rate = await checkRateLimit(apiRateLimiter, request.ip);
      if (!rate.success) {
        return reply.code(429).send({ message: 'Rate limit exceeded.' });
      }

      const vehicle = await getActiveVehicleById(request.params.vehicleId);
      if (!vehicle) {
        return reply.code(404).send({ message: 'Active vehicle not found.' });
      }
      return reply.code(200).send(vehicle);
    }
  );

  app.post('/api/routes/anywhere-stops', async (request, reply) => {
    const parsed = anywhereStopBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({
        message: 'Invalid stop generator payload.',
        issues: parsed.error.issues,
      });
    }

    const result = await generateAnywhereStopsLive(parsed.data);
    return reply.code(200).send(result);
  });
}
