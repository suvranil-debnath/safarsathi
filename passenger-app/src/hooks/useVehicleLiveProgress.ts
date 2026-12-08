import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { PASSENGER_CONFIG } from '@/constants/config';
import { MOCK_ACTIVE_VEHICLES } from '@/constants/mockRoutes';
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
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(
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

    if (response.ok) {
      return (await response.json()) as ActiveVehicle;
    }
  } catch {
    // Fallback to local route state in preview/offline mode
  }

  return MOCK_ACTIVE_VEHICLES.find((v) => v.id === vehicleId) ?? null;
}

export function useVehicleLiveProgress(vehicleId: string) {
  const { deviceUuid, fallbackVehicleId } = usePassenger();
  const queryClient = useQueryClient();
  const isContributing = fallbackVehicleId === vehicleId;

  const query = useQuery({
    queryKey: ['passenger-vehicle-detail', vehicleId],
    queryFn: () => fetchVehicleDetails(vehicleId, deviceUuid),
    staleTime: 30_000,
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

    const demoTicker = setInterval(() => {
      if (socket.connected) return;
      queryClient.setQueryData<ActiveVehicle | null>(
        ['passenger-vehicle-detail', vehicleId],
        (prev) => {
          if (!prev) return prev;
          const nextProgress =
            prev.progressPercentage >= 98
              ? 12
              : Number((prev.progressPercentage + 1.2).toFixed(1));
          const nextEta = Math.max(1, Math.round(((100 - nextProgress) / 100) * 32));
          const nextPhase: SignalPhase = isContributing
            ? 'handover'
            : prev.signalPhase;

          return {
            ...prev,
            progressPercentage: nextProgress,
            etaMinutes: nextEta,
            signalPhase: nextPhase,
            activeEmitterSource: isContributing
              ? 'passenger_handover'
              : prev.activeEmitterSource,
            lastPingSecondsAgo: isContributing ? 2 : prev.lastPingSecondsAgo,
          };
        }
      );
    }, PASSENGER_CONFIG.TELEMETRY_INTERVAL_MS);

    return () => {
      socket.emit('vehicle:unsubscribe', { vehicleId });
      socket.off('vehicle:progress', onProgress);
      clearInterval(demoTicker);
    };
  }, [vehicleId, queryClient, isContributing]);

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
