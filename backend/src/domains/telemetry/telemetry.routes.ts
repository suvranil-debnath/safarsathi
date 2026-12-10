import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import {
  evaluateDriverTtlAndHandover,
  getCachedTripState,
  listActiveTripIds,
} from './telemetry.redis.ts';
import { flushBufferedTelemetryToPostgres } from './telemetry.worker.ts';

const tripParamSchema = z.object({
  tripId: z.string().min(1),
});

export async function registerTelemetryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/telemetry/active', async (_request, reply) => {
    const tripIds = await listActiveTripIds();
    const states = (
      await Promise.all(tripIds.map((id) => getCachedTripState(id)))
    ).filter(Boolean);
    return reply.code(200).send({ count: states.length, trips: states });
  });

  app.post('/api/telemetry/flush', async (_request, reply) => {
    const result = await flushBufferedTelemetryToPostgres();
    return reply.code(200).send(result);
  });

  app.post<{ Params: { tripId: string } }>(
    '/api/telemetry/:tripId/handover-check',
    async (request, reply) => {
      const parsed = tripParamSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Invalid tripId parameter.' });
      }
      const result = await evaluateDriverTtlAndHandover(parsed.data.tripId);
      if (!result.state) {
        return reply.code(404).send({ message: 'Active trip state not found.' });
      }
      return reply.code(200).send(result);
    }
  );
}
