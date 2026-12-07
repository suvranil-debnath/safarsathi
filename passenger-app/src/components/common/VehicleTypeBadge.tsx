import { Bus, CarFront, Ship, Truck, Zap } from 'lucide-react-native';
import React, { memo } from 'react';
import { Text, View } from 'react-native';

import { VEHICLE_TYPE_LABELS } from '@/constants/config';
import type { VehicleType } from '@/types/transit';

interface VehicleTypeBadgeProps {
  type: VehicleType;
}

const TYPE_THEMES: Record<
  VehicleType,
  { bg: string; border: string; text: string; iconColor: string }
> = {
  bus: {
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    text: 'text-blue-900',
    iconColor: '#1D4ED8',
  },
  minibus: {
    bg: 'bg-indigo-50',
    border: 'border-indigo-200',
    text: 'text-indigo-900',
    iconColor: '#4338CA',
  },
  auto: {
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-900',
    iconColor: '#047857',
  },
  magic_van: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-900',
    iconColor: '#B45309',
  },
  toto: {
    bg: 'bg-cyan-50',
    border: 'border-cyan-200',
    text: 'text-cyan-900',
    iconColor: '#0E7490',
  },
  ferry: {
    bg: 'bg-sky-50',
    border: 'border-sky-200',
    text: 'text-sky-900',
    iconColor: '#0369A1',
  },
};

export const VehicleTypeBadge = memo(function VehicleTypeBadge({
  type,
}: VehicleTypeBadgeProps) {
  const theme = TYPE_THEMES[type];
  const size = 14;

  const renderIcon = () => {
    switch (type) {
      case 'bus':
      case 'minibus':
        return <Bus size={size} color={theme.iconColor} strokeWidth={2.3} />;
      case 'auto':
        return <CarFront size={size} color={theme.iconColor} strokeWidth={2.3} />;
      case 'magic_van':
        return <Truck size={size} color={theme.iconColor} strokeWidth={2.3} />;
      case 'toto':
        return <Zap size={size} color={theme.iconColor} strokeWidth={2.3} />;
      case 'ferry':
        return <Ship size={size} color={theme.iconColor} strokeWidth={2.3} />;
    }
  };

  return (
    <View
      className={`flex-row items-center gap-1.5 rounded-full px-2.5 py-1 border ${theme.bg} ${theme.border}`}
    >
      {renderIcon()}
      <Text className={`text-xs font-bold ${theme.text}`}>
        {VEHICLE_TYPE_LABELS[type]}
      </Text>
    </View>
  );
});
