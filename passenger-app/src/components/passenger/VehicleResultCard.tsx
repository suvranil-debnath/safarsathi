import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Clock,
  Navigation,
  Radio,
  Users,
} from 'lucide-react-native';
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { VehicleTypeBadge } from '@/components/common/VehicleTypeBadge';
import type { ActiveVehicle, SignalPhase } from '@/types/transit';

interface VehicleResultCardProps {
  vehicle: ActiveVehicle;
  isUserContributing: boolean;
  onPress: (vehicleId: string) => void;
}

const SIGNAL_STYLES: Record<
  SignalPhase,
  {
    label: string;
    bg: string;
    text: string;
    bar: string;
    accentStrip: string;
    iconColor: string;
  }
> = {
  live: {
    label: 'Live GPS',
    bg: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-800',
    bar: 'bg-emerald-600',
    accentStrip: 'bg-emerald-500',
    iconColor: '#059669',
  },
  dead_reckoning: {
    label: 'Projected',
    bg: 'bg-amber-50 border-amber-200',
    text: 'text-amber-900',
    bar: 'bg-amber-500',
    accentStrip: 'bg-amber-500',
    iconColor: '#D97706',
  },
  handover: {
    label: 'Crowd Relay',
    bg: 'bg-blue-50 border-blue-200',
    text: 'text-blue-900',
    bar: 'bg-blue-600',
    accentStrip: 'bg-blue-600',
    iconColor: '#2563EB',
  },
  offline: {
    label: 'Cached',
    bg: 'bg-slate-100 border-slate-200',
    text: 'text-slate-700',
    bar: 'bg-slate-500',
    accentStrip: 'bg-slate-400',
    iconColor: '#64748B',
  },
};

export const VehicleResultCard = memo(function VehicleResultCard({
  vehicle,
  isUserContributing,
  onPress,
}: VehicleResultCardProps) {
  const signal = SIGNAL_STYLES[vehicle.signalPhase];
  const nextStop =
    vehicle.stops.find((s) => s.positionPercent > vehicle.progressPercentage) ??
    vehicle.stops[vehicle.stops.length - 1];

  return (
    <Pressable
      onPress={() => onPress(vehicle.id)}
      accessibilityRole="button"
      accessibilityLabel={`Open live timeline for ${vehicle.routeCode} from ${vehicle.origin} to ${vehicle.destination}`}
      className="bg-white rounded-3xl border border-slate-200/90 mb-3.5 overflow-hidden flex-row active:bg-slate-50 shadow-sm"
    >
      {/* Signal status left accent bar */}
      <View className={`w-1.5 ${signal.accentStrip}`} />

      <View className="flex-1 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2 flex-wrap flex-1">
            <View className="bg-transit-navy rounded-xl px-3 py-1">
              <Text className="text-xs font-extrabold text-white tracking-wide">
                {vehicle.routeCode}
              </Text>
            </View>
            <VehicleTypeBadge type={vehicle.vehicleType} />
          </View>

          <View
            className={`flex-row items-center gap-1.5 rounded-full border px-2.5 py-1 ${signal.bg}`}
          >
            {vehicle.signalPhase === 'dead_reckoning' ? (
              <AlertTriangle size={12} color={signal.iconColor} strokeWidth={2.5} />
            ) : (
              <Radio size={12} color={signal.iconColor} strokeWidth={2.5} />
            )}
            <Text className={`text-[11px] font-extrabold ${signal.text}`}>
              {signal.label}
            </Text>
          </View>
        </View>

        <View className="mt-3.5 flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <View className="flex-row items-center gap-1.5 flex-wrap">
              <Text className="text-base font-extrabold text-slate-900">
                {vehicle.origin}
              </Text>
              <ArrowRight size={14} color="#64748B" strokeWidth={2.5} />
              <Text className="text-base font-extrabold text-slate-900">
                {vehicle.destination}
              </Text>
            </View>

            <View className="flex-row items-center gap-1.5 mt-1.5">
              <Navigation size={12} color="#0D9488" strokeWidth={2.4} />
              <Text className="text-xs font-semibold text-slate-600" numberOfLines={1}>
                Next: {nextStop?.name ?? vehicle.destination} · {vehicle.vehicleNumber}
              </Text>
            </View>
          </View>

          <View className="bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 items-center min-w-[74px]">
            <View className="flex-row items-center gap-1">
              <Clock size={12} color="#059669" strokeWidth={2.5} />
              <Text className="text-base font-extrabold text-slate-900">
                {vehicle.etaMinutes}m
              </Text>
            </View>
            <Text className="text-[11px] font-bold text-slate-500 mt-0.5">
              {vehicle.progressPercentage}%
            </Text>
          </View>
        </View>

        <View className="mt-3.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <View
            className={`h-full rounded-full ${signal.bar}`}
            style={{ width: `${Math.min(100, Math.max(5, vehicle.progressPercentage))}%` }}
          />
        </View>

        <View className="mt-3.5 pt-3 border-t border-slate-100 flex-row items-center justify-between">
          <View className="flex-row items-center gap-2.5 flex-wrap">
            <View className="flex-row items-center gap-1.5">
              <Users size={13} color="#475569" strokeWidth={2.2} />
              <Text className="text-xs font-semibold text-slate-600">
                {vehicle.passengerContributors} riders verifying
              </Text>
            </View>

            {isUserContributing ? (
              <View className="flex-row items-center gap-1 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                <Radio size={11} color="#2563EB" strokeWidth={2.5} />
                <Text className="text-[11px] font-extrabold text-blue-700">
                  You are emitting
                </Text>
              </View>
            ) : null}
          </View>

          <View className="flex-row items-center gap-0.5 bg-blue-50 px-2.5 py-1 rounded-full">
            <Text className="text-xs font-bold text-blue-700">Track</Text>
            <ChevronRight size={14} color="#1D4ED8" strokeWidth={2.5} />
          </View>
        </View>
      </View>
    </Pressable>
  );
});
