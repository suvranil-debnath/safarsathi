import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { STORAGE_KEYS } from '@/constants/config';

/**
 * Strictly zero-login passenger identification:
 * Reads a persisted device UUID from SecureStore or creates a new RFC4122 UUID on first launch.
 */
export async function getOrCreatePassengerUuid(): Promise<string> {
  const existing =
    Platform.OS === 'web'
      ? await AsyncStorage.getItem(STORAGE_KEYS.DEVICE_UUID)
      : await SecureStore.getItemAsync(STORAGE_KEYS.DEVICE_UUID);

  if (existing && existing.length >= 16) {
    return existing;
  }

  const freshUuid = Crypto.randomUUID();
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(STORAGE_KEYS.DEVICE_UUID, freshUuid);
  } else {
    await SecureStore.setItemAsync(STORAGE_KEYS.DEVICE_UUID, freshUuid, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    });
  }

  return freshUuid;
}
