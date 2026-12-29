import { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { apiClient } from '../api/client';

const MIN_SEND_INTERVAL_MS = 15_000;
const WATCH_TIME_INTERVAL_MS = 30_000;
const WATCH_DISTANCE_METERS = 20;

/**
 * Sends foreground GPS updates to POST /tracking/locations/batch while the
 * worker is on active duty (PRESENT_TRACKING). Background tracking when the app
 * is closed belongs to Phase 2's native development build.
 */
export function useForegroundTracking(enabled: boolean): void {
  const lastSentAtRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    const sendCoords = async (coords: Location.LocationObjectCoords, timestampMs?: number) => {
      if (cancelled) return;
      const now = Date.now();
      if (now - lastSentAtRef.current < MIN_SEND_INTERVAL_MS) return;
      lastSentAtRef.current = now;

      try {
        await apiClient.sendLocationBatch([
          {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: Math.max(0, coords.accuracy ?? 20),
            timestamp: new Date(timestampMs || now).toISOString(),
          },
        ]);
      } catch {
        // Ignore transient network errors; next interval/move will retry.
      }
    };

    const start = async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted' || cancelled) return;

        // Send an immediate ping on entering active duty (or logging in on another device)
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        await sendCoords(current.coords, current.timestamp);

        if (cancelled) return;

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: WATCH_TIME_INTERVAL_MS,
            distanceInterval: WATCH_DISTANCE_METERS,
          },
          (loc) => {
            void sendCoords(loc.coords, loc.timestamp);
          }
        );

        fallbackTimer = setInterval(async () => {
          if (cancelled) return;
          try {
            const loc = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            await sendCoords(loc.coords, loc.timestamp);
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
  }, [enabled]);
}
