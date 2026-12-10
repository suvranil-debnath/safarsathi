import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { PASSENGER_CONFIG } from '@/constants/config';
import { usePassenger } from '@/context/PassengerContext';
import { getPassengerSocket, reportGhostVehicle } from '@/services/socketClient';
import type { ActiveVehicle, SignalPhase, StopNode } from '@/types/transit';

interface VehicleProgressEvent {
  vehicleId: string;
  progressPercentage: number;
  currentSpeedKmh?: number;
  etaMinutes?: number;
  signalPhase?: SignalPhase;
  lastPingSecondsAgo?: number;
  activeEmitterSource?: 'driver' | 'passenger_handover';
  passengerContributors?: number;
  departureTime?: string;
  arrivalTime?: string;
  passengerCapacity?: number;
  stops?: StopNode[];
}

async function fetchVehicleDetails(
  vehicleId: string,
  deviceUuid: string | null
): Promise<ActiveVehicle | null> {
  let response: Response;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    response = await fetch(
      `${PASSENGER_CONFIG.API_BASE_URL}/api/vehicles/${vehicleId}`,
      {
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(deviceUuid ? { 'X-Device-UUID': deviceUuid } : {}),
        },
      }
    );
    clearTimeout(timeoutId);
  } catch {
    throw new Error(
      `Cannot connect to SafarSathi server (${PASSENGER_CONFIG.API_BASE_URL}).`
    );
  }

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(
      errBody.message ?? `Failed to load live vehicle (HTTP ${response.status}).`
    );
  }

  return (await response.json()) as ActiveVehicle;
}

export function useVehicleLiveProgress(vehicleId: string) {
  const { deviceUuid } = usePassenger();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['passenger-vehicle-detail', vehicleId],
    queryFn: () => fetchVehicleDetails(vehicleId, deviceUuid),
    staleTime: 10_000,
    refetchInterval: 10_000,
    retry: 1,
  });

  useEffect(() => {
    const socket = getPassengerSocket();
    if (!socket || !vehicleId) return;

    socket.emit('vehicle:subscribe', { vehicleId });

    const onProgress = (event: VehicleProgressEvent): void => {
      if (event.vehicleId !== vehicleId) return;
      queryClient.setQueryData<ActiveVehicle | null>(
        ['passenger-vehicle-detail', vehicleId],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            progressPercentage: Math.max(
              prev.progressPercentage,
              Math.min(100, event.progressPercentage)
            ),
            currentSpeedKmh: event.currentSpeedKmh ?? prev.currentSpeedKmh,
            etaMinutes: event.etaMinutes ?? prev.etaMinutes,
            signalPhase: event.signalPhase ?? prev.signalPhase,
            lastPingSecondsAgo: event.lastPingSecondsAgo ?? 1,
            activeEmitterSource: event.activeEmitterSource ?? prev.activeEmitterSource,
            passengerContributors:
              event.passengerContributors ?? prev.passengerContributors,
            departureTime: event.departureTime ?? prev.departureTime,
            arrivalTime: event.arrivalTime ?? prev.arrivalTime,
            passengerCapacity: event.passengerCapacity ?? prev.passengerCapacity,
            stops: event.stops ?? prev.stops,
          };
        }
      );
    };

    socket.on('vehicle:progress', onProgress);

    return () => {
      socket.emit('vehicle:unsubscribe', { vehicleId });
      socket.off('vehicle:progress', onProgress);
    };
  }, [vehicleId, queryClient]);

  const flagGhostVehicle = (): void => {
    if (deviceUuid) {
      reportGhostVehicle(vehicleId, deviceUuid);
    }
  };

  return {
    ...query,
    flagGhostVehicle,
  };
}
