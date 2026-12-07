import { Bus, CarFront, MapPin, Ship, Truck } from 'lucide-react-native';
import React, { memo, useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { VehicleType } from '@/types/driver';

interface DriverRouteProgressProps {
  routeLabel: string;
  startStop: string;
  intermediateStops: string[];
  dropoffStop: string;
  progressPercent: number;
  vehicleType: VehicleType;
}

const RAIL_LEFT = 22;
const MARKER_SIZE = 32;

function MarkerIcon({ type }: { type: VehicleType }) {
  const color = '#FFFFFF';
  const size = 15;
  switch (type) {
    case 'bus':
    case 'minibus':
      return <Bus size={size} color={color} strokeWidth={2.4} />;
    case 'auto':
      return <CarFront size={size} color={color} strokeWidth={2.4} />;
    case 'magic_van':
      return <Truck size={size} color={color} strokeWidth={2.4} />;
    case 'ferry':
      return <Ship size={size} color={color} strokeWidth={2.4} />;
  }
}

export const DriverRouteProgress = memo(function DriverRouteProgress({
  routeLabel,
  startStop,
  intermediateStops,
  dropoffStop,
  progressPercent,
  vehicleType,
}: DriverRouteProgressProps) {
  const allStops = [
    { name: startStop, isMajor: true, roleLabel: 'Origin' },
    ...intermediateStops.map((s, idx) => ({
      name: s,
      isMajor: false,
      roleLabel: `Stop ${idx + 1}`,
    })),
    { name: dropoffStop, isMajor: true, roleLabel: 'Destination' },
  ];

  const trackHeight = Math.max(260, allStops.length * 58);
  const clamped = Math.max(0, Math.min(100, progressPercent));
  const ratio = useSharedValue(clamped / 100);

  useEffect(() => {
    ratio.value = withTiming(clamped / 100, {
      duration: 850,
      easing: Easing.out(Easing.cubic),
    });
  }, [clamped, ratio]);

  const fillStyle = useAnimatedStyle(() => ({
    height: Math.max(8, ratio.value * trackHeight),
  }));

  const markerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: ratio.value * trackHeight - MARKER_SIZE / 2 }],
  }));

  return (
    <View className="bg-oled-surface border border-oled-border rounded-3xl p-5">
      <View className="flex-row items-center justify-between mb-4 pb-3 border-b border-slate-800">
        <View className="flex-row items-center gap-2">
          <View className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
            Route Progress · {routeLabel}
          </Text>
        </View>
        <View className="rounded-full bg-emerald-950/80 border border-emerald-700/60 px-2.5 py-0.5">
          <Text className="text-xs font-extrabold text-emerald-300">
            {Math.round(clamped)}%
          </Text>
        </View>
      </View>

      <View style={{ height: trackHeight + 24, position: 'relative' }}>
        {/* Background Rail */}
        <View
          style={{
            position: 'absolute',
            left: RAIL_LEFT,
            top: 12,
            width: 4,
            height: trackHeight,
            borderRadius: 999,
            backgroundColor: '#1E293B',
          }}
        />

        {/* Active Progress Rail */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: RAIL_LEFT,
              top: 12,
              width: 4,
              borderRadius: 999,
              backgroundColor: '#10B981',
            },
            fillStyle,
          ]}
        />

        {/* Stops Along Straight Line */}
        {allStops.map((stop, idx) => {
          const pct = Math.round((idx / Math.max(1, allStops.length - 1)) * 100);
          const topOffset = 12 + (pct / 100) * trackHeight;
          const isPassed = clamped >= pct;
          const isDestination = idx === allStops.length - 1;

          return (
            <View
              key={`${stop.name}-${idx}`}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: topOffset - (stop.isMajor ? 12 : 9),
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <View
                style={{
                  width: RAIL_LEFT * 2 + 4,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {stop.isMajor ? (
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: isPassed ? '#10B981' : '#0A0F18',
                      borderWidth: 3,
                      borderColor: isPassed
                        ? '#10B981'
                        : isDestination
                          ? '#F59E0B'
                          : '#34D399',
                    }}
                  />
                ) : (
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: isPassed ? '#10B981' : '#475569',
                      borderWidth: 2,
                      borderColor: '#0A0F18',
                    }}
                  />
                )}
              </View>

              <View className="flex-1 flex-row items-center justify-between pl-1 pr-1">
                <View className="flex-row items-center gap-2 flex-1 pr-2">
                  {stop.isMajor ? (
                    <MapPin
                      size={13}
                      color={
                        isPassed
                          ? '#34D399'
                          : isDestination
                            ? '#F59E0B'
                            : '#10B981'
                      }
                      strokeWidth={2.4}
                    />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    className={
                      stop.isMajor
                        ? 'text-sm font-extrabold text-white'
                        : `text-xs font-semibold ${
                            isPassed ? 'text-emerald-300' : 'text-slate-400'
                          }`
                    }
                  >
                    {stop.name}
                  </Text>
                </View>

                <Text className="text-[11px] font-bold text-slate-500">
                  {stop.roleLabel}
                </Text>
              </View>
            </View>
          );
        })}

        {/* Animated Gliding Vehicle Marker */}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: RAIL_LEFT - 14,
              top: 12,
              width: MARKER_SIZE,
              height: MARKER_SIZE,
              borderRadius: 16,
              backgroundColor: '#10B981',
              borderWidth: 2.5,
              borderColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 20,
            },
            markerStyle,
          ]}
        >
          <MarkerIcon type={vehicleType} />
        </Animated.View>
      </View>
    </View>
  );
});
