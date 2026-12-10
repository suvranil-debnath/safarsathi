import 'dotenv/config';

import { generateAnywhereStops } from '../src/domains/routes/anywhereStop.service.ts';
import {
  loadRouteCatalog,
  type RouteCatalogEntry,
} from '../src/domains/routes/routeCatalog.service.ts';
import { prisma } from '../src/lib/prisma.ts';

const BATCH_SIZE = 50;

function buildGeneratedRouteData(entry: RouteCatalogEntry) {
  const generated = generateAnywhereStops({
    startName: entry.origin,
    endName: entry.destination,
    intermediateStops: entry.intermediateStops,
    maxSubStops: 0,
  });

  const startPt = generated.polylineCoords[0];
  const endPt = generated.polylineCoords[generated.polylineCoords.length - 1];

  return {
    entry,
    generated,
    routeRow: {
      catalogKey: entry.catalogKey,
      category: null,
      code: entry.routeLabel,
      name: entry.routeText,
      startName: entry.origin,
      endName: entry.destination,
      startLat: startPt.lat,
      startLng: startPt.lng,
      endLat: endPt.lat,
      endLng: endPt.lng,
      geofenceRadiusM: 150,
      polylineCoords: generated.polylineCoords as unknown as object[],
    },
  };
}

export async function seedKolkataRoutes(): Promise<{
  totalCatalogRoutes: number;
  routesInserted: number;
  stopsInserted: number;
  skippedExisting: number;
}> {
  const catalog = loadRouteCatalog();

  const existing = await prisma.route.findMany({
    where: { catalogKey: { in: catalog.map((c) => c.catalogKey) } },
    select: {
      id: true,
      catalogKey: true,
      _count: { select: { stops: true } },
    },
  });

  const existingByKey = new Map(
    existing
      .filter((r): r is typeof r & { catalogKey: string } => Boolean(r.catalogKey))
      .map((r) => [r.catalogKey, r])
  );

  const routesToCreate: RouteCatalogEntry[] = [];
  const routesNeedingStops: Array<{ id: string; entry: RouteCatalogEntry }> = [];

  for (const entry of catalog) {
    const found = existingByKey.get(entry.catalogKey);
    if (!found) {
      routesToCreate.push(entry);
    } else if (found._count.stops === 0) {
      routesNeedingStops.push({ id: found.id, entry });
    }
  }

  let routesInserted = 0;
  let stopsInserted = 0;

  for (let i = 0; i < routesToCreate.length; i += BATCH_SIZE) {
    const batchEntries = routesToCreate.slice(i, i + BATCH_SIZE);
    const prepared = batchEntries.map(buildGeneratedRouteData);

    const created = await prisma.route.createManyAndReturn({
      data: prepared.map((p) => p.routeRow),
      skipDuplicates: true,
      select: { id: true, catalogKey: true },
    });

    routesInserted += created.length;

    const idByKey = new Map(
      created
        .filter((r): r is typeof r & { catalogKey: string } => Boolean(r.catalogKey))
        .map((r) => [r.catalogKey, r.id])
    );

    const stopRows = prepared.flatMap((p) => {
      const routeId = idByKey.get(p.entry.catalogKey);
      if (!routeId) return [];
      return p.generated.stops.map((s) => ({
        routeId,
        name: s.name,
        kind: s.kind,
        isMajor: s.isMajor,
        landmarkType: s.landmarkType ?? null,
        osmNodeId: s.osmNodeId ?? null,
        sequenceOrder: s.sequenceOrder,
        positionPercent: s.positionPercent,
        latitude: s.latitude,
        longitude: s.longitude,
      }));
    });

    if (stopRows.length > 0) {
      const res = await prisma.stop.createMany({ data: stopRows });
      stopsInserted += res.count;
    }
  }

  for (let i = 0; i < routesNeedingStops.length; i += BATCH_SIZE) {
    const slice = routesNeedingStops.slice(i, i + BATCH_SIZE);
    const stopRows = slice.flatMap(({ id, entry }) => {
      const prepared = buildGeneratedRouteData(entry);
      return prepared.generated.stops.map((s) => ({
        routeId: id,
        name: s.name,
        kind: s.kind,
        isMajor: s.isMajor,
        landmarkType: s.landmarkType ?? null,
        osmNodeId: s.osmNodeId ?? null,
        sequenceOrder: s.sequenceOrder,
        positionPercent: s.positionPercent,
        latitude: s.latitude,
        longitude: s.longitude,
      }));
    });

    if (stopRows.length > 0) {
      const res = await prisma.stop.createMany({ data: stopRows });
      stopsInserted += res.count;
    }
  }

  return {
    totalCatalogRoutes: catalog.length,
    routesInserted,
    stopsInserted,
    skippedExisting: catalog.length - routesToCreate.length,
  };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('/prisma/seed.ts');

if (isDirectExecution) {
  try {
    const summary = await seedKolkataRoutes();
    console.log('SafarSathi database seed completed:', summary);
  } finally {
    await prisma.$disconnect();
  }
}
