import { createHash } from 'node:crypto';

import { redis } from '../../../lib/redis.ts';
import { env } from '../../lib/env.ts';
import type { LatLng } from '../../shared/spatial.ts';
import { haversineDistanceMeters, snapPointToPolyline } from '../../shared/spatial.ts';

export interface GeneratedStopNode {
  name: string;
  kind: 'MAJOR' | 'SUB_STOP';
  isMajor: boolean;
  landmarkType?: string;
  osmNodeId?: string;
  sequenceOrder: number;
  positionPercent: number;
  latitude: number;
  longitude: number;
}

export interface AnywhereStopResult {
  polylineCoords: LatLng[];
  stops: GeneratedStopNode[];
  source?: 'osm_live' | 'fallback';
}

export interface OsmLandmarkCatalogEntry {
  osmNodeId: string;
  name: string;
  landmarkType: string;
  lat: number;
  lng: number;
}

const KNOWN_HUB_COORDS: Record<string, LatLng> = {
  'howrah station': { lat: 22.5839, lng: 88.3426 },
  shyambazar: { lat: 22.6019, lng: 88.3735 },
  ultadanga: { lat: 22.5924, lng: 88.3879 },
  'esplanade crossing': { lat: 22.5648, lng: 88.3522 },
  esplanade: { lat: 22.5648, lng: 88.3522 },
  sealdah: { lat: 22.5675, lng: 88.3705 },
  'sealdah flyover': { lat: 22.5675, lng: 88.3705 },
  'park street': { lat: 22.5535, lng: 88.3507 },
  rashbehari: { lat: 22.5178, lng: 88.3466 },
  hazra: { lat: 22.5262, lng: 88.3469 },
  'chingrighata more': { lat: 22.5594, lng: 88.4041 },
  'salt lake sec v': { lat: 22.5735, lng: 88.4331 },
  gariahat: { lat: 22.5179, lng: 88.3665 },
  ruby: { lat: 22.5142, lng: 88.4017 },
  tollygunge: { lat: 22.4989, lng: 88.3454 },
  'jadavpur 8b': { lat: 22.4955, lng: 88.3709 },
  babughat: { lat: 22.5697, lng: 88.3389 },
  'belur math': { lat: 22.6322, lng: 88.3563 },
};

const SIMULATED_OSM_LANDMARKS: OsmLandmarkCatalogEntry[] = [
  {
    osmNodeId: 'osm-10101',
    name: 'Brabourne Rd Post Office',
    landmarkType: 'Post Office',
    lat: 22.5784,
    lng: 88.3471,
  },
  {
    osmNodeId: 'osm-10102',
    name: 'Moulali Bazaar',
    landmarkType: 'Bazaar',
    lat: 22.5641,
    lng: 88.3649,
  },
  {
    osmNodeId: 'osm-10103',
    name: 'Beliaghata Main Rd',
    landmarkType: 'Intersection',
    lat: 22.5653,
    lng: 88.3879,
  },
  {
    osmNodeId: 'osm-10104',
    name: 'Karunamoyee Hub',
    landmarkType: 'Transit Gate',
    lat: 22.5801,
    lng: 88.4202,
  },
  {
    osmNodeId: 'osm-10105',
    name: 'Entally Market',
    landmarkType: 'Bazaar',
    lat: 22.5582,
    lng: 88.3687,
  },
  {
    osmNodeId: 'osm-10106',
    name: 'Park Circus 7-Point',
    landmarkType: 'Intersection',
    lat: 22.5432,
    lng: 88.3652,
  },
  {
    osmNodeId: 'osm-10107',
    name: 'Ballygunge Phari',
    landmarkType: 'Intersection',
    lat: 22.5295,
    lng: 88.3659,
  },
  {
    osmNodeId: 'osm-10108',
    name: 'Golpark Crossing',
    landmarkType: 'Landmark',
    lat: 22.5117,
    lng: 88.3679,
  },
  {
    osmNodeId: 'osm-10109',
    name: 'Rabindra Sadan Gate',
    landmarkType: 'Metro Gate',
    lat: 22.5416,
    lng: 88.3477,
  },
  {
    osmNodeId: 'osm-10110',
    name: 'Tollygunge Phari',
    landmarkType: 'Intersection',
    lat: 22.5015,
    lng: 88.3463,
  },
  {
    osmNodeId: 'osm-10111',
    name: 'Fairlie Place Pier',
    landmarkType: 'River Pier',
    lat: 22.5762,
    lng: 88.3422,
  },
  {
    osmNodeId: 'osm-10112',
    name: 'Dakshineswar Ghat',
    landmarkType: 'Ghat',
    lat: 22.6548,
    lng: 88.3574,
  },
];

