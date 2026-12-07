import { Compass, Radio, ShieldCheck } from 'lucide-react-native';
import React, { memo } from 'react';
import { Text, View } from 'react-native';

import { usePassenger } from '@/context/PassengerContext';

export const PassengerHeader = memo(function PassengerHeader() {
  const { deviceUuid, fallbackVehicleId } = usePassenger();
  const shortUuid = deviceUuid ? deviceUuid.slice(0, 8).toUpperCase() : '--------';

  return (
    <View className="px-5 pt-3.5 pb-4 bg-transit-navy border-b border-slate-800 flex-row items-center justify-between gap-3">
      <View className="flex-row items-center gap-3 flex-1">
        <View className="w-11 h-11 rounded-2xl bg-teal-500/20 border border-teal-400/40 items-center justify-center">
          <Compass size={22} color="#2DD4BF" strokeWidth={2.3} />
        </View>
        <View className="flex-1">
          <Text className="text-xl font-extrabold tracking-tight text-white">
            SafarSathi
          </Text>
          <View className="flex-row items-center gap-1.5 mt-0.5">
            <ShieldCheck size={12} color="#34D399" strokeWidth={2.4} />
            <Text className="text-xs font-medium text-slate-300">
              Zero-Login · ID {shortUuid}
            </Text>
          </View>
        </View>
      </View>

      {fallbackVehicleId ? (
        <View className="flex-row items-center gap-1.5 rounded-full bg-blue-500/20 border border-blue-400/50 px-3 py-1.5">
          <Radio size={13} color="#60A5FA" strokeWidth={2.4} />
          <Text className="text-xs font-bold text-blue-200">Relay Active</Text>
        </View>
      ) : (
        <View className="flex-row items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1.5">
          <View className="w-2 h-2 rounded-full bg-emerald-400" />
          <Text className="text-xs font-bold text-emerald-200">Live</Text>
        </View>
      )}
    </View>
  );
});
