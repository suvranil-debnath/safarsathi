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
}

interface OsmLandmarkCatalogEntry {
  osmNodeId: string;
  name: string;
  landmarkType: string;
  lat: number;
  lng: number;
}

const KNOWN_HUB_COORDS: Record<string, LatLng> = {
  'howrah station': { lat: 22.5839, lng: 88.3426 },
  'esplanade crossing': { lat: 22.5648, lng: 88.3522 },
  esplanade: { lat: 22.5648, lng: 88.3522 },
  sealdah: { lat: 22.5675, lng: 88.3705 },
  'sealdah flyover': { lat: 22.5675, lng: 88.3705 },
  'chingrighata more': { lat: 22.5594, lng: 88.4041 },
  'salt lake sec v': { lat: 22.5735, lng: 88.4331 },
  gariahat: { lat: 22.5179, lng: 88.3665 },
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

export function resolveStopCoordinate(name: string, fallbackIndex = 0): LatLng {
  const key = name.trim().toLowerCase();
  if (KNOWN_HUB_COORDS[key]) {
    return KNOWN_HUB_COORDS[key];
  }

  for (const [hubKey, coord] of Object.entries(KNOWN_HUB_COORDS)) {
    if (key.includes(hubKey) || hubKey.includes(key)) {
      return coord;
    }
  }

  // Deterministic regional coordinates derived from stop name hash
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
 * and Drop-off coordinates, simulating a routing engine response.
 */
export function buildSimulatedPolyline(waypoints: LatLng[], samplesPerLeg = 4): LatLng[] {
  if (waypoints.length < 2) return waypoints;
  const coords: LatLng[] = [];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    for (let step = 0; step < samplesPerLeg; step++) {
      const t = step / samplesPerLeg;
      // Gentle curvature perpendicular to chord to represent realistic road bend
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

/**
 * "Anywhere Stop" Generator:
 * Takes a driver's start/drop-off coordinates (plus optional major stops),
 * generates a route polyline, and maps nearby simulated OpenStreetMap (Overpass)
 * landmarks onto the polyline as ordered Sub-Stops between Major Stops.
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

  const majorStops: Omit<GeneratedStopNode, 'sequenceOrder'>[] = [
    {
      name: params.startName.trim(),
      kind: 'MAJOR',
      isMajor: true,
      positionPercent: 0,
      latitude: startCoord.lat,
      longitude: startCoord.lng,
    },
    ...majorIntermediates.map((m, idx) => {
      const snapped = snapPointToPolyline(m.coord, polylineCoords);
      const fallbackPct = Math.round(
        ((idx + 1) / (majorIntermediates.length + 1)) * 100
      );
      return {
        name: m.name,
        kind: 'MAJOR' as const,
        isMajor: true,
        positionPercent:
          snapped.progressPercentage > 2 && snapped.progressPercentage < 98
            ? snapped.progressPercentage
            : fallbackPct,
        latitude: m.coord.lat,
        longitude: m.coord.lng,
      };
    }),
    {
      name: params.endName.trim(),
      kind: 'MAJOR',
      isMajor: true,
      positionPercent: 100,
      latitude: endCoord.lat,
      longitude: endCoord.lng,
    },
  ];

  // Query simulated OpenStreetMap Overpass POIs within ~2.2km corridor of the polyline
  const candidateSubStops: Omit<GeneratedStopNode, 'sequenceOrder'>[] = [];
  const existingNames = new Set(majorStops.map((s) => s.name.toLowerCase()));

  for (const poi of SIMULATED_OSM_LANDMARKS) {
    if (existingNames.has(poi.name.toLowerCase())) continue;
    const snap = snapPointToPolyline({ lat: poi.lat, lng: poi.lng }, polylineCoords);
    const insideCorridor =
      snap.crossTrackMeters <= 2200 &&
      snap.progressPercentage >= 6 &&
      snap.progressPercentage <= 94;

    if (!insideCorridor) continue;

    // Avoid sub-stop collisions with any existing major stop within 180m or 6%
    const tooClose = majorStops.some(
      (ms) =>
        Math.abs(ms.positionPercent - snap.progressPercentage) < 6 ||
        haversineDistanceMeters(
          { lat: ms.latitude, lng: ms.longitude },
          { lat: poi.lat, lng: poi.lng }
        ) < 180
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

  // Always guarantee realistic sub-stops even for unknown custom rural coordinates
  const maxSubs = params.maxSubStops ?? 5;
  if (candidateSubStops.length === 0 && polylineCoords.length >= 4) {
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
          name: `${params.startName.split(' ')[0]} ${lmType}`,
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

  const merged = [...majorStops, ...candidateSubStops.slice(0, maxSubs)].sort(
    (a, b) => a.positionPercent - b.positionPercent
  );

  return {
    polylineCoords,
    stops: merged.map((stop, idx) => ({
      ...stop,
      sequenceOrder: idx + 1,
    })),
  };
}