const OSM_HEADERS = {
  'User-Agent': 'SafarSathiTransitBackend/1.0 (https://safarsathi.local)',
  Accept: 'application/json',
};

const GEOCODE_CACHE_TTL_SEC = 2_592_000; // 30 days
const CORRIDOR_CACHE_TTL_SEC = 86_400; // 24 hours

function lookupKnownHubCoord(name: string): LatLng | null {
  const key = name.trim().toLowerCase();
  if (KNOWN_HUB_COORDS[key]) {
    return KNOWN_HUB_COORDS[key];
  }

  for (const [hubKey, coord] of Object.entries(KNOWN_HUB_COORDS)) {
    if (key.includes(hubKey) || hubKey.includes(key)) {
      return coord;
    }
  }
  return null;
}

export function resolveStopCoordinate(name: string, fallbackIndex = 0): LatLng {
  const known = lookupKnownHubCoord(name);
  if (known) return known;

  const key = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) % 10000;
  }
  const latOffset = ((hash % 120) - 60) * 0.001 + fallbackIndex * 0.008;
  const lngOffset = (((Math.floor(hash / 120)) % 120) - 60) * 0.001 + fallbackIndex * 0.012;
  return {
    lat: Number((22.55 + latOffset).toFixed(5)),
    lng: Number((88.36 + lngOffset).toFixed(5)),
  };
}

/**
 * Generates an interpolated road/transit polyline between Start, major waypoints,
 * and Drop-off coordinates when live routing is disabled or unavailable.
 */
export function buildSimulatedPolyline(waypoints: LatLng[], samplesPerLeg = 4): LatLng[] {
  if (waypoints.length < 2) return waypoints;
  const coords: LatLng[] = [];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    for (let step = 0; step < samplesPerLeg; step++) {
      const t = step / samplesPerLeg;
      const curveOffset = Math.sin(t * Math.PI) * 0.0012;
      coords.push({
        lat: Number((a.lat + t * (b.lat - a.lat) + curveOffset).toFixed(5)),
        lng: Number((a.lng + t * (b.lng - a.lng) - curveOffset * 0.5).toFixed(5)),
      });
    }
  }
  coords.push(waypoints[waypoints.length - 1]);
  return coords;
}

function downsamplePolyline(coords: LatLng[], maxPoints = 180): LatLng[] {
  if (coords.length <= maxPoints) return coords;
  const step = (coords.length - 1) / (maxPoints - 1);
  const sampled: LatLng[] = [];
  for (let i = 0; i < maxPoints - 1; i++) {
    sampled.push(coords[Math.round(i * step)]);
  }
  sampled.push(coords[coords.length - 1]);
  return sampled;
}

function classifyOsmTags(tags: Record<string, string | undefined>): string {
  if (tags.amenity === 'bus_station') return 'Bus Stand';
  if (tags.highway === 'bus_stop' || tags.public_transport === 'platform') {
    return 'Bus Stop';
  }
  if (tags.railway === 'station' || tags.railway === 'subway_entrance') {
    return 'Station';
  }
  if (tags.amenity === 'ferry_terminal') return 'Ferry Ghat';
  if (tags.amenity === 'post_office') return 'Post Office';
  if (tags.amenity === 'marketplace') return 'Bazaar';
  return 'Transit Stop';
}

