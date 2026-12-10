import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { checkRateLimit, kycRateLimiter } from '../../../lib/redis.ts';
import { verifyDriverBearerToken } from '../../lib/auth.ts';
import { getDriverKycByDriverId, verifyAndStoreDriverKyc } from './kyc.service.ts';

const verifyKycSchema = z.object({
  driverId: z.string().min(1),
  dlNumber: z.string().min(8).max(24),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vehicleType: z.enum(['bus', 'minibus', 'auto', 'magic_van', 'ferry']),
});

export async function registerKycRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/kyc/verify', async (request, reply) => {
    const rate = await checkRateLimit(kycRateLimiter, request.ip);
    if (!rate.success) {
      return reply.code(429).send({ message: 'Too many KYC verification attempts.' });
    }

    const parsed = verifyKycSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({
        message: 'Invalid KYC payload.',
        issues: parsed.error.issues,
      });
    }

    try {
      const result = await verifyAndStoreDriverKyc(parsed.data);
      return reply.code(200).send(result);
    } catch (err) {
      return reply.code(400).send({
        message: err instanceof Error ? err.message : 'KYC verification failed.',
      });
    }
  });

  app.get<{ Params: { driverId: string } }>(
    '/api/kyc/:driverId',
    async (request, reply) => {
      const authenticatedDriverId = verifyDriverBearerToken(request.headers.authorization);
      if (!authenticatedDriverId) {
        return reply.code(401).send({ message: 'Unauthorized driver token.' });
      }
      if (authenticatedDriverId !== request.params.driverId) {
        return reply.code(403).send({ message: 'Forbidden: Cannot access another driver KYC.' });
      }

      const record = await getDriverKycByDriverId(request.params.driverId);
      if (!record) {
        return reply.code(404).send({ message: 'KYC record not found.' });
      }
      return reply.code(200).send(record);
    }
  );
}
