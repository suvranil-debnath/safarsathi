import { Redirect, router } from 'expo-router';
import React, { useCallback } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DriverAuthForm } from '@/components/DriverAuthForm';
import { useDriver } from '@/context/DriverContext';
import type { DriverRegistrationInput } from '@/services/driverAuthService';

export default function DriverRegisterScreen(): React.JSX.Element {
  const { isAuthorized, register } = useDriver();

  const handleRegister = useCallback(
    async (input: DriverRegistrationInput) => {
      await register(input);
    },
    [register]
  );

  const handleBackToLogin = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, []);

  if (isAuthorized) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView className="flex-1 bg-black" edges={['top', 'bottom']}>
      <DriverAuthForm
        onRegister={handleRegister}
        onBackToLogin={handleBackToLogin}
      />
    </SafeAreaView>
  );
}
