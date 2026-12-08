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
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        right: 18,
        bottom: 20,
        zIndex: 40,
      }}
    >
      <Pressable
        onPress={onToggleContribution}
        accessibilityRole="switch"
        accessibilityState={{ checked: isContributing }}
        accessibilityLabel={
          isContributing
            ? 'Stop sharing ride location'
            : "I'm on this ride, share live location"
        }
        style={{
          shadowColor: '#0B1F3A',
          shadowOpacity: 0.22,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
        className={`min-h-[48px] rounded-full pl-3.5 pr-3 py-2 flex-row items-center gap-2.5 border ${
          isContributing
            ? 'bg-blue-600 border-blue-500 active:bg-blue-700'
            : 'bg-transit-navy border-slate-700 active:bg-slate-800'
        }`}
      >
        <View
          className={`w-7 h-7 rounded-full items-center justify-center ${
            isContributing ? 'bg-blue-500' : 'bg-emerald-500/20'
          }`}
        >
          {isContributing ? (
            <CheckCircle2 size={15} color="#FFFFFF" strokeWidth={2.5} />
          ) : (
            <Radio size={15} color="#34D399" strokeWidth={2.5} />
          )}
        </View>

        <Text className="text-xs font-extrabold text-white">
          {isContributing ? 'Sharing' : "I'm on this ride"}
        </Text>

        {/* Mini Toggle Track */}
        <View
          className={`w-9 h-5 rounded-full p-0.5 justify-center ${
            isContributing
              ? 'bg-blue-300/60 items-end'
              : 'bg-slate-600 items-start'
          }`}
        >
          <View className="w-4 h-4 rounded-full bg-white" />
        </View>
      </Pressable>
    </View>
  );
});
