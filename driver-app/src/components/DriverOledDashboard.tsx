import {
  Activity,
  ArrowRight,
  BatteryCharging,
  Bus,
  CarFront,
  CloudUpload,
  Compass,
  Gauge,
  LogOut,
  Radio,
  ShieldCheck,
  Ship,
  Truck,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react-native';
import React, { memo, useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { VEHICLE_TYPE_LABELS } from '@/constants/config';
import type {
  DriverSession,
  DriverTelemetrySnapshot,
  VehicleType,
} from '@/types/driver';

interface DriverOledDashboardProps {
  session: DriverSession;
  telemetry: DriverTelemetrySnapshot;
  onManualFlush: () => void;
  onSignOut: () => void;
}

function DashboardVehicleIcon({ type }: { type: VehicleType }) {
  const color = '#34D399';
  const size = 20;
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

export const DriverOledDashboard = memo(function DriverOledDashboard({
  session,
  telemetry,
  onManualFlush,
  onSignOut,
}: DriverOledDashboardProps) {
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.15, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse]);

  const orbRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const isTrackingActive = telemetry.isTaskRunning;
  const lastPingLabel = telemetry.lastEmittedAt
    ? new Date(telemetry.lastEmittedAt).toLocaleTimeString()
    : 'Awaiting 3s GPS lock';

  return (
    <ScrollView
      className="flex-1 bg-black"
      contentContainerStyle={{ padding: 20, paddingBottom: 36, flexGrow: 1 }}
    >
      {/* Authorized Header Card */}
      <View className="bg-oled-surface border border-oled-border rounded-3xl p-4 flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-3 flex-1">
          <View className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 items-center justify-center">
            <DashboardVehicleIcon type={session.vehicleType} />
          </View>
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-base font-extrabold text-white">
                {session.routeLabel}
              </Text>
              <View className="rounded-full bg-oled-elevated border border-slate-700 px-2 py-0.5">
                <Text className="text-[10px] font-bold text-slate-200">
                  {VEHICLE_TYPE_LABELS[session.vehicleType]}
                </Text>
              </View>
            </View>
            <Text className="text-xs font-medium text-slate-400 mt-0.5" numberOfLines={1}>
              {session.vehicleNumber} · {session.authorizedVehicleClass}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5 rounded-full bg-emerald-950/80 border border-emerald-700/70 px-3 py-1.5">
          <BatteryCharging size={13} color="#34D399" strokeWidth={2.4} />
          <Text className="text-[11px] font-bold text-emerald-300">
            OLED Saver
          </Text>
        </View>
      </View>

      {/* Center Zero-Touch Passive Status Orb (Strictly NO Start/End buttons) */}
      <View className="items-center justify-center my-8">
        <View className="items-center justify-center w-56 h-56">
          <Animated.View
            style={[
              {
                position: 'absolute',
                width: 208,
                height: 208,
                borderRadius: 104,
                borderWidth: 1.5,
                borderColor: isTrackingActive ? '#059669' : '#1E293B',
                backgroundColor: isTrackingActive
                  ? 'rgba(16, 185, 129, 0.08)'
                  : 'rgba(30, 41, 59, 0.25)',
              },
              orbRingStyle,
            ]}
          />

          <View
            className={`w-44 h-44 rounded-full items-center justify-center border-2 ${
              isTrackingActive
                ? 'bg-emerald-950/70 border-emerald-500'
                : 'bg-oled-surface border-slate-700'
            }`}
          >
            <View className="w-12 h-12 rounded-2xl bg-emerald-500/15 items-center justify-center mb-2">
              <Radio
                size={28}
                color={isTrackingActive ? '#34D399' : '#94A3B8'}
                strokeWidth={2.3}
              />
            </View>
            <Text className="text-xl font-extrabold tracking-wide text-white">
              {isTrackingActive ? 'ACTIVE' : 'STANDBY'}
            </Text>
            <Text className="text-xs font-bold text-emerald-300 mt-1">
              {telemetry.isMotionActive
                ? 'Route Motion Detected'
                : 'Passive Geofence Watch'}
            </Text>
          </View>
        </View>

        <View className="mt-4 flex-row items-center gap-2 bg-oled-surface border border-oled-border rounded-full px-4 py-2">
          <Text className="text-xs font-bold text-white">{session.startStop}</Text>
          <ArrowRight size={13} color="#10B981" strokeWidth={2.5} />
          <Text className="text-xs font-bold text-white">{session.dropoffStop}</Text>
        </View>
        <Text className="mt-2.5 text-xs text-slate-400 text-center px-6 leading-4">
          Zero-touch operation. Trips initiate and end automatically using geofence & speed (&gt;10 km/h).
        </Text>
      </View>

      {/* 3-Second Telemetry Metrics */}
      <View className="flex-row gap-3">
        <View className="flex-1 bg-oled-surface border border-oled-border rounded-2xl p-4">
          <View className="w-8 h-8 rounded-xl bg-emerald-500/15 items-center justify-center mb-2.5">
            <Gauge size={16} color="#10B981" strokeWidth={2.3} />
          </View>
          <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Speed
          </Text>
          <Text className="mt-1 text-2xl font-extrabold text-white">
            {telemetry.speedKmh}{' '}
            <Text className="text-xs font-semibold text-slate-400">km/h</Text>
          </Text>
        </View>

        <View className="flex-1 bg-oled-surface border border-oled-border rounded-2xl p-4">
          <View className="w-8 h-8 rounded-xl bg-sky-500/15 items-center justify-center mb-2.5">
            <Compass size={16} color="#38BDF8" strokeWidth={2.3} />
          </View>
          <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Heading
          </Text>
          <Text className="mt-1 text-2xl font-extrabold text-white">
            {telemetry.heading}°
          </Text>
        </View>

        <View className="flex-1 bg-oled-surface border border-oled-border rounded-2xl p-4">
          <View className="w-8 h-8 rounded-xl bg-amber-500/15 items-center justify-center mb-2.5">
            <Activity size={16} color="#F59E0B" strokeWidth={2.3} />
          </View>
          <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Cadence
          </Text>
          <Text className="mt-1 text-2xl font-extrabold text-white">
            3<Text className="text-xs font-semibold text-slate-400"> sec</Text>
          </Text>
        </View>
      </View>

      {/* Offline-First Caching Queue Status */}
      <View className="mt-4 bg-oled-surface border border-oled-border rounded-3xl p-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2.5 flex-1">
            <View
              className={`w-9 h-9 rounded-xl items-center justify-center ${
                telemetry.isOnline ? 'bg-emerald-500/15' : 'bg-amber-500/15'
              }`}
            >
              {telemetry.isOnline ? (
                <Wifi size={17} color="#10B981" strokeWidth={2.3} />
              ) : (
                <WifiOff size={17} color="#F59E0B" strokeWidth={2.3} />
              )}
            </View>
            <View className="flex-1">
              <Text className="text-sm font-extrabold text-white" numberOfLines={1}>
                {telemetry.isOnline
                  ? 'Network Online · Live Stream'
                  : 'Dead Zone · Caching Offline'}
              </Text>
              <Text className="text-xs text-slate-400 mt-0.5">
                Last GPS emit: {lastPingLabel} ({telemetry.lastEmitStatus})
              </Text>
            </View>
          </View>

          <View className="rounded-full bg-oled-elevated border border-slate-700 px-3 py-1">
            <Text className="text-xs font-extrabold text-amber-300">
              {telemetry.queuedCount} queued
            </Text>
          </View>
        </View>

        {telemetry.queuedCount > 0 ? (
          <Pressable
            onPress={onManualFlush}
            accessibilityRole="button"
            accessibilityLabel="Bulk flush cached offline GPS payloads"
            className="mt-3.5 min-h-[46px] rounded-2xl bg-emerald-600/20 border border-emerald-500/40 flex-row items-center justify-center gap-2 active:bg-emerald-600/30"
          >
            <CloudUpload size={16} color="#34D399" strokeWidth={2.3} />
            <Text className="text-xs font-extrabold text-emerald-300">
              Bulk-Flush {telemetry.queuedCount} Cached Pings
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Authorization Footer */}
      <View className="mt-auto pt-6 flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-2 flex-1">
          <ShieldCheck size={16} color="#10B981" strokeWidth={2.4} />
          <Text className="text-xs font-semibold text-slate-300" numberOfLines={1}>
            DL {session.dlNumber}
            {session.isDemoSession ? ' · Local Mode' : ' · Verified'}
          </Text>
        </View>

        <Pressable
          onPress={onSignOut}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Revoke driver session and sign out"
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-800 bg-oled-surface flex-row items-center gap-1.5 active:bg-slate-900"
        >
          <LogOut size={14} color="#94A3B8" strokeWidth={2.2} />
          <Text className="text-xs font-bold text-slate-300">Deauthorize</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
});
