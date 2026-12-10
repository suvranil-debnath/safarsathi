import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Bus,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react-native';
import React, { memo, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { searchExistingRoutesCatalog } from '@/services/driverAuthService';
import type { RouteCatalogOption } from '@/types/driver';

interface ExistingRoutePickerProps {
  selectedCatalogKey?: string;
  selectedExistingRouteId?: string;
  onSelectRoute: (route: RouteCatalogOption) => void;
  onClearSelection?: () => void;
}

export const ExistingRoutePicker = memo(function ExistingRoutePicker({
  selectedCatalogKey,
  selectedExistingRouteId,
  onSelectRoute,
  onClearSelection,
}: ExistingRoutePickerProps) {
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setSubmittedQuery('');
      return;
    }
    const timer = setTimeout(() => {
      setSubmittedQuery(trimmed);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const handleTriggerSearch = () => {
    const trimmed = searchInput.trim();
    setSubmittedQuery(trimmed);
  };

  const hasQuery = submittedQuery.length >= 1;

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['route-catalog', submittedQuery],
    queryFn: () => searchExistingRoutesCatalog(submittedQuery, 40),
    enabled: hasQuery,
    staleTime: 60_000,
    retry: false,
  });

  const routes = data?.routes ?? [];

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Search existing routes
        </Text>
        {(selectedCatalogKey || selectedExistingRouteId) && onClearSelection ? (
          <Pressable
            onPress={onClearSelection}
            hitSlop={6}
            className="flex-row items-center gap-1 rounded-lg bg-slate-800 px-2 py-1"
          >
            <X size={11} color="#94A3B8" />
            <Text className="text-[11px] font-bold text-slate-300">Clear</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Search Bar + Explicit Search Button */}
      <View className="flex-row items-center gap-2">
        <View className="flex-1 flex-row items-center gap-2.5 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[46px]">
          <Search size={16} color="#38BDF8" strokeWidth={2.3} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmitEditing={handleTriggerSearch}
            returnKeyType="search"
            placeholder="Search route #, Howrah, Sealdah..."
            placeholderTextColor="#64748B"
            autoCorrect={false}
            className="flex-1 text-sm font-semibold text-white py-2"
          />
          {searchInput.length > 0 ? (
            <Pressable
              onPress={() => {
                setSearchInput('');
                setSubmittedQuery('');
              }}
              hitSlop={8}
              accessibilityLabel="Clear route search"
              className="w-7 h-7 rounded-lg bg-slate-800 items-center justify-center"
            >
              <X size={13} color="#94A3B8" />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={handleTriggerSearch}
          disabled={searchInput.trim().length === 0 || isFetching}
          accessibilityRole="button"
          accessibilityLabel="Search routes"
          className={`min-h-[46px] px-4 rounded-2xl items-center justify-center ${
            searchInput.trim().length > 0
              ? 'bg-emerald-600 active:bg-emerald-700'
              : 'bg-slate-800 border border-slate-700'
          }`}
        >
          {isFetching ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text
              className={`text-xs font-extrabold ${
                searchInput.trim().length > 0 ? 'text-white' : 'text-slate-400'
              }`}
            >
              Search
            </Text>
          )}
        </Pressable>
      </View>

      {/* Prompt before any search */}
      {!hasQuery ? (
        <View className="py-4 px-4 bg-oled-elevated rounded-2xl border border-slate-800">
          <Text className="text-xs font-semibold text-slate-400 text-center leading-5">
            Type a route number (e.g. 12, S-12, AC-9) or any stop name to search
            existing routes.
          </Text>
        </View>
      ) : (
        <>
          {/* Error State */}
          {error ? (
            <View className="rounded-2xl bg-red-950/70 border border-red-700/80 p-3.5 gap-2">
              <View className="flex-row items-center gap-2">
                <AlertCircle size={15} color="#FCA5A5" />
                <Text className="flex-1 text-xs font-bold text-red-200">
                  {error instanceof Error
                    ? error.message
                    : 'Unable to load route list from server.'}
                </Text>
              </View>
              <Pressable
                onPress={() => void refetch()}
                className="self-start flex-row items-center gap-1.5 rounded-xl bg-red-900/60 border border-red-600/60 px-3 py-1.5"
              >
                <RefreshCw size={12} color="#FCA5A5" />
                <Text className="text-xs font-bold text-red-100">Retry</Text>
              </Pressable>
            </View>
          ) : isLoading ? (
            <View className="py-6 items-center justify-center gap-2 bg-oled-elevated rounded-2xl border border-slate-800">
              <ActivityIndicator color="#10B981" />
              <Text className="text-xs font-semibold text-slate-400">
                Searching routes for &quot;{submittedQuery}&quot;...
              </Text>
            </View>
          ) : routes.length === 0 ? (
            <View className="py-5 px-4 items-center justify-center bg-oled-elevated rounded-2xl border border-slate-800">
              <Text className="text-xs font-bold text-slate-300 text-center">
                No matching route found for &quot;{submittedQuery}&quot;. Try
                another keyword or tap New Route.
              </Text>
            </View>
          ) : (
            <ScrollView
              nestedScrollEnabled
              style={{ maxHeight: 270 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {routes.map((item) => {
                const isSelected = Boolean(
                  (selectedExistingRouteId &&
                    item.existingRouteId === selectedExistingRouteId) ||
                    (selectedCatalogKey && item.catalogKey === selectedCatalogKey)
                );
                const showBadge =
                  item.source === 'existing' ||
                  (item.activeVehicleCount ?? 0) > 0;

                return (
                  <Pressable
                    key={`${item.catalogKey}-${item.existingRouteId ?? 'cat'}`}
                    onPress={() => onSelectRoute(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Select route ${item.routeLabel} from ${item.origin} to ${item.destination}`}
                    className={`rounded-2xl p-3.5 border ${
                      isSelected
                        ? 'bg-emerald-950/50 border-emerald-500'
                        : 'bg-oled-elevated border-slate-800 active:bg-slate-800'
                    }`}
                  >
                    <View className="flex-row items-center justify-between gap-2 mb-1.5">
                      <View className="flex-row items-center gap-1.5 flex-wrap flex-1">
                        <View className="flex-row items-center gap-1 rounded-lg bg-sky-500/15 border border-sky-500/40 px-2 py-0.5">
                          <Bus size={11} color="#38BDF8" />
                          <Text className="text-[11px] font-extrabold text-sky-300">
                            {item.routeNumber &&
                            item.routeNumber.toLowerCase() !== 'unnumbered'
                              ? `Route ${item.routeLabel}`
                              : 'Special'}
                          </Text>
                        </View>

                        {showBadge ? (
                          <View className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5">
                            <Text className="text-[10px] font-extrabold text-emerald-300">
                              {item.activeVehicleCount
                                ? `${item.activeVehicleCount} Active`
                                : 'Driver Added'}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {isSelected ? (
                        <CheckCircle2 size={16} color="#10B981" strokeWidth={2.4} />
                      ) : null}
                    </View>

                    <View className="flex-row items-center gap-1.5 flex-wrap">
                      <MapPin size={12} color="#10B981" />
                      <Text className="text-sm font-extrabold text-white flex-1">
                        {item.origin} → {item.destination}
                      </Text>
                    </View>

                    {item.intermediateStops.length > 0 ? (
                      <Text
                        className="text-[11px] font-medium text-slate-400 mt-1"
                        numberOfLines={1}
                      >
                        Via {item.intermediateStops.slice(0, 5).join(' · ')}
                        {item.intermediateStops.length > 5
                          ? ` (+${item.intermediateStops.length - 5} stops)`
                          : ''}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </>
      )}
    </View>
  );
});
