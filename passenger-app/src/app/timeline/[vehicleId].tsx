import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  MoreVertical,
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

export default function VehicleTimelineScreen(): React.JSX.Element {
  const { vehicleId = '' } = useLocalSearchParams<{ vehicleId: string }>();
  const { fallbackVehicleId, toggleFallbackEmission } = usePassenger();
  const {
    data: vehicle,
    isLoading,
    isError,
    error,
    refetch,
    flagGhostVehicle,
  } = useVehicleLiveProgress(String(vehicleId));
  const [flagged, setFlagged] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const isContributing = fallbackVehicleId === String(vehicleId);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, []);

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

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-canvas items-center justify-center">
        <ActivityIndicator size="large" color="#0B1F3A" />
        <Text className="mt-3 text-sm font-semibold text-slate-600">
          Connecting to straight-line timeline...
        </Text>
      </SafeAreaView>
    );
  }

  if (isError) {
    return (
      <SafeAreaView className="flex-1 bg-canvas items-center justify-center px-6 gap-3">
        <AlertTriangle size={28} color="#DC2626" />
        <Text className="text-base font-extrabold text-transit-navy text-center">
          Unable to load live ride
        </Text>
        <Text className="text-xs text-slate-600 text-center">
          {error instanceof Error
            ? error.message
            : 'Connection lost while loading ride telemetry.'}
        </Text>
        <View className="flex-row gap-2.5 mt-2">
          <Pressable
            onPress={handleBack}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200"
          >
            <Text className="text-xs font-bold text-transit-navy">Back</Text>
          </Pressable>
          <Pressable
            onPress={() => void refetch()}
            className="px-4 py-2.5 rounded-xl bg-transit-navy"
          >
            <Text className="text-xs font-extrabold text-white">Retry</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!vehicle) {
    return (
      <SafeAreaView className="flex-1 bg-canvas items-center justify-center px-6 gap-3">
        <AlertTriangle size={28} color="#64748B" />
        <Text className="text-base font-extrabold text-transit-navy text-center">
          Ride not active
        </Text>
        <Text className="text-xs text-slate-600 text-center">
          This trip has completed or is no longer broadcasting.
        </Text>
        <Pressable
          onPress={handleBack}
          className="mt-2 px-5 py-2.5 rounded-xl bg-transit-navy"
        >
          <Text className="text-xs font-extrabold text-white">Back to Search</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      {/* Light Canvas Header matching Driver App */}
      <View className="px-[18px] pt-3 pb-2 flex-row items-center justify-between gap-2.5">
        <Pressable
          onPress={handleBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Go back to ride search"
          className="flex-row items-center gap-1.5 py-2 px-3 rounded-xl bg-white border border-slate-200 active:bg-slate-100"
        >
          <ArrowLeft size={16} color="#0B1F3A" strokeWidth={2.3} />
          <Text className="text-xs font-bold text-transit-navy">Back</Text>
        </Pressable>

        <View className="flex-1 items-center">
          <View className="flex-row items-center gap-2">
            <Text className="text-sm font-extrabold text-transit-navy">
              {vehicle.routeCode}
            </Text>
            <VehicleTypeBadge
              type={vehicle.vehicleType}
              category={vehicle.vehicleCategory}
            />
          </View>
          <Text className="text-[11px] font-semibold text-slate-500 mt-0.5">
            {vehicle.vehicleNumber}
          </Text>
        </View>

        <Pressable
          onPress={() => setOptionsOpen(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="More options"
          className="w-9 h-9 rounded-xl bg-white border border-slate-200 items-center justify-center active:bg-slate-100"
        >
          <MoreVertical size={17} color="#0B1F3A" strokeWidth={2.2} />
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 18, paddingTop: 10, paddingBottom: 88, gap: 14 }}
      >
        <StraightLineTimeline
          stops={vehicle.stops}
          progressPercentage={vehicle.progressPercentage}
          signalPhase={vehicle.signalPhase}
          routeCode={vehicle.routeCode}
          etaMinutes={vehicle.etaMinutes}
          departureTime={vehicle.departureTime}
          arrivalTime={vehicle.arrivalTime}
          vehicleType={vehicle.vehicleType}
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
                Options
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
                  {flagged ? 'Reported' : 'Report Fake / Ghost Ride'}
                </Text>
                <Text className="text-xs text-red-700 mt-0.5">
                  Flag wrong or missing live location.
                </Text>
              </View>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
