import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { VehicleCategory, VehicleType } from '@/types/driver';

function resolveBackendUrl(rawUrl: string | undefined, fallback: string): string {
  const base = (rawUrl ?? fallback).trim();
  if (Platform.OS === 'web') {
    if (
      (base.includes('localhost') || base.includes('127.0.0.1')) &&
      typeof window !== 'undefined' &&
      window.location?.hostname &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      return base.replace(/localhost|127\.0\.0\.1/, window.location.hostname);
    }
    return base;
  }

  if (base.includes('localhost') || base.includes('127.0.0.1')) {
    const hostUri = Constants.expoConfig?.hostUri;
    const devHost = hostUri?.split(':')[0];
    if (devHost && devHost !== 'localhost' && devHost !== '127.0.0.1') {
      return base.replace(/localhost|127\.0\.0\.1/, devHost);
    }
    if (Platform.OS === 'android') {
      return base.replace(/localhost|127\.0\.0\.1/, '10.0.2.2');
    }
  }
  return base;
}

export const DRIVER_CONFIG = {
  API_BASE_URL: resolveBackendUrl(
    process.env.EXPO_PUBLIC_API_URL,
    'https://safarsathi-snowy.vercel.app'
  ),
  SOCKET_URL: resolveBackendUrl(
    process.env.EXPO_PUBLIC_SOCKET_URL,
    'https://safarsathi-snowy.vercel.app'
  ),

  /** Background GPS emission cadence (3 seconds) */
  TELEMETRY_INTERVAL_MS: 3000,

  /** Zero-touch automatic trip initiation speed threshold (km/h) */
  AUTO_ACTIVE_SPEED_KMH: 10,

  /** Offline queue capacity guard */
  MAX_OFFLINE_QUEUE_ITEMS: 500,
} as const;

export const STORAGE_KEYS = {
  DEVICE_UUID: 'safarsathi_driver_device_uuid_v1',
  DRIVER_SESSION: 'safarsathi_driver_auth_session_v1',
  LOCAL_ACCOUNT: 'safarsathi_driver_local_account_v1',
  OFFLINE_QUEUE: '@safarsathi_driver:telemetry_queue_v1',
} as const;

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  bus: 'City Bus',
  minibus: 'Minibus',
  auto: 'Shared Auto',
  magic_van: 'Magic Van',
  ferry: 'River Ferry',
};

export const VEHICLE_CATEGORY_LABELS: Record<VehicleCategory, string> = {
  private: 'Private',
  govt: 'Govt',
};

export const VEHICLE_PASSENGER_CAPACITY: Record<
  VehicleType,
  { defaultCount: number; rangeLabel: string }
> = {
  bus: { defaultCount: 45, rangeLabel: '40–55 passengers' },
  minibus: { defaultCount: 25, rangeLabel: '20–30 passengers' },
  auto: { defaultCount: 4, rangeLabel: '3–6 passengers' },
  magic_van: { defaultCount: 8, rangeLabel: '7–10 passengers' },
  ferry: { defaultCount: 60, rangeLabel: '50–80 passengers' },
};
