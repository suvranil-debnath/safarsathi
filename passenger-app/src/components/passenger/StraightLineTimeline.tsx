import {
  GitFork,
  Landmark,
  Mail,
  MapPin,
  Radio,
  Store,
} from 'lucide-react-native';
import React, { memo, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { VehicleTypeIcon } from '@/components/common/VehicleTypeBadge';
import type { SignalPhase, StopNode, VehicleType } from '@/types/transit';
import {
  formatClock12h,
  formatMinutes12h,
  isValidTime24h,
  time24hToMinutes,
} from '@/utils/time';

interface StraightLineTimelineProps {
  stops: StopNode[];
  progressPercentage: number;
  signalPhase: SignalPhase;
  routeCode: string;
  etaMinutes?: number;
  departureTime?: string;
  arrivalTime?: string;
  vehicleType?: VehicleType;
}

const RAIL_LEFT = 22;
const VEHICLE_BADGE_HEIGHT = 36;

function resolveStopTimes(
  stop: StopNode,
  index: number,
  totalStops: number,
  progressPercentage: number,
  etaMinutes: number,
  anchorMs: number,
  departureTime?: string,
  arrivalTime?: string
): { actualLabel: string; leavingLabel: string } {
  if (stop.actualTime && stop.leavingTime) {
    return {
      actualLabel: stop.actualTime,
      leavingLabel: stop.leavingTime,
    };
  }

  const isLast = index === totalStops - 1;
  const dwellMinutes = isLast ? 0 : stop.isMajor ? 2 : 1;

  // Scheduled leaving time anchored to the driver's timetable when available
  let leavingLabel = stop.leavingTime;
  if (!leavingLabel && isValidTime24h(departureTime) && isValidTime24h(arrivalTime)) {
    const depMins = time24hToMinutes(departureTime);
    let arrMins = time24hToMinutes(arrivalTime);
    if (arrMins <= depMins) arrMins += 24 * 60;
    const stopSchedMins =
      depMins + (stop.positionPercent / 100) * (arrMins - depMins) + dwellMinutes;
    leavingLabel = formatMinutes12h(stopSchedMins);
  }

  const remainingFraction = Math.max(0.1, (100 - progressPercentage) / 100);
  const totalMinutes = Math.max(20, Math.round(etaMinutes / remainingFraction));
  const tripStartMs = anchorMs - (progressPercentage / 100) * totalMinutes * 60_000;
  const actualMs =
    tripStartMs + (stop.positionPercent / 100) * totalMinutes * 60_000;

  return {
    actualLabel: stop.actualTime ?? formatClock12h(actualMs),
    leavingLabel: leavingLabel ?? formatClock12h(actualMs + dwellMinutes * 60_000),
  };
}

function SubStopLandmarkIcon({
  landmarkType,
  passed,
}: {
  landmarkType?: string;
  passed: boolean;
}) {
  const color = passed ? '#0F766E' : '#64748B';
  const size = 12;
  const normalized = (landmarkType ?? '').toLowerCase();

  if (normalized.includes('bazaar') || normalized.includes('market')) {
    return <Store size={size} color={color} strokeWidth={2.2} />;
  }
  if (normalized.includes('post')) {
    return <Mail size={size} color={color} strokeWidth={2.2} />;
  }
  if (normalized.includes('intersection') || normalized.includes('bridge')) {
    return <GitFork size={size} color={color} strokeWidth={2.2} />;
  }
  return <Landmark size={size} color={color} strokeWidth={2.2} />;
}

export const StraightLineTimeline = memo(function StraightLineTimeline({
  stops,
  progressPercentage,
  signalPhase,
  routeCode,
  etaMinutes = 18,
  departureTime,
  arrivalTime,
  vehicleType = 'bus',
}: StraightLineTimelineProps) {
  const [anchorMs] = useState(() => Date.now());
  const trackHeight = Math.max(580, stops.length * 74);
  const clampedProgress = Math.max(0, Math.min(100, progressPercentage));
  const progressRatio = useSharedValue(clampedProgress / 100);
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0.35);

  useEffect(() => {
    progressRatio.value = withTiming(clampedProgress / 100, {
      duration: 950,
      easing: Easing.out(Easing.cubic),
    });
  }, [clampedProgress, progressRatio]);

  useEffect(() => {
    if (signalPhase === 'dead_reckoning' || signalPhase === 'handover') {
      pulseScale.value = withRepeat(
        withSequence(
          withTiming(1.5, { duration: 850, easing: Easing.out(Easing.ease) }),
          withTiming(1, { duration: 850, easing: Easing.in(Easing.ease) })
        ),
        -1,
        false
      );
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.08, { duration: 850 }),
          withTiming(0.42, { duration: 850 })
        ),
        -1,
        false
      );
    } else {
      pulseScale.value = withTiming(1, { duration: 250 });
      pulseOpacity.value = withTiming(0.22, { duration: 250 });
    }
  }, [signalPhase, pulseScale, pulseOpacity]);

  const fillBarAnimatedStyle = useAnimatedStyle(() => ({
    height: Math.max(10, progressRatio.value * trackHeight),
  }));

  const vehicleMarkerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          progressRatio.value * trackHeight - VEHICLE_BADGE_HEIGHT / 2,
      },
    ],
  }));

  const pulseRingAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const activeFillColor =
    signalPhase === 'dead_reckoning'
      ? '#D97706'
      : signalPhase === 'handover'
        ? '#2563EB'
        : '#059669';

  return (
    <View className="bg-white rounded-3xl border border-slate-200 p-5">
      <View className="flex-row items-center gap-2 mb-4 pb-3 border-b border-slate-100">
        <View className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
        <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Route · {routeCode}
        </Text>
      </View>

      <View style={{ height: trackHeight + 32, position: 'relative' }}>
        {/* Inactive Straight Rail */}
        <View
          style={{
            position: 'absolute',
            left: RAIL_LEFT,
            top: 16,
            width: 5,
            height: trackHeight,
            borderRadius: 999,
            backgroundColor: '#E2E8F0',
          }}
        />

        {/* Active Progress Fill Rail */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: RAIL_LEFT,
              top: 16,
              width: 5,
              borderRadius: 999,
              backgroundColor: activeFillColor,
            },
            fillBarAnimatedStyle,
          ]}
        />

        {/* Stop Nodes */}
        {stops.map((stop, index) => {
          const topOffset = 16 + (stop.positionPercent / 100) * trackHeight;
          const isPassed = clampedProgress >= stop.positionPercent;
          const isLast = index === stops.length - 1;
          const { actualLabel, leavingLabel } = resolveStopTimes(
            stop,
            index,
            stops.length,
            clampedProgress,
            etaMinutes,
            anchorMs,
            departureTime,
            arrivalTime
          );

          return (
            <View
              key={stop.id}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: topOffset - (stop.isMajor ? 18 : 16),
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              {/* Rail Node Column */}
              <View
                style={{
                  width: RAIL_LEFT * 2 + 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {stop.isMajor ? (
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      backgroundColor: isPassed ? activeFillColor : '#FFFFFF',
                      borderWidth: 3.5,
                      borderColor: isPassed ? activeFillColor : '#0B1F3A',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: isPassed ? '#FFFFFF' : '#0B1F3A',
                      }}
                    />
                  </View>
                ) : (
                  <View
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: 5.5,
                      backgroundColor: isPassed ? activeFillColor : '#CBD5E1',
                      borderWidth: 2,
                      borderColor: '#FFFFFF',
                    }}
                  />
                )}
              </View>

              {/* Stop Name + Actual & Leaving Times */}
              <View
                className={`flex-1 flex-row items-center justify-between pl-1.5 pr-1 ${
                  stop.isMajor ? 'py-1' : 'py-0.5'
                }`}
              >
                <View className="flex-row items-center gap-2 flex-1 pr-2">
                  {stop.isMajor ? (
                    <MapPin
                      size={14}
                      color={isPassed ? activeFillColor : '#0B1F3A'}
                      strokeWidth={2.5}
                    />
                  ) : (
                    <SubStopLandmarkIcon
                      landmarkType={stop.landmarkType}
                      passed={isPassed}
                    />
                  )}

                  <View className="flex-1">
                    <Text
                      numberOfLines={1}
                      className={
                        stop.isMajor
                          ? `text-[15px] font-extrabold ${
                              isPassed ? 'text-slate-900' : 'text-slate-800'
                            }`
                          : `text-xs font-semibold ${
                              isPassed ? 'text-teal-900' : 'text-slate-600'
                            }`
                      }
                    >
                      {stop.name}
                    </Text>

                    {!stop.isMajor && stop.landmarkType ? (
                      <Text className="text-[10px] font-medium text-slate-400">
                        {stop.landmarkType}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View className="items-end pl-1">
                  <Text
                    className={`text-[11px] font-extrabold ${
                      isPassed ? 'text-emerald-700' : 'text-transit-navy'
                    }`}
                  >
                    Actual {actualLabel}
                  </Text>
                  <Text className="text-[10px] font-semibold text-slate-500 mt-0.5">
                    {isLast ? `End ${leavingLabel}` : `Leaves ${leavingLabel}`}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}

        {/* Smoothly Animated Vehicle Marker */}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: RAIL_LEFT - 16.5,
              top: 16,
              width: 38,
              height: VEHICLE_BADGE_HEIGHT,
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 30,
            },
            vehicleMarkerAnimatedStyle,
          ]}
        >
          <Animated.View
            style={[
              {
                position: 'absolute',
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: activeFillColor,
              },
              pulseRingAnimatedStyle,
            ]}
          />
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: activeFillColor,
              borderWidth: 3,
              borderColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#0B1F3A',
              shadowOpacity: 0.3,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 3 },
              elevation: 6,
            }}
          >
            {signalPhase === 'handover' ? (
              <Radio size={16} color="#FFFFFF" strokeWidth={2.5} />
            ) : (
              <VehicleTypeIcon type={vehicleType} size={16} color="#FFFFFF" />
            )}
          </View>
        </Animated.View>
      </View>
    </View>
  );
});
