import { Redirect, router } from 'expo-router';
import React, { useCallback } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DriverLoginForm } from '@/components/DriverLoginForm';
import { useDriver } from '@/context/DriverContext';
import type { DriverLoginInput } from '@/services/driverAuthService';

export default function DriverLoginScreen(): React.JSX.Element {
  const { isBootstrapped, isAuthorized, loginWithPhone } = useDriver();

  const handleLogin = useCallback(
    async (input: DriverLoginInput) => {
      await loginWithPhone(input);
    },
    [loginWithPhone]
  );

  const handleNavigateToRegister = useCallback(() => {
    router.push('/register');
  }, []);

  if (!isBootstrapped) {
    return (
      <SafeAreaView className="flex-1 bg-black items-center justify-center">
        <ActivityIndicator size="large" color="#10B981" />
        <Text className="mt-3 text-xs font-semibold text-slate-400">
          Checking driver authorization...
        </Text>
      </SafeAreaView>
    );
  }

  if (isAuthorized) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView className="flex-1 bg-black" edges={['top', 'bottom']}>
      <DriverLoginForm
        onLogin={handleLogin}
        onNavigateToRegister={handleNavigateToRegister}
      />
    </SafeAreaView>
  );
}
