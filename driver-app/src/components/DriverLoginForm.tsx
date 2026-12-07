import { useMutation } from '@tanstack/react-query';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  UserPlus,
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

import {
  validateDriverLoginInput,
  type DriverLoginInput,
} from '@/services/driverAuthService';

interface DriverLoginFormProps {
  onLogin: (input: DriverLoginInput) => Promise<void>;
  onNavigateToRegister: () => void;
}

export const DriverLoginForm = memo(function DriverLoginForm({
  onLogin,
  onNavigateToRegister,
}: DriverLoginFormProps) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const loginMutation = useMutation({
    mutationFn: (payload: DriverLoginInput) => onLogin(payload),
  });

  const handleSubmit = useCallback(() => {
    const payload: DriverLoginInput = { phoneNumber, password };
    const result = validateDriverLoginInput(payload);

    if (!result.valid) {
      setValidationError(
        Object.values(result.errors)[0] ?? 'Enter a valid phone number and password.'
      );
      return;
    }

    setValidationError(null);
    loginMutation.mutate(payload);
  }, [phoneNumber, password, loginMutation]);

  const errorBanner =
    validationError ??
    (loginMutation.error instanceof Error ? loginMutation.error.message : null);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-black"
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-1 justify-between">
          <View>
            {/* Brand Header */}
            <View className="flex-row items-center gap-3.5 mt-2 mb-8">
              <View className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 items-center justify-center">
                <ShieldCheck size={24} color="#10B981" strokeWidth={2.3} />
              </View>
              <View className="flex-1">
                <Text className="text-xl font-extrabold text-white tracking-tight">
                  SafarSathi Driver
                </Text>
                <Text className="text-xs font-semibold text-emerald-400 mt-0.5">
                  Authorized Operator Login
                </Text>
              </View>
            </View>

            <Text className="text-3xl font-extrabold text-white tracking-tight">
              Welcome back
            </Text>
            <Text className="text-sm text-slate-400 mt-1.5 leading-5">
              Sign in with your registered phone number and password to start passive route tracking.
            </Text>

            {errorBanner ? (
              <View className="mt-5 rounded-2xl bg-red-950/80 border border-red-700 px-4 py-3">
                <Text className="text-xs font-bold text-red-200 leading-4">
                  {errorBanner}
                </Text>
              </View>
            ) : null}

            {/* Login Credentials Card */}
            <View className="mt-6 bg-oled-surface rounded-3xl border border-oled-border p-5 gap-5">
              <View>
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Phone Number
                </Text>
                <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[54px]">
                  <View className="w-9 h-9 rounded-xl bg-emerald-500/15 items-center justify-center">
                    <Phone size={18} color="#10B981" strokeWidth={2.2} />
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
                    placeholder="98765 43210"
                    placeholderTextColor="#64748B"
                    accessibilityLabel="Registered Phone Number"
                    className="flex-1 text-base font-bold text-white py-2.5"
                  />
                </View>
              </View>

              <View>
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Password
                </Text>
                <View className="flex-row items-center gap-3 bg-oled-elevated border border-slate-700 rounded-2xl px-3.5 min-h-[54px]">
                  <View className="w-9 h-9 rounded-xl bg-sky-500/15 items-center justify-center">
                    <KeyRound size={18} color="#38BDF8" strokeWidth={2.2} />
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
                    placeholder="Enter your password"
                    placeholderTextColor="#64748B"
                    accessibilityLabel="Password"
                    className="flex-1 text-base font-bold text-white py-2.5"
                  />
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    className="w-9 h-9 rounded-xl items-center justify-center"
                  >
                    {showPassword ? (
                      <EyeOff size={18} color="#94A3B8" />
                    ) : (
                      <Eye size={18} color="#94A3B8" />
                    )}
                  </Pressable>
                </View>
              </View>

              <Pressable
                onPress={handleSubmit}
                disabled={loginMutation.isPending}
                accessibilityRole="button"
                accessibilityLabel="Sign in and activate telemetry"
                className="mt-1 min-h-[54px] rounded-2xl bg-emerald-600 active:bg-emerald-700 items-center justify-center flex-row gap-2.5"
              >
                {loginMutation.isPending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Lock size={18} color="#FFFFFF" strokeWidth={2.4} />
                )}
                <Text className="text-base font-extrabold text-white">
                  {loginMutation.isPending
                    ? 'Verifying Credentials...'
                    : 'Sign In & Activate'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* New Registration Redirect Card */}
          <View className="mt-8 bg-oled-surface rounded-3xl border border-oled-border p-4">
            <View className="flex-row items-center gap-3 mb-3">
              <View className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 items-center justify-center">
                <UserPlus size={19} color="#F59E0B" strokeWidth={2.3} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-extrabold text-white">
                  New to SafarSathi Driver?
                </Text>
                <Text className="text-xs text-slate-400 mt-0.5">
                  Register with your phone, Driving License & vehicle route.
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onNavigateToRegister}
              accessibilityRole="button"
              accessibilityLabel="New driver registration"
              className="min-h-[48px] rounded-2xl bg-oled-elevated border border-slate-700 active:bg-slate-800 flex-row items-center justify-center gap-2"
            >
              <Text className="text-sm font-extrabold text-emerald-400">
                New Driver? Register Now
              </Text>
              <ArrowRight size={16} color="#34D399" strokeWidth={2.5} />
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
});
