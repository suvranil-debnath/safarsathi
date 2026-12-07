import { router } from 'expo-router';
import { Bus, RefreshCw } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PassengerHeader } from '@/components/common/PassengerHeader';
import { RouteSearchCard } from '@/components/passenger/RouteSearchCard';
import { VehicleResultCard } from '@/components/passenger/VehicleResultCard';
import { usePassenger } from '@/context/PassengerContext';
import { useVehicleSearch } from '@/hooks/useVehicleSearch';
import type { ActiveVehicle, VehicleType } from '@/types/transit';

export default function PassengerSearchScreen(): React.JSX.Element {
  const { fallbackVehicleId } = usePassenger();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [selectedType, setSelectedType] = useState<VehicleType | 'all'>('all');

  const { data: vehicles = [], isLoading, isRefetching, refetch } = useVehicleSearch(
    origin,
    destination,
    selectedType
  );

  const handleSwap = useCallback(() => {
    setOrigin(destination);
    setDestination(origin);
  }, [origin, destination]);

  const handleSelectCorridor = useCallback((nextOrigin: string, nextDest: string) => {
    setOrigin(nextOrigin);
    setDestination(nextDest);
  }, []);

  const handleClear = useCallback(() => {
    setOrigin('');
    setDestination('');
    setSelectedType('all');
  }, []);

  const handleOpenVehicle = useCallback((vehicleId: string) => {
    router.push({
      pathname: '/timeline/[vehicleId]',
      params: { vehicleId },
    });
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: ActiveVehicle }) => (
      <VehicleResultCard
        vehicle={item}
        isUserContributing={fallbackVehicleId === item.id}
        onPress={handleOpenVehicle}
      />
    ),
    [fallbackVehicleId, handleOpenVehicle]
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <PassengerHeader />

      <FlatList
        data={vehicles}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
        ListHeaderComponent={
          <View className="mb-4">
            <RouteSearchCard
              origin={origin}
              destination={destination}
              selectedType={selectedType}
              onChangeOrigin={setOrigin}
              onChangeDestination={setDestination}
              onSelectType={setSelectedType}
              onSwap={handleSwap}
              onSelectCorridor={handleSelectCorridor}
              onClear={handleClear}
            />

            <View className="flex-row items-center justify-between mt-5 px-1">
              <Text className="text-sm font-bold text-slate-900">
                Active Vehicles ({vehicles.length})
              </Text>
              <Pressable
                onPress={() => void refetch()}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Refresh active vehicles"
                className="flex-row items-center gap-1 py-1 px-2"
              >
                <RefreshCw size={13} color="#475569" />
                <Text className="text-xs font-semibold text-slate-600">Live Sync</Text>
              </Pressable>
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="large" color="#0F172A" />
              <Text className="mt-3 text-sm font-medium text-slate-500">
                Scanning active transit corridors...
              </Text>
            </View>
          ) : (
            <View className="bg-white rounded-2xl border border-slate-200 p-8 items-center mt-2">
              <Bus size={28} color="#64748B" />
              <Text className="mt-3 text-base font-bold text-slate-900">
                No active vehicles on this corridor
              </Text>
              <Text className="mt-1 text-xs text-slate-500 text-center">
                Try another landmark or tap Reset to view live buses, autos, magic vans, and ferries.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}
