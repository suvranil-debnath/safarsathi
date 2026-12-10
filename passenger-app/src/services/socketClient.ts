import { io, type Socket } from 'socket.io-client';

import { PASSENGER_CONFIG } from '@/constants/config';
import type { PassengerFallbackPayload } from '@/types/transit';

let socketInstance: Socket | null = null;
let currentUuid: string | null = null;

export function getPassengerSocket(): Socket | null {
  return socketInstance;
}

/**
 * Connects Socket.io silently appending the zero-login device UUID to auth and headers.
 */
export function ensurePassengerSocket(deviceUuid: string): Socket {
  if (socketInstance && currentUuid === deviceUuid) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  currentUuid = deviceUuid;
  socketInstance = io(PASSENGER_CONFIG.SOCKET_URL, {
    autoConnect: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 10000,
    auth: { deviceUuid },
    extraHeaders: {
      'X-Device-UUID': deviceUuid,
    },
  });

  return socketInstance;
}

export function emitPassengerFallbackPing(payload: PassengerFallbackPayload): void {
  if (socketInstance?.connected) {
    socketInstance.emit('telemetry:passenger-fallback', payload);
  }
}

export function reportGhostVehicle(vehicleId: string, deviceUuid: string): void {
  if (socketInstance?.connected) {
    socketInstance.emit('vehicle:flag-ghost', {
      vehicleId,
      deviceUuid,
      timestamp: Date.now(),
    });
  }
}
