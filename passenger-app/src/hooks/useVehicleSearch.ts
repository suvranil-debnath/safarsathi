import { useQuery } from '@tanstack/react-query';

import { PASSENGER_CONFIG } from '@/constants/config';
import { usePassenger } from '@/context/PassengerContext';
import type { ActiveVehicle, VehicleCategory, VehicleType } from '@/types/transit';

async function fetchVehiclesBetweenStops(
  origin: string,
  destination: string,
  vehicleType: VehicleType | 'all',
  vehicleCategory: VehicleCategory | 'all',
  deviceUuid: string | null
): Promise<ActiveVehicle[]> {
  let response: Response;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const params = new URLSearchParams({
      origin,
      destination,
      vehicleType,
      vehicleCategory,
    });

    response = await fetch(
      `${PASSENGER_CONFIG.API_BASE_URL}/api/routes/search?${params.toString()}`,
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

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(errBody.message ?? `Failed to load active rides (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as { vehicles?: ActiveVehicle[] };
  return Array.isArray(data.vehicles) ? data.vehicles : [];
}

export function useVehicleSearch(
  origin: string,
  destination: string,
  vehicleType: VehicleType | 'all' = 'all',
  vehicleCategory: VehicleCategory | 'all' = 'all'
) {
  const { deviceUuid } = usePassenger();

  return useQuery({
    queryKey: [
      'passenger-vehicles',
      origin.trim().toLowerCase(),
      destination.trim().toLowerCase(),
      vehicleType,
      vehicleCategory,
    ],
    queryFn: () =>
      fetchVehiclesBetweenStops(
        origin,
        destination,
        vehicleType,
        vehicleCategory,
        deviceUuid
      ),
    staleTime: 10_000,
    refetchInterval: 15_000,
    retry: 1,
  });
}
