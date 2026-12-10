import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';

import { verifyRawDriverToken } from '../../lib/auth.ts';
import { prisma } from '../../lib/prisma.ts';
import { locateProgressAlongRoute, type LatLng } from '../../shared/spatial.ts';
import { evaluateZeroTouchTripTransition } from './telemetry.geofence.ts';
import {
  appendTelemetryToBatchBuffer,
  clearTripFromActiveIndex,
  countActivePassengersOnTrip,
  getCachedTripState,
  recordDriverPingInRedis,
  recordPassengerFallbackInRedis,
  resolveTripIdForVehicle,
  setCachedTripState,
} from './telemetry.redis.ts';
import {
  bulkFlushSchema,
  driverPingSchema,
  ghostFlagSchema,
  passengerFallbackSchema,
  type CachedTripState,
  type DriverPingPayload,
} from './telemetry.types.ts';

async function loadTripContext(tripOrVehicleNumber: {
  tripId?: string;
  driverId: string;
  vehicleNumber: string;
}) {
  if (tripOrVehicleNumber.tripId) {
    const byId = await prisma.trip.findUnique({
      where: { id: tripOrVehicleNumber.tripId },
      include: { route: true, vehicle: true },
    });
    if (byId) return byId;
  }

  return prisma.trip.findFirst({
    where: {
      driverId: tripOrVehicleNumber.driverId,
      status: { in: ['ACTIVE', 'SCHEDULED'] },
    },
    include: { route: true, vehicle: true },
    orderBy: { departureTime: 'asc' },
  });
}

async function processDriverPing(
  io: SocketIOServer,
  ping: DriverPingPayload
): Promise<void> {
  const trip = await loadTripContext({
    tripId: ping.tripId,
    driverId: ping.driverId,
    vehicleNumber: ping.vehicleNumber,
  });

  if (!trip) return;

  const polyline = Array.isArray(trip.route.polylineCoords)
    ? (trip.route.polylineCoords as unknown as LatLng[])
    : [];

  const snapped = await locateProgressAlongRoute(
    prisma,
    { lat: ping.latitude, lng: ping.longitude },
    polyline
  );

  const prevCached = await getCachedTripState(trip.id);

  // Zero-Touch Trip Logic against Start/End PostGIS geofences
  const geofenceOutcome = await evaluateZeroTouchTripTransition({
    tripId: trip.id,
    currentStatus: prevCached?.status ?? trip.status,
    point: { lat: ping.latitude, lng: ping.longitude },
    speedKmh: ping.speedKmh,
    startCenter: { lat: trip.route.startLat, lng: trip.route.startLng },
    endCenter: { lat: trip.route.endLat, lng: trip.route.endLng },
    geofenceRadiusM: trip.route.geofenceRadiusM,
    stationaryEndCount: prevCached?.stationaryEndCount ?? 0,
  });

  const remainingPct = Math.max(0, 100 - snapped.progressPercentage);
  const etaMinutes =
    geofenceOutcome.nextStatus === 'COMPLETED'
      ? 0
      : Math.max(1, Math.round((remainingPct / 100) * 45));

  const passengerCount =
    prevCached?.passengerContributors ?? (await countActivePassengersOnTrip(trip.id));

  const nextState: CachedTripState = {
    tripId: trip.id,
    vehicleId: trip.vehicleId,
    vehicleNumber: trip.vehicle.vehicleNumber,
    routeId: trip.routeId,
    status: geofenceOutcome.nextStatus,
    activeEmitterSource: 'driver',
    promotedPassengerUuid: null,
    signalPhase: 'live',
    lastLat: ping.latitude,
    lastLng: ping.longitude,
    snappedLat: snapped.snappedPoint.lat,
    snappedLng: snapped.snappedPoint.lng,
    progressPercentage:
      geofenceOutcome.nextStatus === 'COMPLETED' ? 100 : snapped.progressPercentage,
    currentSpeedKmh: Math.round(ping.speedKmh),
    etaMinutes,
    lastDriverPingAt: ping.timestamp,
    lastPingAt: Date.now(),
    stationaryEndCount: geofenceOutcome.stationaryEndCount,
    passengerContributors: passengerCount,
  };

  await recordDriverPingInRedis(nextState);

  await appendTelemetryToBatchBuffer({
    tripId: trip.id,
    emitterType: 'DRIVER',
    emitterId: ping.driverId,
    latitude: ping.latitude,
    longitude: ping.longitude,
    speedKmh: ping.speedKmh,
    heading: ping.heading,
    snappedProgress: nextState.progressPercentage,
    recordedAt: new Date(ping.timestamp).toISOString(),
  });

  if (geofenceOutcome.nextStatus === 'COMPLETED') {
    await clearTripFromActiveIndex(trip.id);
  }

  const progressEvent = {
    vehicleId: trip.vehicleId,
    progressPercentage: nextState.progressPercentage,
    currentSpeedKmh: nextState.currentSpeedKmh,
    etaMinutes: nextState.etaMinutes,
    signalPhase: 'live' as const,
    lastPingSecondsAgo: 1,
    activeEmitterSource: 'driver' as const,
    passengerContributors: passengerCount,
  };

  io.to(`vehicle:${trip.vehicleId}`).emit('vehicle:progress', progressEvent);
  io.to(`vehicle:${trip.id}`).emit('vehicle:progress', {
    ...progressEvent,
    vehicleId: trip.id,
  });
}

