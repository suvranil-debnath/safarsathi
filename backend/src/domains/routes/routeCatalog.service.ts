import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { prisma } from '../../lib/prisma.ts';

export interface RouteCatalogEntry {
  catalogKey: string;
  slNo: number;
  routeNumber: string;
  routeLabel: string;
  origin: string;
  destination: string;
  intermediateStops: string[];
  routeText: string;
  pdfPage: number | null;
  source: 'catalog' | 'existing' | 'catalog+existing';
  existingRouteId?: string;
  activeVehicleCount?: number;
}

const currentFilePath = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFilePath);

function resolveCatalogCsvPath(): string {
  const candidates = [
    path.resolve(currentDir, '../../../data/kolkata_bus_routes.csv'),
    path.resolve(currentDir, '../../../../data/kolkata_bus_routes.csv'),
    path.resolve(process.cwd(), 'data/kolkata_bus_routes.csv'),
    path.resolve(process.cwd(), 'backend/data/kolkata_bus_routes.csv'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Kolkata bus routes CSV not found. Checked: ${candidates.join(', ')}`,
  );
}

/**
 * Stateful RFC-4180 CSV parser handling quoted commas, embedded quotes (""),
 * UTF-8 BOM, and both CRLF and LF line endings.
 */
export function parseCsvRows(rawContent: string): string[][] {
  const content = rawContent.charCodeAt(0) === 0xfeff ? rawContent.slice(1) : rawContent;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (content[i + 1] === '\n') {
        i += 1;
      }
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function buildRouteLabel(routeNumber: string, origin: string, destination: string): string {
  const cleanNum = routeNumber.trim();
  if (!cleanNum || cleanNum.toLowerCase() === 'unnumbered') {
    return `${origin} - ${destination}`;
  }
  return cleanNum;
}

let cachedCatalog: RouteCatalogEntry[] | null = null;
let cachedCatalogMap: Map<string, RouteCatalogEntry> | null = null;

export function loadRouteCatalog(): RouteCatalogEntry[] {
  if (cachedCatalog) {
    return cachedCatalog;
  }

  const csvPath = resolveCatalogCsvPath();
  const raw = fs.readFileSync(csvPath, 'utf8');
  const rows = parseCsvRows(raw);
  if (rows.length <= 1) {
    cachedCatalog = [];
    cachedCatalogMap = new Map();
    return cachedCatalog;
  }

  const entries: RouteCatalogEntry[] = [];
  const entryMap = new Map<string, RouteCatalogEntry>();

  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i];
    if (cols.length < 8) {
      continue;
    }

    const slNo = Number.parseInt(cols[0], 10);
    if (!Number.isFinite(slNo)) {
      continue;
    }

    const routeNumber = cols[3] || '';
    const origin = cols[4] || '';
    const destination = cols[5] || '';
    const routeText = cols[6] || `${origin} - ${destination}`;
    const intermediateRaw = cols[7] || '';
    const pdfPageRaw = cols[8] ? Number.parseInt(cols[8], 10) : Number.NaN;

    if (!origin || !destination) {
      continue;
    }

    const intermediateStops = intermediateRaw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const catalogKey = `cat-${slNo}`;
    const entry: RouteCatalogEntry = {
      catalogKey,
      slNo,
      routeNumber,
      routeLabel: buildRouteLabel(routeNumber, origin, destination),
      origin,
      destination,
      intermediateStops,
      routeText,
      pdfPage: Number.isFinite(pdfPageRaw) ? pdfPageRaw : null,
      source: 'catalog',
    };

    entries.push(entry);
    entryMap.set(catalogKey, entry);
  }

  cachedCatalog = entries;
  cachedCatalogMap = entryMap;
  return cachedCatalog;
}

export function getCatalogRouteByKey(catalogKey: string): RouteCatalogEntry | null {
  loadRouteCatalog();
  return cachedCatalogMap?.get(catalogKey) ?? null;
}

function scoreRouteMatch(entry: RouteCatalogEntry, queryLower: string, tokens: string[]): number {
  if (tokens.length === 0) {
    if ((entry.activeVehicleCount ?? 0) > 0) return 100;
    if (entry.source === 'existing') return 60;
    return 1;
  }

  const routeNumLower = entry.routeNumber.toLowerCase();
  const routeLabelLower = entry.routeLabel.toLowerCase();
  const originLower = entry.origin.toLowerCase();
  const destLower = entry.destination.toLowerCase();
  const textLower = entry.routeText.toLowerCase();
  const stopsLower = entry.intermediateStops.join(' | ').toLowerCase();

  const haystack = `${routeNumLower} ${routeLabelLower} ${originLower} ${destLower} ${textLower} ${stopsLower}`;
  for (const token of tokens) {
    if (!haystack.includes(token)) {
      return 0;
    }
  }

  let score = 10;
  if (routeNumLower === queryLower || routeLabelLower === queryLower) {
    score += 1000;
  } else if (
    routeNumLower.startsWith(queryLower) ||
    routeLabelLower.startsWith(queryLower)
  ) {
    score += 450;
  } else if (routeNumLower.includes(queryLower)) {
    score += 220;
  }

  if (originLower.startsWith(queryLower) || destLower.startsWith(queryLower)) {
    score += 260;
  } else if (originLower.includes(queryLower) || destLower.includes(queryLower)) {
    score += 120;
  }

  if (stopsLower.includes(queryLower)) {
    score += 55;
  }

  if ((entry.activeVehicleCount ?? 0) > 0) {
    score += 140;
  } else if (entry.source === 'existing') {
    score += 60;
  }

  return score;
}

export async function searchExistingRoutes(params: {
  query?: string;
  limit?: number;
}): Promise<{
  routes: RouteCatalogEntry[];
  totalCatalogCount: number;
}> {
  const catalog = loadRouteCatalog();
  const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
  const queryLower = (params.query ?? '').trim().toLowerCase();
  const tokens = queryLower.split(/\s+/).filter(Boolean);

  const catalogKeys = Array.from(cachedCatalogMap?.keys() ?? []);

  // Only query active/scheduled trips + custom (non-CSV) routes per search so we
  // avoid transmitting all 577 seeded rows across remote Postgres on every query.
  const [activeTrips, dbCustomRoutes] = await Promise.all([
    prisma.trip.findMany({
      where: { status: { in: ['ACTIVE', 'SCHEDULED'] } },
      select: {
        vehicleId: true,
        routeId: true,
        route: { select: { catalogKey: true } },
      },
    }),
    prisma.route.findMany({
      where: {
        OR: [
          { catalogKey: null },
          ...(catalogKeys.length > 0
            ? [{ catalogKey: { notIn: catalogKeys } }]
            : []),
        ],
      },
      select: {
        id: true,
        code: true,
        name: true,
        catalogKey: true,
        startName: true,
        endName: true,
        stops: {
          where: { isMajor: true },
          orderBy: { sequenceOrder: 'asc' },
          select: { name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  ]);

  const activeVehiclesByRouteId = new Map<string, Set<string>>();
  const activeVehiclesByCatalogKey = new Map<string, Set<string>>();

  for (const t of activeTrips) {
    let routeSet = activeVehiclesByRouteId.get(t.routeId);
    if (!routeSet) {
      routeSet = new Set();
      activeVehiclesByRouteId.set(t.routeId, routeSet);
    }
    routeSet.add(t.vehicleId);

    if (t.route.catalogKey) {
      let catSet = activeVehiclesByCatalogKey.get(t.route.catalogKey);
      if (!catSet) {
        catSet = new Set();
        activeVehiclesByCatalogKey.set(t.route.catalogKey, catSet);
      }
      catSet.add(t.vehicleId);
    }
  }

  const customDbEntries: RouteCatalogEntry[] = [];
  for (const dbRoute of dbCustomRoutes) {
    const activeVehicles = activeVehiclesByRouteId.get(dbRoute.id)?.size ?? 0;
    const majorNames = dbRoute.stops.map((s) => s.name);
    const intermediates =
      majorNames.length > 2
        ? majorNames.slice(1, majorNames.length - 1)
        : majorNames.filter(
            (name) =>
              name.toLowerCase() !== dbRoute.startName.toLowerCase() &&
              name.toLowerCase() !== dbRoute.endName.toLowerCase(),
          );

    customDbEntries.push({
      catalogKey: dbRoute.catalogKey || `db-${dbRoute.id}`,
      slNo: 0,
      routeNumber: dbRoute.code,
      routeLabel: dbRoute.code,
      origin: dbRoute.startName,
      destination: dbRoute.endName,
      intermediateStops: intermediates,
      routeText: dbRoute.name,
      pdfPage: null,
      source: 'existing',
      existingRouteId: dbRoute.id,
      activeVehicleCount: activeVehicles,
    });
  }

  const combined: RouteCatalogEntry[] = [
    ...customDbEntries,
    ...catalog.map((entry) => {
      const activeCount = activeVehiclesByCatalogKey.get(entry.catalogKey)?.size ?? 0;
      if (activeCount === 0) {
        return entry;
      }
      return {
        ...entry,
        source: 'catalog+existing' as const,
        activeVehicleCount: activeCount,
      };
    }),
  ];

  const scored: Array<{ entry: RouteCatalogEntry; score: number }> = [];

  for (const entry of combined) {
    const score = scoreRouteMatch(entry, queryLower, tokens);
    if (score <= 0) {
      continue;
    }

    scored.push({ entry, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.entry.slNo - b.entry.slNo;
  });

  const topEntries = scored.slice(0, limit).map((item) => item.entry);
  const topCatalogKeys = topEntries
    .filter((e) => e.source !== 'existing' && e.catalogKey)
    .map((e) => e.catalogKey);

  let resolvedRoutes = topEntries;
  if (topCatalogKeys.length > 0) {
    const dbLinks = await prisma.route.findMany({
      where: { catalogKey: { in: topCatalogKeys } },
      select: { id: true, catalogKey: true },
    });
    const idByKey = new Map(
      dbLinks
        .filter((r): r is { id: string; catalogKey: string } => Boolean(r.catalogKey))
        .map((r) => [r.catalogKey, r.id]),
    );

    resolvedRoutes = topEntries.map((entry) => {
      if (entry.source === 'existing') return entry;
      const existingId = idByKey.get(entry.catalogKey);
      if (!existingId) return entry;
      return {
        ...entry,
        source: 'catalog+existing' as const,
        existingRouteId: existingId,
      };
    });
  }

  return {
    routes: resolvedRoutes,
    totalCatalogCount: catalog.length,
  };
}
