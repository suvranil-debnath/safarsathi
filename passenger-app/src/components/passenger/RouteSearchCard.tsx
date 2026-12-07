import {
  ArrowRight,
  ArrowUpDown,
  Bus,
  CarFront,
  MapPin,
  Search,
  Ship,
  Truck,
  X,
  Zap,
} from 'lucide-react-native';
import React, { memo } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { POPULAR_CORRIDORS } from '@/constants/mockRoutes';
import type { VehicleType } from '@/types/transit';

interface RouteSearchCardProps {
  origin: string;
  destination: string;
  selectedType: VehicleType | 'all';
  onChangeOrigin: (text: string) => void;
  onChangeDestination: (text: string) => void;
  onSelectType: (type: VehicleType | 'all') => void;
  onSwap: () => void;
  onSelectCorridor: (origin: string, destination: string) => void;
  onClear: () => void;
}

const TYPE_FILTERS: { key: VehicleType | 'all'; label: string }[] = [
  { key: 'all', label: 'All Transit' },
  { key: 'bus', label: 'Bus' },
  { key: 'auto', label: 'Auto' },
  { key: 'magic_van', label: 'Magic Van' },
  { key: 'toto', label: 'Toto' },
  { key: 'ferry', label: 'Ferry' },
];

function FilterIcon({
  type,
  active,
}: {
  type: VehicleType | 'all';
  active: boolean;
}) {
  const color = active ? '#FFFFFF' : '#475569';
  const size = 14;
  switch (type) {
    case 'all':
      return <Search size={size} color={color} strokeWidth={2.2} />;
    case 'bus':
    case 'minibus':
      return <Bus size={size} color={color} strokeWidth={2.2} />;
    case 'auto':
      return <CarFront size={size} color={color} strokeWidth={2.2} />;
    case 'magic_van':
      return <Truck size={size} color={color} strokeWidth={2.2} />;
    case 'toto':
      return <Zap size={size} color={color} strokeWidth={2.2} />;
    case 'ferry':
      return <Ship size={size} color={color} strokeWidth={2.2} />;
  }
}

export const RouteSearchCard = memo(function RouteSearchCard({
  origin,
  destination,
  selectedType,
  onChangeOrigin,
  onChangeDestination,
  onSelectType,
  onSwap,
  onSelectCorridor,
  onClear,
}: RouteSearchCardProps) {
  const hasFilter =
    origin.trim().length > 0 ||
    destination.trim().length > 0 ||
    selectedType !== 'all';

  return (
    <View className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-sm">
      <View className="flex-row items-center justify-between mb-4">
        <View className="flex-row items-center gap-2">
          <View className="w-2 h-2 rounded-full bg-teal-600" />
          <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Plan Your Corridor
          </Text>
        </View>

        {hasFilter ? (
          <Pressable
            onPress={onClear}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Reset route search"
            className="flex-row items-center gap-1 py-1.5 px-2.5 rounded-full bg-slate-100 border border-slate-200 active:bg-slate-200"
          >
            <X size={12} color="#334155" strokeWidth={2.5} />
            <Text className="text-xs font-bold text-slate-700">Reset</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Origin + Destination paired with visual route connector */}
      <View className="flex-row items-center gap-3">
        <View className="items-center justify-between py-3.5 w-5">
          <View className="w-3.5 h-3.5 rounded-full bg-emerald-600 border-2 border-emerald-200" />
          <View className="w-0.5 h-8 bg-slate-300 my-1" />
          <MapPin size={16} color="#EA580C" strokeWidth={2.5} />
        </View>

        <View className="flex-1 gap-3">
          <View className="bg-slate-50 border border-slate-200 rounded-2xl px-3.5 min-h-[48px] justify-center">
            <TextInput
              value={origin}
              onChangeText={onChangeOrigin}
              placeholder="Current stop or landmark (e.g. Howrah)"
              placeholderTextColor="#64748B"
              accessibilityLabel="Current location or origin stop"
              className="text-sm font-semibold text-slate-900 py-2.5"
              returnKeyType="next"
            />
          </View>

          <View className="bg-slate-50 border border-slate-200 rounded-2xl px-3.5 min-h-[48px] justify-center">
            <TextInput
              value={destination}
              onChangeText={onChangeDestination}
              placeholder="Destination stop (e.g. Salt Lake Sec V)"
              placeholderTextColor="#64748B"
              accessibilityLabel="Destination stop"
              className="text-sm font-semibold text-slate-900 py-2.5"
              returnKeyType="search"
            />
          </View>
        </View>

        <Pressable
          onPress={onSwap}
          accessibilityRole="button"
          accessibilityLabel="Swap origin and destination"
          className="w-11 h-11 rounded-2xl bg-slate-100 border border-slate-200 items-center justify-center active:bg-slate-200"
        >
          <ArrowUpDown size={18} color="#0B1F3A" strokeWidth={2.2} />
        </Pressable>
      </View>

      {/* Vehicle Mode Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mt-4"
        contentContainerStyle={{ gap: 8 }}
      >
        {TYPE_FILTERS.map((item) => {
          const active = selectedType === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => onSelectType(item.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full border flex-row items-center gap-1.5 ${
                active
                  ? 'bg-transit-navy border-transit-navy'
                  : 'bg-slate-50 border-slate-200 active:bg-slate-100'
              }`}
            >
              <FilterIcon type={item.key} active={active} />
              <Text
                className={`text-xs font-bold ${
                  active ? 'text-white' : 'text-slate-700'
                }`}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Popular Corridors */}
      <View className="mt-3.5 pt-3 border-t border-slate-100">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          Popular Corridors
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {POPULAR_CORRIDORS.map((corridor) => (
            <Pressable
              key={`${corridor.origin}-${corridor.destination}`}
              onPress={() => onSelectCorridor(corridor.origin, corridor.destination)}
              accessibilityRole="button"
              accessibilityLabel={`Filter ${corridor.origin} to ${corridor.destination}`}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-teal-50/70 border border-teal-200/80 flex-row items-center gap-1.5 active:bg-teal-100"
            >
              <Text className="text-xs font-semibold text-teal-950">
                {corridor.origin}
              </Text>
              <ArrowRight size={12} color="#0D9488" strokeWidth={2.5} />
              <Text className="text-xs font-semibold text-teal-950">
                {corridor.destination}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
});
