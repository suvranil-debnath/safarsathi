import type { TripStatus, VehicleType } from '@prisma/client';

import { prisma } from '../../lib/prisma.ts';
import { getCachedTripState } from '../telemetry/telemetry.redis.ts';
import { generateAnywhereStopsLive } from './anywhereStop.service.ts';

export interface ActiveVehicleResponse {
  id: string;
  routeCode: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  passengerCapacity: number;
  departureTime: string;
  arrivalTime: string;
  origin: string;
  destination: string;
  progressPercentage: number;
  currentSpeedKmh: number;
  etaMinutes: number;
  signalPhase: 'live' | 'dead_reckoning' | 'handover' | 'offline';
  lastPingSecondsAgo: number;
  activeEmitterSource: 'driver' | 'passenger_handover';
  passengerContributors: number;
  stops: {
    id: string;
    name: string;
    landmarkType?: string;
    isMajor: boolean;
    positionPercent: number;
  }[];
}

function mapTripToActiveVehicle(
  trip: {
    id: string;
    vehicleId: string;
    departureTime: string;
    arrivalTime: string;
    progressPercentage: number;
    currentSpeedKmh: number;
    etaMinutes: number;
    activeEmitterSource: 'DRIVER' | 'PASSENGER_HANDOVER';
    lastPingAt: Date | null;
    route: {
      code: string;
      startName: string;
      endName: string;
      stops: {
        id: string;
        name: string;
        landmarkType: string | null;
        isMajor: boolean;
        positionPercent: number;
      }[];
    };
    vehicle: {
      vehicleNumber: string;
      vehicleType: VehicleType;
      passengerCapacity: number;
    };
  },
  cached: Awaited<ReturnType<typeof getCachedTripState>>
): ActiveVehicleResponse {
  const progressPercentage = cached?.progressPercentage ?? trip.progressPercentage;
  const currentSpeedKmh = Math.round(cached?.currentSpeedKmh ?? trip.currentSpeedKmh);
  const etaMinutes = cached?.etaMinutes ?? trip.etaMinutes;
  const activeEmitterSource =
    cached?.activeEmitterSource ??
    (trip.activeEmitterSource === 'PASSENGER_HANDOVER'
      ? 'passenger_handover'
      : 'driver');

  const lastPingMs = cached?.lastPingAt ?? trip.lastPingAt?.getTime() ?? Date.now();
  const lastPingSecondsAgo = Math.max(0, Math.round((Date.now() - lastPingMs) / 1000));

  return {
    id: trip.vehicleId,
    routeCode: trip.route.code,
    vehicleNumber: trip.vehicle.vehicleNumber,
    vehicleType: trip.vehicle.vehicleType,
    passengerCapacity: trip.vehicle.passengerCapacity,
    departureTime: trip.departureTime,
    arrivalTime: trip.arrivalTime,
    origin: trip.route.startName,
    destination: trip.route.endName,
    progressPercentage,
    currentSpeedKmh,
    etaMinutes,
    signalPhase: cached?.signalPhase ?? 'live',
    lastPingSecondsAgo,
    activeEmitterSource,
    passengerContributors: cached?.passengerContributors ?? 0,
    stops: trip.route.stops.map((s) => ({
      id: s.id,
      name: s.name,
      ...(s.landmarkType ? { landmarkType: s.landmarkType } : {}),
      isMajor: s.isMajor,
      positionPercent: Math.round(s.positionPercent),
    })),
  };
}

