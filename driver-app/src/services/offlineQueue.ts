import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

import { DRIVER_CONFIG, STORAGE_KEYS } from '@/constants/config';
import type { TelemetryPayload } from '@/types/driver';

type QueueListener = (count: number) => void;

const queueListeners = new Set<QueueListener>();
let flushInFlight = false;

function notifyQueueListeners(count: number): void {
  queueListeners.forEach((listener) => {
    try {
      listener(count);
    } catch {
      // Ignore individual subscriber failures
    }
  });
}

export function subscribeQueueCount(listener: QueueListener): () => void {
  queueListeners.add(listener);
  return () => {
    queueListeners.delete(listener);
  };
}

export async function readOfflineQueue(): Promise<TelemetryPayload[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as TelemetryPayload[]) : [];
  } catch {
    return [];
  }
}

export async function getQueuedTelemetryCount(): Promise<number> {
  const items = await readOfflineQueue();
  return items.length;
}

export async function enqueueTelemetry(payload: TelemetryPayload): Promise<number> {
  const current = await readOfflineQueue();
  const next = [...current, payload];
  const bounded =
    next.length > DRIVER_CONFIG.MAX_OFFLINE_QUEUE_ITEMS
      ? next.slice(next.length - DRIVER_CONFIG.MAX_OFFLINE_QUEUE_ITEMS)
      : next;

  await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(bounded));
  notifyQueueListeners(bounded.length);
  return bounded.length;
}

export async function flushTelemetryQueue(
  sendBatch: (batch: TelemetryPayload[]) => Promise<boolean>
): Promise<{ flushed: number; remaining: number }> {
  if (flushInFlight) {
    const count = await getQueuedTelemetryCount();
    return { flushed: 0, remaining: count };
  }

  flushInFlight = true;
  try {
    const batch = await readOfflineQueue();
    if (batch.length === 0) {
      return { flushed: 0, remaining: 0 };
    }

    const ok = await sendBatch(batch);
    if (!ok) {
      return { flushed: 0, remaining: batch.length };
    }

    const flushedIds = new Set(batch.map((item) => item.id));
    const latest = await readOfflineQueue();
    const remainingItems = latest.filter((item) => !flushedIds.has(item.id));

    if (remainingItems.length === 0) {
      await AsyncStorage.removeItem(STORAGE_KEYS.OFFLINE_QUEUE);
    } else {
      await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(remainingItems));
    }

    notifyQueueListeners(remainingItems.length);
    return { flushed: batch.length, remaining: remainingItems.length };
  } finally {
    flushInFlight = false;
  }
}

export function isNetConnected(state: NetInfoState): boolean {
  return Boolean(state.isConnected) && state.isInternetReachable !== false;
}

export function subscribeNetworkReconnectFlush(
  onOnline: (online: boolean) => void
): () => void {
  void NetInfo.fetch().then((initialState) => {
    onOnline(isNetConnected(initialState));
  });

  return NetInfo.addEventListener((state) => {
    onOnline(isNetConnected(state));
  });
}
