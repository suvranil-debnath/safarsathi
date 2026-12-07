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
  authorizeDriver,
  clearDriverSession,
  getStoredDriverSession,
  type DriverAuthorizationInput,
} from '@/services/driverAuthService';
import {
  startPassiveDriverTracking,
  stopPassiveDriverTracking,
  subscribeDriverTelemetry,
} from '@/services/locationTasks';
import {
  getQueuedTelemetryCount,
  subscribeNetworkReconnectFlush,
  subscribeQueueCount,
} from '@/services/offlineQueue';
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
  authorize: (input: DriverAuthorizationInput) => Promise<DriverSession>;
  signOut: () => Promise<void>;
  triggerManualFlush: () => Promise<void>;
}

const INITIAL_TELEMETRY: DriverTelemetrySnapshot = {
  isTaskRunning: false,
  isMotionActive: false,
  speedKmh: 0,
  heading: 0,
  lastEmittedAt: null,
  lastEmitStatus: 'idle',
  queuedCount: 0,
  isOnline: true,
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
    setTelemetry((prev) => ({
      ...INITIAL_TELEMETRY,
      isOnline: prev.isOnline,
      queuedCount: prev.queuedCount,
    }));
  }, []);

  useEffect(() => {
    let mounted = true;

    async function bootstrap(): Promise<void> {
      try {
        const [storedSession, queuedCount] = await Promise.all([
          getStoredDriverSession(),
          getQueuedTelemetryCount(),
        ]);

        if (!mounted) return;
        setSession(storedSession);
        setTelemetry((prev) => ({ ...prev, queuedCount }));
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

    const unsubQueue = subscribeQueueCount((queuedCount) => {
      setTelemetry((prev) => ({ ...prev, queuedCount }));
    });

    const unsubNet = subscribeNetworkReconnectFlush((isOnline) => {
      setTelemetry((prev) => ({ ...prev, isOnline }));
      if (isOnline) {
        void flushCachedTelemetryViaSocket().then(({ remaining }) => {
          setTelemetry((prev) => ({ ...prev, queuedCount: remaining }));
        });
      }
    });

    return () => {
      mounted = false;
      unsubTelemetry();
      unsubQueue();
      unsubNet();
    };
  }, []);

  // Engage socket + 3s passive background telemetry ONLY when driver is authorized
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

  const authorize = useCallback(
    async (input: DriverAuthorizationInput): Promise<DriverSession> => {
      const verifiedSession = await authorizeDriver(input);
      setSession(verifiedSession);
      return verifiedSession;
    },
    []
  );

  const signOut = useCallback(async (): Promise<void> => {
    await handleRevokedOrSignOut();
  }, [handleRevokedOrSignOut]);

  const triggerManualFlush = useCallback(async (): Promise<void> => {
    const { remaining } = await flushCachedTelemetryViaSocket();
    setTelemetry((prev) => ({ ...prev, queuedCount: remaining }));
  }, []);

  const value = useMemo<DriverContextValue>(
    () => ({
      isBootstrapped,
      session,
      isAuthorized,
      telemetry,
      authorize,
      signOut,
      triggerManualFlush,
    }),
    [
      isBootstrapped,
      session,
      isAuthorized,
      telemetry,
      authorize,
      signOut,
      triggerManualFlush,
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
