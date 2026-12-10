import {
  ChevronRight,
  Clock,
  Navigation,
  Radio,
} from 'lucide-react-native';
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { VehicleTypeIcon } from '@/components/common/VehicleTypeBadge';
import { VEHICLE_CATEGORY_LABELS, VEHICLE_TYPE_LABELS } from '@/constants/config';
import type { ActiveVehicle, SignalPhase } from '@/types/transit';
import { formatTime12h, isValidTime24h } from '@/utils/time';

interface VehicleResultCardProps {
  vehicle: ActiveVehicle;
  isUserContributing: boolean;
  onPress: (vehicleId: string) => void;
}

const SIGNAL_VISUALS: Record<
  SignalPhase,
  {
    bar: string;
    iconBox: string;
    iconColor: string;
  }
> = {
  live: {
    bar: 'bg-emerald-600',
    iconBox: 'bg-emerald-50 border-emerald-200',
    iconColor: '#059669',
  },
  dead_reckoning: {
    bar: 'bg-amber-500',
    iconBox: 'bg-amber-50 border-amber-200',
    iconColor: '#D97706',
  },
  handover: {
    bar: 'bg-blue-600',
    iconBox: 'bg-blue-50 border-blue-200',
    iconColor: '#2563EB',
  },
  offline: {
    bar: 'bg-slate-400',
    iconBox: 'bg-slate-100 border-slate-200',
    iconColor: '#64748B',
  },
};

export const VehicleResultCard = memo(function VehicleResultCard({
  vehicle,
  isUserContributing,
  onPress,
}: VehicleResultCardProps) {
  const signal = SIGNAL_VISUALS[vehicle.signalPhase];
  const nextStop =
    vehicle.stops.find((s) => s.positionPercent > vehicle.progressPercentage) ??
    vehicle.stops[vehicle.stops.length - 1];
  const hasSchedule =
    isValidTime24h(vehicle.departureTime) && isValidTime24h(vehicle.arrivalTime);
  const seatsLabel =
    typeof vehicle.passengerCapacity === 'number' && vehicle.passengerCapacity > 0
      ? `${vehicle.passengerCapacity} seats`
      : null;
  const isBusClass =
    vehicle.vehicleType === 'bus' || vehicle.vehicleType === 'minibus';
  const vehicleClassLabel = isBusClass
    ? `${VEHICLE_CATEGORY_LABELS[vehicle.vehicleCategory ?? 'private']} ${
        VEHICLE_TYPE_LABELS[vehicle.vehicleType]
      }`
    : VEHICLE_TYPE_LABELS[vehicle.vehicleType];

  return (
    <Pressable
      onPress={() => onPress(vehicle.id)}
      accessibilityRole="button"
      accessibilityLabel={`Open live timeline for ${vehicle.origin} to ${vehicle.destination}`}
      className="bg-white rounded-3xl border border-slate-200 p-4 mb-3 gap-3 active:bg-slate-50"
    >
      {/* Top Row matching Driver Card Identity: Icon + Start → End + Number Plate */}
      <View className="flex-row items-center justify-between gap-2.5">
        <View className="flex-row items-center gap-2.5 flex-1">
          <View
            className={`w-10 h-10 rounded-xl border items-center justify-center ${signal.iconBox}`}
          >
            <VehicleTypeIcon type={vehicle.vehicleType} size={18} color={signal.iconColor} />
          </View>
          <View className="flex-1">
            <Text
              className="text-base font-extrabold text-transit-navy tracking-tight"
              numberOfLines={1}
            >
              {vehicle.origin} → {vehicle.destination}
            </Text>
            <Text className="text-[11px] font-semibold text-slate-500 mt-0.5" numberOfLines={1}>
              {vehicleClassLabel}
              {seatsLabel ? ` · ${seatsLabel}` : ''}
              {hasSchedule
                ? ` · ${formatTime12h(vehicle.departureTime!)} → ${formatTime12h(vehicle.arrivalTime!)}`
                : ` · ${vehicle.routeCode}`}
            </Text>
          </View>
        </View>

        <View className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1">
          <Text className="text-[11px] font-bold text-slate-700">
            {vehicle.vehicleNumber}
          </Text>
        </View>
      </View>

      {/* Recessed Info Box matching Driver Card Inner Box */}
      <View className="bg-slate-50 border border-slate-200/80 rounded-2xl px-3.5 py-3 gap-2.5">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5 flex-1">
            <Navigation size={12} color="#0D9488" strokeWidth={2.4} />
            <Text className="text-xs font-bold text-slate-700 flex-1" numberOfLines={1}>
              Next: {nextStop?.name ?? vehicle.destination}
            </Text>
          </View>

          <View className="flex-row items-center gap-1">
            <Clock size={12} color="#059669" strokeWidth={2.5} />
            <Text className="text-xs font-extrabold text-emerald-700">
              {vehicle.etaMinutes}m
            </Text>
          </View>
        </View>

        <View className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
          <View
            className={`h-full rounded-full ${signal.bar}`}
            style={{
              width: `${Math.min(100, Math.max(5, vehicle.progressPercentage))}%`,
            }}
          />
        </View>
      </View>

      {/* Bottom Row */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          {isUserContributing ? (
            <View className="flex-row items-center gap-1 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
              <Radio size={11} color="#2563EB" strokeWidth={2.5} />
              <Text className="text-[11px] font-extrabold text-blue-700">
                Sharing Live
              </Text>
            </View>
          ) : null}
        </View>

        <View className="flex-row items-center gap-1 bg-slate-100 border border-slate-200 px-3 py-1 rounded-xl">
          <Text className="text-xs font-extrabold text-transit-navy">Track</Text>
          <ChevronRight size={14} color="#0B1F3A" strokeWidth={2.5} />
        </View>
      </View>
    </Pressable>
  );
});
