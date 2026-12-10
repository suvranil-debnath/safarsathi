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
import type { ActiveVehicle, VehicleCategory, VehicleType } from '@/types/transit';

export default function PassengerSearchScreen(): React.JSX.Element {
  const { fallbackVehicleId } = usePassenger();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [selectedType, setSelectedType] = useState<VehicleType | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory | 'all'>('all');

  const {
    data: vehicles = [],
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
  } = useVehicleSearch(origin, destination, selectedType, selectedCategory);

  const handleSelectType = useCallback((nextType: VehicleType | 'all') => {
    setSelectedType(nextType);
    if (nextType !== 'bus' && nextType !== 'minibus') {
      setSelectedCategory('all');
    }
  }, []);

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
    setSelectedCategory('all');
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
        contentContainerStyle={{ padding: 18, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
        ListHeaderComponent={
          <View className="mb-3.5">
            <RouteSearchCard
              origin={origin}
              destination={destination}
              selectedType={selectedType}
              selectedCategory={selectedCategory}
              onChangeOrigin={setOrigin}
              onChangeDestination={setDestination}
              onSelectType={handleSelectType}
              onSelectCategory={setSelectedCategory}
              onSwap={handleSwap}
              onSelectCorridor={handleSelectCorridor}
              onClear={handleClear}
            />

            <View className="flex-row items-center justify-between mt-4 px-1">
              <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Active Rides ({vehicles.length})
              </Text>
              <Pressable
                onPress={() => void refetch()}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Refresh active rides"
                className="flex-row items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-2.5 py-1 active:bg-slate-100"
              >
                <RefreshCw size={12} color="#0B1F3A" strokeWidth={2.3} />
                <Text className="text-xs font-bold text-transit-navy">Refresh</Text>
              </Pressable>
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="large" color="#0B1F3A" />
              <Text className="mt-3 text-sm font-semibold text-slate-500">
                Finding live rides...
              </Text>
            </View>
          ) : isError ? (
            <View className="bg-white rounded-3xl border border-red-200 p-7 items-center mt-2 gap-3">
              <Bus size={28} color="#DC2626" />
              <Text className="text-base font-extrabold text-transit-navy text-center">
                Unable to reach server
              </Text>
              <Text className="text-xs text-slate-600 text-center">
                {error instanceof Error
                  ? error.message
                  : 'Check your backend server connection and try again.'}
              </Text>
              <Pressable
                onPress={() => void refetch()}
                className="px-4 py-2.5 rounded-xl bg-transit-navy active:opacity-80 flex-row items-center gap-2"
              >
                <RefreshCw size={13} color="#FFFFFF" />
                <Text className="text-xs font-extrabold text-white">Retry</Text>
              </Pressable>
            </View>
          ) : (
            <View className="bg-white rounded-3xl border border-slate-200 p-8 items-center mt-2">
              <Bus size={28} color="#64748B" />
              <Text className="mt-3 text-base font-extrabold text-transit-navy">
                No rides found
              </Text>
              <Text className="mt-1 text-xs text-slate-500 text-center">
                Try another stop or tap Reset to view all live rides.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}
