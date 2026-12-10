import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Bus,
  Calendar,
  CarFront,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Plus,
  ShieldCheck,
  Ship,
  Truck,
  Users,
  X,
} from 'lucide-react-native';
import React, { memo, useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ExistingRoutePicker } from '@/components/ExistingRoutePicker';
import {
  VEHICLE_CATEGORY_LABELS,
  VEHICLE_PASSENGER_CAPACITY,
  VEHICLE_TYPE_LABELS,
} from '@/constants/config';
import {
  formatScheduleDuration,
  formatTime12h,
  validateDriverRegistrationInput,
  type DriverRegistrationInput,
} from '@/services/driverAuthService';
import type { RouteCatalogOption, VehicleCategory, VehicleType } from '@/types/driver';

interface ScheduleDraft {
  id: string;
  departureTime: string;
  arrivalTime: string;
}

interface DriverAuthFormProps {
  onRegister: (input: DriverRegistrationInput) => Promise<void>;
  onBackToLogin: () => void;
}

const VEHICLE_TYPES: VehicleType[] = [
  'bus',
  'minibus',
  'auto',
  'magic_van',
  'ferry',
];

const VEHICLE_BADGE_COLORS: Record<VehicleType, string> = {
  bus: '#3B82F6',
  minibus: '#818CF8',
  auto: '#10B981',
  magic_van: '#F59E0B',
  ferry: '#38BDF8',
};

function VehicleClassIcon({
  type,
  selected,
}: {
  type: VehicleType;
  selected: boolean;
}) {
  const color = selected ? '#FFFFFF' : VEHICLE_BADGE_COLORS[type];
  const size = 18;
  switch (type) {
    case 'bus':
    case 'minibus':
      return <Bus size={size} color={color} strokeWidth={2.2} />;
    case 'auto':
      return <CarFront size={size} color={color} strokeWidth={2.2} />;
    case 'magic_van':
      return <Truck size={size} color={color} strokeWidth={2.2} />;
    case 'ferry':
      return <Ship size={size} color={color} strokeWidth={2.2} />;
  }
}

