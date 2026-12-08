import { redis } from '../../../lib/redis.ts';
import { env } from '../../lib/env.ts';
import { haversineDistanceMeters } from '../../shared/spatial.ts';
import type {
  BufferedTelemetryPoint,
  CachedTripState,
  PassengerFallbackPing,
} from './telemetry.types.ts';

const KEYS = {
  tripState: (tripId: string) => `safarsathi:trip:${tripId}:state`,
  driverPing: (tripId: string) => `safarsathi:trip:${tripId}:driver:ping`,
  activeTrips: 'safarsathi:trips:active',
  driverExpiryIndex: 'safarsathi:trips:driver_expiry',
  passengersGeo: (tripId: string) => `safarsathi:trip:${tripId}:passengers:geo`,
  passengerMembers: (tripId: string) => `safarsathi:trip:${tripId}:passengers:set`,
  passengerPing: (tripId: string, uuid: string) =>
    `safarsathi:trip:${tripId}:passenger:${uuid}:ping`,
  tripBuffer: (tripId: string) => `safarsathi:trip:${tripId}:buffer`,
  vehicleTripMap: (vehicleId: string) => `safarsathi:vehicle:${vehicleId}:trip`,
};

const PASSENGER_PING_TTL_SEC = 25;

export async function bindVehicleToTrip(vehicleId: string, tripId: string): Promise<void> {
  await redis.set(KEYS.vehicleTripMap(vehicleId), tripId, { ex: 86_400 });
}

export async function resolveTripIdForVehicle(
  vehicleOrTripId: string
): Promise<string | null> {
  const directState = await getCachedTripState(vehicleOrTripId);
  if (directState) return vehicleOrTripId;
  return redis.get<string>(KEYS.vehicleTripMap(vehicleOrTripId));
}

export async function getCachedTripState(
  tripId: string
): Promise<CachedTripState | null> {
  const raw = await redis.get<CachedTripState | string>(KEYS.tripState(tripId));
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as CachedTripState;
    } catch {
      return null;
    }
  }
  return raw;
}

export async function setCachedTripState(state: CachedTripState): Promise<void> {
  await redis.set(KEYS.tripState(state.tripId), state, { ex: 43_200 });
  await redis.sadd(KEYS.activeTrips, state.tripId);
  await bindVehicleToTrip(state.vehicleId, state.tripId);
}

/**
 * Records a 3s driver ping in Redis with a strict 60-second TTL (`DRIVER_PING_TTL_SECONDS`).
 */
export async function recordDriverPingInRedis(
  state: CachedTripState
): Promise<CachedTripState> {
  const now = Date.now();
  const nextState: CachedTripState = {
    ...state,
    activeEmitterSource: 'driver',
    promotedPassengerUuid: null,
    signalPhase: 'live',
    lastDriverPingAt: now,
    lastPingAt: now,
  };

  await Promise.all([
    redis.set(
      KEYS.driverPing(state.tripId),
      {
        lat: state.lastLat,
        lng: state.lastLng,
        speedKmh: state.currentSpeedKmh,
        at: now,
      },
      { ex: env.DRIVER_PING_TTL_SECONDS }
    ),
    redis.zadd(KEYS.driverExpiryIndex, {
      score: now + env.DRIVER_PING_TTL_SECONDS * 1000,
      member: state.tripId,
    }),
    setCachedTripState(nextState),
  ]);

  return nextState;
}

/**
 * Stores an onboard passenger's "I am on this vehicle" fallback beacon inside Redis GEO
 * plus a short-lived ping key so stale/disembarked devices drop automatically.
 */
export async function recordPassengerFallbackInRedis(
  tripId: string,
  ping: PassengerFallbackPing
): Promise<{ passengerContributors: number }> {
  await Promise.all([
    redis.geoadd(KEYS.passengersGeo(tripId), {
      longitude: ping.longitude,
      latitude: ping.latitude,
      member: ping.deviceUuid,
    }),
    redis.sadd(KEYS.passengerMembers(tripId), ping.deviceUuid),
    redis.set(
      KEYS.passengerPing(tripId, ping.deviceUuid),
      {
        lat: ping.latitude,
        lng: ping.longitude,
        speedKmh: ping.speedKmh,
        heading: ping.heading,
        at: ping.timestamp,
      },
      { ex: PASSENGER_PING_TTL_SEC }
    ),
  ]);

  const activeCount = await countActivePassengersOnTrip(tripId);
  const existing = await getCachedTripState(tripId);
  if (existing) {
    await setCachedTripState({
      ...existing,
      passengerContributors: activeCount,
    });
  }

  return { passengerContributors: activeCount };
}

export async function countActivePassengersOnTrip(tripId: string): Promise<number> {
  const members = await redis.smembers(KEYS.passengerMembers(tripId));
  if (!members.length) return 0;

  let active = 0;
  for (const uuid of members) {
    const ttl = await redis.ttl(KEYS.passengerPing(tripId, uuid));
    if (ttl > 0) {
      active += 1;
    } else {
      await redis.srem(KEYS.passengerMembers(tripId), uuid);
    }
  }
  return active;
}

