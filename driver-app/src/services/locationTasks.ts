import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { DRIVER_CONFIG } from '@/constants/config';
import { getStoredDriverSession } from '@/services/driverAuthService';
import { emitOrQueueDriverTelemetry } from '@/services/socketClient';
import type { DriverTelemetrySnapshot, TelemetryPayload } from '@/types/driver';

export const DRIVER_PASSIVE_TELEMETRY_TASK = 'SAFARSATHI_DRIVER_TELEMETRY';

interface LocationTaskData {
  locations: Location.LocationObject[];
}

type TelemetryListener = (patch: Partial<DriverTelemetrySnapshot>) => void;
const telemetryListeners = new Set<TelemetryListener>();
let foregroundWatchSub: Location.LocationSubscription | null = null;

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

export function subscribeDriverTelemetry(listener: TelemetryListener): () => void {
  telemetryListeners.add(listener);
  return () => {
    telemetryListeners.delete(listener);
  };
}

function notifyTelemetryListeners(patch: Partial<DriverTelemetrySnapshot>): void {
  telemetryListeners.forEach((listener) => {
    try {
      listener(patch);
    } catch {
      // Ignore individual subscriber failures
    }
  });
}

async function processDriverLocations(locations: Location.LocationObject[]): Promise<void> {
  if (!locations || locations.length === 0) return;

  const session = await getStoredDriverSession();
  if (!session || session.authorizationStatus !== 'verified') {
    await stopPassiveDriverTracking();
    return;
  }

  for (const loc of locations) {
    const rawSpeedMs =
      typeof loc.coords.speed === 'number' && loc.coords.speed >= 0
        ? loc.coords.speed
        : 0;
    const speedKmh = Math.round(rawSpeedMs * 3.6);
    const heading =
      typeof loc.coords.heading === 'number' && loc.coords.heading >= 0
        ? Math.round(loc.coords.heading)
        : 0;

    const payload: TelemetryPayload = {
      id: Crypto.randomUUID(),
      driverId: session.driverId,
      deviceUuid: session.deviceUuid,
      authToken: session.authToken,
      vehicleNumber: session.vehicleNumber,
      vehicleType: session.vehicleType,
      tripId: session.activeTripId,
      routeLabel: session.routeLabel,
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      speedKmh,
      heading,
      timestamp: loc.timestamp || Date.now(),
    };

    await emitOrQueueDriverTelemetry(payload);

    notifyTelemetryListeners({
      speedKmh,
      isMotionActive: speedKmh >= DRIVER_CONFIG.AUTO_ACTIVE_SPEED_KMH,
    });
  }
}

if (!TaskManager.isTaskDefined(DRIVER_PASSIVE_TELEMETRY_TASK)) {
  TaskManager.defineTask<LocationTaskData>(
    DRIVER_PASSIVE_TELEMETRY_TASK,
    async ({ data, error }) => {
      if (error || !data?.locations) return;
      await processDriverLocations(data.locations);
    }
  );
}

export async function getLocationPermissionSummary(): Promise<{
  foreground: boolean;
  background: boolean;
}> {
  let foreground = false;
  let background = false;

  try {
    const fg = await Location.getForegroundPermissionsAsync();
    foreground = fg.status === Location.PermissionStatus.GRANTED;
  } catch {
    foreground = false;
  }

  try {
    if (Platform.OS === 'web') {
      background = foreground;
    } else {
      const bg = await Location.getBackgroundPermissionsAsync();
      background = bg.status === Location.PermissionStatus.GRANTED;
    }
  } catch {
    background = false;
  }

  return { foreground, background };
}

async function startForegroundWatchFallback(): Promise<boolean> {
  if (foregroundWatchSub) {
    return true;
  }

  try {
    foregroundWatchSub = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: DRIVER_CONFIG.TELEMETRY_INTERVAL_MS,
        distanceInterval: 0,
      },
      (location) => {
        void processDriverLocations([location]);
      }
    );
    return true;
  } catch {
    return false;
  }
}

export async function startPassiveDriverTracking(): Promise<boolean> {
  const session = await getStoredDriverSession();
  if (!session || session.authorizationStatus !== 'verified') {
    return false;
  }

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

  let trackingStarted = false;

  if (await canUseBackgroundLocationTasks()) {
    try {
      await Location.requestBackgroundPermissionsAsync();

      const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(
        DRIVER_PASSIVE_TELEMETRY_TASK
      );

      if (!alreadyStarted) {
        await Location.startLocationUpdatesAsync(DRIVER_PASSIVE_TELEMETRY_TASK, {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: DRIVER_CONFIG.TELEMETRY_INTERVAL_MS,
          distanceInterval: 0,
          activityType: Location.ActivityType.AutomotiveNavigation,
          showsBackgroundLocationIndicator: true,
          pausesUpdatesAutomatically: false,
          foregroundService: {
            notificationTitle: 'SafarSathi Driver Telemetry Active',
            notificationBody: `Zero-touch tracking running every 3s for ${session.routeLabel}.`,
            notificationColor: '#059669',
          },
        });
      }
      trackingStarted = true;
    } catch {
      trackingStarted = await startForegroundWatchFallback();
    }
  } else {
    trackingStarted = await startForegroundWatchFallback();
  }

  notifyTelemetryListeners({ isTaskRunning: trackingStarted });
  return trackingStarted;
}

export async function stopPassiveDriverTracking(): Promise<void> {
  if (foregroundWatchSub) {
    foregroundWatchSub.remove();
    foregroundWatchSub = null;
  }

  if (await canUseBackgroundLocationTasks()) {
    try {
      const started = await Location.hasStartedLocationUpdatesAsync(
        DRIVER_PASSIVE_TELEMETRY_TASK
      );
      if (started) {
        await Location.stopLocationUpdatesAsync(DRIVER_PASSIVE_TELEMETRY_TASK);
      }
    } catch {
      // Ignore unavailability during teardown
    }
  }

  notifyTelemetryListeners({ isTaskRunning: false, isMotionActive: false });
}
