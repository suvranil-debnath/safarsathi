import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import {
  getActiveFallbackVehicleId,
  startPassengerFallbackEmitter,
  stopPassengerFallbackEmitter,
} from '@/services/locationTasks';
import {
  getOrCreatePassengerUuid,
  syncPassengerBootstrap,
} from '@/services/passengerAuthService';
import { ensurePassengerSocket } from '@/services/socketClient';

interface PassengerContextValue {
  isBootstrapped: boolean;
  deviceUuid: string | null;
  fallbackVehicleId: string | null;
  toggleFallbackEmission: (
    vehicleId: string
  ) => Promise<{ active: boolean; permissionDenied?: boolean }>;
}

const PassengerContext = createContext<PassengerContextValue | null>(null);

export function PassengerProvider({ children }: PropsWithChildren): React.JSX.Element {
  const [isBootstrapped, setIsBootstrapped] = useState(false);
  const [deviceUuid, setDeviceUuid] = useState<string | null>(null);
  const [fallbackVehicleId, setFallbackVehicleId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function bootstrap(): Promise<void> {
      try {
        const [uuid, activeFallback] = await Promise.all([
          getOrCreatePassengerUuid(),
          getActiveFallbackVehicleId(),
        ]);
        if (!mounted) return;
        setDeviceUuid(uuid);
        setFallbackVehicleId(activeFallback);
        ensurePassengerSocket(uuid);
        void syncPassengerBootstrap(uuid);
      } finally {
        if (mounted) {
          setIsBootstrapped(true);
        }
      }
    }

    void bootstrap();

    return () => {
      mounted = false;
    };
  }, []);

  const toggleFallbackEmission = useCallback(
    async (
      vehicleId: string
    ): Promise<{ active: boolean; permissionDenied?: boolean }> => {
      if (fallbackVehicleId === vehicleId) {
        await stopPassengerFallbackEmitter();
        setFallbackVehicleId(null);
        return { active: false };
      }

      if (fallbackVehicleId && fallbackVehicleId !== vehicleId) {
        await stopPassengerFallbackEmitter();
      }

      const started = await startPassengerFallbackEmitter(vehicleId);
      if (!started) {
        return { active: false, permissionDenied: true };
      }

      setFallbackVehicleId(vehicleId);
      return { active: true };
    },
    [fallbackVehicleId]
  );

  const value = useMemo<PassengerContextValue>(
    () => ({
      isBootstrapped,
      deviceUuid,
      fallbackVehicleId,
      toggleFallbackEmission,
    }),
    [isBootstrapped, deviceUuid, fallbackVehicleId, toggleFallbackEmission]
  );

  return (
    <PassengerContext.Provider value={value}>{children}</PassengerContext.Provider>
  );
}

export function usePassenger(): PassengerContextValue {
  const ctx = useContext(PassengerContext);
  if (!ctx) {
    throw new Error('usePassenger must be used inside a PassengerProvider');
  }
  return ctx;
}