export function createTelemetrySocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    socket.on('vehicle:subscribe', (payload: { vehicleId?: string }) => {
      if (payload?.vehicleId) {
        void socket.join(`vehicle:${payload.vehicleId}`);
      }
    });

    socket.on('vehicle:unsubscribe', (payload: { vehicleId?: string }) => {
      if (payload?.vehicleId) {
        void socket.leave(`vehicle:${payload.vehicleId}`);
      }
    });

    socket.on('telemetry:driver-ping', async (raw: unknown) => {
      try {
        const parsed = driverPingSchema.safeParse(raw);
        if (!parsed.success) return;

        const tokenDriverId = verifyRawDriverToken(parsed.data.authToken);
        if (!tokenDriverId || tokenDriverId !== parsed.data.driverId) {
          socket.emit('driver:authorization-revoked');
          return;
        }

        const driver = await prisma.driver.findUnique({
          where: { id: parsed.data.driverId },
          select: { authorizationStatus: true },
        });

        if (!driver || driver.authorizationStatus !== 'VERIFIED') {
          socket.emit('driver:authorization-revoked');
          return;
        }

        await processDriverPing(io, parsed.data);
      } catch (err) {
        console.error('[safarsathi:socket] Driver ping handling failed:', err);
      }
    });

    socket.on(
      'telemetry:bulk-flush',
      async (raw: unknown, ack?: (res: { ok: boolean }) => void) => {
        try {
          const parsed = bulkFlushSchema.safeParse(raw);
          if (!parsed.success) {
            ack?.({ ok: false });
            return;
          }

          for (const ping of parsed.data.batch) {
            const tokenDriverId = verifyRawDriverToken(ping.authToken);
            if (!tokenDriverId || tokenDriverId !== ping.driverId) {
              socket.emit('driver:authorization-revoked');
              ack?.({ ok: false });
              return;
            }
            await processDriverPing(io, ping);
          }
          ack?.({ ok: true });
        } catch (err) {
          console.error('[safarsathi:socket] Bulk telemetry flush failed:', err);
          ack?.({ ok: false });
        }
      }
    );

    socket.on('telemetry:passenger-fallback', async (raw: unknown) => {
      try {
        const parsed = passengerFallbackSchema.safeParse(raw);
        if (!parsed.success) return;

        const ping = parsed.data;
        await prisma.passenger.upsert({
          where: { uuid: ping.deviceUuid },
          create: { uuid: ping.deviceUuid },
          update: { lastSeenAt: new Date() },
        });

        const tripId = await resolveTripIdForVehicle(ping.vehicleId);
        if (!tripId) return;

        const { passengerContributors } = await recordPassengerFallbackInRedis(tripId, ping);
        const cached = await getCachedTripState(tripId);
        if (!cached) return;

        // Only if this passenger is the currently promoted fallback emitter, advance route progress
        if (
          cached.activeEmitterSource === 'passenger_handover' &&
          cached.promotedPassengerUuid === ping.deviceUuid
        ) {
          const trip = await prisma.trip.findUnique({
            where: { id: tripId },
            include: { route: true },
          });
          const polyline = Array.isArray(trip?.route.polylineCoords)
            ? (trip.route.polylineCoords as unknown as LatLng[])
            : [];
          const snapped = await locateProgressAlongRoute(
            prisma,
            { lat: ping.latitude, lng: ping.longitude },
            polyline
          );

          const nextState: CachedTripState = {
            ...cached,
            lastLat: ping.latitude,
            lastLng: ping.longitude,
            snappedLat: snapped.snappedPoint.lat,
            snappedLng: snapped.snappedPoint.lng,
            progressPercentage: snapped.progressPercentage,
            currentSpeedKmh: Math.round(ping.speedKmh),
            etaMinutes: Math.max(
              1,
              Math.round(((100 - snapped.progressPercentage) / 100) * 45)
            ),
            lastPingAt: Date.now(),
            passengerContributors,
          };

          await setCachedTripState(nextState);
          await appendTelemetryToBatchBuffer({
            tripId,
            emitterType: 'PASSENGER_HANDOVER',
            emitterId: ping.deviceUuid,
            latitude: ping.latitude,
            longitude: ping.longitude,
            speedKmh: ping.speedKmh,
            heading: ping.heading,
            snappedProgress: nextState.progressPercentage,
            recordedAt: new Date(ping.timestamp).toISOString(),
          });

          const payload = {
            vehicleId: nextState.vehicleId,
            progressPercentage: nextState.progressPercentage,
            currentSpeedKmh: nextState.currentSpeedKmh,
            etaMinutes: nextState.etaMinutes,
            signalPhase: 'handover' as const,
            lastPingSecondsAgo: 1,
            activeEmitterSource: 'passenger_handover' as const,
            passengerContributors,
          };
          io.to(`vehicle:${nextState.vehicleId}`).emit('vehicle:progress', payload);
          io.to(`vehicle:${tripId}`).emit('vehicle:progress', {
            ...payload,
            vehicleId: tripId,
          });
        }
      } catch (err) {
        console.error('[safarsathi:socket] Passenger fallback handling failed:', err);
      }
    });

    socket.on('vehicle:flag-ghost', async (raw: unknown) => {
      try {
        const parsed = ghostFlagSchema.safeParse(raw);
        if (!parsed.success) return;

        const tripId = await resolveTripIdForVehicle(parsed.data.vehicleId);
        if (!tripId) return;

        const passenger = await prisma.passenger.upsert({
          where: { uuid: parsed.data.deviceUuid },
          create: { uuid: parsed.data.deviceUuid },
          update: { lastSeenAt: new Date() },
        });

        await prisma.ghostReport.create({
          data: {
            tripId,
            passengerId: passenger.id,
            reason: parsed.data.reason ?? 'Passenger flagged ghost or mismatched route.',
          },
        });
      } catch (err) {
        console.error('[safarsathi:socket] Ghost report handling failed:', err);
      }
    });
  });

  return io;
}