export async function geocodeStopNameLive(
  name: string,
  fallbackIndex = 0,
  fetchFn: typeof fetch = fetch
): Promise<LatLng> {
  const known = lookupKnownHubCoord(name);
  if (known) return known;

  const slug = name.trim().toLowerCase().replace(/\s+/g, '_');
  const cacheKey = `safarsathi:osm:geocode:${slug}`;

  try {
    const cached = await redis.get<LatLng>(cacheKey);
    if (cached && typeof cached.lat === 'number' && typeof cached.lng === 'number') {
      return cached;
    }
  } catch {
    // Ignore cache read failure
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2800);
    const q = encodeURIComponent(name.trim());
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${q}`;

    const res = await fetchFn(url, {
      signal: controller.signal,
      headers: OSM_HEADERS,
    });
    clearTimeout(timer);

    if (res.ok) {
      const items = (await res.json()) as { lat?: string; lon?: string }[];
      const first = items[0];
      const lat = first?.lat ? Number(first.lat) : Number.NaN;
      const lng = first?.lon ? Number(first.lon) : Number.NaN;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const coord = { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
        await redis.set(cacheKey, coord, { ex: GEOCODE_CACHE_TTL_SEC }).catch(() => null);
        return coord;
      }
    }
  } catch {
    // Fall back deterministically when Nominatim times out or rate-limits
  }

  return resolveStopCoordinate(name, fallbackIndex);
}

export async function fetchOsrmPolylineLive(
  waypoints: LatLng[],
  fetchFn: typeof fetch = fetch
): Promise<{ polylineCoords: LatLng[]; isLiveRoad: boolean }> {
  if (waypoints.length < 2) {
    return { polylineCoords: waypoints, isLiveRoad: false };
  }

  const coordList = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordList}?overview=full&geometries=geojson`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetchFn(url, {
      signal: controller.signal,
      headers: OSM_HEADERS,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as {
        code?: string;
        routes?: { geometry?: { coordinates?: [number, number][] } }[];
      };
      const rawCoords = data.routes?.[0]?.geometry?.coordinates;
      if (data.code === 'Ok' && Array.isArray(rawCoords) && rawCoords.length >= 2) {
        const converted = rawCoords.map(([lng, lat]) => ({
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
        }));
        return {
          polylineCoords: downsamplePolyline(converted, 180),
          isLiveRoad: true,
        };
      }
    }
  } catch {
    // Fall back to interpolated corridor polyline
  }

  return {
    polylineCoords: buildSimulatedPolyline(waypoints, 5),
    isLiveRoad: false,
  };
}

export async function fetchOverpassBusStopsLive(
  polyline: LatLng[],
  fetchFn: typeof fetch = fetch
): Promise<OsmLandmarkCatalogEntry[] | null> {
  if (polyline.length < 2) return null;

  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  for (const pt of polyline) {
    south = Math.min(south, pt.lat);
    north = Math.max(north, pt.lat);
    west = Math.min(west, pt.lng);
    east = Math.max(east, pt.lng);
  }

  // Pad bounding box by ~800m around the corridor
  const pad = 0.0075;
  const bbox = `${(south - pad).toFixed(5)},${(west - pad).toFixed(5)},${(
    north + pad
  ).toFixed(5)},${(east + pad).toFixed(5)}`;

  const query = `[out:json][timeout:4];(node["highway"="bus_stop"](${bbox});node["amenity"="bus_station"](${bbox});node["public_transport"="platform"](${bbox});node["railway"="station"](${bbox});node["amenity"="ferry_terminal"](${bbox}););out body 80;`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4200);
    const res = await fetchFn('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        ...OSM_HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    clearTimeout(timer);

    if (!res.ok) return null;

    const json = (await res.json()) as {
      elements?: {
        id: number;
        lat?: number;
        lon?: number;
        tags?: Record<string, string | undefined>;
      }[];
    };

    if (!Array.isArray(json.elements) || json.elements.length === 0) {
      return null;
    }

    const seenNames = new Set<string>();
    const stops: OsmLandmarkCatalogEntry[] = [];

    for (const el of json.elements) {
      const stopName = el.tags?.name?.trim();
      if (!stopName || typeof el.lat !== 'number' || typeof el.lon !== 'number') {
        continue;
      }
      const key = stopName.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);

      stops.push({
        osmNodeId: `osm-${el.id}`,
        name: stopName,
        landmarkType: classifyOsmTags(el.tags ?? {}),
        lat: el.lat,
        lng: el.lon,
      });
    }

    return stops.length > 0 ? stops : null;
  } catch {
    return null;
  }
}

