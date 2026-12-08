import { prisma } from '../../lib/prisma.ts';
import { isPointWithinGeofence, type LatLng } from '../../shared/spatial.ts';

export interface GeofenceEvaluationResult {
  nextStatus: 'SCHEDULED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  transitioned: boolean;
  stationaryEndCount: number;
}

const AUTO_START_MIN_SPEED_KMH = 10;
const STATIONARY_END_MAX_SPEED_KMH = 2;
const STATIONARY_PINGS_TO_COMPLETE = 2;

/**
 * Zero-Touch Trip Logic ("Automatic Trip Telemetry"):
 * - Transitions SCHEDULED -> ACTIVE when driver speed > 10 km/h inside Start geofence.
 * - Transitions ACTIVE -> COMPLETED when driver becomes stationary inside End geofence.
 */
export async function evaluateZeroTouchTripTransition(params: {
  tripId: string;
  currentStatus: 'SCHEDULED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  point: LatLng;
  speedKmh: number;
  startCenter: LatLng;
  endCenter: LatLng;
  geofenceRadiusM: number;
  stationaryEndCount: number;
}): Promise<GeofenceEvaluationResult> {
  const {
    tripId,
    currentStatus,
    point,
    speedKmh,
    startCenter,
    endCenter,
    geofenceRadiusM,
    stationaryEndCount,
  } = params;

  if (currentStatus === 'SCHEDULED') {
    const insideStart = await isPointWithinGeofence(
      prisma,
      point,
      startCenter,
      geofenceRadiusM
    );
    if (insideStart && speedKmh > AUTO_START_MIN_SPEED_KMH) {
      await prisma.trip.update({
        where: { id: tripId },
        data: {
          status: 'ACTIVE',
          startedAt: new Date(),
        },
      });
      return {
        nextStatus: 'ACTIVE',
        transitioned: true,
        stationaryEndCount: 0,
      };
    }
    return {
      nextStatus: 'SCHEDULED',
      transitioned: false,
      stationaryEndCount: 0,
    };
  }

  if (currentStatus === 'ACTIVE') {
    const insideEnd = await isPointWithinGeofence(
      prisma,
      point,
      endCenter,
      geofenceRadiusM
    );

    if (insideEnd && speedKmh <= STATIONARY_END_MAX_SPEED_KMH) {
      const nextCount = stationaryEndCount + 1;
      if (nextCount >= STATIONARY_PINGS_TO_COMPLETE) {
        await prisma.trip.update({
          where: { id: tripId },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            progressPercentage: 100,
            currentSpeedKmh: 0,
            etaMinutes: 0,
          },
        });
        return {
          nextStatus: 'COMPLETED',
          transitioned: true,
          stationaryEndCount: nextCount,
        };
      }
      return {
        nextStatus: 'ACTIVE',
        transitioned: false,
        stationaryEndCount: nextCount,
      };
    }

    return {
      nextStatus: 'ACTIVE',
      transitioned: false,
      stationaryEndCount: 0,
    };
  }

  return {
    nextStatus: currentStatus,
    transitioned: false,
    stationaryEndCount,
  };
}
