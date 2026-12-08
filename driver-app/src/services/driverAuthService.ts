import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { DRIVER_CONFIG, STORAGE_KEYS } from '@/constants/config';
import type {
  DriverSession,
  DriverTrip,
  VehicleType,
} from '@/types/driver';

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

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export function isValidTime24h(value?: string): value is string {
  return Boolean(value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim()));
}

export function toMinutes(time24: string): number {
  const [h, m] = time24.split(':').map(Number);
  return h * 60 + m;
}

export function formatMinutes12h(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatScheduleDuration(departure: string, arrival: string): string | null {
  if (!isValidTime24h(departure) || !isValidTime24h(arrival)) return null;
  let diff = toMinutes(arrival) - toMinutes(departure);
  if (diff <= 0) diff += 24 * 60;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatTime12h(time24: string): string {
  if (!isValidTime24h(time24)) return time24;
  const [h, m] = time24.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export interface EvaluatedTripStatus {
  mode: 'current' | 'upcoming' | 'tomorrow';
  tripNumber: number;
  trip: DriverTrip;
  statusLabel: string;
  progressPercent: number;
}

export type TimetableRowState = 'completed' | 'current' | 'upcoming';

export function evaluateTodayTrips(
  trips: DriverTrip[],
  now: Date = new Date()
): {
  featured: EvaluatedTripStatus | null;
  rows: { trip: DriverTrip; tripNumber: number; state: TimetableRowState }[];
} {
  if (!trips.length) {
    return { featured: null, rows: [] };
  }

  const nowMins = now.getHours() * 60 + now.getMinutes();

  const indexed = trips
    .map((trip) => {
      const dep = isValidTime24h(trip.departureTime)
        ? toMinutes(trip.departureTime)
        : 0;
      let arr = isValidTime24h(trip.arrivalTime)
        ? toMinutes(trip.arrivalTime)
        : dep + 60;
      if (arr <= dep) arr += 24 * 60;
      return { trip, dep, arr };
    })
    .sort((a, b) => a.dep - b.dep);

  let currentIdx = -1;
  let nextIdx = -1;

  for (let i = 0; i < indexed.length; i++) {
    const item = indexed[i];
    const effectiveNow =
      item.arr >= 24 * 60 && nowMins < item.dep ? nowMins + 24 * 60 : nowMins;

    if (effectiveNow >= item.dep && effectiveNow <= item.arr) {
      currentIdx = i;
      break;
    }
    if (nextIdx === -1 && item.dep > nowMins) {
      nextIdx = i;
    }
  }

  const rows: { trip: DriverTrip; tripNumber: number; state: TimetableRowState }[] =
    indexed.map((item, idx) => {
      let state: TimetableRowState = 'upcoming';
      if (currentIdx !== -1) {
        if (idx < currentIdx) state = 'completed';
        else if (idx === currentIdx) state = 'current';
        else state = 'upcoming';
      } else if (nextIdx !== -1) {
        state = idx < nextIdx ? 'completed' : 'upcoming';
      } else {
        state = 'completed';
      }
      return {
        trip: item.trip,
        tripNumber: idx + 1,
        state,
      };
    });

  if (currentIdx !== -1) {
    const active = indexed[currentIdx];
    const effectiveNow =
      active.arr >= 24 * 60 && nowMins < active.dep ? nowMins + 24 * 60 : nowMins;
    const total = Math.max(1, active.arr - active.dep);
    const elapsed = Math.max(0, effectiveNow - active.dep);
    const remaining = Math.max(0, active.arr - effectiveNow);
    const pct = Math.min(98, Math.max(4, Math.round((elapsed / total) * 100)));

    return {
      featured: {
        mode: 'current',
        tripNumber: currentIdx + 1,
        trip: active.trip,
        statusLabel: remaining > 0 ? `${remaining}m left` : 'Arriving',
        progressPercent: pct,
      },
      rows,
    };
  }

  if (nextIdx !== -1) {
    const next = indexed[nextIdx];
    const minsUntil = Math.max(1, next.dep - nowMins);
    const hrs = Math.floor(minsUntil / 60);
    const mins = minsUntil % 60;
    const countdown = hrs > 0 ? `In ${hrs}h ${mins}m` : `In ${mins}m`;

    return {
      featured: {
        mode: 'upcoming',
        tripNumber: nextIdx + 1,
        trip: next.trip,
        statusLabel: countdown,
        progressPercent: 0,
      },
      rows,
    };
  }

  const firstTomorrow = indexed[0];
  return {
    featured: {
      mode: 'tomorrow',
      tripNumber: 1,
      trip: firstTomorrow.trip,
      statusLabel: 'Tomorrow',
      progressPercent: 0,
    },
    rows,
  };
}

interface LegacyRouteLike {
  id: string;
  routeLabel: string;
  startStop: string;
  intermediateStops: string[];
  dropoffStop: string;
  schedules?: { id: string; departureTime: string; arrivalTime: string }[];
}

function normalizeTripsAndActive(
  session: Partial<DriverSession> & {
    departureTime?: string;
    arrivalTime?: string;
    schedules?: { id: string; departureTime: string; arrivalTime: string }[];
    routes?: LegacyRouteLike[];
    activeRouteId?: string;
  }
): {
  trips: DriverTrip[];
  activeTripId: string;
  activeTrip: DriverTrip;
} {
  if (Array.isArray(session.trips) && session.trips.length > 0) {
    const active =
      session.trips.find((t) => t.id === session.activeTripId) ?? session.trips[0];
    return {
      trips: session.trips,
      activeTripId: active.id,
      activeTrip: active,
    };
  }

  // Migrate from previous routes/schedules storage seamlessly
  if (Array.isArray(session.routes) && session.routes.length > 0) {
    const migrated: DriverTrip[] = [];
    for (const r of session.routes) {
      const scheds = r.schedules?.length
        ? r.schedules
        : [{ id: 's1', departureTime: '07:30', arrivalTime: '08:45' }];
      scheds.forEach((s, idx) => {
        migrated.push({
          id: `${r.id}-${s.id || idx + 1}`,
          departureTime: s.departureTime,
          arrivalTime: s.arrivalTime,
          routeLabel: r.routeLabel,
          startStop: r.startStop,
          intermediateStops: Array.isArray(r.intermediateStops)
            ? r.intermediateStops
            : [],
          dropoffStop: r.dropoffStop,
        });
      });
    }
    const active = migrated[0];
    return {
      trips: migrated,
      activeTripId: active.id,
      activeTrip: active,
    };
  }

  const legacyScheds = session.schedules?.length
    ? session.schedules
    : [
        {
          id: 'trip-1',
          departureTime: session.departureTime ?? '07:30',
          arrivalTime: session.arrivalTime ?? '08:45',
        },
      ];

  const trips: DriverTrip[] = legacyScheds.map((s, idx) => ({
    id: s.id || `trip-${idx + 1}`,
    departureTime: s.departureTime,
    arrivalTime: s.arrivalTime,
    routeLabel: session.routeLabel ?? 'Route 78',
    startStop: session.startStop ?? 'Howrah Station',
    intermediateStops: Array.isArray(session.intermediateStops)
      ? session.intermediateStops
      : [],
    dropoffStop: session.dropoffStop ?? 'Salt Lake Sec V',
  }));

  return {
    trips,
    activeTripId: trips[0].id,
    activeTrip: trips[0],
  };
}

export interface DriverLoginInput {
  phoneNumber: string;
  password: string;
}

export interface TripFormInput {
  departureTime: string;
  arrivalTime: string;
  routeLabel: string;
  startStop: string;
  intermediateStops: string[];
  dropoffStop: string;
}

export interface VehicleSettingsInput {
  vehicleNumber: string;
  vehicleType: VehicleType;
  passengerCapacity: number;
}

export interface DriverRegistrationInput {
  phoneNumber: string;
  password: string;
  dlNumber: string;
  dob: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  passengerCapacity: number;
  trips: TripFormInput[];
}

export interface ValidationResult<T> {
  valid: boolean;
  errors: Partial<Record<keyof T, string>>;
}

export function validateDriverLoginInput(
  input: DriverLoginInput
): ValidationResult<DriverLoginInput> {
  const errors: Partial<Record<keyof DriverLoginInput, string>> = {};
  const digits = normalizePhoneNumber(input.phoneNumber);

  if (digits.length !== 10) {
    errors.phoneNumber = 'Enter a valid 10-digit mobile phone number.';
  }
  if (input.password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateVehicleSettings(
  input: VehicleSettingsInput
): ValidationResult<VehicleSettingsInput> {
  const errors: Partial<Record<keyof VehicleSettingsInput, string>> = {};
  const cleanedVehicle = input.vehicleNumber.trim().toUpperCase().replace(/[\s-]/g, '');

  if (cleanedVehicle.length < 6 || !/^[A-Z0-9]+$/.test(cleanedVehicle)) {
    errors.vehicleNumber = 'Enter valid vehicle number plate (e.g. WB-04-J-4421).';
  }
  if (
    !Number.isFinite(input.passengerCapacity) ||
    input.passengerCapacity < 1 ||
    input.passengerCapacity > 200
  ) {
    errors.passengerCapacity = 'Enter valid passenger seat capacity (1–200).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateTripInput(
  input: TripFormInput
): ValidationResult<TripFormInput> {
  const errors: Partial<Record<keyof TripFormInput, string>> = {};
  const cleanedIntermediate = input.intermediateStops
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  if (!isValidTime24h(input.departureTime)) {
    errors.departureTime = 'Enter departure time in 24h HH:MM format (e.g. 07:30).';
  }
  if (!isValidTime24h(input.arrivalTime)) {
    errors.arrivalTime = 'Enter arrival time in 24h HH:MM format (e.g. 08:45).';
  }
  if (input.startStop.trim().length < 2) {
    errors.startStop = 'Enter starting stand name.';
  }
  if (cleanedIntermediate.length < 1) {
    errors.intermediateStops =
      'Add at least 1 intermediate stop between start and destination.';
  }
  if (input.dropoffStop.trim().length < 2) {
    errors.dropoffStop = 'Enter final destination stand name.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateDriverRegistrationInput(
  input: DriverRegistrationInput
): ValidationResult<DriverRegistrationInput> {
  const errors: Partial<Record<keyof DriverRegistrationInput, string>> = {};
  const phoneDigits = normalizePhoneNumber(input.phoneNumber);
  const cleanedDl = input.dlNumber.trim().toUpperCase().replace(/[\s-]/g, '');

  if (phoneDigits.length !== 10) {
    errors.phoneNumber = 'Enter a valid 10-digit mobile phone number.';
  }
  if (input.password.length < 6) {
    errors.password = 'Create a password with at least 6 characters.';
  }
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

  const vehicleValidation = validateVehicleSettings(input);
  Object.assign(errors, vehicleValidation.errors);

  if (!input.trips.length) {
    errors.trips = 'Add at least 1 scheduled trip.';
  } else {
    for (const t of input.trips) {
      const tv = validateTripInput(t);
      if (!tv.valid) {
        errors.trips = Object.values(tv.errors)[0] ?? 'Check your trip details.';
        break;
      }
    }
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
    const { trips, activeTripId, activeTrip } = normalizeTripsAndActive(parsed);
    return {
      ...parsed,
      routeLabel: activeTrip.routeLabel,
      startStop: activeTrip.startStop,
      intermediateStops: activeTrip.intermediateStops,
      dropoffStop: activeTrip.dropoffStop,
      trips,
      activeTripId,
      passengerCapacity: parsed.passengerCapacity ?? 45,
    };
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
      return 'TRANSIT-LIGHT (LMV-TR)';
    case 'ferry':
      return 'INLAND-VESSEL';
  }
}

interface StoredLocalAccount {
  phoneNumber: string;
  passwordHash: string;
  profile: Omit<DriverSession, 'authToken' | 'verifiedAt' | 'isDemoSession'>;
}

async function hashPassword(password: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, password);
}

async function syncSessionPatchToServer<T = Record<string, unknown>>(
  session: DriverSession,
  endpoint: '/api/driver/trips' | '/api/driver/vehicle',
  body: Record<string, unknown>
): Promise<T | null> {
  if (session.isDemoSession) return null;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(`${DRIVER_CONFIG.API_BASE_URL}${endpoint}`, {
      method: 'PUT',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.authToken}`,
        'X-Device-UUID': session.deviceUuid,
      },
      body: JSON.stringify(body),
    });
    clearTimeout(timeoutId);
    if (response.ok) {
      return (await response.json()) as T;
    }
  } catch {
    // Offline or preview environments keep local updates queued safely
  }
  return null;
}

async function persistSessionAndLocalAccount(session: DriverSession): Promise<void> {
  await writeSecureItem(STORAGE_KEYS.DRIVER_SESSION, JSON.stringify(session));

  const rawAccount = await readSecureItem(STORAGE_KEYS.LOCAL_ACCOUNT);
  if (!rawAccount) return;

  try {
    const localAccount = JSON.parse(rawAccount) as StoredLocalAccount;
    const { authToken: _t, verifiedAt: _v, isDemoSession: _d, ...profile } = session;
    localAccount.profile = profile;
    await writeSecureItem(STORAGE_KEYS.LOCAL_ACCOUNT, JSON.stringify(localAccount));
  } catch {
    // Ignore malformed cache
  }
}

export async function loginDriverWithPhone(
  input: DriverLoginInput
): Promise<DriverSession> {
  const validation = validateDriverLoginInput(input);
  if (!validation.valid) {
    const firstErr = Object.values(validation.errors)[0] ?? 'Invalid login credentials.';
    throw new Error(firstErr);
  }

  const deviceUuid = await getOrCreateDriverDeviceUuid();
  const normalizedPhone = normalizePhoneNumber(input.phoneNumber);

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(`${DRIVER_CONFIG.API_BASE_URL}/api/driver/login`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Device-UUID': deviceUuid,
      },
      body: JSON.stringify({
        phoneNumber: normalizedPhone,
        password: input.password,
      }),
    });
    clearTimeout(timeoutId);

    if (response.status === 401 || response.status === 403 || response.status === 404) {
      const errBody = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(
        errBody.message ??
          'Authorization denied: Incorrect phone number/password or unverified driver account.'
      );
    }

    if (response.ok) {
      const data = (await response.json()) as DriverSession;
      const { trips, activeTripId, activeTrip } = normalizeTripsAndActive(data);
      const session: DriverSession = {
        ...data,
        deviceUuid,
        phoneNumber: data.phoneNumber ?? normalizedPhone,
        routeLabel: activeTrip.routeLabel,
        startStop: activeTrip.startStop,
        intermediateStops: activeTrip.intermediateStops,
        dropoffStop: activeTrip.dropoffStop,
        trips,
        activeTripId,
        authorizationStatus: 'verified',
        isDemoSession: false,
      };
      await writeSecureItem(STORAGE_KEYS.DRIVER_SESSION, JSON.stringify(session));
      return session;
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Authorization denied')) {
      throw err;
    }
  }

  const rawAccount = await readSecureItem(STORAGE_KEYS.LOCAL_ACCOUNT);
  if (!rawAccount) {
    throw new Error(
      'Account not found on this device. Tap "New Driver? Register Now" below to verify your license.'
    );
  }

  const localAccount = JSON.parse(rawAccount) as StoredLocalAccount;
  const enteredHash = await hashPassword(input.password);

  if (
    localAccount.phoneNumber !== normalizedPhone ||
    localAccount.passwordHash !== enteredHash
  ) {
    throw new Error('Authorization denied: Phone number or password does not match.');
  }

  const { trips, activeTripId, activeTrip } = normalizeTripsAndActive(
    localAccount.profile
  );

  const restoredSession: DriverSession = {
    ...localAccount.profile,
    routeLabel: activeTrip.routeLabel,
    startStop: activeTrip.startStop,
    intermediateStops: activeTrip.intermediateStops,
    dropoffStop: activeTrip.dropoffStop,
    trips,
    activeTripId,
    authToken: `demo-drv-${Crypto.randomUUID()}`,
    verifiedAt: new Date().toISOString(),
    isDemoSession: true,
  };

  await writeSecureItem(STORAGE_KEYS.DRIVER_SESSION, JSON.stringify(restoredSession));
  return restoredSession;
}

export async function registerDriver(
  input: DriverRegistrationInput
): Promise<DriverSession> {
  const validation = validateDriverRegistrationInput(input);
  if (!validation.valid) {
    const firstError =
      Object.values(validation.errors)[0] ?? 'Invalid registration details.';
    throw new Error(firstError);
  }

  const deviceUuid = await getOrCreateDriverDeviceUuid();
  const normalizedPhone = normalizePhoneNumber(input.phoneNumber);
  const normalizedDl = input.dlNumber.trim().toUpperCase();
  const normalizedVehicle = input.vehicleNumber.trim().toUpperCase();

  const trips: DriverTrip[] = input.trips.map((t, idx) => ({
    id: `trip-${Crypto.randomUUID().slice(0, 8)}-${idx + 1}`,
    departureTime: t.departureTime.trim(),
    arrivalTime: t.arrivalTime.trim(),
    routeLabel: t.routeLabel.trim() || normalizedVehicle,
    startStop: t.startStop.trim(),
    intermediateStops: t.intermediateStops.map((s) => s.trim()).filter((s) => s.length >= 2),
    dropoffStop: t.dropoffStop.trim(),
  }));

  const primaryTrip = trips[0];

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(`${DRIVER_CONFIG.API_BASE_URL}/api/driver/register`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Device-UUID': deviceUuid,
      },
      body: JSON.stringify({
        phoneNumber: normalizedPhone,
        password: input.password,
        dlNumber: normalizedDl,
        dob: input.dob.trim(),
        vehicleNumber: normalizedVehicle,
        vehicleType: input.vehicleType,
        passengerCapacity: input.passengerCapacity,
        trips,
        activeTripId: primaryTrip.id,
      }),
    });
    clearTimeout(timeoutId);

    if (
      response.status === 401 ||
      response.status === 403 ||
      response.status === 422 ||
      response.status === 409
    ) {
      const errBody = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(
        errBody.message ??
          'Authorization denied: Driving License or phone number could not be registered.'
      );
    }

    if (response.ok) {
      const data = (await response.json()) as {
        authToken: string;
        driverId: string;
        authorizedVehicleClass?: string;
        trips?: DriverTrip[];
        activeTripId?: string;
      };
      const serverTrips =
        Array.isArray(data.trips) && data.trips.length > 0 ? data.trips : trips;
      const serverPrimary = serverTrips[0] ?? primaryTrip;
      const session: DriverSession = {
        authToken: data.authToken,
        driverId: data.driverId,
        deviceUuid,
        phoneNumber: normalizedPhone,
        dlNumber: normalizedDl,
        dob: input.dob.trim(),
        vehicleNumber: normalizedVehicle,
        vehicleType: input.vehicleType,
        passengerCapacity: input.passengerCapacity,
        routeLabel: serverPrimary.routeLabel,
        startStop: serverPrimary.startStop,
        intermediateStops: serverPrimary.intermediateStops,
        dropoffStop: serverPrimary.dropoffStop,
        trips: serverTrips,
        activeTripId: data.activeTripId ?? serverPrimary.id,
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
    if (err instanceof Error && err.message.startsWith('Authorization denied')) {
      throw err;
    }
  }

  const passwordHash = await hashPassword(input.password);
  const profile: Omit<DriverSession, 'authToken' | 'verifiedAt' | 'isDemoSession'> = {
    driverId: `drv-${normalizedDl.slice(-6)}`,
    deviceUuid,
    phoneNumber: normalizedPhone,
    dlNumber: normalizedDl,
    dob: input.dob.trim(),
    vehicleNumber: normalizedVehicle,
    vehicleType: input.vehicleType,
    passengerCapacity: input.passengerCapacity,
    routeLabel: primaryTrip.routeLabel,
    startStop: primaryTrip.startStop,
    intermediateStops: primaryTrip.intermediateStops,
    dropoffStop: primaryTrip.dropoffStop,
    trips,
    activeTripId: primaryTrip.id,
    authorizationStatus: 'verified',
    authorizedVehicleClass: getExpectedVehicleClass(input.vehicleType),
  };

  const localAccount: StoredLocalAccount = {
    phoneNumber: normalizedPhone,
    passwordHash,
    profile,
  };
  await writeSecureItem(STORAGE_KEYS.LOCAL_ACCOUNT, JSON.stringify(localAccount));

  const localSession: DriverSession = {
    ...profile,
    authToken: `demo-drv-${Crypto.randomUUID()}`,
    verifiedAt: new Date().toISOString(),
    isDemoSession: true,
  };
  await writeSecureItem(STORAGE_KEYS.DRIVER_SESSION, JSON.stringify(localSession));
  return localSession;
}

export async function saveDriverTrip(
  current: DriverSession,
  input: TripFormInput,
  tripId?: string
): Promise<DriverSession> {
  const validation = validateTripInput(input);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] ?? 'Invalid trip details.';
    throw new Error(firstError);
  }

  const targetId = tripId ?? `trip-${Crypto.randomUUID().slice(0, 8)}`;
  const savedTrip: DriverTrip = {
    id: targetId,
    departureTime: input.departureTime.trim(),
    arrivalTime: input.arrivalTime.trim(),
    routeLabel: input.routeLabel.trim() || current.routeLabel,
    startStop: input.startStop.trim(),
    intermediateStops: input.intermediateStops
      .map((s) => s.trim())
      .filter((s) => s.length >= 2),
    dropoffStop: input.dropoffStop.trim(),
  };

  const exists = current.trips.some((t) => t.id === targetId);
  const nextTrips = exists
    ? current.trips.map((t) => (t.id === targetId ? savedTrip : t))
    : [...current.trips, savedTrip];

  const updated: DriverSession = {
    ...current,
    routeLabel: savedTrip.routeLabel,
    startStop: savedTrip.startStop,
    intermediateStops: savedTrip.intermediateStops,
    dropoffStop: savedTrip.dropoffStop,
    trips: nextTrips,
    activeTripId: savedTrip.id,
  };

  const synced = await syncSessionPatchToServer<{ trips?: DriverTrip[] }>(
    updated,
    '/api/driver/trips',
    {
      trips: updated.trips,
      activeTripId: updated.activeTripId,
    }
  );

  const finalSession: DriverSession =
    synced?.trips && synced.trips.length > 0
      ? {
          ...updated,
          trips: synced.trips,
          activeTripId: synced.trips[0].id,
        }
      : updated;

  await persistSessionAndLocalAccount(finalSession);
  return finalSession;
}

export async function deleteDriverTrip(
  current: DriverSession,
  tripId: string
): Promise<DriverSession> {
  if (current.trips.length <= 1) {
    throw new Error('At least one scheduled trip must remain.');
  }

  const nextTrips = current.trips.filter((t) => t.id !== tripId);
  const nextActive =
    nextTrips.find((t) => t.id === current.activeTripId) ?? nextTrips[0];

  const updated: DriverSession = {
    ...current,
    routeLabel: nextActive.routeLabel,
    startStop: nextActive.startStop,
    intermediateStops: nextActive.intermediateStops,
    dropoffStop: nextActive.dropoffStop,
    trips: nextTrips,
    activeTripId: nextActive.id,
  };

  const synced = await syncSessionPatchToServer<{ trips?: DriverTrip[] }>(
    updated,
    '/api/driver/trips',
    {
      trips: updated.trips,
      activeTripId: updated.activeTripId,
    }
  );

  const finalSession: DriverSession =
    synced?.trips && synced.trips.length > 0
      ? {
          ...updated,
          trips: synced.trips,
          activeTripId: synced.trips[0].id,
        }
      : updated;

  await persistSessionAndLocalAccount(finalSession);
  return finalSession;
}

export async function updateVehicleSettings(
  current: DriverSession,
  input: VehicleSettingsInput
): Promise<DriverSession> {
  const validation = validateVehicleSettings(input);
  if (!validation.valid) {
    const firstError =
      Object.values(validation.errors)[0] ?? 'Invalid vehicle details.';
    throw new Error(firstError);
  }

  const updated: DriverSession = {
    ...current,
    vehicleNumber: input.vehicleNumber.trim().toUpperCase(),
    vehicleType: input.vehicleType,
    passengerCapacity: input.passengerCapacity,
    authorizedVehicleClass: getExpectedVehicleClass(input.vehicleType),
  };

  await persistSessionAndLocalAccount(updated);
  void syncSessionPatchToServer(updated, '/api/driver/vehicle', {
    vehicleNumber: updated.vehicleNumber,
    vehicleType: updated.vehicleType,
    passengerCapacity: updated.passengerCapacity,
  });
  return updated;
}

export async function clearDriverSession(): Promise<void> {
  await deleteSecureItem(STORAGE_KEYS.DRIVER_SESSION);
}