function buildStopsFromData(params: {
  startName: string;
  endName: string;
  startCoord: LatLng;
  endCoord: LatLng;
  majorIntermediates: { name: string; coord: LatLng }[];
  polylineCoords: LatLng[];
  osmPois: OsmLandmarkCatalogEntry[];
  maxCrossTrackMeters: number;
  maxSubStops: number;
  source: 'osm_live' | 'fallback';
}): AnywhereStopResult {
  const {
    startName,
    endName,
    startCoord,
    endCoord,
    majorIntermediates,
    polylineCoords,
    osmPois,
    maxCrossTrackMeters,
    maxSubStops,
    source,
  } = params;

  let prevPercent = 0;
  const intermediateNodes: Omit<GeneratedStopNode, 'sequenceOrder'>[] =
    majorIntermediates.map((m, idx) => {
      const snapped = snapPointToPolyline(m.coord, polylineCoords);
      const fallbackPct = ((idx + 1) / (majorIntermediates.length + 1)) * 100;
      const rawPct =
        snapped.progressPercentage > 2 && snapped.progressPercentage < 98
          ? snapped.progressPercentage
          : fallbackPct;
      const remaining = majorIntermediates.length - idx;
      const maxAllowed = Math.max(1, 99 - remaining * 0.5);
      const monotonicPct = Number(
        Math.min(maxAllowed, Math.max(prevPercent + 0.5, rawPct)).toFixed(2),
      );
      prevPercent = monotonicPct;
      return {
        name: m.name,
        kind: 'MAJOR' as const,
        isMajor: true,
        positionPercent: monotonicPct,
        latitude: m.coord.lat,
        longitude: m.coord.lng,
      };
    });

  const majorStops: Omit<GeneratedStopNode, 'sequenceOrder'>[] = [
    {
      name: startName.trim(),
      kind: 'MAJOR',
      isMajor: true,
      positionPercent: 0,
      latitude: startCoord.lat,
      longitude: startCoord.lng,
    },
    ...intermediateNodes,
    {
      name: endName.trim(),
      kind: 'MAJOR',
      isMajor: true,
      positionPercent: 100,
      latitude: endCoord.lat,
      longitude: endCoord.lng,
    },
  ];

  const candidateSubStops: Omit<GeneratedStopNode, 'sequenceOrder'>[] = [];
  const existingNames = new Set(majorStops.map((s) => s.name.toLowerCase()));

  for (const poi of osmPois) {
    if (existingNames.has(poi.name.toLowerCase())) continue;
    const snap = snapPointToPolyline({ lat: poi.lat, lng: poi.lng }, polylineCoords);
    const insideCorridor =
      snap.crossTrackMeters <= maxCrossTrackMeters &&
      snap.progressPercentage >= 6 &&
      snap.progressPercentage <= 94;

    if (!insideCorridor) continue;

    const existingAll = [...majorStops, ...candidateSubStops];
    const tooClose = existingAll.some(
      (ms) =>
        Math.abs(ms.positionPercent - snap.progressPercentage) < 8 ||
        haversineDistanceMeters(
          { lat: ms.latitude, lng: ms.longitude },
          { lat: poi.lat, lng: poi.lng }
        ) < 450
    );
    if (tooClose) continue;

    candidateSubStops.push({
      name: poi.name,
      kind: 'SUB_STOP',
      isMajor: false,
      landmarkType: poi.landmarkType,
      osmNodeId: poi.osmNodeId,
      positionPercent: snap.progressPercentage,
      latitude: poi.lat,
      longitude: poi.lng,
    });
  }

  if (
    maxSubStops > 0 &&
    majorIntermediates.length < 6 &&
    candidateSubStops.length === 0 &&
    polylineCoords.length >= 4
  ) {
    const landmarkPool = ['Bazaar', 'Intersection', 'Post Office', 'Transit Gate'];
    const sliceIndices = [
      Math.floor(polylineCoords.length * 0.25),
      Math.floor(polylineCoords.length * 0.5),
      Math.floor(polylineCoords.length * 0.75),
    ];

    sliceIndices.forEach((ptIdx, i) => {
      const pt = polylineCoords[ptIdx];
      const snap = snapPointToPolyline(pt, polylineCoords);
      const nearMajor = majorStops.some(
        (ms) => Math.abs(ms.positionPercent - snap.progressPercentage) < 7
      );
      if (!nearMajor) {
        const lmType = landmarkPool[i % landmarkPool.length];
        candidateSubStops.push({
          name: `${startName.split(' ')[0]} ${lmType}`,
          kind: 'SUB_STOP',
          isMajor: false,
          landmarkType: lmType,
          osmNodeId: `osm-sim-${i + 1}`,
          positionPercent: snap.progressPercentage,
          latitude: pt.lat,
          longitude: pt.lng,
        });
      }
    });
  }

  const merged = [...majorStops, ...candidateSubStops.slice(0, maxSubStops)].sort(
    (a, b) => a.positionPercent - b.positionPercent
  );

  return {
    polylineCoords,
    stops: merged.map((stop, idx) => ({
      ...stop,
      sequenceOrder: idx + 1,
    })),
    source,
  };
}

