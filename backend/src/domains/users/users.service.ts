import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { VehicleType } from '@prisma/client';

import { createDriverToken } from '../../lib/auth.ts';
import { prisma } from '../../lib/prisma.ts';
import { verifyAndStoreDriverKyc } from '../kyc/kyc.service.ts';
import { createRouteWithStopsAndTrip } from '../routes/routes.service.ts';
import { bindVehicleToTrip } from '../telemetry/telemetry.redis.ts';

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = scryptSync(password, salt, 32);
  const target = Buffer.from(hashHex, 'hex');
  return derived.length === target.length && timingSafeEqual(derived, target);
}

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export interface TripInput {
  departureTime: string;
  arrivalTime: string;
  routeLabel: string;
  startStop: string;
  intermediateStops: string[];
  dropoffStop: string;
  catalogKey?: string;
  existingRouteId?: string;
  category?: string;
}

export async function registerDriverAccount(input: {
  deviceUuid: string;
  phoneNumber: string;
  password: string;
  dlNumber: string;
  dob: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  vehicleCategory?: 'private' | 'govt';
  passengerCapacity: number;
  trips: TripInput[];
}) {
  const phone = normalizePhoneNumber(input.phoneNumber);
  const cleanVehicleNumber = input.vehicleNumber.trim().toUpperCase();
  const cleanDlNumber = input.dlNumber.trim().toUpperCase().replace(/[\s-]/g, '');

  const [existingPhone, existingVehicle, existingDl] = await Promise.all([
    prisma.driver.findUnique({ where: { phoneNumber: phone }, select: { id: true } }),
    prisma.vehicle.findUnique({
      where: { vehicleNumber: cleanVehicleNumber },
      select: { id: true },
    }),
    prisma.driverKyc.findUnique({
      where: { dlNumber: cleanDlNumber },
      select: { id: true },
    }),
  ]);

  if (existingPhone) {
    throw new Error('Authorization denied: Phone number is already registered.');
  }
  if (existingVehicle) {
    throw new Error('Authorization denied: Vehicle number plate is already registered.');
  }
  if (existingDl) {
    throw new Error('Authorization denied: Driving license is already registered.');
  }

  const driver = await prisma.driver.create({
    data: {
      deviceUuid: input.deviceUuid,
      phoneNumber: phone,
      passwordHash: hashPassword(input.password),
      authorizationStatus: 'UNVERIFIED',
      authorizedVehicleClass: 'PENDING',
    },
  });

  try {
    const kyc = await verifyAndStoreDriverKyc({
      driverId: driver.id,
      dlNumber: input.dlNumber,
      dob: input.dob,
      vehicleType: input.vehicleType,
    });

    const vehicle = await prisma.vehicle.create({
      data: {
        vehicleNumber: cleanVehicleNumber,
        vehicleType: input.vehicleType,
        vehicleCategory: input.vehicleCategory ?? 'private',
        passengerCapacity: input.passengerCapacity,
        driverId: driver.id,
      },
    });

    const createdTrips = [];
    for (let i = 0; i < input.trips.length; i++) {
      const t = input.trips[i];
      const { route, trip } = await createRouteWithStopsAndTrip({
        driverId: driver.id,
        vehicleId: vehicle.id,
        routeCode: t.routeLabel,
        startStop: t.startStop,
        intermediateStops: t.intermediateStops,
        dropoffStop: t.dropoffStop,
        departureTime: t.departureTime,
        arrivalTime: t.arrivalTime,
        status: i === 0 ? 'ACTIVE' : 'SCHEDULED',
        catalogKey: t.catalogKey,
        existingRouteId: t.existingRouteId,
        category: t.category,
      });

      createdTrips.push({
        id: trip.id,
        departureTime: trip.departureTime,
        arrivalTime: trip.arrivalTime,
        routeLabel: route.code,
        startStop: route.startName,
        intermediateStops: route.stops.filter((s) => s.isMajor).slice(1, -1).map((s) => s.name),
        dropoffStop: route.endName,
        catalogKey: route.catalogKey ?? undefined,
        existingRouteId: route.id,
        category: route.category ?? undefined,
      });
    }

    const primary = createdTrips[0];
    if (primary) {
      await bindVehicleToTrip(vehicle.id, primary.id);
    }

    return {
      authToken: createDriverToken(driver.id),
      driverId: driver.id,
      deviceUuid: input.deviceUuid,
      phoneNumber: phone,
      dlNumber: cleanDlNumber,
      dob: input.dob.trim(),
      vehicleNumber: vehicle.vehicleNumber,
      vehicleType: vehicle.vehicleType,
      vehicleCategory: vehicle.vehicleCategory,
      passengerCapacity: vehicle.passengerCapacity,
      routeLabel: primary?.routeLabel ?? '',
      startStop: primary?.startStop ?? '',
      intermediateStops: primary?.intermediateStops ?? [],
      dropoffStop: primary?.dropoffStop ?? '',
      trips: createdTrips,
      activeTripId: primary?.id ?? '',
      authorizationStatus: 'verified' as const,
      authorizedVehicleClass: kyc.authorizedVehicleClass,
      verifiedAt: new Date().toISOString(),
      isDemoSession: false,
    };
  } catch (err) {
    await prisma.driver.delete({ where: { id: driver.id } }).catch(() => null);
    throw err;
  }
}

