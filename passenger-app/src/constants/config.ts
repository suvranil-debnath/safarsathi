import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { VehicleCategory, VehicleType } from '@/types/transit';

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

export const PASSENGER_CONFIG = {
  API_BASE_URL: resolveBackendUrl(
    process.env.EXPO_PUBLIC_API_URL,
    'https://safarsathi-snowy.vercel.app'
  ),
  SOCKET_URL: resolveBackendUrl(
    process.env.EXPO_PUBLIC_SOCKET_URL,
    'https://safarsathi-snowy.vercel.app'
  ),
  TELEMETRY_INTERVAL_MS: 3000,
  LIVE_PHASE_MAX_SEC: 15,
  DEAD_RECKONING_MAX_SEC: 59,
  HANDOVER_THRESHOLD_SEC: 60,
} as const;

export const STORAGE_KEYS = {
  DEVICE_UUID: 'safarsathi_passenger_uuid_v1',
  FALLBACK_VEHICLE_ID: '@safarsathi:fallback_vehicle_id',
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
