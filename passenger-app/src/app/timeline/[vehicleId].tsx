import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Gauge,
  MoreVertical,
  Radio,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { VehicleTypeBadge } from '@/components/common/VehicleTypeBadge';
import { ContributionBar } from '@/components/passenger/ContributionBar';
import { StraightLineTimeline } from '@/components/passenger/StraightLineTimeline';
import { usePassenger } from '@/context/PassengerContext';
import { useVehicleLiveProgress } from '@/hooks/useVehicleLiveProgress';
import type { SignalPhase } from '@/types/transit';

const PHASE_COPY: Record<
  SignalPhase,
  { title: string; subtitle: string; container: string; text: string; iconBg: string }
> = {
  live: {
    title: '0–15s Live Driver Telemetry',
    subtitle: 'Snapped to route polyline · real-time updates (<3s)',
    container: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-950',
    iconBg: 'bg-emerald-100',
  },
  dead_reckoning: {
    title: '16–59s Dead Reckoning Phase',
    subtitle: 'Driver signal briefly lost · projecting velocity smoothly',
    container: 'bg-amber-50 border-amber-200',
    text: 'text-amber-950',
    iconBg: 'bg-amber-100',
  },
  handover: {
    title: '60s+ Crowdsourced Passenger Handover',
    subtitle: 'Promoted passenger device is keeping this vehicle live',
    container: 'bg-blue-50 border-blue-200',
    text: 'text-blue-950',
    iconBg: 'bg-blue-100',
  },
  offline: {
    title: 'Signal Temporarily Offline',
    subtitle: 'Awaiting telemetry from driver or onboard passengers',
    container: 'bg-slate-100 border-slate-200',
    text: 'text-slate-900',
    iconBg: 'bg-slate-200',
  },
};

