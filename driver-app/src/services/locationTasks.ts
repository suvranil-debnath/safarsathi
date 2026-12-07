import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { DRIVER_CONFIG } from '@/constants/config';
import { getStoredDriverSession } from '@/services/driverAuthService';
import { getQueuedTelemetryCount } from '@/services/offlineQueue';
import { emitOrQueueDriverTelemetry } from '@/services/socketClient';
import type { DriverTelemetrySnapshot, TelemetryPayload } from '@/types/driver';

export const DRIVER_PASSIVE_TELEMETRY_TASK = 'SAFARSATHI_DRIVER_TELEMETRY';

interface LocationTaskData {
  locations: Location.LocationObject[];
}

type TelemetryListener = (snapshot: Partial<DriverTelemetrySnapshot>) => void;
const telemetryListeners = new Set<TelemetryListener>();

export function subscribeDriverTelemetry(listener: TelemetryListener): () => void {
  telemetryListeners.add(listener);
  return () => {
    telemetryListeners.delete(listener);
  };
}

function notifyTelemetryListeners(snapshot: Partial<DriverTelemetrySnapshot>): void {
  telemetryListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore individual subscriber failures
    }
  });
}

async function processDriverLocations(locations: Location.LocationObject[]): Promise<void> {
  if (!locations || locations.length === 0) return;

  // Enforce authorization before emitting any driver GPS telemetry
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
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      speedKmh,
      heading,
      timestamp: loc.timestamp || Date.now(),
    };

    const status = await emitOrQueueDriverTelemetry(payload);
    const queuedCount = await getQueuedTelemetryCount();

    notifyTelemetryListeners({
      speedKmh,
      heading,
      isMotionActive: speedKmh >= DRIVER_CONFIG.AUTO_ACTIVE_SPEED_KMH,
      lastEmittedAt: payload.timestamp,
      lastEmitStatus: status,
      queuedCount,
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

/**
 * Starts zero-touch background driver tracking every 3 seconds.
 * Refuses to start if the driver is not authorized.
 */
export async function startPassiveDriverTracking(): Promise<boolean> {
  const session = await getStoredDriverSession();
  if (!session || session.authorizationStatus !== 'verified') {
    return false;
  }

  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== Location.PermissionStatus.GRANTED) {
    return false;
  }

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

  notifyTelemetryListeners({ isTaskRunning: true });
  return true;
}

export async function stopPassiveDriverTracking(): Promise<void> {
  const started = await Location.hasStartedLocationUpdatesAsync(
    DRIVER_PASSIVE_TELEMETRY_TASK
  );
  if (started) {
    await Location.stopLocationUpdatesAsync(DRIVER_PASSIVE_TELEMETRY_TASK);
  }
  notifyTelemetryListeners({ isTaskRunning: false, isMotionActive: false });
}