export const DriverAuthForm = memo(function DriverAuthForm({
  onRegister,
  onBackToLogin,
}: DriverAuthFormProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [dlNumber, setDlNumber] = useState('');
  const [dob, setDob] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('bus');
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory>('private');
  const [passengerCapacity, setPassengerCapacity] = useState(
    String(VEHICLE_PASSENGER_CAPACITY.bus.defaultCount)
  );
  const [routeMode, setRouteMode] = useState<'existing' | 'new'>('existing');
  const [selectedCatalogKey, setSelectedCatalogKey] = useState<string | undefined>(
    undefined
  );
  const [selectedExistingRouteId, setSelectedExistingRouteId] = useState<
    string | undefined
  >(undefined);
  const [routeLabel, setRouteLabel] = useState('');
  const [startStop, setStartStop] = useState('');
  const [intermediateStops, setIntermediateStops] = useState<string[]>(['']);
  const [dropoffStop, setDropoffStop] = useState('');
  const [schedules, setSchedules] = useState<ScheduleDraft[]>([
    { id: 'sched-1', departureTime: '07:30', arrivalTime: '08:45' },
  ]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const registerMutation = useMutation({
    mutationFn: (payload: DriverRegistrationInput) => onRegister(payload),
  });

  const handleSelectVehicleType = useCallback((nextType: VehicleType) => {
    setVehicleType(nextType);
    setPassengerCapacity(String(VEHICLE_PASSENGER_CAPACITY[nextType].defaultCount));
    if (nextType !== 'bus' && nextType !== 'minibus') {
      setVehicleCategory('private');
    }
  }, []);

  const handleSelectExistingRoute = useCallback((item: RouteCatalogOption) => {
    setSelectedCatalogKey(item.catalogKey || undefined);
    setSelectedExistingRouteId(item.existingRouteId || undefined);
    setRouteLabel(item.routeLabel);
    setStartStop(item.origin);
    setIntermediateStops(
      item.intermediateStops.length > 0 ? [...item.intermediateStops] : ['']
    );
    setDropoffStop(item.destination);
    setValidationError(null);
  }, []);

  const handleClearExistingRoute = useCallback(() => {
    setSelectedCatalogKey(undefined);
    setSelectedExistingRouteId(undefined);
    setRouteLabel('');
    setStartStop('');
    setIntermediateStops(['']);
    setDropoffStop('');
  }, []);

  const handleSwitchRouteMode = useCallback((mode: 'existing' | 'new') => {
    setRouteMode(mode);
    setValidationError(null);
    if (mode === 'new') {
      setSelectedCatalogKey(undefined);
      setSelectedExistingRouteId(undefined);
    }
  }, []);

  const handleReverseStops = useCallback(() => {
    setStartStop(dropoffStop);
    setDropoffStop(startStop);
    setIntermediateStops((prev) => [...prev].reverse());
    setSelectedCatalogKey(undefined);
    setSelectedExistingRouteId(undefined);
    setValidationError(null);
  }, [dropoffStop, startStop]);

  const handleUpdateIntermediateStop = useCallback((index: number, value: string) => {
    setIntermediateStops((prev) => prev.map((item, i) => (i === index ? value : item)));
    setSelectedCatalogKey(undefined);
    setSelectedExistingRouteId(undefined);
    setValidationError(null);
  }, []);

  const handleAddIntermediateStop = useCallback(() => {
    setIntermediateStops((prev) => [...prev, '']);
  }, []);

  const handleRemoveIntermediateStop = useCallback((index: number) => {
    setIntermediateStops((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }, []);

  const handleUpdateSchedule = useCallback(
    (index: number, field: 'departureTime' | 'arrivalTime', value: string) => {
      setSchedules((prev) =>
        prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
      );
      setValidationError(null);
    },
    []
  );

  const handleAddSchedule = useCallback(() => {
    setSchedules((prev) => [
      ...prev,
      {
        id: `sched-${Date.now()}-${prev.length + 1}`,
        departureTime: '10:00',
        arrivalTime: '11:15',
      },
    ]);
  }, []);

  const handleRemoveSchedule = useCallback((index: number) => {
    setSchedules((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }, []);

  const handleNextStep = useCallback(() => {
    const result = validateDriverRegistrationInput({
      phoneNumber,
      password,
      dlNumber,
      dob,
      vehicleNumber: vehicleNumber || 'TEMP0000',
      vehicleType,
      passengerCapacity: Number(passengerCapacity) || 45,
      trips: [
        {
          departureTime: schedules[0]?.departureTime || '07:30',
          arrivalTime: schedules[0]?.arrivalTime || '08:45',
          routeLabel: routeLabel || 'Route',
          startStop: startStop || 'Start',
          intermediateStops: intermediateStops.length ? intermediateStops : ['Midpoint'],
          dropoffStop: dropoffStop || 'End',
        },
      ],
    });

    const step1Error =
      result.errors.phoneNumber ??
      result.errors.password ??
      result.errors.dlNumber ??
      result.errors.dob ??
      null;

    if (step1Error) {
      setValidationError(step1Error);
      return;
    }

    setValidationError(null);
    setStep(2);
  }, [
    phoneNumber,
    password,
    dlNumber,
    dob,
    vehicleNumber,
    vehicleType,
    passengerCapacity,
    routeLabel,
    startStop,
    intermediateStops,
    dropoffStop,
    schedules,
  ]);

  const handleSubmit = useCallback(() => {
    if (
      routeMode === 'existing' &&
      !selectedCatalogKey &&
      !selectedExistingRouteId &&
      startStop.trim().length < 2
    ) {
      setValidationError(
        'Select an existing bus route from the list or switch to New Route.'
      );
      return;
    }

    const payload: DriverRegistrationInput = {
      phoneNumber,
      password,
      dlNumber,
      dob,
      vehicleNumber,
      vehicleType,
      vehicleCategory,
      passengerCapacity: Number(passengerCapacity),
      trips: schedules.map((s) => ({
        departureTime: s.departureTime,
        arrivalTime: s.arrivalTime,
        routeLabel,
        startStop,
        intermediateStops,
        dropoffStop,
        catalogKey: selectedCatalogKey,
        existingRouteId: selectedExistingRouteId,
      })),
    };

    const result = validateDriverRegistrationInput(payload);
    if (!result.valid) {
      setValidationError(
        Object.values(result.errors)[0] ?? 'Please review your vehicle & route fields.'
      );
      return;
    }

    setValidationError(null);
    registerMutation.mutate(payload);
  }, [
    routeMode,
    selectedCatalogKey,
    selectedExistingRouteId,
    phoneNumber,
    password,
    dlNumber,
    dob,
    vehicleNumber,
    vehicleType,
    vehicleCategory,
    passengerCapacity,
    routeLabel,
    startStop,
    intermediateStops,
    dropoffStop,
    schedules,
    registerMutation,
  ]);

  const errorBanner =
    validationError ??
    (registerMutation.error instanceof Error ? registerMutation.error.message : null);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-black"
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 44, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Pressable
              onPress={step === 1 ? onBackToLogin : () => setStep(1)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={step === 1 ? 'Back to driver login' : 'Back to step 1'}
              className="flex-row items-center gap-2 py-1.5 px-3 rounded-xl bg-oled-surface border border-oled-border active:bg-slate-900"
            >
              <ArrowLeft size={16} color="#E2E8F0" strokeWidth={2.3} />
              <Text className="text-xs font-bold text-slate-200">
                {step === 1 ? 'Login' : 'Step 1'}
              </Text>
            </Pressable>

            <View className="rounded-full bg-oled-surface border border-oled-border px-3 py-1">
              <Text className="text-xs font-bold text-emerald-400">
                Step {step} / 2
              </Text>
            </View>
          </View>

          <View className="flex-row gap-2">
            <View className="flex-1 h-1.5 rounded-full bg-emerald-500" />
            <View
              className={`flex-1 h-1.5 rounded-full ${
                step === 2 ? 'bg-emerald-500' : 'bg-slate-800'
              }`}
            />
          </View>
        </View>

        {errorBanner ? (
          <View className="mb-5 rounded-2xl bg-red-950/80 border border-red-700 px-4 py-3">
            <Text className="text-xs font-bold text-red-200 leading-4">
              {errorBanner}
            </Text>
          </View>
        ) : null}

        {step === 1 ? (
          <View className="flex-1 justify-between">
            <View>
              <Text className="text-2xl font-extrabold text-white tracking-tight">
                Register
              </Text>
              <Text className="text-sm text-slate-400 mt-1.5 leading-5">
                Enter your phone, password, and driving license.
              </Text>

              <View className="mt-5 bg-oled-surface rounded-3xl border border-oled-border p-5 gap-4">
                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Mobile Number
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[52px]">
                    <View className="w-8 h-8 rounded-xl bg-emerald-500/15 items-center justify-center">
                      <Phone size={17} color="#10B981" strokeWidth={2.2} />
                    </View>
                    <View className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700">
                      <Text className="text-xs font-extrabold text-slate-200">+91</Text>
                    </View>
                    <TextInput
                      value={phoneNumber}
                      onChangeText={(t) => {
                        setPhoneNumber(t);
                        if (validationError) setValidationError(null);
                      }}
                      keyboardType="phone-pad"
                      maxLength={14}
                      placeholder="10-digit mobile number"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Driver Mobile Number"
                      className="flex-1 text-base font-bold text-white py-2"
                    />
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Password
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[52px]">
                    <View className="w-8 h-8 rounded-xl bg-indigo-500/15 items-center justify-center">
                      <KeyRound size={17} color="#818CF8" strokeWidth={2.2} />
                    </View>
                    <TextInput
                      value={password}
                      onChangeText={(t) => {
                        setPassword(t);
                        if (validationError) setValidationError(null);
                      }}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="Minimum 6 characters"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Account Password"
                      className="flex-1 text-base font-bold text-white py-2"
                    />
                    <Pressable
                      onPress={() => setShowPassword((prev) => !prev)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                      className="w-8 h-8 rounded-lg items-center justify-center"
                    >
                      {showPassword ? (
                        <EyeOff size={17} color="#94A3B8" />
                      ) : (
                        <Eye size={17} color="#94A3B8" />
                      )}
                    </Pressable>
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    License Number
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[52px]">
                    <View className="w-8 h-8 rounded-xl bg-sky-500/15 items-center justify-center">
                      <CreditCard size={17} color="#38BDF8" strokeWidth={2.2} />
                    </View>
                    <TextInput
                      value={dlNumber}
                      onChangeText={(t) => {
                        setDlNumber(t);
                        if (validationError) setValidationError(null);
                      }}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      placeholder="e.g. WB0120180012345"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Driving License Number"
                      className="flex-1 text-base font-bold text-white py-2"
                    />
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Date of Birth
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[52px]">
                    <View className="w-8 h-8 rounded-xl bg-amber-500/15 items-center justify-center">
                      <Calendar size={17} color="#F59E0B" strokeWidth={2.2} />
                    </View>
                    <TextInput
                      value={dob}
                      onChangeText={(t) => {
                        setDob(t);
                        if (validationError) setValidationError(null);
                      }}
                      keyboardType="numbers-and-punctuation"
                      placeholder="YYYY-MM-DD (e.g. 1988-05-14)"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Driver Date of Birth"
                      className="flex-1 text-base font-bold text-white py-2"
                    />
                  </View>
                </View>
              </View>

              <View className="mt-4 flex-row items-center gap-2.5 px-2">
                <Lock size={14} color="#10B981" strokeWidth={2.3} />
                <Text className="text-xs font-medium text-slate-400">
                  Text-only check. No photo needed.
                </Text>
              </View>
            </View>

            <View className="mt-6 gap-3">
              <Pressable
                onPress={handleNextStep}
                accessibilityRole="button"
                accessibilityLabel="Continue to vehicle and route setup"
                className="min-h-[54px] rounded-2xl bg-emerald-600 active:bg-emerald-700 items-center justify-center flex-row gap-2.5"
              >
                <Text className="text-base font-extrabold text-white">
                  Next: Vehicle & Route
                </Text>
                <ArrowRight size={19} color="#FFFFFF" strokeWidth={2.5} />
              </Pressable>

              <Pressable
                onPress={onBackToLogin}
                accessibilityRole="button"
                accessibilityLabel="Already registered? Sign in"
                className="min-h-[42px] items-center justify-center"
              >
                <Text className="text-xs font-bold text-slate-400">
                  Already registered?{' '}
                  <Text className="text-emerald-400">Sign In</Text>
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View className="flex-1 justify-between">
            <View>
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-2xl font-extrabold text-white tracking-tight">
                  Vehicle & Route
                </Text>

                <View className="flex-row items-center gap-1.5 rounded-full bg-emerald-950/70 border border-emerald-700/60 px-3 py-1">
                  <CheckCircle2 size={13} color="#34D399" strokeWidth={2.4} />
                  <Text className="text-xs font-bold text-emerald-300">
                    DL {dlNumber.trim().toUpperCase()}
                  </Text>
                </View>
              </View>

              <Text className="text-sm text-slate-400 leading-5">
                Set your vehicle type, seats, timings, and stops.
              </Text>

              {/* Vehicle Type Selection */}
              <View className="mt-5">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
                  Vehicle Type
                </Text>
                <View className="gap-2.5">
                  {VEHICLE_TYPES.map((type) => {
                    const selected = vehicleType === type;
                    const cap = VEHICLE_PASSENGER_CAPACITY[type];
                    return (
                      <Pressable
                        key={type}
                        onPress={() => handleSelectVehicleType(type)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        className={`min-h-[56px] px-3.5 py-2.5 rounded-2xl border flex-row items-center justify-between gap-3 ${
                          selected
                            ? 'bg-emerald-600/20 border-emerald-400'
                            : 'bg-oled-surface border-oled-border active:bg-slate-900'
                        }`}
                      >
                        <View className="flex-row items-center gap-3 flex-1">
                          <View
                            className={`w-9 h-9 rounded-xl items-center justify-center ${
                              selected ? 'bg-emerald-500' : 'bg-oled-elevated'
                            }`}
                          >
                            <VehicleClassIcon type={type} selected={selected} />
                          </View>
                          <Text
                            className={`text-sm font-extrabold ${
                              selected ? 'text-white' : 'text-slate-200'
                            }`}
                          >
                            {VEHICLE_TYPE_LABELS[type]}
                          </Text>
                        </View>

                        <View
                          className={`flex-row items-center gap-1.5 rounded-full px-3 py-1.5 border ${
                            selected
                              ? 'bg-emerald-950/90 border-emerald-500/60'
                              : 'bg-oled-elevated border-slate-700'
                          }`}
                        >
                          <Users
                            size={13}
                            color={selected ? '#34D399' : '#94A3B8'}
                            strokeWidth={2.3}
                          />
                          <Text
                            className={`text-xs font-bold ${
                              selected ? 'text-emerald-300' : 'text-slate-300'
                            }`}
                          >
                            {cap.rangeLabel}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Vehicle Details Card */}
              <View className="mt-5 bg-oled-surface rounded-3xl border border-oled-border p-5 gap-4">
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                      Number Plate
                    </Text>
                    <View className="flex-row items-center gap-2.5 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[50px]">
                      <View className="w-8 h-8 rounded-xl bg-emerald-500/15 items-center justify-center">
                        <Hash size={15} color="#10B981" strokeWidth={2.3} />
                      </View>
                      <TextInput
                        value={vehicleNumber}
                        onChangeText={setVehicleNumber}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        placeholder="WB-04-J-4421"
                        placeholderTextColor="#64748B"
                        accessibilityLabel="Vehicle Number Plate"
                        className="flex-1 text-sm font-bold text-white py-2"
                      />
                    </View>
                  </View>

                  <View className="w-32">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                      Seats
                    </Text>
                    <View className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[50px]">
                      <Users size={15} color="#38BDF8" strokeWidth={2.3} />
                      <TextInput
                        value={passengerCapacity}
                        onChangeText={setPassengerCapacity}
                        keyboardType="number-pad"
                        maxLength={3}
                        placeholder="45"
                        placeholderTextColor="#64748B"
                        accessibilityLabel="Passenger Seating Capacity"
                        className="flex-1 text-sm font-extrabold text-white py-2"
                      />
                    </View>
                  </View>
                </View>

                {vehicleType === 'bus' || vehicleType === 'minibus' ? (
                  <View>
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                      Bus Category
                    </Text>
                    <View className="flex-row bg-oled-elevated border border-slate-700 rounded-2xl p-1">
                      {(['private', 'govt'] as VehicleCategory[]).map((cat) => {
                        const active = vehicleCategory === cat;
                        return (
                          <Pressable
                            key={cat}
                            onPress={() => setVehicleCategory(cat)}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: active }}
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
              </View>

              {/* Multiple Bus Timings / Schedules Card */}
              <View className="mt-4 bg-oled-surface rounded-3xl border border-oled-border p-5 gap-3.5">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-bold uppercase tracking-wider text-sky-400">
                    Timings ({schedules.length})
                  </Text>
                  <Text className="text-[11px] font-medium text-slate-400">
                    24h HH:MM
                  </Text>
                </View>

                {schedules.map((sched, index) => {
                  const dur = formatScheduleDuration(
                    sched.departureTime,
                    sched.arrivalTime
                  );
                  return (
                    <View
                      key={sched.id}
                      className="bg-oled-elevated border border-slate-700 rounded-2xl p-3.5 gap-2.5"
                    >
                      <View className="flex-row items-center justify-between">
                        <Text className="text-xs font-extrabold text-slate-200">
                          Trip #{index + 1}{' '}
                          {dur ? (
                            <Text className="text-emerald-400">· {dur}</Text>
                          ) : null}
                        </Text>

                        {schedules.length > 1 ? (
                          <Pressable
                            onPress={() => handleRemoveSchedule(index)}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove trip timing ${index + 1}`}
                            className="w-7 h-7 rounded-lg bg-slate-800 items-center justify-center"
                          >
                            <X size={13} color="#F87171" />
                          </Pressable>
                        ) : null}
                      </View>

                      <View className="flex-row gap-2.5">
                        <View className="flex-1">
                          <Text className="text-[11px] font-bold text-slate-400 mb-1">
                            Leaves ({formatTime12h(sched.departureTime)})
                          </Text>
                          <View className="flex-row items-center gap-2 bg-black border border-slate-700 rounded-xl px-2.5 min-h-[44px]">
                            <Clock size={14} color="#10B981" />
                            <TextInput
                              value={sched.departureTime}
                              onChangeText={(v) =>
                                handleUpdateSchedule(index, 'departureTime', v)
                              }
                              keyboardType="numbers-and-punctuation"
                              maxLength={5}
                              placeholder="07:30"
                              placeholderTextColor="#64748B"
                              className="flex-1 text-sm font-extrabold text-white py-1.5"
                            />
                          </View>
                        </View>

                        <View className="flex-1">
                          <Text className="text-[11px] font-bold text-slate-400 mb-1">
                            Arrives ({formatTime12h(sched.arrivalTime)})
                          </Text>
                          <View className="flex-row items-center gap-2 bg-black border border-slate-700 rounded-xl px-2.5 min-h-[44px]">
                            <Clock size={14} color="#F59E0B" />
                            <TextInput
                              value={sched.arrivalTime}
                              onChangeText={(v) =>
                                handleUpdateSchedule(index, 'arrivalTime', v)
                              }
                              keyboardType="numbers-and-punctuation"
                              maxLength={5}
                              placeholder="08:45"
                              placeholderTextColor="#64748B"
                              className="flex-1 text-sm font-extrabold text-white py-1.5"
                            />
                          </View>
                        </View>
                      </View>
                    </View>
                  );
                })}

                <Pressable
                  onPress={handleAddSchedule}
                  accessibilityRole="button"
                  accessibilityLabel="Add another bus departure and arrival timing"
                  className="min-h-[44px] rounded-xl border border-dashed border-slate-600 bg-oled-elevated/60 flex-row items-center justify-center gap-1.5 active:bg-slate-800"
                >
                  <Plus size={15} color="#38BDF8" strokeWidth={2.5} />
                  <Text className="text-xs font-bold text-sky-300">
                    Add Timing
                  </Text>
                </Pressable>
              </View>

              {/* Route Selection & Stops Card */}
              <View className="mt-4 bg-oled-surface rounded-3xl border border-oled-border p-5 gap-4">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-xs font-bold uppercase tracking-wider text-emerald-400">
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

                {/* Existing vs New Route Toggle */}
                <View className="flex-row bg-oled-elevated border border-slate-700 rounded-2xl p-1">
                  <Pressable
                    onPress={() => handleSwitchRouteMode('existing')}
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
                    onPress={() => handleSwitchRouteMode('new')}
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

                {routeMode === 'existing' ? (
                  <ExistingRoutePicker
                    selectedCatalogKey={selectedCatalogKey}
                    selectedExistingRouteId={selectedExistingRouteId}
                    onSelectRoute={handleSelectExistingRoute}
                    onClearSelection={handleClearExistingRoute}
                  />
                ) : null}

                {(routeMode === 'new' ||
                  Boolean(startStop.trim()) ||
                  Boolean(dropoffStop.trim())) ? (
                  <View className="gap-4 pt-1 border-t border-slate-800/80">
                    <View>
                      <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                        Route Name (Optional)
                      </Text>
                      <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[48px]">
                        <Navigation size={15} color="#38BDF8" strokeWidth={2.3} />
                        <TextInput
                          value={routeLabel}
                          onChangeText={setRouteLabel}
                          placeholder="e.g. 12, S-12, Howrah – Sec V"
                          placeholderTextColor="#64748B"
                          accessibilityLabel="Route Number or Corridor Name"
                          className="flex-1 text-sm font-bold text-white py-2"
                        />
                      </View>
                    </View>

                    <View>
                      <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                        Start Stop
                      </Text>
                      <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[48px]">
                        <View className="w-3 h-3 rounded-full bg-emerald-500" />
                        <TextInput
                          value={startStop}
                          onChangeText={(val) => {
                            setStartStop(val);
                            setSelectedCatalogKey(undefined);
                            setSelectedExistingRouteId(undefined);
                          }}
                          placeholder="e.g. Howrah Station"
                          placeholderTextColor="#64748B"
                          accessibilityLabel="Starting Point Origin Stand"
                          className="flex-1 text-sm font-semibold text-white py-2"
                        />
                      </View>
                    </View>

                    <View>
                      <View className="flex-row items-center justify-between mb-2">
                        <Text className="text-xs font-bold uppercase tracking-wider text-slate-300">
                          Middle Stops ({intermediateStops.length})
                        </Text>
                        <Text className="text-[11px] font-medium text-slate-400">
                          At least 1 stop
                        </Text>
                      </View>

                      <View className="gap-2.5">
                        {intermediateStops.map((stopValue, index) => (
                          <View
                            key={`stop-${index}`}
                            className="flex-row items-center gap-2.5 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[46px]"
                          >
                            <View className="w-6 h-6 rounded-full bg-slate-800 border border-slate-600 items-center justify-center">
                              <Text className="text-[11px] font-extrabold text-sky-300">
                                {index + 1}
                              </Text>
                            </View>
                            <TextInput
                              value={stopValue}
                              onChangeText={(val) => handleUpdateIntermediateStop(index, val)}
                              placeholder={`Intermediate stand #${index + 1} (e.g. Sealdah)`}
                              placeholderTextColor="#64748B"
                              accessibilityLabel={`Intermediate stop ${index + 1}`}
                              className="flex-1 text-sm font-semibold text-white py-2"
                            />
                            {intermediateStops.length > 1 ? (
                              <Pressable
                                onPress={() => handleRemoveIntermediateStop(index)}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel={`Remove intermediate stop ${index + 1}`}
                                className="w-8 h-8 rounded-xl bg-slate-800 items-center justify-center active:bg-red-950"
                              >
                                <X size={14} color="#94A3B8" strokeWidth={2.4} />
                              </Pressable>
                            ) : null}
                          </View>
                        ))}
                      </View>

                      <Pressable
                        onPress={handleAddIntermediateStop}
                        accessibilityRole="button"
                        accessibilityLabel="Add another intermediate stop"
                        className="mt-2.5 min-h-[42px] rounded-xl border border-dashed border-slate-600 bg-oled-elevated/60 flex-row items-center justify-center gap-1.5 active:bg-slate-800"
                      >
                        <Plus size={15} color="#38BDF8" strokeWidth={2.5} />
                        <Text className="text-xs font-bold text-sky-300">
                          Add Stop
                        </Text>
                      </Pressable>
                    </View>

                    <View>
                      <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                        End Stop
                      </Text>
                      <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[48px]">
                        <MapPin size={15} color="#F59E0B" strokeWidth={2.5} />
                        <TextInput
                          value={dropoffStop}
                          onChangeText={(val) => {
                            setDropoffStop(val);
                            setSelectedCatalogKey(undefined);
                            setSelectedExistingRouteId(undefined);
                          }}
                          placeholder="e.g. Salt Lake Sec V"
                          placeholderTextColor="#64748B"
                          accessibilityLabel="Final Destination Last Stand"
                          className="flex-1 text-sm font-semibold text-white py-2"
                        />
                      </View>
                    </View>
                  </View>
                ) : null}
              </View>
            </View>

            <Pressable
              onPress={handleSubmit}
              disabled={registerMutation.isPending}
              accessibilityRole="button"
              accessibilityLabel="Complete driver registration and activate telemetry"
              className="mt-6 min-h-[56px] rounded-2xl bg-emerald-600 active:bg-emerald-700 items-center justify-center flex-row gap-2.5"
            >
              {registerMutation.isPending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ShieldCheck size={20} color="#FFFFFF" strokeWidth={2.4} />
              )}
              <Text className="text-base font-extrabold text-white">
                {registerMutation.isPending
                  ? 'Creating Account...'
                  : 'Finish Setup'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
});
