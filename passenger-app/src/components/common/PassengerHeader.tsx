import { Compass, Radio } from 'lucide-react-native';
import React, { memo } from 'react';
import { Text, View } from 'react-native';

import { usePassenger } from '@/context/PassengerContext';

export const PassengerHeader = memo(function PassengerHeader() {
  const { fallbackVehicleId } = usePassenger();

  return (
    <View className="px-[18px] pt-3 pb-1 flex-row items-center justify-between gap-3">
      <View className="flex-row items-center gap-3 flex-1">
        <View className="w-10 h-10 rounded-2xl bg-transit-navy items-center justify-center">
          <Compass size={20} color="#2DD4BF" strokeWidth={2.3} />
        </View>
        <Text className="text-2xl font-extrabold tracking-tight text-transit-navy">
          SafarSathi
        </Text>
      </View>

      {fallbackVehicleId ? (
        <View className="flex-row items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1.5">
          <Radio size={13} color="#2563EB" strokeWidth={2.4} />
          <Text className="text-xs font-extrabold text-blue-700">Sharing Live</Text>
        </View>
      ) : null}
    </View>
  );
});
