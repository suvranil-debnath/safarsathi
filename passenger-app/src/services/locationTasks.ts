import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { PASSENGER_CONFIG, STORAGE_KEYS } from '@/constants/config';
import { getOrCreatePassengerUuid } from '@/services/passengerAuthService';
import { emitPassengerFallbackPing } from '@/services/socketClient';
import type { PassengerFallbackPayload } from '@/types/transit';

export const PASSENGER_FALLBACK_EMITTER_TASK = 'SAFARSATHI_PASSENGER_FALLBACK';

interface LocationTaskData {
  locations: Location.LocationObject[];
}

let foregroundFallbackSub: Location.LocationSubscription | null = null;

async function canUseBackgroundLocationTasks(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  if (typeof Location.hasStartedLocationUpdatesAsync !== 'function') {
    return false;
  }
  try {
    return await TaskManager.isAvailableAsync();
  } catch {
    return false;
  }
}

async function emitPassengerFallbackLocations(
  locations: Location.LocationObject[]
): Promise<void> {
  if (!locations.length) return;

  const vehicleId = await AsyncStorage.getItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID);
  if (!vehicleId) return;

  const deviceUuid = await getOrCreatePassengerUuid();

  for (const loc of locations) {
    const rawSpeedMs =
      typeof loc.coords.speed === 'number' && loc.coords.speed >= 0
        ? loc.coords.speed
        : 0;
    const payload: PassengerFallbackPayload = {
      id: Crypto.randomUUID(),
      deviceUuid,
      role: 'passenger_fallback',
      vehicleId,
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      speedKmh: Math.round(rawSpeedMs * 3.6),
      heading:
        typeof loc.coords.heading === 'number' && loc.coords.heading >= 0
          ? Math.round(loc.coords.heading)
          : 0,
      timestamp: loc.timestamp || Date.now(),
    };

    emitPassengerFallbackPing(payload);
  }
}

if (!TaskManager.isTaskDefined(PASSENGER_FALLBACK_EMITTER_TASK)) {
  TaskManager.defineTask<LocationTaskData>(
    PASSENGER_FALLBACK_EMITTER_TASK,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) return;
      await emitPassengerFallbackLocations(data.locations);
    }
  );
}

async function startForegroundFallbackWatch(): Promise<boolean> {
  if (foregroundFallbackSub) {
    return true;
  }

  try {
    foregroundFallbackSub = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: PASSENGER_CONFIG.TELEMETRY_INTERVAL_MS,
        distanceInterval: 0,
      },
      (location) => {
        void emitPassengerFallbackLocations([location]);
      }
    );
    return true;
  } catch {
    return false;
  }
}

export async function startPassengerFallbackEmitter(vehicleId: string): Promise<boolean> {
  let fgGranted = false;
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    fgGranted = fg.status === Location.PermissionStatus.GRANTED;
  } catch {
    fgGranted = false;
  }

  if (!fgGranted) {
    return false;
  }

  await AsyncStorage.setItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID, vehicleId);

  if (await canUseBackgroundLocationTasks()) {
    try {
      await Location.requestBackgroundPermissionsAsync();

      const started = await Location.hasStartedLocationUpdatesAsync(
        PASSENGER_FALLBACK_EMITTER_TASK
      );

      if (!started) {
        await Location.startLocationUpdatesAsync(PASSENGER_FALLBACK_EMITTER_TASK, {
          accuracy: Location.Accuracy.High,
          timeInterval: PASSENGER_CONFIG.TELEMETRY_INTERVAL_MS,
          distanceInterval: 0,
          activityType: Location.ActivityType.AutomotiveNavigation,
          showsBackgroundLocationIndicator: true,
          pausesUpdatesAutomatically: false,
          foregroundService: {
            notificationTitle: 'SafarSathi Live Relay Active',
            notificationBody: 'Sharing anonymous fallback GPS while onboard this vehicle.',
            notificationColor: '#2563EB',
          },
        });
      }
      return true;
    } catch {
      return startForegroundFallbackWatch();
    }
  }

  return startForegroundFallbackWatch();
}

export async function stopPassengerFallbackEmitter(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID);

  if (foregroundFallbackSub) {
    foregroundFallbackSub.remove();
    foregroundFallbackSub = null;
  }

  if (await canUseBackgroundLocationTasks()) {
    try {
      const started = await Location.hasStartedLocationUpdatesAsync(
        PASSENGER_FALLBACK_EMITTER_TASK
      );
      if (started) {
        await Location.stopLocationUpdatesAsync(PASSENGER_FALLBACK_EMITTER_TASK);
      }
    } catch {
      // Ignore unavailability during teardown
    }
  }
}

export async function getActiveFallbackVehicleId(): Promise<string | null> {
  if (foregroundFallbackSub) {
    return AsyncStorage.getItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID);
  }

  if (await canUseBackgroundLocationTasks()) {
    try {
      const started = await Location.hasStartedLocationUpdatesAsync(
        PASSENGER_FALLBACK_EMITTER_TASK
      );
      if (!started) return null;
      return AsyncStorage.getItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID);
    } catch {
      return null;
    }
  }

  return null;
}
