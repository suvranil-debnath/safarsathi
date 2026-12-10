import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { checkRateLimit, apiRateLimiter } from '../../../lib/redis.ts';
import { verifyDriverBearerToken } from '../../lib/auth.ts';
import { prisma } from '../../lib/prisma.ts';
import {
  loginDriverAccount,
  registerDriverAccount,
  updateDriverVehicleDetails,
  upsertDriverTrips,
  upsertPassengerByUuid,
} from './users.service.ts';

const tripSchema = z.object({
  departureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  arrivalTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  routeLabel: z.string().default(''),
  startStop: z.string().min(2),
  intermediateStops: z.array(z.string().trim().min(1)).default([]),
  dropoffStop: z.string().min(2),
  catalogKey: z.string().trim().optional(),
  existingRouteId: z.string().trim().optional(),
  category: z.string().trim().optional(),
});

const registerSchema = z.object({
  phoneNumber: z.string().min(10),
  password: z.string().min(6),
  dlNumber: z.string().min(8),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vehicleNumber: z.string().min(6),
  vehicleType: z.enum(['bus', 'minibus', 'auto', 'magic_van', 'ferry']),
  vehicleCategory: z.enum(['private', 'govt']).default('private'),
  passengerCapacity: z.coerce.number().int().min(1).max(200),
  trips: z.array(tripSchema).min(1),
});

const loginSchema = z.object({
  phoneNumber: z.string().min(10),
  password: z.string().min(6),
});

const updateTripsSchema = z.object({
  trips: z.array(tripSchema).min(1),
});

const updateVehicleSchema = z.object({
  vehicleNumber: z.string().min(6),
  vehicleType: z.enum(['bus', 'minibus', 'auto', 'magic_van', 'ferry']),
  vehicleCategory: z.enum(['private', 'govt']).default('private'),
  passengerCapacity: z.coerce.number().int().min(1).max(200),
});

const passengerBootstrapSchema = z.object({
  uuid: z.string().uuid(),
});

async function requireVerifiedDriverId(authHeader?: string): Promise<string | null> {
  const driverId = verifyDriverBearerToken(authHeader);
  if (!driverId) return null;

  const driver = await prisma.driver.findUnique({
    where: { id: driverId },
    select: { id: true, authorizationStatus: true },
  });
  if (!driver || driver.authorizationStatus !== 'VERIFIED') {
    return null;
  }
  return driver.id;
}

export async function registerUserRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/driver/register', async (request, reply) => {
    const rate = await checkRateLimit(apiRateLimiter, request.ip);
    if (!rate.success) {
      return reply.code(429).send({ message: 'Rate limit exceeded.' });
    }

    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({
        message: 'Authorization denied: Invalid registration details.',
        issues: parsed.error.issues,
      });
    }

    const deviceUuid =
      (request.headers['x-device-uuid'] as string | undefined) ?? 'unknown-device';

    try {
      const session = await registerDriverAccount({
        ...parsed.data,
        deviceUuid,
      });
      return reply.code(201).send(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Driver registration failed.';
      const statusCode = msg.startsWith('Authorization denied') ? 409 : 503;
      return reply.code(statusCode).send({
        message:
          statusCode === 503
            ? 'Database unavailable. Please try again in a moment.'
            : msg,
      });
    }
  });

  app.post('/api/driver/login', async (request, reply) => {
    const rate = await checkRateLimit(apiRateLimiter, request.ip);
    if (!rate.success) {
      return reply.code(429).send({ message: 'Rate limit exceeded.' });
    }

    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(401).send({ message: 'Authorization denied: Invalid credentials.' });
    }

    const deviceUuid =
      (request.headers['x-device-uuid'] as string | undefined) ?? 'unknown-device';

    try {
      const session = await loginDriverAccount({
        ...parsed.data,
        deviceUuid,
      });
      return reply.code(200).send(session);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authorization denied.';
      const statusCode = msg.startsWith('Authorization denied') ? 401 : 503;
      return reply.code(statusCode).send({
        message:
          statusCode === 503
            ? 'Database unavailable. Please try again in a moment.'
            : msg,
      });
    }
  });

  app.put('/api/driver/trips', async (request, reply) => {
    const driverId = await requireVerifiedDriverId(request.headers.authorization);
    if (!driverId) {
      return reply.code(401).send({ message: 'Unauthorized driver token.' });
    }

    const parsed = updateTripsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ message: 'Invalid trips payload.' });
    }

    try {
      const trips = await upsertDriverTrips({ driverId, trips: parsed.data.trips });
      return reply.code(200).send({ trips });
    } catch {
      return reply.code(503).send({ message: 'Database unavailable while saving trips.' });
    }
  });

  app.put('/api/driver/vehicle', async (request, reply) => {
    const driverId = await requireVerifiedDriverId(request.headers.authorization);
    if (!driverId) {
      return reply.code(401).send({ message: 'Unauthorized driver token.' });
    }

    const parsed = updateVehicleSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ message: 'Invalid vehicle details.' });
    }

    try {
      const vehicle = await updateDriverVehicleDetails({
        driverId,
        ...parsed.data,
      });
      return reply.code(200).send({ vehicle });
    } catch {
      return reply.code(503).send({ message: 'Database unavailable while saving vehicle.' });
    }
  });

  app.post('/api/passengers/bootstrap', async (request, reply) => {
    const parsed = passengerBootstrapSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ message: 'Valid passenger UUID is required.' });
    }

    const passenger = await upsertPassengerByUuid(parsed.data.uuid);
    return reply.code(200).send({ passenger });
  });
}