export async function loginDriverAccount(input: {
  phoneNumber: string;
  password: string;
  deviceUuid: string;
}) {
  const phone = normalizePhoneNumber(input.phoneNumber);
  const driver = await prisma.driver.findUnique({
    where: { phoneNumber: phone },
    include: {
      kyc: true,
      vehicles: true,
      trips: {
        where: { status: { in: ['ACTIVE', 'SCHEDULED'] } },
        include: {
          route: { include: { stops: { orderBy: { sequenceOrder: 'asc' } } } },
        },
        orderBy: { departureTime: 'asc' },
      },
    },
  });

  if (!driver || !verifyPassword(input.password, driver.passwordHash)) {
    throw new Error('Authorization denied: Invalid phone number or password.');
  }

  if (driver.authorizationStatus !== 'VERIFIED') {
    throw new Error('Authorization denied: Driver license is not verified.');
  }

  const vehicle = driver.vehicles[0];
  const trips = driver.trips.map((t) => ({
    id: t.id,
    departureTime: t.departureTime,
    arrivalTime: t.arrivalTime,
    routeLabel: t.route.code,
    startStop: t.route.startName,
    intermediateStops: t.route.stops
      .filter((s) => s.isMajor)
      .slice(1, -1)
      .map((s) => s.name),
    dropoffStop: t.route.endName,
    catalogKey: t.route.catalogKey ?? undefined,
    existingRouteId: t.route.id,
    category: t.route.category ?? undefined,
  }));

  const primary = trips[0];
  if (vehicle && primary) {
    await bindVehicleToTrip(vehicle.id, primary.id);
  }

  return {
    authToken: createDriverToken(driver.id),
    driverId: driver.id,
    deviceUuid: input.deviceUuid,
    phoneNumber: driver.phoneNumber,
    dlNumber: driver.kyc?.dlNumber ?? '',
    dob: driver.kyc?.dob ?? '',
    vehicleNumber: vehicle?.vehicleNumber ?? '',
    vehicleType: vehicle?.vehicleType ?? 'bus',
    vehicleCategory: vehicle?.vehicleCategory ?? 'private',
    passengerCapacity: vehicle?.passengerCapacity ?? 45,
    routeLabel: primary?.routeLabel ?? '',
    startStop: primary?.startStop ?? '',
    intermediateStops: primary?.intermediateStops ?? [],
    dropoffStop: primary?.dropoffStop ?? '',
    trips,
    activeTripId: primary?.id ?? '',
    authorizationStatus: 'verified' as const,
    authorizedVehicleClass: driver.authorizedVehicleClass,
    verifiedAt: (driver.verifiedAt ?? new Date()).toISOString(),
    isDemoSession: false,
  };
}

export async function upsertDriverTrips(params: {
  driverId: string;
  trips: TripInput[];
}) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { driverId: params.driverId },
  });
  if (!vehicle) {
    throw new Error('Registered vehicle not found for driver.');
  }

  await prisma.trip.updateMany({
    where: {
      driverId: params.driverId,
      status: { in: ['SCHEDULED', 'ACTIVE'] },
    },
    data: { status: 'CANCELLED' },
  });

  const saved = [];
  for (let i = 0; i < params.trips.length; i++) {
    const t = params.trips[i];
    const { route, trip } = await createRouteWithStopsAndTrip({
      driverId: params.driverId,
      vehicleId: vehicle.id,
      routeCode: t.routeLabel,
      startStop: t.startStop,
      intermediateStops: t.intermediateStops,
      dropoffStop: t.dropoffStop,
      departureTime: t.departureTime,
      arrivalTime: t.arrivalTime,
      status: i === 0 ? 'ACTIVE' : 'SCHEDULED',
      catalogKey: t.catalogKey,
      existingRouteId: t.existingRouteId,
      category: t.category,
    });
    saved.push({
      id: trip.id,
      departureTime: trip.departureTime,
      arrivalTime: trip.arrivalTime,
      routeLabel: route.code,
      startStop: route.startName,
      intermediateStops: route.stops
        .filter((s) => s.isMajor)
        .slice(1, -1)
        .map((s) => s.name),
      dropoffStop: route.endName,
      catalogKey: route.catalogKey ?? undefined,
      existingRouteId: route.id,
      category: route.category ?? undefined,
    });
  }

  if (saved[0]) {
    await bindVehicleToTrip(vehicle.id, saved[0].id);
  }
  return saved;
}

export async function updateDriverVehicleDetails(params: {
  driverId: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  vehicleCategory?: 'private' | 'govt';
  passengerCapacity: number;
}) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { driverId: params.driverId },
  });
  if (!vehicle) {
    throw new Error('Vehicle not found.');
  }

  return prisma.vehicle.update({
    where: { id: vehicle.id },
    data: {
      vehicleNumber: params.vehicleNumber.trim().toUpperCase(),
      vehicleType: params.vehicleType,
      vehicleCategory: params.vehicleCategory ?? vehicle.vehicleCategory,
      passengerCapacity: params.passengerCapacity,
    },
  });
}

export async function upsertPassengerByUuid(uuid: string) {
  return prisma.passenger.upsert({
    where: { uuid },
    create: { uuid },
    update: { lastSeenAt: new Date() },
  });
}
