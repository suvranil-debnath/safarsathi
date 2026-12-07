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
  clearDriverSession,
  deleteDriverTrip,
  getStoredDriverSession,
  loginDriverWithPhone,
  registerDriver,
  saveDriverTrip,
  updateVehicleSettings,
  type DriverLoginInput,
  type DriverRegistrationInput,
  type TripFormInput,
  type VehicleSettingsInput,
} from '@/services/driverAuthService';
import {
  startPassiveDriverTracking,
  stopPassiveDriverTracking,
  subscribeDriverTelemetry,
} from '@/services/locationTasks';
import { subscribeNetworkReconnectFlush } from '@/services/offlineQueue';
import {
  disconnectDriverSocket,
  ensureAuthorizedDriverSocket,
  flushCachedTelemetryViaSocket,
} from '@/services/socketClient';
import type { DriverSession, DriverTelemetrySnapshot } from '@/types/driver';

interface DriverContextValue {
  isBootstrapped: boolean;
  session: DriverSession | null;
  isAuthorized: boolean;
  telemetry: DriverTelemetrySnapshot;
  loginWithPhone: (input: DriverLoginInput) => Promise<DriverSession>;
  register: (input: DriverRegistrationInput) => Promise<DriverSession>;
  saveTrip: (input: TripFormInput, tripId?: string) => Promise<DriverSession>;
  removeTrip: (tripId: string) => Promise<DriverSession>;
  saveVehicle: (input: VehicleSettingsInput) => Promise<DriverSession>;
  signOut: () => Promise<void>;
}

const INITIAL_TELEMETRY: DriverTelemetrySnapshot = {
  isTaskRunning: false,
  isMotionActive: false,
  speedKmh: 0,
};

const DriverContext = createContext<DriverContextValue | null>(null);

export function DriverProvider({ children }: PropsWithChildren): React.JSX.Element {
  const [isBootstrapped, setIsBootstrapped] = useState(false);
  const [session, setSession] = useState<DriverSession | null>(null);
  const [telemetry, setTelemetry] =
    useState<DriverTelemetrySnapshot>(INITIAL_TELEMETRY);

  const isAuthorized = Boolean(
    session && session.authorizationStatus === 'verified' && session.authToken
  );

  const handleRevokedOrSignOut = useCallback(async (): Promise<void> => {
    await stopPassiveDriverTracking();
    disconnectDriverSocket();
    await clearDriverSession();
    setSession(null);
    setTelemetry(INITIAL_TELEMETRY);
  }, []);

  useEffect(() => {
    let mounted = true;

    async function bootstrap(): Promise<void> {
      try {
        const storedSession = await getStoredDriverSession();
        if (!mounted) return;
        setSession(storedSession);
      } finally {
        if (mounted) {
          setIsBootstrapped(true);
        }
      }
    }

    void bootstrap();

    const unsubTelemetry = subscribeDriverTelemetry((patch) => {
      setTelemetry((prev) => ({ ...prev, ...patch }));
    });

    const unsubNet = subscribeNetworkReconnectFlush((isOnline) => {
      if (isOnline) {
        void flushCachedTelemetryViaSocket();
      }
    });

    return () => {
      mounted = false;
      unsubTelemetry();
      unsubNet();
    };
  }, []);

  useEffect(() => {
    if (!session || session.authorizationStatus !== 'verified') {
      return;
    }

    ensureAuthorizedDriverSocket(session, () => {
      void handleRevokedOrSignOut();
    });

    void startPassiveDriverTracking().then((started) => {
      setTelemetry((prev) => ({ ...prev, isTaskRunning: started }));
    });
  }, [session, handleRevokedOrSignOut]);

  const loginWithPhone = useCallback(
    async (input: DriverLoginInput): Promise<DriverSession> => {
      const verifiedSession = await loginDriverWithPhone(input);
      setSession(verifiedSession);
      return verifiedSession;
    },
    []
  );

  const register = useCallback(
    async (input: DriverRegistrationInput): Promise<DriverSession> => {
      const verifiedSession = await registerDriver(input);
      setSession(verifiedSession);
      return verifiedSession;
    },
    []
  );

  const saveTrip = useCallback(
    async (input: TripFormInput, tripId?: string): Promise<DriverSession> => {
      if (!session) {
        throw new Error('Driver must be authorized before updating trips.');
      }
      const updated = await saveDriverTrip(session, input, tripId);
      setSession(updated);
      return updated;
    },
    [session]
  );

  const removeTrip = useCallback(
    async (tripId: string): Promise<DriverSession> => {
      if (!session) {
        throw new Error('Driver must be authorized.');
      }
      const updated = await deleteDriverTrip(session, tripId);
      setSession(updated);
      return updated;
    },
    [session]
  );

  const saveVehicle = useCallback(
    async (input: VehicleSettingsInput): Promise<DriverSession> => {
      if (!session) {
        throw new Error('Driver must be authorized.');
      }
      const updated = await updateVehicleSettings(session, input);
      setSession(updated);
      return updated;
    },
    [session]
  );

  const signOut = useCallback(async (): Promise<void> => {
    await handleRevokedOrSignOut();
  }, [handleRevokedOrSignOut]);

  const value = useMemo<DriverContextValue>(
    () => ({
      isBootstrapped,
      session,
      isAuthorized,
      telemetry,
      loginWithPhone,
      register,
      saveTrip,
      removeTrip,
      saveVehicle,
      signOut,
    }),
    [
      isBootstrapped,
      session,
      isAuthorized,
      telemetry,
      loginWithPhone,
      register,
      saveTrip,
      removeTrip,
      saveVehicle,
      signOut,
    ]
  );

  return <DriverContext.Provider value={value}>{children}</DriverContext.Provider>;
}

export function useDriver(): DriverContextValue {
  const ctx = useContext(DriverContext);
  if (!ctx) {
    throw new Error('useDriver must be used inside a DriverProvider');
  }
  return ctx;
}
