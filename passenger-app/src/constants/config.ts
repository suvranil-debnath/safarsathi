export const PASSENGER_CONFIG = {
  API_BASE_URL:
    process.env.EXPO_PUBLIC_API_URL ?? 'https://api.safarsathi.example.com',
  SOCKET_URL:
    process.env.EXPO_PUBLIC_SOCKET_URL ?? 'https://ws.safarsathi.example.com',
  TELEMETRY_INTERVAL_MS: 3000,
  LIVE_PHASE_MAX_SEC: 15,
  DEAD_RECKONING_MAX_SEC: 59,
  HANDOVER_THRESHOLD_SEC: 60,
} as const;

export const STORAGE_KEYS = {
  DEVICE_UUID: 'safarsathi_passenger_uuid_v1',
  FALLBACK_VEHICLE_ID: '@safarsathi:fallback_vehicle_id',
} as const;

export const VEHICLE_TYPE_LABELS: Record<
  'bus' | 'minibus' | 'auto' | 'magic_van' | 'toto' | 'ferry',
  string
> = {
  bus: 'City Bus',
  minibus: 'Minibus',
  auto: 'Shared Auto',
  magic_van: 'Magic Van',
  toto: 'E-Rickshaw (Toto)',
  ferry: 'River Ferry',
};
