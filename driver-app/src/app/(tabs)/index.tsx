import { ArrowRight, Clock, Gauge } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DriverRouteProgress } from '@/components/DriverRouteProgress';
import { useDriver } from '@/context/DriverContext';
import {
  evaluateTodayTrips,
  formatScheduleDuration,
  formatTime12h,
} from '@/services/driverAuthService';

export default function DriverLiveTabScreen(): React.JSX.Element {
  const { session, telemetry } = useDriver();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  if (!session) {
    return <SafeAreaView className="flex-1 bg-black" />;
  }

  const { featured, rows } = evaluateTodayTrips(session.trips, now);
  const activeTrip = featured?.trip ?? session.trips[0];

  return (
    <SafeAreaView className="flex-1 bg-black" edges={['top']}>
      <ScrollView
        className="flex-1 bg-black"
        contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}
      >
        {/* Current Speed Card (Only Speed Shown) */}
        <View className="bg-oled-surface border border-oled-border rounded-3xl p-6 items-center">
          <View className="flex-row items-center gap-2 mb-1.5">
            <Gauge size={18} color="#10B981" strokeWidth={2.3} />
            <Text className="text-xs font-extrabold uppercase tracking-widest text-slate-400">
              Speed
            </Text>
          </View>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-6xl font-extrabold text-white tracking-tight">
              {telemetry.speedKmh}
            </Text>
            <Text className="text-lg font-bold text-emerald-400">km/h</Text>
          </View>
        </View>

        {/* Current Trip or Upcoming Trip According to Current Time */}
        {featured ? (
          <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-3">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Clock
                  size={16}
                  color={featured.mode === 'current' ? '#10B981' : '#38BDF8'}
                  strokeWidth={2.3}
                />
                <Text className="text-xs font-extrabold uppercase tracking-wider text-white">
                  {featured.mode === 'current'
                    ? `Now · Trip ${featured.tripNumber}`
                    : `Next · Trip ${featured.tripNumber}`}
                </Text>
              </View>

              <View
                className={`rounded-full px-2.5 py-0.5 border ${
                  featured.mode === 'current'
                    ? 'bg-emerald-950/80 border-emerald-600/60'
                    : 'bg-sky-950/80 border-sky-700/60'
                }`}
              >
                <Text
                  className={`text-[11px] font-extrabold ${
                    featured.mode === 'current'
                      ? 'text-emerald-300'
                      : 'text-sky-300'
                  }`}
                >
                  {featured.statusLabel}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center justify-between bg-oled-elevated border border-slate-800 rounded-2xl p-3.5">
              <View className="flex-1">
                <Text className="text-[10px] font-bold uppercase text-slate-400">
                  From {featured.trip.startStop}
                </Text>
                <Text className="text-lg font-extrabold text-emerald-400 mt-0.5">
                  {formatTime12h(featured.trip.departureTime)}
                </Text>
              </View>

              <ArrowRight size={16} color="#64748B" strokeWidth={2.4} />

              <View className="flex-1 items-end">
                <Text className="text-[10px] font-bold uppercase text-slate-400">
                  To {featured.trip.dropoffStop}
                </Text>
                <Text className="text-lg font-extrabold text-amber-400 mt-0.5">
                  {formatTime12h(featured.trip.arrivalTime)}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* Total Route in Progress Mode */}
        {activeTrip ? (
          <DriverRouteProgress
            routeLabel={activeTrip.routeLabel}
            startStop={activeTrip.startStop}
            intermediateStops={activeTrip.intermediateStops}
            dropoffStop={activeTrip.dropoffStop}
            departureTime={activeTrip.departureTime}
            arrivalTime={activeTrip.arrivalTime}
            progressPercent={featured?.progressPercent ?? 0}
            vehicleType={session.vehicleType}
          />
        ) : null}

        {/* Today's Timetable List (Timing + Start/End Identity) */}
        <View className="bg-oled-surface border border-oled-border rounded-3xl p-5 gap-2.5">
          <View className="flex-row items-center gap-2 mb-1">
            <Clock size={15} color="#38BDF8" strokeWidth={2.3} />
            <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Today&apos;s Trips ({rows.length})
            </Text>
          </View>

          {rows.map(({ trip, tripNumber, state }) => {
            const dur = formatScheduleDuration(
              trip.departureTime,
              trip.arrivalTime
            );
            return (
              <View
                key={trip.id}
                className={`rounded-2xl px-3.5 py-3 border gap-1.5 ${
                  state === 'current'
                    ? 'bg-emerald-950/60 border-emerald-500/60'
                    : 'bg-oled-elevated border-slate-800'
                }`}
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-extrabold text-white">
                    {formatTime12h(trip.departureTime)} →{' '}
                    {formatTime12h(trip.arrivalTime)}
                  </Text>

                  <View
                    className={`rounded-full px-2.5 py-0.5 border ${
                      state === 'current'
                        ? 'bg-emerald-500/20 border-emerald-500/50'
                        : state === 'upcoming'
                          ? 'bg-sky-500/15 border-sky-500/40'
                          : 'bg-slate-800 border-slate-700'
                    }`}
                  >
                    <Text
                      className={`text-[10px] font-extrabold uppercase ${
                        state === 'current'
                          ? 'text-emerald-300'
                          : state === 'upcoming'
                            ? 'text-sky-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {state === 'current'
                        ? 'Now'
                        : state === 'upcoming'
                          ? 'Next'
                          : 'Done'}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-between">
                  <Text
                    className="text-xs font-semibold text-slate-300 flex-1 pr-2"
                    numberOfLines={1}
                  >
                    {trip.startStop} → {trip.dropoffStop}
                  </Text>
                  <Text className="text-[11px] font-bold text-slate-400">
                    Trip {tripNumber}
                    {dur ? ` · ${dur}` : ''}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
