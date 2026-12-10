import NetInfo from '@react-native-community/netinfo';
import { io, type Socket } from 'socket.io-client';

import { DRIVER_CONFIG } from '@/constants/config';
import {
  enqueueTelemetry,
  flushTelemetryQueue,
  isNetConnected,
} from '@/services/offlineQueue';
import type { DriverSession, TelemetryPayload } from '@/types/driver';

let socketInstance: Socket | null = null;
let activeAuthToken: string | null = null;

export function getDriverSocket(): Socket | null {
  return socketInstance;
}

/**
 * Connects Socket.io ONLY for an authorized driver session, injecting Bearer authToken
 * and deviceUuid into the handshake. Listens for remote license/session revocation.
 */
export function ensureAuthorizedDriverSocket(
  session: DriverSession,
  onRevoked?: () => void
): Socket {
  if (session.authorizationStatus !== 'verified' || !session.authToken) {
    throw new Error('Cannot open driver telemetry socket without verified authorization.');
  }

  if (socketInstance && activeAuthToken === session.authToken) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  disconnectDriverSocket();

  activeAuthToken = session.authToken;
  socketInstance = io(DRIVER_CONFIG.SOCKET_URL, {
    autoConnect: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 10000,
    auth: {
      token: session.authToken,
      driverId: session.driverId,
      deviceUuid: session.deviceUuid,
    },
    extraHeaders: {
      Authorization: `Bearer ${session.authToken}`,
      'X-Device-UUID': session.deviceUuid,
    },
  });

  socketInstance.on('connect', () => {
    void flushCachedTelemetryViaSocket();
  });

  socketInstance.on('driver:authorization-revoked', () => {
    disconnectDriverSocket();
    onRevoked?.();
  });

  return socketInstance;
}

export function disconnectDriverSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  activeAuthToken = null;
}

export async function emitOrQueueDriverTelemetry(
  payload: TelemetryPayload
): Promise<'online' | 'queued'> {
  const netState = await NetInfo.fetch();
  const online = isNetConnected(netState);
  const socket = socketInstance;

  if (!online || !socket || !socket.connected) {
    await enqueueTelemetry(payload);
    return 'queued';
  }

  try {
    socket.emit('telemetry:driver-ping', payload);
    return 'online';
  } catch {
    await enqueueTelemetry(payload);
    return 'queued';
  }
}

export async function flushCachedTelemetryViaSocket(): Promise<{
  flushed: number;
  remaining: number;
}> {
  const netState = await NetInfo.fetch();
  const socket = socketInstance;

  if (!isNetConnected(netState) || !socket || !socket.connected) {
    return flushTelemetryQueue(async () => false);
  }

  return flushTelemetryQueue(async (batch) => {
    return new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => {
        resolve(Boolean(socket.connected));
      }, 2500);

      socket.emit('telemetry:bulk-flush', { batch }, (ack?: { ok?: boolean }) => {
        clearTimeout(timeout);
        resolve(ack?.ok ?? true);
      });
    });
  });
}
