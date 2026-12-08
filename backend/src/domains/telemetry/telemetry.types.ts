import { z } from 'zod';

export const driverPingSchema = z.object({
  id: z.string().min(1),
  driverId: z.string().min(1),
  deviceUuid: z.string().min(1),
  authToken: z.string().min(1),
  vehicleNumber: z.string().min(1),
  vehicleType: z.enum(['bus', 'minibus', 'auto', 'magic_van', 'ferry']).optional(),
  tripId: z.string().optional(),
  routeLabel: z.string().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(200),
  heading: z.number().min(0).max(360),
  timestamp: z.number().positive(),
});

export type DriverPingPayload = z.infer<typeof driverPingSchema>;

export const bulkFlushSchema = z.object({
  batch: z.array(driverPingSchema).max(500),
});

export const passengerFallbackSchema = z.object({
  id: z.string().min(1),
  deviceUuid: z.string().min(1),
  role: z.literal('passenger_fallback'),
  vehicleId: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(200),
  heading: z.number().min(0).max(360),
  timestamp: z.number().positive(),
});

export type PassengerFallbackPing = z.infer<typeof passengerFallbackSchema>;

export const ghostFlagSchema = z.object({
  vehicleId: z.string().min(1),
  deviceUuid: z.string().min(1),
  reason: z.string().max(240).optional(),
  timestamp: z.number().optional(),
});

export type SignalPhase = 'live' | 'dead_reckoning' | 'handover' | 'offline';
export type EmitterRole = 'driver' | 'passenger_handover';

export interface CachedTripState {
  tripId: string;
  vehicleId: string;
  vehicleNumber: string;
  routeId: string;
  status: 'SCHEDULED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  activeEmitterSource: EmitterRole;
  promotedPassengerUuid: string | null;
  signalPhase: SignalPhase;
  lastLat: number;
  lastLng: number;
  snappedLat: number;
  snappedLng: number;
  progressPercentage: number;
  currentSpeedKmh: number;
  etaMinutes: number;
  lastDriverPingAt: number;
  lastPingAt: number;
  stationaryEndCount: number;
  passengerContributors: number;
}

export interface BufferedTelemetryPoint {
  tripId: string;
  emitterType: 'DRIVER' | 'PASSENGER_HANDOVER';
  emitterId: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  heading: number;
  snappedProgress: number;
  recordedAt: string;
}
