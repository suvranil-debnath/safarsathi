import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bus,
  CarFront,
  CheckCircle2,
  Hash,
  LogOut,
  MapPin,
  Pencil,
  Save,
  ShieldCheck,
  Ship,
  Truck,
  Users,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  VEHICLE_CATEGORY_LABELS,
  VEHICLE_PASSENGER_CAPACITY,
  VEHICLE_TYPE_LABELS,
} from '@/constants/config';
import { useDriver } from '@/context/DriverContext';
import {
  validateVehicleSettings,
  type VehicleSettingsInput,
} from '@/services/driverAuthService';
import {
  getLocationPermissionSummary,
  startPassiveDriverTracking,
} from '@/services/locationTasks';
import type { VehicleCategory, VehicleType } from '@/types/driver';

const VEHICLE_TYPES: VehicleType[] = [
  'bus',
  'minibus',
  'auto',
  'magic_van',
  'ferry',
];

function VehicleIcon({
  type,
  color = '#34D399',
}: {
  type: VehicleType;
  color?: string;
}) {
  const size = 16;
  switch (type) {
    case 'bus':
    case 'minibus':
      return <Bus size={size} color={color} />;
    case 'auto':
      return <CarFront size={size} color={color} />;
    case 'magic_van':
      return <Truck size={size} color={color} />;
    case 'ferry':
      return <Ship size={size} color={color} />;
  }
}

