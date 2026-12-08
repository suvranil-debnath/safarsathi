import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgres://localhost:5432/postgres';

const { redis } = await import('../lib/redis.ts');
const { generateAnywhereStops } = await import(
  '../src/domains/routes/anywhereStop.service.ts'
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
