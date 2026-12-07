import { Redirect } from 'expo-router';
import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DriverOledDashboard } from '@/components/DriverOledDashboard';
import { useDriver } from '@/context/DriverContext';

export default function DriverDashboardScreen(): React.JSX.Element {
  const { isBootstrapped, isAuthorized, session, telemetry, triggerManualFlush, signOut } =
    useDriver();

  if (isBootstrapped && (!isAuthorized || !session)) {
    return <Redirect href="/" />;
  }

  if (!session) {
    return <SafeAreaView className="flex-1 bg-black" />;
  }

  return (
    <SafeAreaView className="flex-1 bg-black" edges={['top', 'bottom']}>
      <DriverOledDashboard
        session={session}
        telemetry={telemetry}
        onManualFlush={() => void triggerManualFlush()}
        onSignOut={() => void signOut()}
      />
    </SafeAreaView>
  );
}
