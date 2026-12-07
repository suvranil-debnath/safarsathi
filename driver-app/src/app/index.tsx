import { Redirect } from 'expo-router';
import React, { useCallback } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DriverAuthForm } from '@/components/DriverAuthForm';
import { useDriver } from '@/context/DriverContext';
import type { DriverAuthorizationInput } from '@/services/driverAuthService';

export default function DriverAuthorizationScreen(): React.JSX.Element {
  const { isBootstrapped, isAuthorized, authorize } = useDriver();

  const handleAuthorize = useCallback(
    async (input: DriverAuthorizationInput) => {
      await authorize(input);
    },
    [authorize]
  );

  if (!isBootstrapped) {
    return (
      <SafeAreaView className="flex-1 bg-black items-center justify-center">
        <ActivityIndicator size="large" color="#34D399" />
        <Text className="mt-3 text-xs font-semibold text-slate-400">
          Checking driver authorization...
        </Text>
      </SafeAreaView>
    );
  }

  if (isAuthorized) {
    return <Redirect href="/dashboard" />;
  }

  return (
    <SafeAreaView className="flex-1 bg-black" edges={['top', 'bottom']}>
      <DriverAuthForm onAuthorize={handleAuthorize} />
    </SafeAreaView>
  );
}
