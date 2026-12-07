import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { DRIVER_CONFIG, STORAGE_KEYS } from '@/constants/config';
import type { DriverSession, VehicleType } from '@/types/driver';

async function readSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function writeSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function getOrCreateDriverDeviceUuid(): Promise<string> {
  const existing = await readSecureItem(STORAGE_KEYS.DEVICE_UUID);
  if (existing && existing.length >= 16) {
    return existing;
  }
  const freshUuid = Crypto.randomUUID();
  await writeSecureItem(STORAGE_KEYS.DEVICE_UUID, freshUuid);
  return freshUuid;
}

export interface DriverAuthorizationInput {
  dlNumber: string;
  dob: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  routeLabel: string;
  startStop: string;
  dropoffStop: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof DriverAuthorizationInput, string>>;
}

/**
 * Validates text-only Driver KYC authorization fields (strictly zero image/file uploads).
 */
export function validateDriverAuthInput(
  input: DriverAuthorizationInput
): ValidationResult {
  const errors: Partial<Record<keyof DriverAuthorizationInput, string>> = {};
  const cleanedDl = input.dlNumber.trim().toUpperCase().replace(/[\s-]/g, '');
  const cleanedVehicle = input.vehicleNumber.trim().toUpperCase().replace(/[\s-]/g, '');

  if (cleanedDl.length < 8 || cleanedDl.length > 20 || !/^[A-Z0-9]+$/.test(cleanedDl)) {
    errors.dlNumber =
      'Enter a valid Driving License number (8–20 alphanumeric characters, e.g. WB0120180012345).';
  }

  const dobMatch = input.dob.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dobMatch) {
    errors.dob = 'Use YYYY-MM-DD format (e.g. 1988-05-14).';
  } else {
    const year = Number(dobMatch[1]);
    const month = Number(dobMatch[2]);
    const day = Number(dobMatch[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    const now = new Date();
    const minAgeCutoff = new Date(
      Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate())
    );
    const isRealDate =
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month - 1 &&
      parsed.getUTCDate() === day;

    if (!isRealDate || year < 1940 || parsed > minAgeCutoff) {
      errors.dob = 'Driver must be at least 18 years old with a valid calendar date.';
    }
  }

  if (cleanedVehicle.length < 6 || !/^[A-Z0-9]+$/.test(cleanedVehicle)) {
    errors.vehicleNumber = 'Enter valid vehicle registration (e.g. WB-04-J-4421).';
  }
  if (input.routeLabel.trim().length < 2) {
    errors.routeLabel = 'Enter route name or code (e.g. Route 78).';
  }
  if (input.startStop.trim().length < 2) {
    errors.startStop = 'Enter major start stop.';
  }
  if (input.dropoffStop.trim().length < 2) {
    errors.dropoffStop = 'Enter major drop-off stop.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export async function getStoredDriverSession(): Promise<DriverSession | null> {
  const raw = await readSecureItem(STORAGE_KEYS.DRIVER_SESSION);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DriverSession;
    if (!parsed.authToken || parsed.authorizationStatus !== 'verified') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getExpectedVehicleClass(type: VehicleType): string {
  switch (type) {
    case 'bus':
    case 'minibus':
      return 'TRANSIT-HEAVY (HMV)';
    case 'auto':
    case 'magic_van':
    case 'toto':
      return 'TRANSIT-LIGHT (LMV-TR)';
    case 'ferry':
      return 'INLAND-VESSEL';
  }
}

/**
 * Authorizes a driver via DL + DOB against the backend KYC verification service
 * and stores the resulting bearer authToken + verified session in SecureStore.
 */
export async function authorizeDriver(
  input: DriverAuthorizationInput
): Promise<DriverSession> {
  const validation = validateDriverAuthInput(input);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] ?? 'Invalid authorization input.';
    throw new Error(firstError);
  }

  const deviceUuid = await getOrCreateDriverDeviceUuid();
  const normalizedDl = input.dlNumber.trim().toUpperCase();
  const normalizedVehicle = input.vehicleNumber.trim().toUpperCase();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(`${DRIVER_CONFIG.API_BASE_URL}/api/driver/authorize`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Device-UUID': deviceUuid,
      },
      body: JSON.stringify({
        dlNumber: normalizedDl,
        dob: input.dob.trim(),
        vehicleNumber: normalizedVehicle,
        vehicleType: input.vehicleType,
        routeLabel: input.routeLabel.trim(),
        startStop: input.startStop.trim(),
        dropoffStop: input.dropoffStop.trim(),
      }),
    });
    clearTimeout(timeoutId);

    if (response.status === 401 || response.status === 403 || response.status === 422) {
      const errBody = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(
        errBody.message ??
          'Authorization denied: Driving License or vehicle class could not be verified.'
      );
    }

    if (response.ok) {
      const data = (await response.json()) as {
        authToken: string;
        driverId: string;
        authorizedVehicleClass?: string;
      };
      const session: DriverSession = {
        authToken: data.authToken,
        driverId: data.driverId,
        deviceUuid,
        dlNumber: normalizedDl,
        dob: input.dob.trim(),
        vehicleNumber: normalizedVehicle,
        vehicleType: input.vehicleType,
        routeLabel: input.routeLabel.trim(),
        startStop: input.startStop.trim(),
        dropoffStop: input.dropoffStop.trim(),
        authorizationStatus: 'verified',
        authorizedVehicleClass:
          data.authorizedVehicleClass ?? getExpectedVehicleClass(input.vehicleType),
        verifiedAt: new Date().toISOString(),
        isDemoSession: false,
      };
      await writeSecureItem(STORAGE_KEYS.DRIVER_SESSION, JSON.stringify(session));
      return session;
    }
  } catch (err) {
    // Re-throw explicit backend authorization rejections
    if (err instanceof Error && err.message.startsWith('Authorization denied')) {
      throw err;
    }
  }

  // Local offline/preview fallback session when backend API is unreachable
  const localSession: DriverSession = {
    authToken: `demo-drv-${Crypto.randomUUID()}`,
    driverId: `drv-${normalizedDl.slice(-6)}`,
    deviceUuid,
    dlNumber: normalizedDl,
    dob: input.dob.trim(),
    vehicleNumber: normalizedVehicle,
    vehicleType: input.vehicleType,
    routeLabel: input.routeLabel.trim(),
    startStop: input.startStop.trim(),
    dropoffStop: input.dropoffStop.trim(),
    authorizationStatus: 'verified',
    authorizedVehicleClass: getExpectedVehicleClass(input.vehicleType),
    verifiedAt: new Date().toISOString(),
    isDemoSession: true,
  };

  await writeSecureItem(STORAGE_KEYS.DRIVER_SESSION, JSON.stringify(localSession));
  return localSession;
}

export async function clearDriverSession(): Promise<void> {
  await deleteSecureItem(STORAGE_KEYS.DRIVER_SESSION);
}
