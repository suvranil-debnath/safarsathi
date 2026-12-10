export type VehicleType =
  | 'bus'
  | 'minibus'
  | 'auto'
  | 'magic_van'
  | 'ferry';

export type VehicleCategory = 'private' | 'govt';

export type SignalPhase = 'live' | 'dead_reckoning' | 'handover' | 'offline';

export interface StopNode {
  id: string;
  name: string;
  landmarkType?: string;
  isMajor: boolean;
  positionPercent: number;
  etaMinutes?: number;
  actualTime?: string;
  leavingTime?: string;
}

export interface ActiveVehicle {
  id: string;
  routeCode: string;
  vehicleNumber: string;
  vehicleType: VehicleType;
  vehicleCategory?: VehicleCategory;
  passengerCapacity?: number;
  departureTime?: string;
  arrivalTime?: string;
  origin: string;
  destination: string;
  progressPercentage: number;
  currentSpeedKmh: number;
  etaMinutes: number;
  signalPhase: SignalPhase;
  lastPingSecondsAgo: number;
  activeEmitterSource: 'driver' | 'passenger_handover';
  passengerContributors: number;
  stops: StopNode[];
}

export interface PassengerFallbackPayload {
  id: string;
  deviceUuid: string;
  role: 'passenger_fallback';
  vehicleId: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  heading: number;
  timestamp: number;
}
