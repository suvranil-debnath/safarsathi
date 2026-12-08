import type { AuthorizationStatus, VehicleType } from '@prisma/client';

import { prisma } from '../../lib/prisma.ts';

export interface VerifyKycInput {
  driverId: string;
  dlNumber: string;
  dob: string;
  vehicleType: VehicleType;
}

export function getAuthorizedVehicleClass(type: VehicleType): string {
  switch (type) {
    case 'bus':
    case 'minibus':
      return 'TRANSIT-HEAVY (HMV)';
    case 'auto':
    case 'magic_van':
      return 'TRANSIT-LIGHT (LMV-TR)';
    case 'ferry':
      return 'INLAND-VESSEL';
  }
}

export function isValidDriverAdultDob(dob: string): boolean {
  const match = dob.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  const now = new Date();
  const minCutoff = new Date(
    Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate())
  );
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day &&
    year >= 1940 &&
    parsed <= minCutoff
  );
}

/**
 * Text-only Driving License verification (zero image uploads).
 * Builds an auditable JSONB verification payload simulating Parivahan/Sarathi RTO check.
 */
export async function verifyAndStoreDriverKyc(input: VerifyKycInput): Promise<{
  status: AuthorizationStatus;
  authorizedVehicleClass: string;
  govtVerificationJson: Record<string, unknown>;
}> {
  const cleanDl = input.dlNumber.trim().toUpperCase().replace(/[\s-]/g, '');
  if (cleanDl.length < 8 || cleanDl.length > 20 || !/^[A-Z0-9]+$/.test(cleanDl)) {
    throw new Error('Invalid Driving License number format.');
  }
  if (!isValidDriverAdultDob(input.dob)) {
    throw new Error('Driver must be at least 18 years old with a valid YYYY-MM-DD DOB.');
  }

  const authorizedVehicleClass = getAuthorizedVehicleClass(input.vehicleType);
  const nowIso = new Date().toISOString();

  const govtVerificationJson = {
    provider: 'SARATHI_TEXT_REGISTRY_SIM',
    dlNumber: cleanDl,
    dob: input.dob.trim(),
    covClass: authorizedVehicleClass,
    licenseStatus: 'ACTIVE',
    validTill: '2035-12-31',
    photoRequired: false,
    verifiedAt: nowIso,
  };

  await prisma.driverKyc.upsert({
    where: { driverId: input.driverId },
    create: {
      driverId: input.driverId,
      dlNumber: cleanDl,
      dob: input.dob.trim(),
      verificationStatus: 'VERIFIED',
      authorizedVehicleClass,
      govtVerificationJson,
      verifiedAt: new Date(nowIso),
    },
    update: {
      dlNumber: cleanDl,
      dob: input.dob.trim(),
      verificationStatus: 'VERIFIED',
      authorizedVehicleClass,
      govtVerificationJson,
      verifiedAt: new Date(nowIso),
    },
  });

  await prisma.driver.update({
    where: { id: input.driverId },
    data: {
      authorizationStatus: 'VERIFIED',
      authorizedVehicleClass,
      verifiedAt: new Date(nowIso),
    },
  });

  return {
    status: 'VERIFIED',
    authorizedVehicleClass,
    govtVerificationJson,
  };
}

export async function getDriverKycByDriverId(driverId: string) {
  return prisma.driverKyc.findUnique({
    where: { driverId },
  });
}