export default function DriverProfileTab(): React.JSX.Element {
  const { session, saveVehicle, signOut } = useDriver();

  const [isEditingVehicle, setIsEditingVehicle] = useState(false);
  const [vehicleType, setVehicleType] = useState<VehicleType>(
    session?.vehicleType ?? 'bus'
  );
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory>(
    session?.vehicleCategory ?? 'private'
  );
  const [vehicleNumber, setVehicleNumber] = useState(session?.vehicleNumber ?? '');
  const [passengerCapacity, setPassengerCapacity] = useState(
    String(session?.passengerCapacity ?? 45)
  );
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: perms = { foreground: false, background: false }, refetch: refetchPerms } =
    useQuery({
      queryKey: ['driver-location-perms'],
      queryFn: getLocationPermissionSummary,
    });

  const openEditVehicle = useCallback(() => {
    if (!session) return;
    setVehicleType(session.vehicleType);
    setVehicleCategory(session.vehicleCategory ?? 'private');
    setVehicleNumber(session.vehicleNumber);
    setPassengerCapacity(String(session.passengerCapacity));
    setErrorMsg(null);
    setIsEditingVehicle(true);
  }, [session]);

  const updateMutation = useMutation({
    mutationFn: (payload: VehicleSettingsInput) => saveVehicle(payload),
    onSuccess: () => {
      setIsEditingVehicle(false);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update vehicle in database.'
      );
    },
  });

  const handleSaveVehicle = useCallback(() => {
    if (!session) return;
    const payload: VehicleSettingsInput = {
      vehicleNumber,
      vehicleType,
      vehicleCategory,
      passengerCapacity: Number(passengerCapacity),
    };

    const validation = validateVehicleSettings(payload);
    if (!validation.valid) {
      setErrorMsg(Object.values(validation.errors)[0] ?? 'Check vehicle details.');
      return;
    }

    setErrorMsg(null);
    updateMutation.mutate(payload);
  }, [session, vehicleNumber, vehicleType, vehicleCategory, passengerCapacity, updateMutation]);

  const handleFixPermissions = useCallback(async () => {
    await startPassiveDriverTracking();
    await refetchPerms();
  }, [refetchPerms]);

  const handleConfirmSignOut = useCallback(() => {
    Alert.alert(
      'Deauthorize Driver Session?',
      'Background GPS telemetry will stop immediately and you will need to sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => void signOut() },
      ]
    );
  }, [signOut]);

  if (!session) {
    return <SafeAreaView className="flex-1 bg-black" />;
  }

  if (isEditingVehicle) {
    return (
      <SafeAreaView className="flex-1 bg-black" edges={['top']}>
        <ScrollView
          className="flex-1 bg-black"
          contentContainerStyle={{ padding: 18, paddingBottom: 36, gap: 14 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center justify-between">
            <Pressable
              onPress={() => {
                setErrorMsg(null);
                setIsEditingVehicle(false);
              }}
              hitSlop={10}
              className="flex-row items-center gap-2 py-2 px-3 rounded-xl bg-oled-surface border border-oled-border active:bg-slate-900"
            >
              <ArrowLeft size={16} color="#E2E8F0" strokeWidth={2.3} />
              <Text className="text-xs font-bold text-slate-200">
                Account
              </Text>
            </Pressable>

            <Text className="text-sm font-extrabold text-white">
              Edit Vehicle
            </Text>
          </View>

          <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-4">
            <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Vehicle Type & Seats
            </Text>

            {errorMsg ? (
              <View className="rounded-2xl bg-red-950/80 border border-red-700 px-3.5 py-2.5">
                <Text className="text-xs font-bold text-red-200">{errorMsg}</Text>
              </View>
            ) : null}

            <View className="gap-2">
              {VEHICLE_TYPES.map((type) => {
                const selected = vehicleType === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => {
                      setVehicleType(type);
                      setPassengerCapacity(
                        String(VEHICLE_PASSENGER_CAPACITY[type].defaultCount)
                      );
                    }}
                    className={`min-h-[48px] px-3.5 rounded-2xl border flex-row items-center justify-between ${
                      selected
                        ? 'bg-emerald-600/20 border-emerald-400'
                        : 'bg-oled-elevated border-slate-800'
                    }`}
                  >
                    <View className="flex-row items-center gap-2.5">
                      <VehicleIcon
                        type={type}
                        color={selected ? '#FFFFFF' : '#94A3B8'}
                      />
                      <Text className="text-xs font-bold text-white">
                        {VEHICLE_TYPE_LABELS[type]}
                      </Text>
                    </View>
                    <Text className="text-xs font-semibold text-slate-400">
                      {VEHICLE_PASSENGER_CAPACITY[type].rangeLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="text-xs font-bold uppercase text-slate-300 mb-1.5">
                  Number Plate
                </Text>
                <View className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[48px]">
                  <Hash size={15} color="#10B981" />
                  <TextInput
                    value={vehicleNumber}
                    onChangeText={setVehicleNumber}
                    autoCapitalize="characters"
                    className="flex-1 text-sm font-bold text-white py-2"
                  />
                </View>
              </View>

              <View className="w-28">
                <Text className="text-xs font-bold uppercase text-slate-300 mb-1.5">
                  Max Seats
                </Text>
                <View className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[48px]">
                  <Users size={15} color="#38BDF8" />
                  <TextInput
                    value={passengerCapacity}
                    onChangeText={setPassengerCapacity}
                    keyboardType="number-pad"
                    maxLength={3}
                    className="flex-1 text-sm font-extrabold text-white py-2"
                  />
                </View>
              </View>
            </View>

            {vehicleType === 'bus' || vehicleType === 'minibus' ? (
              <View>
                <Text className="text-xs font-bold uppercase text-slate-300 mb-1.5">
                  Bus Category
                </Text>
                <View className="flex-row bg-oled-elevated border border-slate-700 rounded-2xl p-1">
                  {(['private', 'govt'] as VehicleCategory[]).map((cat) => {
                    const active = vehicleCategory === cat;
                    return (
                      <Pressable
                        key={cat}
                        onPress={() => setVehicleCategory(cat)}
                        className={`flex-1 py-2.5 rounded-xl items-center justify-center ${
                          active ? 'bg-emerald-600' : ''
                        }`}
                      >
                        <Text
                          className={`text-xs font-extrabold ${
                            active ? 'text-white' : 'text-slate-400'
                          }`}
                        >
                          {VEHICLE_CATEGORY_LABELS[cat]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Pressable
              onPress={handleSaveVehicle}
              disabled={updateMutation.isPending}
              className="min-h-[52px] rounded-2xl bg-emerald-600 active:bg-emerald-700 flex-row items-center justify-center gap-2"
            >
              {updateMutation.isPending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Save size={17} color="#FFFFFF" />
              )}
              <Text className="text-sm font-extrabold text-white">
                Save Vehicle
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-black" edges={['top']}>
      <ScrollView
        className="flex-1 bg-black"
        contentContainerStyle={{ padding: 18, paddingBottom: 36, gap: 14 }}
      >
        <View>
          <Text className="text-2xl font-extrabold text-white tracking-tight">
            Account
          </Text>
          <Text className="text-xs text-slate-400 mt-1">
            Your license, vehicle, and location access.
          </Text>
        </View>

        {savedBanner ? (
          <View className="rounded-2xl bg-emerald-950/80 border border-emerald-600 px-4 py-3 flex-row items-center gap-2">
            <CheckCircle2 size={16} color="#34D399" />
            <Text className="text-xs font-bold text-emerald-200">
              Vehicle details updated.
            </Text>
          </View>
        ) : null}

        {/* Verified DL Card */}
        <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5">
              <View className="w-10 h-10 rounded-xl bg-emerald-500/15 items-center justify-center">
                <ShieldCheck size={20} color="#10B981" />
              </View>
              <View>
                <Text className="text-sm font-extrabold text-white">
                  Driver
                </Text>
                <Text className="text-xs text-emerald-400 font-semibold">
                  {session.authorizedVehicleClass}
                </Text>
              </View>
            </View>
            <View className="rounded-full bg-emerald-950/80 border border-emerald-700/60 px-2.5 py-1">
              <Text className="text-[11px] font-bold text-emerald-300">
                {session.isDemoSession ? 'Local Verified' : 'RTO Verified'}
              </Text>
            </View>
          </View>

          <View className="bg-oled-elevated border border-slate-800 rounded-2xl p-3.5 gap-2.5">
            <View className="flex-row justify-between">
              <Text className="text-xs text-slate-400">Mobile</Text>
              <Text className="text-xs font-bold text-white">
                +91 {session.phoneNumber}
              </Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-xs text-slate-400">License</Text>
              <Text className="text-xs font-bold text-white">{session.dlNumber}</Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-xs text-slate-400">Birth Date</Text>
              <Text className="text-xs font-bold text-white">{session.dob}</Text>
            </View>
          </View>
        </View>

        {/* Read-Only Vehicle Details Card + Edit Option */}
        <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5">
              <View className="w-10 h-10 rounded-xl bg-sky-500/15 items-center justify-center">
                <VehicleIcon type={session.vehicleType} color="#38BDF8" />
              </View>
              <View>
                <Text className="text-sm font-extrabold text-white">
                  Vehicle
                </Text>
                <Text className="text-xs text-slate-400">
                  Your bus or auto
                </Text>
              </View>
            </View>

            <Pressable
              onPress={openEditVehicle}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Edit vehicle details"
              className="flex-row items-center gap-1.5 rounded-xl bg-oled-elevated border border-slate-700 px-3 py-1.5 active:bg-slate-800"
            >
              <Pencil size={12} color="#38BDF8" />
              <Text className="text-xs font-bold text-sky-300">Edit</Text>
            </Pressable>
          </View>

          <View className="bg-oled-elevated border border-slate-800 rounded-2xl p-3.5 gap-2.5">
            <View className="flex-row justify-between">
              <Text className="text-xs text-slate-400">Type</Text>
              <Text className="text-xs font-bold text-white">
                {VEHICLE_TYPE_LABELS[session.vehicleType]}
              </Text>
            </View>
            {session.vehicleType === 'bus' || session.vehicleType === 'minibus' ? (
              <View className="flex-row justify-between">
                <Text className="text-xs text-slate-400">Bus Category</Text>
                <Text className="text-xs font-bold text-sky-300">
                  {VEHICLE_CATEGORY_LABELS[session.vehicleCategory ?? 'private']}
                </Text>
              </View>
            ) : null}
            <View className="flex-row justify-between">
              <Text className="text-xs text-slate-400">Number Plate</Text>
              <Text className="text-xs font-bold text-white">
                {session.vehicleNumber}
              </Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-xs text-slate-400">Seats</Text>
              <Text className="text-xs font-bold text-emerald-300">
                {session.passengerCapacity} seats
              </Text>
            </View>
          </View>
        </View>

        {/* GPS Permissions Health Card */}
        <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-3">
          <View className="flex-row items-center gap-2">
            <MapPin size={16} color="#38BDF8" />
            <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Location Access
            </Text>
          </View>

          <View className="flex-row gap-2.5">
            <View className="flex-1 bg-oled-elevated border border-slate-800 rounded-2xl p-3">
              <Text className="text-[11px] text-slate-400">App GPS</Text>
              <Text
                className={`text-xs font-extrabold mt-1 ${
                  perms.foreground ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {perms.foreground ? 'On' : 'Off'}
              </Text>
            </View>
            <View className="flex-1 bg-oled-elevated border border-slate-800 rounded-2xl p-3">
              <Text className="text-[11px] text-slate-400">Always On</Text>
              <Text
                className={`text-xs font-extrabold mt-1 ${
                  perms.background ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {perms.background ? 'On' : 'Partial'}
              </Text>
            </View>
          </View>

          {!perms.foreground || !perms.background ? (
            <Pressable
              onPress={() => void handleFixPermissions()}
              className="min-h-[44px] rounded-xl bg-sky-500/15 border border-sky-500/40 items-center justify-center"
            >
              <Text className="text-xs font-extrabold text-sky-300">
                Grant Always-On Location Access
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Sign Out */}
        <Pressable
          onPress={handleConfirmSignOut}
          accessibilityRole="button"
          accessibilityLabel="Sign out and deauthorize driver session"
          className="min-h-[50px] rounded-2xl bg-red-950/60 border border-red-800/70 active:bg-red-950 flex-row items-center justify-center gap-2"
        >
          <LogOut size={16} color="#FCA5A5" />
          <Text className="text-sm font-extrabold text-red-200">
            Sign Out & Stop Telemetry
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