export default function VehicleTimelineScreen(): React.JSX.Element {
  const { vehicleId = '' } = useLocalSearchParams<{ vehicleId: string }>();
  const { fallbackVehicleId, toggleFallbackEmission } = usePassenger();
  const { data: vehicle, isLoading, flagGhostVehicle } = useVehicleLiveProgress(
    String(vehicleId)
  );
  const [flagged, setFlagged] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const isContributing = fallbackVehicleId === String(vehicleId);

  const handleToggleContribution = useCallback(async () => {
    const result = await toggleFallbackEmission(String(vehicleId));
    if (result.permissionDenied) {
      Alert.alert(
        'Location Permission Required',
        'Allow location access so SafarSathi can use your device as an anonymous fallback emitter if the driver signal drops.'
      );
    }
  }, [toggleFallbackEmission, vehicleId]);

  const handleFlagGhost = useCallback(() => {
    setOptionsOpen(false);
    if (flagged) return;
    flagGhostVehicle();
    setFlagged(true);
    Alert.alert(
      'Vehicle Reported',
      'Thanks! Our trust engine will cross-check trajectory scores and suppress bad telemetry if confirmed.'
    );
  }, [flagged, flagGhostVehicle]);

  if (isLoading || !vehicle) {
    return (
      <SafeAreaView className="flex-1 bg-canvas items-center justify-center">
        <ActivityIndicator size="large" color="#0B1F3A" />
        <Text className="mt-3 text-sm font-semibold text-slate-600">
          Connecting to straight-line timeline...
        </Text>
      </SafeAreaView>
    );
  }

  const phaseInfo = PHASE_COPY[vehicle.signalPhase];

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {/* Rich Navy Top Bar */}
      <View className="bg-transit-navy px-4 pt-3 pb-4 border-b border-slate-800">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back to route search"
            className="w-11 h-11 rounded-2xl bg-slate-800/90 border border-slate-700 items-center justify-center active:bg-slate-700"
          >
            <ArrowLeft size={20} color="#FFFFFF" strokeWidth={2.3} />
          </Pressable>

          <View className="flex-1">
            <View className="flex-row items-center gap-2 flex-wrap">
              <Text className="text-lg font-extrabold text-white">
                {vehicle.routeCode}
              </Text>
              <VehicleTypeBadge type={vehicle.vehicleType} />
            </View>
            <Text className="text-xs font-medium text-slate-300 mt-1" numberOfLines={1}>
              {vehicle.origin} → {vehicle.destination} · {vehicle.vehicleNumber}
            </Text>
          </View>

          <Pressable
            onPress={() => setOptionsOpen(true)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="More route options"
            className="w-11 h-11 rounded-2xl bg-slate-800/90 border border-slate-700 items-center justify-center active:bg-slate-700"
          >
            <MoreVertical size={19} color="#E2E8F0" strokeWidth={2.2} />
          </Pressable>
        </View>

        {/* Glanceable Stat Strip */}
        <View className="flex-row gap-2.5 mt-3.5">
          <View className="flex-1 bg-slate-800/80 border border-slate-700 rounded-xl px-3 py-2 flex-row items-center gap-2">
            <Clock size={14} color="#34D399" strokeWidth={2.3} />
            <Text className="text-xs font-extrabold text-white">
              {vehicle.etaMinutes} min ETA
            </Text>
          </View>

          <View className="flex-1 bg-slate-800/80 border border-slate-700 rounded-xl px-3 py-2 flex-row items-center gap-2">
            <Gauge size={14} color="#38BDF8" strokeWidth={2.3} />
            <Text className="text-xs font-extrabold text-white">
              {vehicle.currentSpeedKmh} km/h
            </Text>
          </View>

          <View className="flex-1 bg-slate-800/80 border border-slate-700 rounded-xl px-3 py-2 flex-row items-center gap-2">
            <Users size={14} color="#FBBF24" strokeWidth={2.3} />
            <Text className="text-xs font-extrabold text-white">
              {vehicle.passengerContributors} riders
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }}
      >
        <View
          className={`rounded-2xl border px-4 py-3.5 flex-row items-center gap-3 ${phaseInfo.container}`}
        >
          <View className={`w-10 h-10 rounded-xl items-center justify-center ${phaseInfo.iconBg}`}>
            {vehicle.signalPhase === 'dead_reckoning' ? (
              <ShieldAlert size={19} color="#B45309" strokeWidth={2.3} />
            ) : (
              <Radio
                size={19}
                color={vehicle.signalPhase === 'handover' ? '#1D4ED8' : '#047857'}
                strokeWidth={2.3}
              />
            )}
          </View>
          <View className="flex-1">
            <Text className={`text-xs font-extrabold ${phaseInfo.text}`}>
              {phaseInfo.title}
            </Text>
            <Text className="text-xs font-medium text-slate-600 mt-0.5 leading-4">
              {phaseInfo.subtitle}
            </Text>
          </View>
        </View>

        <StraightLineTimeline
          stops={vehicle.stops}
          progressPercentage={vehicle.progressPercentage}
          signalPhase={vehicle.signalPhase}
          routeCode={vehicle.routeCode}
        />
      </ScrollView>

      <ContributionBar
        isContributing={isContributing}
        onToggleContribution={() => void handleToggleContribution()}
      />

      {/* Secondary Action Sheet Modal (keeps Ghost reporting off the main screen) */}
      <Modal
        visible={optionsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOptionsOpen(false)}
      >
        <Pressable
          onPress={() => setOptionsOpen(false)}
          className="flex-1 bg-black/50 justify-end"
        >
          <Pressable
            onPress={() => undefined}
            className="bg-white rounded-t-3xl px-5 pt-4 pb-8 border-t border-slate-200"
          >
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-extrabold text-slate-900">
                Route Actions
              </Text>
              <Pressable
                onPress={() => setOptionsOpen(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close route actions"
                className="w-9 h-9 rounded-full bg-slate-100 items-center justify-center"
              >
                <X size={18} color="#334155" />
              </Pressable>
            </View>

            <Pressable
              onPress={handleFlagGhost}
              disabled={flagged}
              accessibilityRole="button"
              accessibilityLabel="Report inaccurate or ghost vehicle"
              className={`min-h-[54px] rounded-2xl border px-4 flex-row items-center gap-3 ${
                flagged
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-red-50 border-red-200 active:bg-red-100'
              }`}
            >
              <View className="w-9 h-9 rounded-xl bg-red-100 items-center justify-center">
                <AlertTriangle size={18} color="#DC2626" strokeWidth={2.3} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-extrabold text-red-900">
                  {flagged ? 'Vehicle Already Reported' : 'Report Ghost / Inaccurate Vehicle'}
                </Text>
                <Text className="text-xs text-red-700 mt-0.5">
                  Flags fake or mismatched live tracking for trust-score review.
                </Text>
              </View>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
