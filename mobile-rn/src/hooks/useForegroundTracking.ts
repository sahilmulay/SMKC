import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import {
  recordAndSyncLocation,
  startBackgroundTracking,
  stopBackgroundTracking,
} from '../services/backgroundTracking';
import { offlineQueue } from '../storage/offlineQueue';

const MIN_SEND_INTERVAL_MS = 15_000;
const WATCH_TIME_INTERVAL_MS = 30_000;
const WATCH_DISTANCE_METERS = 15;

export interface TrackingSyncState {
  pendingCount: number;
  isBackgroundActive: boolean;
  bgPermissionGranted: boolean;
  isSyncing: boolean;
  requestBackgroundPermission: () => Promise<void>;
  syncNow: () => Promise<void>;
}

export function useForegroundTracking(
  enabled: boolean,
  options?: {
    userId?: string;
    notificationTitle?: string;
    notificationBody?: string;
  }
): TrackingSyncState {
  const lastSentAtRef = useRef<number>(0);
  const userId = options?.userId || '';
  const notificationTitle = options?.notificationTitle || 'SMKC GeoPresence Duty Active';
  const notificationBody =
    options?.notificationBody || 'Recording 30-second duty location updates.';

  const [pendingCount, setPendingCount] = useState(0);
  const [isBackgroundActive, setIsBackgroundActive] = useState(false);
  const [bgPermissionGranted, setBgPermissionGranted] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshPending = useCallback(async () => {
    try {
      const cnt = await offlineQueue.getPendingCount(userId || undefined);
      setPendingCount(cnt);
    } catch {
      // ignore
    }
  }, [userId]);

  const syncNow = useCallback(async () => {
    if (!userId) return;
    setIsSyncing(true);
    try {
      const res = await offlineQueue.flushOfflineQueue(userId);
      setPendingCount(res.pendingCount);
    } finally {
      setIsSyncing(false);
    }
  }, [userId]);

  const requestBackgroundPermission = useCallback(async () => {
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (fg.status !== 'granted') return;
      const bg = await Location.requestBackgroundPermissionsAsync();
      const granted = bg.status === 'granted';
      setBgPermissionGranted(granted);
      if (granted && enabled) {
        const res = await startBackgroundTracking({ notificationTitle, notificationBody });
        setIsBackgroundActive(res.started);
      }
    } catch {
      // ignore if unavailable
    }
  }, [enabled, notificationBody, notificationTitle]);

  useEffect(() => {
    Location.getBackgroundPermissionsAsync()
      .then((res) => setBgPermissionGranted(res.status === 'granted'))
      .catch(() => setBgPermissionGranted(false));
    void refreshPending();
  }, [refreshPending]);

  useEffect(() => {
    if (!enabled) {
      setIsBackgroundActive(false);
      void stopBackgroundTracking();
      return;
    }

    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    const sendCoords = async (
      coords: Location.LocationObjectCoords,
      timestampMs?: number,
      isMock?: boolean
    ) => {
      if (cancelled || !userId) return;
      const now = Date.now();
      if (now - lastSentAtRef.current < MIN_SEND_INTERVAL_MS) return;
      lastSentAtRef.current = now;

      try {
        const res = await recordAndSyncLocation(userId, coords, timestampMs, isMock);
        if (!cancelled) setPendingCount(res.pendingCount);
      } catch {
        await refreshPending();
      }
    };

    const start = async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted' || cancelled) return;

        // Start native 5-min background service (gracefully falls back in Expo Go)
        const bgRes = await startBackgroundTracking({ notificationTitle, notificationBody });
        if (!cancelled) setIsBackgroundActive(bgRes.started);

        // Flush any queued offline points and send an immediate ping
        await syncNow();
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        await sendCoords(current.coords, current.timestamp, Boolean(current.mocked));

        if (cancelled) return;

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: WATCH_TIME_INTERVAL_MS,
            distanceInterval: WATCH_DISTANCE_METERS,
          },
          (loc) => {
            void sendCoords(loc.coords, loc.timestamp, Boolean(loc.mocked));
          }
        );

        fallbackTimer = setInterval(async () => {
          if (cancelled) return;
          try {
            const loc = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            await sendCoords(loc.coords, loc.timestamp, Boolean(loc.mocked));
          } catch {
            // ignore
          }
        }, WATCH_TIME_INTERVAL_MS);
      } catch {
        // Location unavailable or permission denied
      }
    };

    void start();

    return () => {
      cancelled = true;
      subscription?.remove();
      if (fallbackTimer) clearInterval(fallbackTimer);
    };
  }, [enabled, userId, notificationTitle, notificationBody, refreshPending, syncNow]);

  return {
    pendingCount,
    isBackgroundActive,
    bgPermissionGranted,
    isSyncing,
    requestBackgroundPermission,
    syncNow,
  };
}
