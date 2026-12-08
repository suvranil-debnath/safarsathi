export type VehicleType =
  | 'bus'
  | 'minibus'
  | 'auto'
  | 'magic_van'
  | 'ferry';

export type AuthorizationStatus = 'unverified' | 'verified' | 'revoked';

export interface DriverTrip {
  id: string;
  departureTime: string;
  arrivalTime: string;
  routeLabel: string;
  startStop: string;
  intermediateStops: string[];
  dropoffStop: string;
}

export interface DriverSession {
  authToken: string;
  driverId: string;
  deviceUuid: string;
  phoneNumber: string;
  dlNumber: string;
  dob: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  passengerCapacity: number;
  /** Primary/fallback active trip summary */
  routeLabel: string;
  startStop: string;
  intermediateStops: string[];
  dropoffStop: string;
  /** All scheduled trips; each trip's identity is its timing + start/end stops */
  trips: DriverTrip[];
  activeTripId: string;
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
  vehicleType?: VehicleType;
  tripId?: string;
  routeLabel?: string;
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
}
