import { Redirect, Tabs } from 'expo-router';
import { Clock, Gauge, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDriver } from '@/context/DriverContext';

export default function DriverTabsLayout(): React.JSX.Element {
  const { isBootstrapped, isAuthorized } = useDriver();

  if (!isBootstrapped) {
    return (
      <SafeAreaView className="flex-1 bg-black items-center justify-center">
        <ActivityIndicator size="large" color="#10B981" />
        <Text className="mt-3 text-xs font-semibold text-slate-400">
          Restoring driver session...
        </Text>
      </SafeAreaView>
    );
  }

  if (!isAuthorized) {
    return <Redirect href="/" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#0A0F18',
          borderTopColor: '#1E293B',
          borderTopWidth: 1,
          height: 66,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarActiveTintColor: '#10B981',
        tabBarInactiveTintColor: '#64748B',
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Drive',
          tabBarIcon: ({ color, size }) => (
            <Gauge size={size - 2} color={color} strokeWidth={2.3} />
          ),
        }}
      />
      <Tabs.Screen
        name="route"
        options={{
          title: 'Trips',
          tabBarIcon: ({ color, size }) => (
            <Clock size={size - 2} color={color} strokeWidth={2.3} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Operator',
          tabBarIcon: ({ color, size }) => (
            <ShieldCheck size={size - 2} color={color} strokeWidth={2.3} />
          ),
        }}
      />
    </Tabs>
  );
}
