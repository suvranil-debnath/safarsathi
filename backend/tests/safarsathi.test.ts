import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgres://localhost:5432/postgres';

const { redis } = await import('../lib/redis.ts');
const { createDriverToken, verifyDriverBearerToken } = await import('../src/lib/auth.ts');
const { prisma } = await import('../src/lib/prisma.ts');
const { generateAnywhereStops, generateAnywhereStopsLive } = await import(
  '../src/domains/routes/anywhereStop.service.ts'
);
const { loadRouteCatalog, parseCsvRows } = await import(
  '../src/domains/routes/routeCatalog.service.ts'
);
const { createRouteWithStopsAndTrip, searchActiveVehicles } = await import(
  '../src/domains/routes/routes.service.ts'
);
const {
  clearTripFromActiveIndex,
  evaluateDriverTtlAndHandover,
  recordDriverPingInRedis,
  recordPassengerFallbackInRedis,
} = await import('../src/domains/telemetry/telemetry.redis.ts');
const { buildSafarSathiServer } = await import('../src/server.ts');
const {
  haversineDistanceMeters,
  isPointWithinGeofence,
  snapPointToPolyline,
} = await import('../src/shared/spatial.ts');

test('Anywhere Stop generator snaps simulated OSM sub-stops between start and end', () => {
  const result = generateAnywhereStops({
    startName: 'Howrah Station',
    endName: 'Salt Lake Sec V',
    intermediateStops: ['Esplanade Crossing', 'Sealdah Flyover'],
  });

  assert.ok(result.polylineCoords.length >= 6);
  const majorStops = result.stops.filter((s) => s.isMajor);
  const subStops = result.stops.filter((s) => !s.isMajor);

  assert.equal(majorStops[0]?.name, 'Howrah Station');
  assert.equal(majorStops[majorStops.length - 1]?.name, 'Salt Lake Sec V');
  assert.ok(subStops.length >= 1, 'Expected auto-generated OSM sub-stops');
  assert.ok(subStops.every((s) => s.kind === 'SUB_STOP' && Boolean(s.landmarkType)));
});

test('Spatial helpers snap GPS point onto route polyline and check geofence', async () => {
  const polyline = [
    { lat: 22.5839, lng: 88.3426 },
    { lat: 22.5675, lng: 88.3705 },
    { lat: 22.5735, lng: 88.4331 },
  ];

  const snapped = snapPointToPolyline({ lat: 22.5675, lng: 88.3705 }, polyline);
  assert.ok(snapped.progressPercentage > 20 && snapped.progressPercentage < 80);
  assert.ok(snapped.crossTrackMeters < 10);

  const inside = await isPointWithinGeofence(
    null,
    { lat: 22.5839, lng: 88.3426 },
    { lat: 22.5842, lng: 88.3427 },
    150
  );
  assert.equal(inside, true);

  const dist = haversineDistanceMeters(
    { lat: 22.5839, lng: 88.3426 },
    { lat: 22.5841, lng: 88.3426 }
  );
  assert.ok(dist < 50);
});