export async function createRouteWithStopsAndTrip(params: {
  driverId: string;
  vehicleId: string;
  routeCode: string;
  startStop: string;
  intermediateStops: string[];
  dropoffStop: string;
  departureTime: string;
  arrivalTime: string;
  status?: TripStatus;
}) {
  const generated = await generateAnywhereStopsLive({
    startName: params.startStop,
    endName: params.dropoffStop,
    intermediateStops: params.intermediateStops,
  });

  const startPt = generated.polylineCoords[0];
  const endPt = generated.polylineCoords[generated.polylineCoords.length - 1];

  const route = await prisma.route.create({
    data: {
      code: params.routeCode.trim() || `${params.startStop} – ${params.dropoffStop}`,
      name: `${params.startStop.trim()} → ${params.dropoffStop.trim()}`,
      startName: params.startStop.trim(),
      endName: params.dropoffStop.trim(),
      startLat: startPt.lat,
      startLng: startPt.lng,
      endLat: endPt.lat,
      endLng: endPt.lng,
      geofenceRadiusM: 150,
      polylineCoords: generated.polylineCoords as unknown as object[],
      stops: {
        create: generated.stops.map((s) => ({
          name: s.name,
          kind: s.kind,
          isMajor: s.isMajor,
          landmarkType: s.landmarkType ?? null,
          osmNodeId: s.osmNodeId ?? null,
          sequenceOrder: s.sequenceOrder,
          positionPercent: s.positionPercent,
          latitude: s.latitude,
          longitude: s.longitude,
        })),
      },
    },
    include: { stops: { orderBy: { sequenceOrder: 'asc' } } },
  });

  const trip = await prisma.trip.create({
    data: {
      routeId: route.id,
      vehicleId: params.vehicleId,
      driverId: params.driverId,
      departureTime: params.departureTime.trim(),
      arrivalTime: params.arrivalTime.trim(),
      status: params.status ?? 'SCHEDULED',
      etaMinutes: 30,
    },
  });

  return { route, trip };
}

export async function searchActiveVehicles(filters: {
  origin?: string;
  destination?: string;
  vehicleType?: VehicleType | 'all';
}): Promise<ActiveVehicleResponse[]> {
  const qOrigin = (filters.origin ?? '').trim().toLowerCase();
  const qDest = (filters.destination ?? '').trim().toLowerCase();
  const vType = filters.vehicleType ?? 'all';

  const trips = await prisma.trip.findMany({
    where: {
      status: { in: ['ACTIVE', 'SCHEDULED'] },
      ...(vType !== 'all' ? { vehicle: { vehicleType: vType } } : {}),
    },
    include: {
      vehicle: true,
      route: {
        include: {
          stops: { orderBy: { sequenceOrder: 'asc' } },
        },
      },
    },
    orderBy: [{ status: 'asc' }, { departureTime: 'asc' }],
    take: 50,
  });

  const results: ActiveVehicleResponse[] = [];
  for (const trip of trips) {
    const stopNames = trip.route.stops.map((s) => s.name.toLowerCase());
    const matchesOrigin =
      !qOrigin ||
      trip.route.startName.toLowerCase().includes(qOrigin) ||
      trip.route.code.toLowerCase().includes(qOrigin) ||
      stopNames.some((n) => n.includes(qOrigin));

    const matchesDest =
      !qDest ||
      trip.route.endName.toLowerCase().includes(qDest) ||
      stopNames.some((n) => n.includes(qDest));

    if (!matchesOrigin || !matchesDest) continue;

    const cached = await getCachedTripState(trip.id);
    results.push(mapTripToActiveVehicle(trip, cached));
  }

  return results;
}

export async function getActiveVehicleById(
  vehicleOrTripId: string
): Promise<ActiveVehicleResponse | null> {
  const trip = await prisma.trip.findFirst({
    where: {
      OR: [{ vehicleId: vehicleOrTripId }, { id: vehicleOrTripId }],
      status: { in: ['ACTIVE', 'SCHEDULED'] },
    },
    include: {
      vehicle: true,
      route: {
        include: {
          stops: { orderBy: { sequenceOrder: 'asc' } },
        },
      },
    },
    orderBy: [{ status: 'asc' }, { departureTime: 'asc' }],
  });

  if (!trip) return null;
  const cached = await getCachedTripState(trip.id);
  return mapTripToActiveVehicle(trip, cached);
}
