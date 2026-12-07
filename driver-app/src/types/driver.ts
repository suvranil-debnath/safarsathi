export type VehicleType =
  | 'bus'
  | 'minibus'
  | 'auto'
  | 'magic_van'
  | 'toto'
  | 'ferry';

export type AuthorizationStatus = 'unverified' | 'verified' | 'revoked';

export interface DriverSession {
  authToken: string;
  driverId: string;
  deviceUuid: string;
  dlNumber: string;
  dob: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  routeLabel: string;
  startStop: string;
  dropoffStop: string;
  authorizationStatus: AuthorizationStatus;
  authorizedVehicleClass: string;
  verifiedAt: string;
  isDemoSession: boolean;
}

export interface TelemetryPayload {
  id: string;
  driverId: string;
  deviceUuid: string;
  authToken: string;
  vehicleNumber: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  heading: number;
  timestamp: number;
}

export interface DriverTelemetrySnapshot {
  isTaskRunning: boolean;
  /** True automatically via speed/geofence heuristic (>= 10 km/h), never manually toggled */
  isMotionActive: boolean;
  speedKmh: number;
  heading: number;
  lastEmittedAt: number | null;
  lastEmitStatus: 'online' | 'queued' | 'idle';
  queuedCount: number;
  isOnline: boolean;
}
