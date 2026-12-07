import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Bus,
  Calendar,
  CarFront,
  CheckCircle2,
  CreditCard,
  Hash,
  Lock,
  MapPin,
  Navigation,
  ShieldCheck,
  Ship,
  Truck,
  Zap,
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

import { VEHICLE_TYPE_LABELS } from '@/constants/config';
import {
  validateDriverAuthInput,
  type DriverAuthorizationInput,
} from '@/services/driverAuthService';
import type { VehicleType } from '@/types/driver';

interface DriverAuthFormProps {
  onAuthorize: (input: DriverAuthorizationInput) => Promise<void>;
}

const VEHICLE_TYPES: VehicleType[] = [
  'bus',
  'minibus',
  'auto',
  'magic_van',
  'toto',
  'ferry',
];

const VEHICLE_BADGE_COLORS: Record<VehicleType, string> = {
  bus: '#3B82F6',
  minibus: '#818CF8',
  auto: '#10B981',
  magic_van: '#F59E0B',
  toto: '#06B6D4',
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
    case 'toto':
      return <Zap size={size} color={color} strokeWidth={2.2} />;
    case 'ferry':
      return <Ship size={size} color={color} strokeWidth={2.2} />;
  }
}

export const DriverAuthForm = memo(function DriverAuthForm({
  onAuthorize,
}: DriverAuthFormProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [dlNumber, setDlNumber] = useState('');
  const [dob, setDob] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('bus');
  const [routeLabel, setRouteLabel] = useState('Route 78');
  const [startStop, setStartStop] = useState('Howrah Station');
  const [dropoffStop, setDropoffStop] = useState('Salt Lake Sec V');
  const [validationError, setValidationError] = useState<string | null>(null);

  const authMutation = useMutation({
    mutationFn: (payload: DriverAuthorizationInput) => onAuthorize(payload),
  });

  const handleNextStep = useCallback(() => {
    const result = validateDriverAuthInput({
      dlNumber,
      dob,
      vehicleNumber: vehicleNumber || 'TEMP0000',
      vehicleType,
      routeLabel: routeLabel || 'Route',
      startStop: startStop || 'Start',
      dropoffStop: dropoffStop || 'End',
    });

    const step1Error = result.errors.dlNumber ?? result.errors.dob ?? null;
    if (step1Error) {
      setValidationError(step1Error);
      return;
    }

    setValidationError(null);
    setStep(2);
  }, [dlNumber, dob, vehicleNumber, vehicleType, routeLabel, startStop, dropoffStop]);

  const handleSubmit = useCallback(() => {
    const payload: DriverAuthorizationInput = {
      dlNumber,
      dob,
      vehicleNumber,
      vehicleType,
      routeLabel,
      startStop,
      dropoffStop,
    };

    const result = validateDriverAuthInput(payload);
    if (!result.valid) {
      setValidationError(
        Object.values(result.errors)[0] ?? 'Please review your vehicle & route fields.'
      );
      return;
    }

    setValidationError(null);
    authMutation.mutate(payload);
  }, [
    dlNumber,
    dob,
    vehicleNumber,
    vehicleType,
    routeLabel,
    startStop,
    dropoffStop,
    authMutation,
  ]);

  const errorBanner =
    validationError ??
    (authMutation.error instanceof Error ? authMutation.error.message : null);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-black"
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 44, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Onboarding Progress Header */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center gap-2.5">
              <View className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 items-center justify-center">
                <ShieldCheck size={18} color="#10B981" strokeWidth={2.4} />
              </View>
              <Text className="text-base font-extrabold text-white tracking-tight">
                SafarSathi Driver
              </Text>
            </View>

            <View className="rounded-full bg-oled-surface border border-oled-border px-3 py-1">
              <Text className="text-xs font-bold text-emerald-400">
                Step {step} of 2
              </Text>
            </View>
          </View>

          {/* 2-Step Segmented Progress Bar */}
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
          /* STEP 1: TEXT-ONLY LICENSE AUTHORIZATION */
          <View className="flex-1 justify-between">
            <View>
              <Text className="text-2xl font-extrabold text-white tracking-tight">
                Verify your license
              </Text>
              <Text className="text-sm text-slate-400 mt-1.5 leading-5">
                Enter your Driving License details to authorize zero-touch telemetry. No document photos needed.
              </Text>

              <View className="mt-6 bg-oled-surface rounded-3xl border border-oled-border p-5 gap-5">
                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Driving License Number
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[54px]">
                    <View className="w-9 h-9 rounded-xl bg-sky-500/15 items-center justify-center">
                      <CreditCard size={18} color="#38BDF8" strokeWidth={2.2} />
                    </View>
                    <TextInput
                      value={dlNumber}
                      onChangeText={(t) => {
                        setDlNumber(t);
                        if (validationError) setValidationError(null);
                      }}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      placeholder="WB0120180012345"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Driving License Number"
                      className="flex-1 text-base font-bold text-white py-2.5"
                    />
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Date of Birth
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[54px]">
                    <View className="w-9 h-9 rounded-xl bg-amber-500/15 items-center justify-center">
                      <Calendar size={18} color="#F59E0B" strokeWidth={2.2} />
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
                      accessibilityLabel="Date of Birth"
                      className="flex-1 text-base font-bold text-white py-2.5"
                    />
                  </View>
                </View>
              </View>

              <View className="mt-4 flex-row items-center gap-2.5 px-2">
                <Lock size={14} color="#10B981" strokeWidth={2.3} />
                <Text className="text-xs font-medium text-slate-400">
                  Validated against RTO vehicle class & stored encrypted on-device.
                </Text>
              </View>
            </View>

            <Pressable
              onPress={handleNextStep}
              accessibilityRole="button"
              accessibilityLabel="Continue to vehicle and route setup"
              className="mt-8 min-h-[56px] rounded-2xl bg-emerald-600 active:bg-emerald-700 items-center justify-center flex-row gap-2.5"
            >
              <Text className="text-base font-extrabold text-white">
                Continue to Vehicle Setup
              </Text>
              <ArrowRight size={19} color="#FFFFFF" strokeWidth={2.5} />
            </Pressable>
          </View>
        ) : (
          /* STEP 2: VEHICLE CLASS & ROUTE SETUP */
          <View className="flex-1 justify-between">
            <View>
              <View className="flex-row items-center justify-between mb-4">
                <Pressable
                  onPress={() => {
                    setValidationError(null);
                    setStep(1);
                  }}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Back to license details"
                  className="flex-row items-center gap-1.5 py-2 px-3 rounded-xl bg-oled-surface border border-oled-border active:bg-slate-900"
                >
                  <ArrowLeft size={15} color="#E2E8F0" strokeWidth={2.4} />
                  <Text className="text-xs font-bold text-slate-200">
                    Edit License
                  </Text>
                </Pressable>

                <View className="flex-row items-center gap-1.5 rounded-full bg-emerald-950/70 border border-emerald-700/60 px-3 py-1">
                  <CheckCircle2 size={13} color="#34D399" strokeWidth={2.4} />
                  <Text className="text-xs font-bold text-emerald-300">
                    DL {dlNumber.trim().toUpperCase()}
                  </Text>
                </View>
              </View>

              <Text className="text-2xl font-extrabold text-white tracking-tight">
                Vehicle & route setup
              </Text>
              <Text className="text-sm text-slate-400 mt-1 leading-5">
                Select your transit vehicle and major endpoints for automatic geofence tracking.
              </Text>

              {/* Vehicle Class 2-Column Selector Grid */}
              <View className="mt-5">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
                  Vehicle Class
                </Text>
                <View className="flex-row flex-wrap gap-2.5">
                  {VEHICLE_TYPES.map((type) => {
                    const selected = vehicleType === type;
                    return (
                      <Pressable
                        key={type}
                        onPress={() => setVehicleType(type)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={{ width: '48%' }}
                        className={`min-h-[56px] p-3 rounded-2xl border flex-row items-center gap-2.5 ${
                          selected
                            ? 'bg-emerald-600/20 border-emerald-400'
                            : 'bg-oled-surface border-oled-border active:bg-slate-900'
                        }`}
                      >
                        <View
                          className={`w-9 h-9 rounded-xl items-center justify-center ${
                            selected ? 'bg-emerald-500' : 'bg-oled-elevated'
                          }`}
                        >
                          <VehicleClassIcon type={type} selected={selected} />
                        </View>
                        <Text
                          numberOfLines={1}
                          className={`text-xs font-extrabold flex-1 ${
                            selected ? 'text-white' : 'text-slate-300'
                          }`}
                        >
                          {VEHICLE_TYPE_LABELS[type]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Registration & Route Card */}
              <View className="mt-5 bg-oled-surface rounded-3xl border border-oled-border p-5 gap-4">
                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Vehicle Registration Number
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[50px]">
                    <View className="w-8 h-8 rounded-xl bg-emerald-500/15 items-center justify-center">
                      <Hash size={16} color="#10B981" strokeWidth={2.3} />
                    </View>
                    <TextInput
                      value={vehicleNumber}
                      onChangeText={setVehicleNumber}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      placeholder="WB-04-J-4421"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Vehicle Registration Number"
                      className="flex-1 text-sm font-bold text-white py-2.5"
                    />
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Assigned Route
                  </Text>
                  <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[50px]">
                    <View className="w-8 h-8 rounded-xl bg-sky-500/15 items-center justify-center">
                      <Navigation size={16} color="#38BDF8" strokeWidth={2.3} />
                    </View>
                    <TextInput
                      value={routeLabel}
                      onChangeText={setRouteLabel}
                      placeholder="Route 78"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Assigned Route"
                      className="flex-1 text-sm font-bold text-white py-2.5"
                    />
                  </View>
                </View>

                <View className="flex-row items-end gap-2.5">
                  <View className="flex-1">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                      Major Start
                    </Text>
                    <View className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[48px]">
                      <View className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <TextInput
                        value={startStop}
                        onChangeText={setStartStop}
                        placeholder="Howrah Station"
                        placeholderTextColor="#64748B"
                        accessibilityLabel="Major Start Stop"
                        className="flex-1 text-sm font-semibold text-white py-2"
                      />
                    </View>
                  </View>

                  <View className="pb-3.5">
                    <ArrowRight size={15} color="#64748B" strokeWidth={2.4} />
                  </View>

                  <View className="flex-1">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                      Major Drop-off
                    </Text>
                    <View className="flex-row items-center gap-2 bg-oled-elevated border border-slate-700 rounded-2xl px-3 min-h-[48px]">
                      <MapPin size={14} color="#F59E0B" strokeWidth={2.4} />
                      <TextInput
                        value={dropoffStop}
                        onChangeText={setDropoffStop}
                        placeholder="Salt Lake Sec V"
                        placeholderTextColor="#64748B"
                        accessibilityLabel="Major Drop-off Stop"
                        className="flex-1 text-sm font-semibold text-white py-2"
                      />
                    </View>
                  </View>
                </View>
              </View>
            </View>

            <Pressable
              onPress={handleSubmit}
              disabled={authMutation.isPending}
              accessibilityRole="button"
              accessibilityLabel="Authorize Driver Account"
              className="mt-6 min-h-[56px] rounded-2xl bg-emerald-600 active:bg-emerald-700 items-center justify-center flex-row gap-2.5"
            >
              {authMutation.isPending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <ShieldCheck size={20} color="#FFFFFF" strokeWidth={2.4} />
              )}
              <Text className="text-base font-extrabold text-white">
                {authMutation.isPending
                  ? 'Authorizing License...'
                  : 'Authorize & Start Passive Mode'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
});
