import { Bus, CarFront, Ship, Truck } from 'lucide-react-native';
import React, { memo } from 'react';
import { Text, View } from 'react-native';

import { VEHICLE_CATEGORY_LABELS, VEHICLE_TYPE_LABELS } from '@/constants/config';
import type { VehicleCategory, VehicleType } from '@/types/transit';

interface VehicleTypeBadgeProps {
  type: VehicleType;
  category?: VehicleCategory;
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
  ferry: {
    bg: 'bg-sky-50',
    border: 'border-sky-200',
    text: 'text-sky-900',
    iconColor: '#0369A1',
  },
};

interface VehicleTypeIconProps {
  type: VehicleType;
  size?: number;
  color?: string;
}

export function VehicleTypeIcon({
  type,
  size = 14,
  color,
}: VehicleTypeIconProps): React.JSX.Element {
  const iconColor = color ?? TYPE_THEMES[type].iconColor;
  switch (type) {
    case 'bus':
    case 'minibus':
      return <Bus size={size} color={iconColor} strokeWidth={2.3} />;
    case 'auto':
      return <CarFront size={size} color={iconColor} strokeWidth={2.3} />;
    case 'magic_van':
      return <Truck size={size} color={iconColor} strokeWidth={2.3} />;
    case 'ferry':
      return <Ship size={size} color={iconColor} strokeWidth={2.3} />;
  }
}

export const VehicleTypeBadge = memo(function VehicleTypeBadge({
  type,
  category,
}: VehicleTypeBadgeProps) {
  const theme = TYPE_THEMES[type];
  const isBusClass = type === 'bus' || type === 'minibus';
  const label =
    isBusClass && category
      ? `${VEHICLE_CATEGORY_LABELS[category]} ${VEHICLE_TYPE_LABELS[type]}`
      : VEHICLE_TYPE_LABELS[type];

  return (
    <View
      className={`flex-row items-center gap-1.5 rounded-full px-2.5 py-1 border ${theme.bg} ${theme.border}`}
    >
      <VehicleTypeIcon type={type} size={14} color={theme.iconColor} />
      <Text className={`text-xs font-bold ${theme.text}`}>{label}</Text>
    </View>
  );
});
