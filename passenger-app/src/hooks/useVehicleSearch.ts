import { useQuery } from '@tanstack/react-query';

import { PASSENGER_CONFIG } from '@/constants/config';
import { MOCK_ACTIVE_VEHICLES } from '@/constants/mockRoutes';
import { usePassenger } from '@/context/PassengerContext';
import type { ActiveVehicle, VehicleCategory, VehicleType } from '@/types/transit';

function matchesFilter(
  vehicle: ActiveVehicle,
  origin: string,
  destination: string,
  vehicleType: VehicleType | 'all',
  vehicleCategory: VehicleCategory | 'all'
): boolean {
  if (vehicleType !== 'all' && vehicle.vehicleType !== vehicleType) {
    return false;
  }
  if (
    vehicleCategory !== 'all' &&
    (vehicle.vehicleCategory ?? 'private') !== vehicleCategory
  ) {
    return false;
  }

  const qOrigin = origin.trim().toLowerCase();
  const qDest = destination.trim().toLowerCase();

  if (!qOrigin && !qDest) return true;

  const stopNames = vehicle.stops.map((s) => s.name.toLowerCase());
  const matchesOrigin =
    !qOrigin ||
    vehicle.origin.toLowerCase().includes(qOrigin) ||
    vehicle.routeCode.toLowerCase().includes(qOrigin) ||
    stopNames.some((n) => n.includes(qOrigin));

  const matchesDest =
    !qDest ||
    vehicle.destination.toLowerCase().includes(qDest) ||
    stopNames.some((n) => n.includes(qDest));

  return matchesOrigin && matchesDest;
}

async function fetchVehiclesBetweenStops(
  origin: string,
  destination: string,
  vehicleType: VehicleType | 'all',
  vehicleCategory: VehicleCategory | 'all',
  deviceUuid: string | null
): Promise<ActiveVehicle[]> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const params = new URLSearchParams({
      origin,
      destination,
      vehicleType,
      vehicleCategory,
    });

    const response = await fetch(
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

    if (response.ok) {
      const data = (await response.json()) as { vehicles?: ActiveVehicle[] };
      if (Array.isArray(data.vehicles)) {
        return data.vehicles;
      }
    }
  } catch {
    // Fallback to curated routes when backend is unavailable
  }

  return MOCK_ACTIVE_VEHICLES.filter((v) =>
    matchesFilter(v, origin, destination, vehicleType, vehicleCategory)
  );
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
  });
}
