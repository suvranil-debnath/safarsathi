import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { PASSENGER_CONFIG, STORAGE_KEYS } from '@/constants/config';
import { getOrCreatePassengerUuid } from '@/services/passengerAuthService';
import { emitPassengerFallbackPing } from '@/services/socketClient';
import type { PassengerFallbackPayload } from '@/types/transit';

export const PASSENGER_FALLBACK_EMITTER_TASK = 'SAFARSATHI_PASSENGER_FALLBACK';

interface LocationTaskData {
  locations: Location.LocationObject[];
}

if (!TaskManager.isTaskDefined(PASSENGER_FALLBACK_EMITTER_TASK)) {
  TaskManager.defineTask<LocationTaskData>(
    PASSENGER_FALLBACK_EMITTER_TASK,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) return;

      const vehicleId = await AsyncStorage.getItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID);
      if (!vehicleId) return;

      const deviceUuid = await getOrCreatePassengerUuid();

      for (const loc of data.locations) {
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
  );
}

export async function startPassengerFallbackEmitter(vehicleId: string): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== Location.PermissionStatus.GRANTED) {
    return false;
  }

  await Location.requestBackgroundPermissionsAsync();
  await AsyncStorage.setItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID, vehicleId);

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
}

export async function stopPassengerFallbackEmitter(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID);
  const started = await Location.hasStartedLocationUpdatesAsync(
    PASSENGER_FALLBACK_EMITTER_TASK
  );
  if (started) {
    await Location.stopLocationUpdatesAsync(PASSENGER_FALLBACK_EMITTER_TASK);
  }
}

export async function getActiveFallbackVehicleId(): Promise<string | null> {
  const started = await Location.hasStartedLocationUpdatesAsync(
    PASSENGER_FALLBACK_EMITTER_TASK
  );
  if (!started) return null;
  return AsyncStorage.getItem(STORAGE_KEYS.FALLBACK_VEHICLE_ID);
}