/**
 * Synchronous deterministic generator (used in tests and fallback paths).
 */
export function generateAnywhereStops(params: {
  startName: string;
  endName: string;
  intermediateStops?: string[];
  startCoord?: LatLng;
  endCoord?: LatLng;
  maxSubStops?: number;
}): AnywhereStopResult {
  const startCoord = params.startCoord ?? resolveStopCoordinate(params.startName, 0);
  const endCoord = params.endCoord ?? resolveStopCoordinate(params.endName, 3);
  const majorIntermediates = (params.intermediateStops ?? []).map((s, idx) => ({
    name: s.trim(),
    coord: resolveStopCoordinate(s, idx + 1),
  }));

  const waypoints: LatLng[] = [
    startCoord,
    ...majorIntermediates.map((m) => m.coord),
    endCoord,
  ];
  const polylineCoords = buildSimulatedPolyline(waypoints, 5);

  return buildStopsFromData({
    startName: params.startName,
    endName: params.endName,
    startCoord,
    endCoord,
    majorIntermediates,
    polylineCoords,
    osmPois: SIMULATED_OSM_LANDMARKS,
    maxCrossTrackMeters: 2200,
    maxSubStops: params.maxSubStops ?? 5,
    source: 'fallback',
  });
}

/**
 * Live OSRM + OpenStreetMap (Nominatim + Overpass API) "Anywhere Stop" Generator:
 * Caches corridor routes in Redis and automatically falls back to local catalog if offline.
 */