test('60s driver TTL expiry promotes nearest passenger within 50m radius', async () => {
  const tripId = `test-trip-${Date.now()}`;
  const baseLat = 22.5675;
  const baseLng = 88.3705;

  await recordDriverPingInRedis({
    tripId,
    vehicleId: 'veh-test-1',
    vehicleNumber: 'WB-04-T-0001',
    routeId: 'route-test-1',
    status: 'ACTIVE',
    activeEmitterSource: 'driver',
    promotedPassengerUuid: null,
    signalPhase: 'live',
    lastLat: baseLat,
    lastLng: baseLng,
    snappedLat: baseLat,
    snappedLng: baseLng,
    progressPercentage: 45,
    currentSpeedKmh: 28,
    etaMinutes: 15,
    lastDriverPingAt: Date.now() - 62_000,
    lastPingAt: Date.now() - 62_000,
    stationaryEndCount: 0,
    passengerContributors: 0,
  });

  // Passenger A is ~15m away; Passenger B is ~250m away (outside 50m radius)
  await recordPassengerFallbackInRedis(tripId, {
    id: 'p-far',
    deviceUuid: '11111111-1111-4111-8111-111111111111',
    role: 'passenger_fallback',
    vehicleId: tripId,
    latitude: baseLat + 0.0023,
    longitude: baseLng,
    speedKmh: 26,
    heading: 90,
    timestamp: Date.now(),
  });

  await recordPassengerFallbackInRedis(tripId, {
    id: 'p-near',
    deviceUuid: '22222222-2222-4222-8222-222222222222',
    role: 'passenger_fallback',
    vehicleId: tripId,
    latitude: baseLat + 0.00013,
    longitude: baseLng,
    speedKmh: 27,
    heading: 90,
    timestamp: Date.now(),
  });

  // Simulate 60s TTL expiration on the driver's active ping key
  await redis.del(`safarsathi:trip:${tripId}:driver:ping`);

  const handover = await evaluateDriverTtlAndHandover(tripId);
  assert.equal(handover.changed, true);
  assert.equal(handover.state?.activeEmitterSource, 'passenger_handover');
  assert.equal(
    handover.state?.promotedPassengerUuid,
    '22222222-2222-4222-8222-222222222222'
  );
  assert.equal(handover.state?.signalPhase, 'handover');

  await clearTripFromActiveIndex(tripId);
});

test('Fastify HTTP API serves Anywhere Stop generator route', async () => {
  const { app } = await buildSafarSathiServer();
  const res = await app.inject({
    method: 'POST',
    url: '/api/routes/anywhere-stops',
    payload: {
      startName: 'Babughat',
      endName: 'Belur Math',
    },
  });

  assert.equal(res.statusCode, 200);
  const body = res.json() as { stops: { isMajor: boolean }[] };
  assert.ok(Array.isArray(body.stops) && body.stops.length >= 2);
  await app.close();
});

