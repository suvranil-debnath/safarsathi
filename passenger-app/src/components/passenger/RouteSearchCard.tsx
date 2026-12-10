import {
  ArrowRight,
  ArrowUpDown,
  MapPin,
  Search,
  X,
} from 'lucide-react-native';
import React, { memo } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { VehicleTypeIcon } from '@/components/common/VehicleTypeBadge';
import { POPULAR_CORRIDORS } from '@/constants/mockRoutes';
import type { VehicleCategory, VehicleType } from '@/types/transit';

interface RouteSearchCardProps {
  origin: string;
  destination: string;
  selectedType: VehicleType | 'all';
  selectedCategory: VehicleCategory | 'all';
  onChangeOrigin: (text: string) => void;
  onChangeDestination: (text: string) => void;
  onSelectType: (type: VehicleType | 'all') => void;
  onSelectCategory: (category: VehicleCategory | 'all') => void;
  onSwap: () => void;
  onSelectCorridor: (origin: string, destination: string) => void;
  onClear: () => void;
}

const TYPE_FILTERS: { key: VehicleType | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'bus', label: 'Bus' },
  { key: 'minibus', label: 'Minibus' },
  { key: 'auto', label: 'Auto' },
  { key: 'magic_van', label: 'Magic Van' },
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
  if (type === 'all') {
    return <Search size={14} color={color} strokeWidth={2.2} />;
  }
  return <VehicleTypeIcon type={type} size={14} color={color} />;
}

export const RouteSearchCard = memo(function RouteSearchCard({
  origin,
  destination,
  selectedType,
  selectedCategory,
  onChangeOrigin,
  onChangeDestination,
  onSelectType,
  onSelectCategory,
  onSwap,
  onSelectCorridor,
  onClear,
}: RouteSearchCardProps) {
  const hasFilter =
    origin.trim().length > 0 ||
    destination.trim().length > 0 ||
    selectedType !== 'all' ||
    selectedCategory !== 'all';
  const showBusCategoryFilter =
    selectedType === 'bus' || selectedType === 'minibus';

  return (
    <View className="bg-white rounded-3xl border border-slate-200 p-5 gap-3.5">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="w-2 h-2 rounded-full bg-teal-600" />
          <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Find a Ride
          </Text>
        </View>

        {hasFilter ? (
          <Pressable
            onPress={onClear}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Reset route search"
            className="flex-row items-center gap-1 py-1 px-2.5 rounded-xl bg-slate-100 border border-slate-200 active:bg-slate-200"
          >
            <X size={12} color="#334155" strokeWidth={2.5} />
            <Text className="text-xs font-bold text-slate-700">Reset</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Recessed Start + End Inputs matching Driver Trip Editor */}
      <View className="flex-row items-center gap-2.5">
        <View className="flex-1 gap-2.5">
          <View className="flex-row items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 min-h-[48px]">
            <View className="w-3 h-3 rounded-full bg-emerald-600" />
            <TextInput
              value={origin}
              onChangeText={onChangeOrigin}
              placeholder="From (stop or area)"
              placeholderTextColor="#64748B"
              accessibilityLabel="Current location or origin stop"
              className="flex-1 text-sm font-semibold text-transit-navy py-2.5"
              returnKeyType="next"
            />
          </View>

          <View className="flex-row items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 min-h-[48px]">
            <MapPin size={15} color="#EA580C" strokeWidth={2.5} />
            <TextInput
              value={destination}
              onChangeText={onChangeDestination}
              placeholder="To (destination)"
              placeholderTextColor="#64748B"
              accessibilityLabel="Destination stop"
              className="flex-1 text-sm font-semibold text-transit-navy py-2.5"
              returnKeyType="search"
            />
          </View>
        </View>

        <Pressable
          onPress={onSwap}
          accessibilityRole="button"
          accessibilityLabel="Swap origin and destination"
          className="w-11 h-11 rounded-2xl bg-slate-50 border border-slate-200 items-center justify-center active:bg-slate-200"
        >
          <ArrowUpDown size={17} color="#0B1F3A" strokeWidth={2.2} />
        </Pressable>
      </View>

      {/* Vehicle Type Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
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

      {showBusCategoryFilter ? (
        <View className="flex-row items-center gap-2">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Bus Type:
          </Text>
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'private', label: 'Private' },
              { key: 'govt', label: 'Govt' },
            ] as const
          ).map((cat) => {
            const active = selectedCategory === cat.key;
            return (
              <Pressable
                key={cat.key}
                onPress={() => onSelectCategory(cat.key)}
                className={`px-3 py-1.5 rounded-full border ${
                  active
                    ? 'bg-teal-700 border-teal-700'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    active ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Popular Routes */}
      <View className="pt-3 border-t border-slate-100">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          Popular Routes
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
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 flex-row items-center gap-1.5 active:bg-slate-100"
            >
              <Text className="text-xs font-bold text-transit-navy">
                {corridor.origin}
              </Text>
              <ArrowRight size={12} color="#0D9488" strokeWidth={2.5} />
              <Text className="text-xs font-bold text-transit-navy">
                {corridor.destination}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
});
