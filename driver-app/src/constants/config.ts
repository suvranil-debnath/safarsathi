export const DRIVER_CONFIG = {
  API_BASE_URL:
    process.env.EXPO_PUBLIC_API_URL ?? 'https://api.safarsathi.example.com',
  SOCKET_URL:
    process.env.EXPO_PUBLIC_SOCKET_URL ?? 'https://ws.safarsathi.example.com',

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
  OFFLINE_QUEUE: '@safarsathi_driver:telemetry_queue_v1',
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
