import { CheckCircle2, Radio } from 'lucide-react-native';
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

interface ContributionBarProps {
  isContributing: boolean;
  onToggleContribution: () => void;
}

export const ContributionBar = memo(function ContributionBar({
  isContributing,
  onToggleContribution,
}: ContributionBarProps) {
  return (
    <View className="bg-white border-t border-slate-200 px-5 pt-3.5 pb-5 gap-2">
      <Pressable
        onPress={onToggleContribution}
        accessibilityRole="button"
        accessibilityState={{ selected: isContributing }}
        accessibilityLabel={
          isContributing
            ? 'Stop broadcasting fallback location'
            : 'I am on this vehicle, start fallback tracking contribution'
        }
        className={`min-h-[54px] rounded-2xl px-4 flex-row items-center justify-center gap-2.5 shadow-sm ${
          isContributing
            ? 'bg-blue-600 active:bg-blue-700'
            : 'bg-transit-navy active:bg-slate-800'
        }`}
      >
        <View
          className={`w-8 h-8 rounded-xl items-center justify-center ${
            isContributing ? 'bg-blue-500' : 'bg-emerald-500/20'
          }`}
        >
          {isContributing ? (
            <CheckCircle2 size={18} color="#FFFFFF" strokeWidth={2.4} />
          ) : (
            <Radio size={18} color="#34D399" strokeWidth={2.4} />
          )}
        </View>
        <Text className="text-base font-extrabold text-white">
          {isContributing
            ? 'Broadcasting Live Relay · Tap to Leave'
            : 'I am on this vehicle'}
        </Text>
      </Pressable>

      <Text className="text-xs font-medium text-slate-500 text-center leading-4 px-2">
        {isContributing
          ? 'Fallback telemetry active (3s pings). Promoted if driver signal drops for 60s.'
          : 'Tap when aboard to help keep tracking live if driver signal drops.'}
      </Text>
    </View>
  );
});