test('Live OSRM + Overpass adapter parses road polyline and highway=bus_stop POIs', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('router.project-osrm.org')) {
      return new Response(
        JSON.stringify({
          code: 'Ok',
          routes: [
            {
              geometry: {
                coordinates: [
                  [88.3426, 22.5839],
                  [88.3471, 22.5784],
                  [88.3522, 22.5648],
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('overpass-api.de')) {
      return new Response(
        JSON.stringify({
          elements: [
            {
              id: 99001,
              lat: 22.5783,
              lon: 88.3472,
              tags: { name: 'Tea Board Bus Stop', highway: 'bus_stop' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('[]', { status: 200 });
  };

  const liveResult = await generateAnywhereStopsLive(
    {
      startName: 'Howrah Station',
      endName: 'Esplanade',
    },
    { fetchFn: mockFetch, bypassEnvGuard: true }
  );

  assert.equal(liveResult.source, 'osm_live');
  assert.equal(liveResult.polylineCoords.length, 3);
  const osmSub = liveResult.stops.find((s) => s.osmNodeId === 'osm-99001');
  assert.ok(osmSub, 'Expected parsed Overpass bus_stop');
  assert.equal(osmSub.name, 'Tea Board Bus Stop');
  assert.equal(osmSub.landmarkType, 'Bus Stop');
});

test('Kolkata route catalog parses all 577 routes including quoted commas', () => {
  const sampleRows = parseCsvRows(
    'Sl_No,Category,Subcategory_Operator,Route_Number,Origin,Destination,Route_Text_PDF,Intermediate_Stops,PDF_Page\n' +
      '1,Private Bus,Private Bus Routes,1,Ramnagar,"Rajarhat, Balaka Abasan",Ramnagar - Rajarhat,"Garden Reach, Khidderpore, Esplanade",15\n'
  );
  assert.equal(sampleRows.length, 2);
  assert.equal(sampleRows[1][5], 'Rajarhat, Balaka Abasan');

  const catalog = loadRouteCatalog();
  assert.equal(catalog.length, 577);
  assert.equal(catalog[0].catalogKey, 'cat-1');
  assert.equal(catalog[0].routeNumber, '1');
  assert.equal(catalog[0].origin, 'Ramnagar');
  assert.equal(catalog[0].destination, 'Palbazar');
  assert.ok(catalog[0].intermediateStops.includes('Esplanade') === false || catalog[0].intermediateStops.length >= 10);
});

test('Live Anywhere Stop preserves dense catalog stops in monotonic order with <= 3 geocodes', async () => {
  let nominatimHits = 0;
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('nominatim.openstreetmap.org')) {
      nominatimHits += 1;
      return new Response(
        JSON.stringify([{ lat: String(22.52 + nominatimHits * 0.02), lon: String(88.34 + nominatimHits * 0.01) }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('router.project-osrm.org')) {
      return new Response(
        JSON.stringify({
          code: 'Ok',
          routes: [
            {
              geometry: {
                coordinates: [
                  [88.35, 22.54],
                  [88.36, 22.56],
                  [88.37, 22.58],
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('[]', { status: 200 });
  };

  const denseStops = [
    'Garden Reach',
    'Khidderpore',
    'Mominpur',
    'Alipore',
    'Hazra',
    'Kalighat',
    'Rashbehari',
    'Gariahat',
    'Golpark',
    'Dhakuria',
    'Jadavpur 8B',
  ];

  const result = await generateAnywhereStopsLive(
    {
      startName: 'Ramnagar',
      endName: 'Palbazar',
      intermediateStops: denseStops,
    },
    { fetchFn: mockFetch, bypassEnvGuard: true }
  );

  assert.ok(nominatimHits <= 3, `Expected <= 3 geocodes, got ${nominatimHits}`);
  assert.equal(result.stops.length, denseStops.length + 2);
  assert.equal(result.stops[0].name, 'Ramnagar');
  assert.equal(result.stops[result.stops.length - 1].name, 'Palbazar');
  for (let i = 1; i < result.stops.length; i++) {
    assert.ok(
      result.stops[i].positionPercent > result.stops[i - 1].positionPercent,
      'Expected strictly monotonic stop progression'
    );
  }
});

test('GET /api/routes/catalog searches Kolkata routes and existing DB routes', async () => {
  const { app } = await buildSafarSathiServer();
  const res = await app.inject({
    method: 'GET',
    url: '/api/routes/catalog?q=Rajabagan&limit=10',
  });

  assert.equal(res.statusCode, 200);
  const body = res.json() as {
    routes: { catalogKey: string; origin: string; destination: string }[];
    totalCatalogCount: number;
  };
  assert.equal(body.totalCatalogCount, 577);
  assert.ok(body.routes.some((r) => r.origin === 'Rajabagan'));
  await app.close();
});

test('Registering two trips on the same catalogKey reuses a single Route row', async () => {
  const suffix = Date.now().toString();
  const catalogKey = `cat-test-reuse-${suffix}`;
  let driverId1: string | null = null;
  let driverId2: string | null = null;
  let routeId: string | null = null;

  try {
    const d1 = await prisma.driver.create({
      data: {
        deviceUuid: `test-dev-1-${suffix}`,
        phoneNumber: `99990${suffix.slice(-5)}`,
        passwordHash: 'hash',
        authorizationStatus: 'VERIFIED',
        authorizedVehicleClass: 'TRANSIT-HEAVY (HMV)',
      },
    });
    driverId1 = d1.id;

    const v1 = await prisma.vehicle.create({
      data: {
        vehicleNumber: `WB04T1${suffix.slice(-4)}`,
        vehicleType: 'bus',
        vehicleCategory: 'private',
        passengerCapacity: 45,
        driverId: d1.id,
      },
    });

    const d2 = await prisma.driver.create({
      data: {
        deviceUuid: `test-dev-2-${suffix}`,
        phoneNumber: `88880${suffix.slice(-5)}`,
        passwordHash: 'hash',
        authorizationStatus: 'VERIFIED',
        authorizedVehicleClass: 'TRANSIT-HEAVY (HMV)',
      },
    });
    driverId2 = d2.id;

    const v2 = await prisma.vehicle.create({
      data: {
        vehicleNumber: `WB04T2${suffix.slice(-4)}`,
        vehicleType: 'bus',
        vehicleCategory: 'govt',
        passengerCapacity: 45,
        driverId: d2.id,
      },
    });

    const first = await createRouteWithStopsAndTrip({
      driverId: d1.id,
      vehicleId: v1.id,
      routeCode: '1',
      startStop: 'Howrah Station',
      intermediateStops: ['Esplanade'],
      dropoffStop: 'Salt Lake Sec V',
      departureTime: '07:00',
      arrivalTime: '08:00',
      catalogKey,
    });
    routeId = first.route.id;

    const second = await createRouteWithStopsAndTrip({
      driverId: d2.id,
      vehicleId: v2.id,
      routeCode: '1',
      startStop: 'Howrah Station',
      intermediateStops: ['Esplanade'],
      dropoffStop: 'Salt Lake Sec V',
      departureTime: '09:00',
      arrivalTime: '10:00',
      catalogKey,
    });

    assert.equal(second.route.id, first.route.id);
    assert.notEqual(second.trip.id, first.trip.id);

    const govtOnly = await searchActiveVehicles({
      origin: 'Howrah Station',
      destination: 'Salt Lake Sec V',
      vehicleType: 'bus',
      vehicleCategory: 'govt',
    });
    assert.ok(
      govtOnly.some((v) => v.id === v2.id && v.vehicleCategory === 'govt'),
      'Expected govt bus in filtered search results'
    );
    assert.ok(
      !govtOnly.some((v) => v.id === v1.id),
      'Did not expect private bus in govt-only filter'
    );
  } finally {
    if (routeId) {
      await prisma.trip.deleteMany({ where: { routeId } }).catch(() => null);
      await prisma.stop.deleteMany({ where: { routeId } }).catch(() => null);
      await prisma.route.delete({ where: { id: routeId } }).catch(() => null);
    }
    if (driverId1) {
      await prisma.vehicle.deleteMany({ where: { driverId: driverId1 } }).catch(() => null);
      await prisma.driver.delete({ where: { id: driverId1 } }).catch(() => null);
    }
    if (driverId2) {
      await prisma.vehicle.deleteMany({ where: { driverId: driverId2 } }).catch(() => null);
      await prisma.driver.delete({ where: { id: driverId2 } }).catch(() => null);
    }
  }
});

test('Signed driver tokens reject forged bearers and protect KYC and health endpoints', async () => {
  const validToken = createDriverToken('drv_test_123');
  assert.equal(verifyDriverBearerToken(`Bearer ${validToken}`), 'drv_test_123');
  assert.equal(verifyDriverBearerToken('Bearer drv-drv_test_123-forged'), null);
  assert.equal(verifyDriverBearerToken(`Bearer ${validToken}tampered`), null);

  const { app } = await buildSafarSathiServer();

  const healthRes = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(healthRes.statusCode, 200);
  const healthBody = healthRes.json() as { ok: boolean; databaseConnected: boolean };
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.databaseConnected, true);

  const kycUnauth = await app.inject({ method: 'GET', url: '/api/kyc/drv_test_123' });
  assert.equal(kycUnauth.statusCode, 401);

  const kycWrongDriver = await app.inject({
    method: 'GET',
    url: '/api/kyc/another_driver',
    headers: { authorization: `Bearer ${validToken}` },
  });
  assert.equal(kycWrongDriver.statusCode, 403);

  const forgedTripsRes = await app.inject({
    method: 'PUT',
    url: '/api/driver/trips',
    headers: { authorization: 'Bearer drv-someone-fake' },
    payload: { trips: [] },
  });
  assert.equal(forgedTripsRes.statusCode, 401);

  await app.close();
});
