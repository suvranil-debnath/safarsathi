import { useMutation } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExistingRoutePicker } from '@/components/ExistingRoutePicker';
import { useDriver } from '@/context/DriverContext';
import {
  formatScheduleDuration,
  formatTime12h,
  validateTripInput,
  type TripFormInput,
} from '@/services/driverAuthService';
import type { DriverTrip, RouteCatalogOption } from '@/types/driver';

export default function DriverTripsTab(): React.JSX.Element {
  const { session, saveTrip, removeTrip } = useDriver();

  const [isEditing, setIsEditing] = useState(false);
  const [editingTripId, setEditingTripId] = useState<string | undefined>(undefined);
  const [routeMode, setRouteMode] = useState<'existing' | 'new'>('existing');
  const [catalogKey, setCatalogKey] = useState<string | undefined>(undefined);
  const [existingRouteId, setExistingRouteId] = useState<string | undefined>(undefined);
  const [departureTime, setDepartureTime] = useState('07:30');
  const [arrivalTime, setArrivalTime] = useState('08:45');
  const [routeLabel, setRouteLabel] = useState(session?.routeLabel ?? '');
  const [startStop, setStartStop] = useState('');
  const [intermediateStops, setIntermediateStops] = useState<string[]>(['']);
  const [dropoffStop, setDropoffStop] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const sortedTrips = useMemo(() => {
    const list = session?.trips ?? [];
    return [...list].sort((a, b) => a.departureTime.localeCompare(b.departureTime));
  }, [session?.trips]);

  const openEditTrip = useCallback((trip: DriverTrip) => {
    setEditingTripId(trip.id);
    setRouteMode(trip.catalogKey || trip.existingRouteId ? 'existing' : 'new');
    setCatalogKey(trip.catalogKey);
    setExistingRouteId(trip.existingRouteId);
    setDepartureTime(trip.departureTime);
    setArrivalTime(trip.arrivalTime);
    setRouteLabel(trip.routeLabel);
    setStartStop(trip.startStop);
    setIntermediateStops(
      trip.intermediateStops.length ? trip.intermediateStops : ['']
    );
    setDropoffStop(trip.dropoffStop);
    setErrorMsg(null);
    setIsEditing(true);
  }, []);

  const openNewTrip = useCallback(() => {
    setEditingTripId(undefined);
    setRouteMode('existing');
    setCatalogKey(undefined);
    setExistingRouteId(undefined);
    setDepartureTime('10:00');
    setArrivalTime('11:15');
    setRouteLabel('');
    setStartStop('');
    setIntermediateStops(['']);
    setDropoffStop('');
    setErrorMsg(null);
    setIsEditing(true);
  }, []);

  const handleSelectExistingRoute = useCallback((item: RouteCatalogOption) => {
    setCatalogKey(item.catalogKey || undefined);
    setExistingRouteId(item.existingRouteId || undefined);
    setRouteLabel(item.routeLabel);
    setStartStop(item.origin);
    setIntermediateStops(
      item.intermediateStops.length > 0 ? [...item.intermediateStops] : ['']
    );
    setDropoffStop(item.destination);
    setErrorMsg(null);
  }, []);

  const handleClearExistingRoute = useCallback(() => {
    setCatalogKey(undefined);
    setExistingRouteId(undefined);
    setRouteLabel('');
    setStartStop('');
    setIntermediateStops(['']);
    setDropoffStop('');
  }, []);

  const handleApplyReturnFromLastTrip = useCallback(() => {
    const latestTrip = sortedTrips[sortedTrips.length - 1];
    if (!latestTrip) return;
    setRouteMode('new');
    setCatalogKey(undefined);
    setExistingRouteId(undefined);
    setRouteLabel(latestTrip.routeLabel);
    setStartStop(latestTrip.dropoffStop);
    setIntermediateStops(
      latestTrip.intermediateStops.length
        ? [...latestTrip.intermediateStops].reverse()
        : ['']
    );
    setDropoffStop(latestTrip.startStop);
    setErrorMsg(null);
  }, [sortedTrips]);

  const handleReverseStops = useCallback(() => {
    setStartStop(dropoffStop);
    setDropoffStop(startStop);
    setIntermediateStops((prev) => [...prev].reverse());
    setCatalogKey(undefined);
    setExistingRouteId(undefined);
    setErrorMsg(null);
  }, [dropoffStop, startStop]);

  const saveMutation = useMutation({
    mutationFn: ({
      payload,
      targetId,
    }: {
      payload: TripFormInput;
      targetId?: string;
    }) => saveTrip(payload, targetId),
    onSuccess: () => {
      setIsEditing(false);
      setSavedBanner(
        editingTripId ? 'Trip updated in your schedule.' : 'New trip added to schedule.'
      );
      setTimeout(() => setSavedBanner(null), 3000);
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save trip to database.'
      );
    },
  });

  const handleMoveStop = useCallback((index: number, dir: -1 | 1) => {
    setIntermediateStops((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setCatalogKey(undefined);
    setExistingRouteId(undefined);
  }, []);

  const handleSaveTrip = useCallback(() => {
    if (
      routeMode === 'existing' &&
      !catalogKey &&
      !existingRouteId &&
      startStop.trim().length < 2
    ) {
      setErrorMsg(
        'Select an existing bus route from the list or switch to New Route.'
      );
      return;
    }

    const payload: TripFormInput = {
      departureTime,
      arrivalTime,
      routeLabel,
      startStop,
      intermediateStops,
      dropoffStop,
      catalogKey,
      existingRouteId,
    };

    const validation = validateTripInput(payload);
    if (!validation.valid) {
      setErrorMsg(
        Object.values(validation.errors)[0] ?? 'Please check your trip details.'
      );
      return;
    }

    setErrorMsg(null);
    saveMutation.mutate({ payload, targetId: editingTripId });
  }, [
    routeMode,
    catalogKey,
    existingRouteId,
    departureTime,
    arrivalTime,
    routeLabel,
    startStop,
    intermediateStops,
    dropoffStop,
    editingTripId,
    saveMutation,
  ]);

  const handleDeleteTrip = useCallback(
    (tripId: string, label: string) => {
      if (!session || session.trips.length <= 1) return;
      Alert.alert('Delete Trip?', `Remove "${label}" from your schedule?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void removeTrip(tripId)
              .then(() => {
                setIsEditing(false);
              })
              .catch((err) => {
                setErrorMsg(
                  err instanceof Error
                    ? err.message
                    : 'Failed to delete trip from database.'
                );
              });
          },
        },
      ]);
    },
    [session, removeTrip]
  );

  const bannerError =
    errorMsg ??
    (saveMutation.error instanceof Error ? saveMutation.error.message : null);

  if (!isEditing) {
    return (
      <SafeAreaView className="flex-1 bg-black" edges={['top']}>
        <ScrollView
          className="flex-1 bg-black"
          contentContainerStyle={{ padding: 18, paddingBottom: 36, gap: 14 }}
        >
          {/* List Header */}
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1">
              <Text className="text-2xl font-extrabold text-white tracking-tight">
                My Trips
              </Text>
              <Text className="text-xs text-slate-400 mt-1">
                Tap a trip to edit its time or stops.
              </Text>
            </View>

            <Pressable
              onPress={openNewTrip}
              accessibilityRole="button"
              accessibilityLabel="Add new trip to schedule"
              className="min-h-[44px] px-4 rounded-2xl bg-emerald-600 active:bg-emerald-700 flex-row items-center gap-1.5"
            >
              <Plus size={16} color="#FFFFFF" strokeWidth={2.5} />
              <Text className="text-xs font-extrabold text-white">Add Trip</Text>
            </Pressable>
          </View>

          {savedBanner ? (
            <View className="rounded-2xl bg-emerald-950/80 border border-emerald-600 px-4 py-3 flex-row items-center gap-2">
              <CheckCircle2 size={16} color="#34D399" />
              <Text className="text-xs font-bold text-emerald-200">
                {savedBanner}
              </Text>
            </View>
          ) : null}

          {/* Trip Cards List */}
          <View className="gap-3">
            {sortedTrips.map((trip, index) => {
              const duration = formatScheduleDuration(
                trip.departureTime,
                trip.arrivalTime
              );
              return (
                <Pressable
                  key={trip.id}
                  onPress={() => openEditTrip(trip)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit trip ${formatTime12h(trip.departureTime)} from ${trip.startStop} to ${trip.dropoffStop}`}
                  className="bg-oled-surface border border-oled-border rounded-3xl p-4 active:bg-slate-900"
                >
                  <View className="flex-row items-center justify-between gap-2 mb-3">
                    <View className="flex-row items-center gap-2">
                      <View className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
                        <Clock size={16} color="#10B981" strokeWidth={2.3} />
                      </View>
                      <View>
                        <Text className="text-base font-extrabold text-white">
                          {formatTime12h(trip.departureTime)} →{' '}
                          {formatTime12h(trip.arrivalTime)}
                        </Text>
                        <Text className="text-[11px] font-semibold text-slate-400">
                          Trip #{index + 1}
                          {duration ? ` · ${duration}` : ''}
                          {trip.routeLabel ? ` · ${trip.routeLabel}` : ''}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-1 rounded-xl bg-oled-elevated border border-slate-700 px-3 py-1.5">
                      <Pencil size={12} color="#38BDF8" />
                      <Text className="text-xs font-bold text-sky-300">Edit</Text>
                    </View>
                  </View>

                  <View className="bg-oled-elevated border border-slate-800 rounded-2xl px-3.5 py-3 gap-1.5">
                    <View className="flex-row items-center gap-2 flex-wrap">
                      <View className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <Text className="text-sm font-extrabold text-white">
                        {trip.startStop}
                      </Text>
                      <ArrowRight size={14} color="#64748B" strokeWidth={2.4} />
                      <MapPin size={13} color="#F59E0B" strokeWidth={2.4} />
                      <Text className="text-sm font-extrabold text-white">
                        {trip.dropoffStop}
                      </Text>
                    </View>

                    {trip.intermediateStops.length > 0 ? (
                      <Text
                        className="text-xs font-medium text-slate-400 pl-4"
                        numberOfLines={1}
                      >
                        Via {trip.intermediateStops.join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={openNewTrip}
            className="min-h-[50px] rounded-2xl border border-dashed border-slate-600 bg-oled-surface flex-row items-center justify-center gap-2 active:bg-slate-900"
          >
            <Plus size={16} color="#38BDF8" strokeWidth={2.5} />
            <Text className="text-sm font-extrabold text-sky-300">
              Add New Trip
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const tripDuration = formatScheduleDuration(departureTime, arrivalTime);

  return (
    <SafeAreaView className="flex-1 bg-black" edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ padding: 18, paddingBottom: 36, gap: 14 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center justify-between">
            <Pressable
              onPress={() => {
                setErrorMsg(null);
                setIsEditing(false);
              }}
              hitSlop={10}
              className="flex-row items-center gap-2 py-2 px-3 rounded-xl bg-oled-surface border border-oled-border active:bg-slate-900"
            >
              <ArrowLeft size={16} color="#E2E8F0" strokeWidth={2.3} />
              <Text className="text-xs font-bold text-slate-200">
                Back
              </Text>
            </Pressable>

            <Text className="text-sm font-extrabold text-white">
              {editingTripId ? 'Edit Trip' : 'New Trip'}
            </Text>
          </View>

          {bannerError ? (
            <View className="rounded-2xl bg-red-950/80 border border-red-700 px-4 py-3">
              <Text className="text-xs font-bold text-red-200">{bannerError}</Text>
            </View>
          ) : null}

          {/* Timing Card */}
          <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-3.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                Timing (24h)
              </Text>
              {tripDuration ? (
                <View className="rounded-full bg-oled-elevated border border-slate-700 px-2.5 py-0.5">
                  <Text className="text-[11px] font-bold text-emerald-300">
                    {tripDuration}
                  </Text>
                </View>
              ) : null}
            </View>

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="text-xs font-bold uppercase text-slate-300 mb-1.5">
                  Leaves ({formatTime12h(departureTime)})
                </Text>
                <View className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[50px]">
                  <Clock size={15} color="#10B981" />
                  <TextInput
                    value={departureTime}
                    onChangeText={setDepartureTime}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    placeholder="07:30"
                    placeholderTextColor="#64748B"
                    className="flex-1 text-base font-extrabold text-white py-2"
                  />
                </View>
              </View>

              <View className="flex-1">
                <Text className="text-xs font-bold uppercase text-slate-300 mb-1.5">
                  Arrives ({formatTime12h(arrivalTime)})
                </Text>
                <View className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[50px]">
                  <Clock size={15} color="#F59E0B" />
                  <TextInput
                    value={arrivalTime}
                    onChangeText={setArrivalTime}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    placeholder="08:45"
                    placeholderTextColor="#64748B"
                    className="flex-1 text-base font-extrabold text-white py-2"
                  />
                </View>
              </View>
            </View>
          </View>

          {/* Route Selection + Start, Intermediate & End Stops Card */}
          <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-4">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                Route & Stops
              </Text>
              {(startStop.trim().length > 0 || dropoffStop.trim().length > 0) ? (
                <Pressable
                  onPress={handleReverseStops}
                  hitSlop={6}
                  className="flex-row items-center gap-1 rounded-xl bg-oled-elevated border border-slate-700 px-2.5 py-1.5"
                >
                  <ArrowUpDown size={12} color="#38BDF8" />
                  <Text className="text-[11px] font-bold text-sky-300">
                    Reverse
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View className="flex-row bg-oled-elevated border border-slate-700 rounded-2xl p-1">
              <Pressable
                onPress={() => {
                  setRouteMode('existing');
                  setErrorMsg(null);
                }}
                accessibilityRole="button"
                className={`flex-1 py-2.5 rounded-xl items-center justify-center ${
                  routeMode === 'existing' ? 'bg-emerald-600' : ''
                }`}
              >
                <Text
                  className={`text-xs font-extrabold ${
                    routeMode === 'existing' ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  Existing Route
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setRouteMode('new');
                  setCatalogKey(undefined);
                  setExistingRouteId(undefined);
                  setErrorMsg(null);
                }}
                accessibilityRole="button"
                className={`flex-1 py-2.5 rounded-xl items-center justify-center ${
                  routeMode === 'new' ? 'bg-sky-600' : ''
                }`}
              >
                <Text
                  className={`text-xs font-extrabold ${
                    routeMode === 'new' ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  New Route
                </Text>
              </Pressable>
            </View>

            {!editingTripId && sortedTrips.length > 0 ? (
              <Pressable
                onPress={handleApplyReturnFromLastTrip}
                className="flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-oled-elevated px-3 py-2"
              >
                <ArrowUpDown size={12} color="#34D399" />
                <Text className="text-xs font-bold text-emerald-300">
                  Return Trip ({sortedTrips[sortedTrips.length - 1].dropoffStop} →{' '}
                  {sortedTrips[sortedTrips.length - 1].startStop})
                </Text>
              </Pressable>
            ) : null}

            {routeMode === 'existing' ? (
              <ExistingRoutePicker
                selectedCatalogKey={catalogKey}
                selectedExistingRouteId={existingRouteId}
                onSelectRoute={handleSelectExistingRoute}
                onClearSelection={handleClearExistingRoute}
              />
            ) : null}

            {(routeMode === 'new' ||
              Boolean(startStop.trim()) ||
              Boolean(dropoffStop.trim())) ? (
              <View className="gap-4 pt-1 border-t border-slate-800/80">
                <View>
                  <Text className="text-xs font-bold uppercase text-slate-300 mb-2">
                    Start Stop
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[48px]">
                    <View className="w-3 h-3 rounded-full bg-emerald-500" />
                    <TextInput
                      value={startStop}
                      onChangeText={(val) => {
                        setStartStop(val);
                        setCatalogKey(undefined);
                        setExistingRouteId(undefined);
                      }}
                      placeholder="e.g. Howrah Station"
                      placeholderTextColor="#64748B"
                      className="flex-1 text-sm font-semibold text-white py-2"
                    />
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase text-slate-300 mb-2">
                    Middle Stops ({intermediateStops.length})
                  </Text>
                  <View className="gap-2.5">
                    {intermediateStops.map((stop, idx) => (
                      <View
                        key={`edit-stop-${idx}`}
                        className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[48px]"
                      >
                        <View className="w-6 h-6 rounded-full bg-slate-800 border border-slate-600 items-center justify-center">
                          <Text className="text-[11px] font-extrabold text-sky-300">
                            {idx + 1}
                          </Text>
                        </View>
                        <TextInput
                          value={stop}
                          onChangeText={(val) => {
                            setIntermediateStops((prev) =>
                              prev.map((s, i) => (i === idx ? val : s))
                            );
                            setCatalogKey(undefined);
                            setExistingRouteId(undefined);
                          }}
                          placeholder={`Intermediate stand #${idx + 1}`}
                          placeholderTextColor="#64748B"
                          className="flex-1 text-sm font-semibold text-white py-2"
                        />
                        <Pressable
                          onPress={() => handleMoveStop(idx, -1)}
                          disabled={idx === 0}
                          className="w-7 h-7 rounded-lg bg-slate-800 items-center justify-center"
                        >
                          <ArrowUp size={13} color={idx === 0 ? '#475569' : '#E2E8F0'} />
                        </Pressable>
                        <Pressable
                          onPress={() => handleMoveStop(idx, 1)}
                          disabled={idx === intermediateStops.length - 1}
                          className="w-7 h-7 rounded-lg bg-slate-800 items-center justify-center"
                        >
                          <ArrowDown
                            size={13}
                            color={
                              idx === intermediateStops.length - 1
                                ? '#475569'
                                : '#E2E8F0'
                            }
                          />
                        </Pressable>
                        {intermediateStops.length > 1 ? (
                          <Pressable
                            onPress={() => {
                              setIntermediateStops((prev) =>
                                prev.filter((_, i) => i !== idx)
                              );
                              setCatalogKey(undefined);
                              setExistingRouteId(undefined);
                            }}
                            className="w-7 h-7 rounded-lg bg-slate-800 items-center justify-center"
                          >
                            <X size={13} color="#F87171" />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>

                  <Pressable
                    onPress={() => {
                      setIntermediateStops((prev) => [...prev, '']);
                      setCatalogKey(undefined);
                      setExistingRouteId(undefined);
                    }}
                    className="mt-2.5 min-h-[42px] rounded-xl border border-dashed border-slate-600 bg-oled-elevated/60 flex-row items-center justify-center gap-1.5 active:bg-slate-800"
                  >
                    <Plus size={15} color="#38BDF8" strokeWidth={2.5} />
                    <Text className="text-xs font-bold text-sky-300">
                      Add Stop
                    </Text>
                  </Pressable>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase text-slate-300 mb-2">
                    End Stop
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[48px]">
                    <MapPin size={15} color="#F59E0B" strokeWidth={2.4} />
                    <TextInput
                      value={dropoffStop}
                      onChangeText={(val) => {
                        setDropoffStop(val);
                        setCatalogKey(undefined);
                        setExistingRouteId(undefined);
                      }}
                      placeholder="e.g. Salt Lake Sec V"
                      placeholderTextColor="#64748B"
                      className="flex-1 text-sm font-semibold text-white py-2"
                    />
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase text-slate-300 mb-2">
                    Route Name (Optional)
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[48px]">
                    <Navigation size={15} color="#38BDF8" />
                    <TextInput
                      value={routeLabel}
                      onChangeText={setRouteLabel}
                      placeholder="e.g. 12, S-12, Howrah – Sec V"
                      placeholderTextColor="#64748B"
                      className="flex-1 text-sm font-semibold text-white py-2"
                    />
                  </View>
                </View>
              </View>
            ) : null}
          </View>

          <Pressable
            onPress={handleSaveTrip}
            disabled={saveMutation.isPending}
            className="min-h-[54px] rounded-2xl bg-emerald-600 active:bg-emerald-700 flex-row items-center justify-center gap-2"
          >
            {saveMutation.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Save size={18} color="#FFFFFF" strokeWidth={2.3} />
            )}
            <Text className="text-base font-extrabold text-white">
              {saveMutation.isPending
                ? 'Saving Trip...'
                : editingTripId
                  ? 'Save Changes'
                  : 'Save Trip'}
            </Text>
          </Pressable>

          {session && editingTripId && session.trips.length > 1 ? (
            <Pressable
              onPress={() =>
                handleDeleteTrip(
                  editingTripId,
                  `${formatTime12h(departureTime)} · ${startStop} → ${dropoffStop}`
                )
              }
              className="min-h-[46px] rounded-2xl border border-red-800/70 bg-red-950/50 flex-row items-center justify-center gap-2"
            >
              <Trash2 size={15} color="#FCA5A5" />
              <Text className="text-xs font-extrabold text-red-200">
                Delete Trip
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
