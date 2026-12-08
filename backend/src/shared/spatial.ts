import type { PrismaClient } from '@prisma/client';

export interface LatLng {
  lat: number;
  lng: number;
}

let cachedPostgisAvailability: boolean | null = null;

/**
 * Checks once whether the active PostgreSQL database has PostGIS installed.
 */
export async function isPostgisAvailable(prisma: PrismaClient): Promise<boolean> {
  if (cachedPostgisAvailability !== null) {
    return cachedPostgisAvailability;
  }
  try {
    const rows = await prisma.$queryRaw<{ enabled: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM pg_extension WHERE extname = 'postgis'
      ) AS enabled
    `;
    cachedPostgisAvailability = Boolean(rows[0]?.enabled);
  } catch {
    cachedPostgisAvailability = false;
  }
  return cachedPostgisAvailability;
}

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle distance in meters between two WGS84 points.
 */
export function haversineDistanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Distance in meters via PostGIS `ST_Distance` when PostGIS is enabled,
 * falling back to Haversine when running against standard PostgreSQL.
 */
export async function measureDistanceMeters(
  prisma: PrismaClient | null,
  a: LatLng,
  b: LatLng
): Promise<number> {
  if (prisma && (await isPostgisAvailable(prisma))) {
    const rows = await prisma.$queryRaw<{ meters: number }[]>`
      SELECT ST_Distance(
        ST_SetSRID(ST_MakePoint(${a.lng}, ${a.lat}), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${b.lng}, ${b.lat}), 4326)::geography
      ) AS meters
    `;
    if (typeof rows[0]?.meters === 'number') {
      return rows[0].meters;
    }
  }
  return haversineDistanceMeters(a, b);
}

/**
 * Geofence check via PostGIS `ST_DWithin` when PostGIS is enabled,
 * falling back to Haversine radius comparison otherwise.
 */
export async function isPointWithinGeofence(
  prisma: PrismaClient | null,
  point: LatLng,
  center: LatLng,
  radiusMeters: number
): Promise<boolean> {
  if (prisma && (await isPostgisAvailable(prisma))) {
    const rows = await prisma.$queryRaw<{ inside: boolean }[]>`
      SELECT ST_DWithin(
        ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${center.lng}, ${center.lat}), 4326)::geography,
        ${radiusMeters}
      ) AS inside
    `;
    if (typeof rows[0]?.inside === 'boolean') {
      return rows[0].inside;
    }
  }
  return haversineDistanceMeters(point, center) <= radiusMeters;
}

/**
 * Projects a GPS point onto an ordered WGS84 polyline and returns progress [0..100]
 * plus the snapped coordinate, mirroring PostGIS `ST_LineLocatePoint`.
 */
export function snapPointToPolyline(
  point: LatLng,
  polyline: LatLng[]
): { progressPercentage: number; snappedPoint: LatLng; crossTrackMeters: number } {
  if (polyline.length === 0) {
    return { progressPercentage: 0, snappedPoint: point, crossTrackMeters: 0 };
  }
  if (polyline.length === 1) {
    return {
      progressPercentage: 0,
      snappedPoint: polyline[0],
      crossTrackMeters: haversineDistanceMeters(point, polyline[0]),
    };
  }

  let totalLength = 0;
  const segLengths: number[] = [];
  for (let i = 0; i < polyline.length - 1; i++) {
    const len = haversineDistanceMeters(polyline[i], polyline[i + 1]);
    segLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) {
    return { progressPercentage: 0, snappedPoint: polyline[0], crossTrackMeters: 0 };
  }

  let bestDist = Number.POSITIVE_INFINITY;
  let bestSnapped = polyline[0];
  let bestAlongMeters = 0;
  let accumulated = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const p1 = polyline[i];
    const p2 = polyline[i + 1];
    const cosLat = Math.cos(toRad((p1.lat + p2.lat) / 2));
    const dx = (p2.lng - p1.lng) * cosLat;
    const dy = p2.lat - p1.lat;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 0) {
      const px = (point.lng - p1.lng) * cosLat;
      const py = point.lat - p1.lat;
      t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
    }

    const candidate: LatLng = {
      lat: p1.lat + t * (p2.lat - p1.lat),
      lng: p1.lng + t * (p2.lng - p1.lng),
    };
    const dist = haversineDistanceMeters(point, candidate);

    if (dist < bestDist) {
      bestDist = dist;
      bestSnapped = candidate;
      bestAlongMeters = accumulated + t * segLengths[i];
    }

    accumulated += segLengths[i];
  }

  return {
    progressPercentage: Number(
      Math.max(0, Math.min(100, (bestAlongMeters / totalLength) * 100)).toFixed(1)
    ),
    snappedPoint: bestSnapped,
    crossTrackMeters: Math.round(bestDist),
  };
}

/**
 * Computes progress percentage using PostGIS `ST_LineLocatePoint` when available,
 * with local equirectangular polyline projection fallback.
 */
export async function locateProgressAlongRoute(
  prisma: PrismaClient | null,
  point: LatLng,
  polyline: LatLng[]
): Promise<{ progressPercentage: number; snappedPoint: LatLng; crossTrackMeters: number }> {
  const local = snapPointToPolyline(point, polyline);

  if (prisma && polyline.length >= 2 && (await isPostgisAvailable(prisma))) {
    const wkt = `LINESTRING(${polyline.map((p) => `${p.lng} ${p.lat}`).join(', ')})`;
    try {
      const rows = await prisma.$queryRaw<{ fraction: number }[]>`
        SELECT ST_LineLocatePoint(
          ST_GeomFromText(${wkt}, 4326),
          ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)
        ) AS fraction
      `;
      if (typeof rows[0]?.fraction === 'number') {
        return {
          ...local,
          progressPercentage: Number((rows[0].fraction * 100).toFixed(1)),
        };
      }
    } catch {
      // Fall back to local geodesic projection on malformed WKT
    }
  }

  return local;
}
