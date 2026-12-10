import type { Server as SocketIOServer } from 'socket.io';

import { env } from '../../lib/env.ts';
import { prisma } from '../../lib/prisma.ts';
import {
  clearTripFromActiveIndex,
  drainTelemetryBatchBuffer,
  evaluateDriverTtlAndHandover,
  getCachedTripState,
  listActiveTripIds,
  listTripsWithExpiredDriverTtl,
} from './telemetry.redis.ts';
import type { BufferedTelemetryPoint } from './telemetry.types.ts';

function computeSmoothedSpeed(points: BufferedTelemetryPoint[]): number {
  if (!points.length) return 0;
  const total = points.reduce((sum, pt) => sum + pt.speedKmh, 0);
  return Number((total / points.length).toFixed(1));
}

/**
 * Batch-processing worker:
 * Periodically drains buffered 3-second telemetry points from Redis, smooths velocity,
 * updates live Trip state in PostgreSQL, and bulk-inserts historical TelemetryPoint rows.
 */
export async function flushBufferedTelemetryToPostgres(): Promise<{
  tripsFlushed: number;
  pointsInserted: number;
}> {
  const tripIds = await listActiveTripIds();
  let tripsFlushed = 0;
  let pointsInserted = 0;

  for (const tripId of tripIds) {
    const batch = await drainTelemetryBatchBuffer(tripId, 250);
    if (batch.length === 0) continue;

    const latest = batch[batch.length - 1];
    const smoothedSpeed = computeSmoothedSpeed(batch);
    const cached = await getCachedTripState(tripId);

    try {
      await prisma.telemetryPoint.createMany({
        data: batch.map((pt) => ({
          tripId: pt.tripId,
          emitterType: pt.emitterType,
          emitterId: pt.emitterId,
          latitude: pt.latitude,
          longitude: pt.longitude,
          speedKmh: pt.speedKmh,
          heading: pt.heading,
          snappedProgress: pt.snappedProgress,
          recordedAt: new Date(pt.recordedAt),
        })),
      });

      await prisma.trip.update({
        where: { id: tripId },
        data: {
          lastLat: latest.latitude,
          lastLng: latest.longitude,
          currentSpeedKmh: smoothedSpeed,
          progressPercentage: latest.snappedProgress,
          etaMinutes: cached?.etaMinutes ?? 0,
          activeEmitterSource:
            cached?.activeEmitterSource === 'passenger_handover'
              ? 'PASSENGER_HANDOVER'
              : 'DRIVER',
          promotedPassengerUuid: cached?.promotedPassengerUuid ?? null,
          lastPingAt: new Date(latest.recordedAt),
        },
      });

      if (cached?.status === 'COMPLETED') {
        await clearTripFromActiveIndex(tripId);
      }

      tripsFlushed += 1;
      pointsInserted += batch.length;
    } catch (err) {
      console.error(`[safarsathi:worker] Failed flushing trip ${tripId}:`, err);
    }
  }

  return { tripsFlushed, pointsInserted };
}

/**
 * Scans active trips every 3 seconds for 60s driver TTL expiration and triggers
 * passenger handover + real-time Socket.io status broadcasts.
 */
export async function runHandoverSweep(io: SocketIOServer | null): Promise<void> {
  const candidateTripIds = await listTripsWithExpiredDriverTtl();
  for (const tripId of candidateTripIds) {
    const { state, changed } = await evaluateDriverTtlAndHandover(tripId);
    if (!state || !changed || !io) continue;

    const eventPayload = {
      vehicleId: state.vehicleId,
      progressPercentage: state.progressPercentage,
      currentSpeedKmh: state.currentSpeedKmh,
      etaMinutes: state.etaMinutes,
      signalPhase: state.signalPhase,
      lastPingSecondsAgo: Math.max(
        0,
        Math.round((Date.now() - state.lastPingAt) / 1000)
      ),
      activeEmitterSource: state.activeEmitterSource,
      passengerContributors: state.passengerContributors,
    };

    io.to(`vehicle:${state.vehicleId}`).emit('vehicle:progress', eventPayload);
    io.to(`vehicle:${state.tripId}`).emit('vehicle:progress', {
      ...eventPayload,
      vehicleId: state.tripId,
    });
  }
}

export function startTelemetryWorkers(io: SocketIOServer): () => void {
  let flushInFlight = false;
  let handoverInFlight = false;

  const flushTimer = setInterval(() => {
    if (flushInFlight) return;
    flushInFlight = true;
    void flushBufferedTelemetryToPostgres()
      .catch((err) => {
        console.error('[safarsathi:worker] Telemetry flush cycle error:', err);
      })
      .finally(() => {
        flushInFlight = false;
      });
  }, env.BATCH_FLUSH_INTERVAL_MS);

  const handoverTimer = setInterval(() => {
    if (handoverInFlight) return;
    handoverInFlight = true;
    void runHandoverSweep(io)
      .catch((err) => {
        console.error('[safarsathi:worker] Handover sweep error:', err);
      })
      .finally(() => {
        handoverInFlight = false;
      });
  }, 3000);

  return () => {
    clearInterval(flushTimer);
    clearInterval(handoverTimer);
  };
}
