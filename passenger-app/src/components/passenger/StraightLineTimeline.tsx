import {
  Bus,
  GitFork,
  Landmark,
  Mail,
  MapPin,
  Radio,
  Store,
} from 'lucide-react-native';
import React, { memo, useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { SignalPhase, StopNode } from '@/types/transit';

interface StraightLineTimelineProps {
  stops: StopNode[];
  progressPercentage: number;
  signalPhase: SignalPhase;
  routeCode: string;
}

const RAIL_LEFT = 24;
const VEHICLE_BADGE_HEIGHT = 38;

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
}: StraightLineTimelineProps) {
  const trackHeight = Math.max(540, stops.length * 66);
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
    <View className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-sm">
      <View className="flex-row items-center justify-between mb-5 pb-3 border-b border-slate-100">
        <View className="flex-row items-center gap-2">
          <View className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
          <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Route Corridor · {routeCode}
          </Text>
        </View>

        <View className="bg-slate-900 rounded-full px-3 py-1">
          <Text className="text-xs font-extrabold text-white">
            {Math.round(clampedProgress)}% Done
          </Text>
        </View>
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
        {stops.map((stop) => {
          const topOffset = 16 + (stop.positionPercent / 100) * trackHeight;
          const isPassed = clampedProgress >= stop.positionPercent;

          return (
            <View
              key={stop.id}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: topOffset - (stop.isMajor ? 14 : 11),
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

              {/* Stop Label & Landmark Pill */}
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

                  <Text
                    numberOfLines={1}
                    className={
                      stop.isMajor
                        ? `text-[15px] font-extrabold ${
                            isPassed ? 'text-slate-900' : 'text-slate-800'
                          }`
                        : `text-xs font-semibold ${
                            isPassed ? 'text-teal-900' : 'text-slate-500'
                          }`
                    }
                  >
                    {stop.name}
                  </Text>

                  {!stop.isMajor && stop.landmarkType ? (
                    <View className="bg-slate-100 border border-slate-200/80 rounded-md px-1.5 py-0.5">
                      <Text className="text-[10px] font-semibold text-slate-500">
                        {stop.landmarkType}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View
                  className={
                    stop.isMajor
                      ? 'bg-slate-100 rounded-lg px-2 py-0.5'
                      : 'px-1'
                  }
                >
                  <Text
                    className={
                      stop.isMajor
                        ? 'text-xs font-extrabold text-slate-800'
                        : 'text-[10px] font-semibold text-slate-400'
                    }
                  >
                    {stop.positionPercent}%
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
              <Radio size={17} color="#FFFFFF" strokeWidth={2.5} />
            ) : (
              <Bus size={17} color="#FFFFFF" strokeWidth={2.5} />
            )}
          </View>
        </Animated.View>
      </View>
    </View>
  );
});