/**
 * Fallback Handover Logic:
 * When the driver's 60-second TTL expires, scans the trip's Redis GEO index for the nearest
 * passenger UUID broadcasting "I am on this vehicle" within a 50m radius of the last known
 * vehicle location and promotes them to the primary telemetry emitter.
 */
export async function evaluateDriverTtlAndHandover(tripId: string): Promise<{
  state: CachedTripState | null;
  changed: boolean;
}> {
  const state = await getCachedTripState(tripId);
  if (!state || state.status !== 'ACTIVE') {
    return { state, changed: false };
  }

  const now = Date.now();
  const driverPingAlive = await redis.get(KEYS.driverPing(tripId));

  if (driverPingAlive) {
    const secondsSinceDriver = Math.max(
      0,
      Math.round((now - state.lastDriverPingAt) / 1000)
    );
    const desiredPhase = secondsSinceDriver <= 15 ? 'live' : 'dead_reckoning';
    if (
      state.signalPhase !== desiredPhase ||
      state.activeEmitterSource !== 'driver'
    ) {
      const updated: CachedTripState = {
        ...state,
        activeEmitterSource: 'driver',
        promotedPassengerUuid: null,
        signalPhase: desiredPhase,
      };
      await setCachedTripState(updated);
      return { state: updated, changed: true };
    }
    return { state, changed: false };
  }

  // Driver 60s TTL has expired -> scan passengers within 50m of last known vehicle location
  const geoResults = await redis.geosearch(
    KEYS.passengersGeo(tripId),
    {
      type: 'FROMLONLAT',
      coordinate: { lon: state.lastLng, lat: state.lastLat },
    },
    {
      type: 'BYRADIUS',
      radius: env.PASSENGER_GEO_RADIUS_METERS,
      radiusType: 'M',
    },
    'ASC',
    { withDist: true }
  );

  // Also rank by distance with active ping verification
  const candidates: { uuid: string; dist: number; lat: number; lng: number }[] = [];
  for (const item of geoResults as { member: string; dist?: number }[]) {
    const ping = await redis.get<{ lat: number; lng: number; at: number }>(
      KEYS.passengerPing(tripId, item.member)
    );
    if (!ping) continue;
    const dist =
      typeof item.dist === 'number'
        ? item.dist
        : haversineDistanceMeters(
            { lat: state.lastLat, lng: state.lastLng },
            { lat: ping.lat, lng: ping.lng }
          );
    if (dist <= env.PASSENGER_GEO_RADIUS_METERS) {
      candidates.push({ uuid: item.member, dist, lat: ping.lat, lng: ping.lng });
    }
  }

  candidates.sort((a, b) => a.dist - b.dist);
  const promoted = candidates[0];

  if (promoted) {
    const changed =
      state.activeEmitterSource !== 'passenger_handover' ||
      state.promotedPassengerUuid !== promoted.uuid ||
      state.signalPhase !== 'handover';

    const updated: CachedTripState = {
      ...state,
      activeEmitterSource: 'passenger_handover',
      promotedPassengerUuid: promoted.uuid,
      signalPhase: 'handover',
      passengerContributors: Math.max(candidates.length, state.passengerContributors),
    };
    if (changed) {
      await setCachedTripState(updated);
    }
    return { state: updated, changed };
  }

  if (state.signalPhase !== 'offline') {
    const updated: CachedTripState = {
      ...state,
      promotedPassengerUuid: null,
      signalPhase: 'offline',
    };
    await setCachedTripState(updated);
    return { state: updated, changed: true };
  }

  return { state, changed: false };
}

export async function listTripsWithExpiredDriverTtl(nowMs = Date.now()): Promise<string[]> {
  const expired = await redis.zrange<string[]>(KEYS.driverExpiryIndex, 0, nowMs, {
    byScore: true,
  });
  const activeMembers = await redis.smembers(KEYS.activeTrips);
  return [...new Set([...expired.map(String), ...activeMembers.map(String)])];
}

export async function appendTelemetryToBatchBuffer(
  point: BufferedTelemetryPoint
): Promise<void> {
  await redis.rpush(KEYS.tripBuffer(point.tripId), JSON.stringify(point));
}

export async function drainTelemetryBatchBuffer(
  tripId: string,
  maxItems = 200
): Promise<BufferedTelemetryPoint[]> {
  const raw = await redis.lrange(KEYS.tripBuffer(tripId), 0, maxItems - 1);
  if (!raw.length) return [];

  await redis.ltrim(KEYS.tripBuffer(tripId), raw.length, -1);

  const parsed: BufferedTelemetryPoint[] = [];
  for (const entry of raw) {
    try {
      const item =
        typeof entry === 'string'
          ? (JSON.parse(entry) as BufferedTelemetryPoint)
          : (entry as BufferedTelemetryPoint);
      parsed.push(item);
    } catch {
      // Skip corrupt buffered point
    }
  }
  return parsed;
}

export async function listActiveTripIds(): Promise<string[]> {
  return redis.smembers(KEYS.activeTrips);
}

export async function clearTripFromActiveIndex(tripId: string): Promise<void> {
  await Promise.all([
    redis.srem(KEYS.activeTrips, tripId),
    redis.zrem(KEYS.driverExpiryIndex, tripId),
    redis.del(KEYS.driverPing(tripId)),
  ]);
}