export async function generateAnywhereStopsLive(
  params: {
    startName: string;
    endName: string;
    intermediateStops?: string[];
    startCoord?: LatLng;
    endCoord?: LatLng;
    maxSubStops?: number;
  },
  options?: { fetchFn?: typeof fetch; bypassEnvGuard?: boolean }
): Promise<AnywhereStopResult> {
  if (env.NODE_ENV === 'test' && !options?.bypassEnvGuard) {
    return generateAnywhereStops(params);
  }

  const fetchFn = options?.fetchFn ?? fetch;
  const corridorKeyRaw = [
    params.startName.trim().toLowerCase(),
    ...(params.intermediateStops ?? []).map((s) => s.trim().toLowerCase()),
    params.endName.trim().toLowerCase(),
  ].join('|');
  const corridorHash = createHash('sha1').update(corridorKeyRaw).digest('hex').slice(0, 16);
  const corridorCacheKey = `safarsathi:osm:corridor:${corridorHash}`;

  if (!options?.fetchFn) {
    try {
      const cached = await redis.get<AnywhereStopResult>(corridorCacheKey);
      if (cached && Array.isArray(cached.stops) && cached.stops.length >= 2) {
        return cached;
      }
    } catch {
      // Ignore cache error
    }
  }

  const intermediatesList = (params.intermediateStops ?? [])
    .map((s) => s.trim())
    .filter(Boolean);

  const startCoord =
    params.startCoord ?? (await geocodeStopNameLive(params.startName, 0, fetchFn));
  const endCoord =
    params.endCoord ??
    (await geocodeStopNameLive(params.endName, intermediatesList.length + 1, fetchFn));

  const majorIntermediates: { name: string; coord: LatLng }[] = [];
  let osrmWaypoints: LatLng[] = [startCoord, endCoord];
  const hasDenseMajorStops = intermediatesList.length >= 6;

  if (hasDenseMajorStops) {
    // Catalog routes can carry 6-24 official intermediate stops; geocode 1 midpoint
    // anchor and smoothly interpolate the remaining nodes so registration completes quickly.
    const midIdx = Math.floor(intermediatesList.length / 2);
    const midCoord = await geocodeStopNameLive(intermediatesList[midIdx], midIdx + 1, fetchFn);

    for (let i = 0; i < intermediatesList.length; i++) {
      if (i === midIdx) {
        majorIntermediates.push({ name: intermediatesList[i], coord: midCoord });
        continue;
      }
      const fromPt = i < midIdx ? startCoord : midCoord;
      const toPt = i < midIdx ? midCoord : endCoord;
      const span = i < midIdx ? midIdx + 1 : intermediatesList.length - midIdx;
      const offset = i < midIdx ? i + 1 : i - midIdx;
      const t = span > 0 ? offset / span : 0.5;
      majorIntermediates.push({
        name: intermediatesList[i],
        coord: {
          lat: Number((fromPt.lat + (toPt.lat - fromPt.lat) * t).toFixed(6)),
          lng: Number((fromPt.lng + (toPt.lng - fromPt.lng) * t).toFixed(6)),
        },
      });
    }

    osrmWaypoints = [startCoord, midCoord, endCoord];
  } else {
    for (let i = 0; i < intermediatesList.length; i++) {
      const rawName = intermediatesList[i];
      const coord = await geocodeStopNameLive(rawName, i + 1, fetchFn);
      majorIntermediates.push({ name: rawName, coord });
    }
    osrmWaypoints = [startCoord, ...majorIntermediates.map((m) => m.coord), endCoord];
  }

  const { polylineCoords, isLiveRoad } = await fetchOsrmPolylineLive(osrmWaypoints, fetchFn);
  const liveOsmPois = hasDenseMajorStops
    ? null
    : await fetchOverpassBusStopsLive(polylineCoords, fetchFn);

  const usedLive = Boolean(liveOsmPois && liveOsmPois.length > 0);
  const result = buildStopsFromData({
    startName: params.startName,
    endName: params.endName,
    startCoord,
    endCoord,
    majorIntermediates,
    polylineCoords,
    osmPois: hasDenseMajorStops ? [] : (liveOsmPois ?? SIMULATED_OSM_LANDMARKS),
    maxCrossTrackMeters: isLiveRoad && usedLive ? 350 : 2200,
    maxSubStops: hasDenseMajorStops ? 0 : (params.maxSubStops ?? 6),
    source: isLiveRoad || usedLive ? 'osm_live' : 'fallback',
  });

  if (!options?.fetchFn && result.source === 'osm_live') {
    await redis.set(corridorCacheKey, result, { ex: CORRIDOR_CACHE_TTL_SEC }).catch(() => null);
  }

  return result;
}
