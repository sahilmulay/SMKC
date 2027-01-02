import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { offlineQueue } from '../storage/offlineQueue';
import { secureStorage } from '../storage/secureStorage';
import { AppConfig } from '../config/appConfig';

export const BACKGROUND_LOCATION_TASK = 'SMKC_BACKGROUND_LOCATION_TASK';
export const TRACKING_INTERVAL_MS = 300_000; // 5 minutes
export const TRACKING_DISTANCE_METERS = 50;

export interface BackgroundTrackingResult {
  started: boolean;
  mode: 'background' | 'foreground_only';
  reason?: string;
}

interface BackgroundTaskData {
  locations?: Location.LocationObject[];
}

// Register background task at module top-level so headless wakeups can process locations.
try {
  if (!TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK)) {
    TaskManager.defineTask<BackgroundTaskData>(
      BACKGROUND_LOCATION_TASK,
      async ({ data, error }) => {
        if (error || !data?.locations?.length) return;

        try {
          const [token, user, apiUrl] = await Promise.all([
            secureStorage.getAccessToken(),
            secureStorage.getUserJson(),
            AppConfig.loadSavedBaseUrl(),
          ]);

          const userId = typeof user?.id === 'string' ? user.id : '';
          if (!token || !userId || !apiUrl) return;

          for (const loc of data.locations) {
            await offlineQueue.enqueueLocation({
              userId,
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
              accuracy: Math.max(0, loc.coords.accuracy ?? 20),
              isMock: Boolean(loc.mocked),
              timestamp: new Date(loc.timestamp || Date.now()).toISOString(),
            });
          }

          await offlineQueue.flushOfflineQueue(userId);
          await offlineQueue.flushPhotoQueue(userId);
        } catch {
          // Keep points safely in SQLite queue if offline or transient failure.
        }
      }
    );
  }
} catch {
  // TaskManager may be unavailable in Jest or web environments.
}

export async function recordAndSyncLocation(
  userId: string,
  coords: { latitude: number; longitude: number; accuracy: number | null },
  timestampMs?: number,
  isMock?: boolean
): Promise<{ syncedCount: number; pendingCount: number; failed: boolean }> {
  await offlineQueue.enqueueLocation({
    userId,
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: Math.max(0, coords.accuracy ?? 20),
    isMock: Boolean(isMock),
    timestamp: new Date(timestampMs || Date.now()).toISOString(),
  });
  return offlineQueue.flushOfflineQueue(userId);
}

export async function startBackgroundTracking(options: {
  notificationTitle: string;
  notificationBody: string;
}): Promise<BackgroundTrackingResult> {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') {
      return { started: false, mode: 'foreground_only', reason: 'FOREGROUND_PERMISSION_DENIED' };
    }

    if (Platform.OS === 'android') {
      try {
        await Notifications.requestPermissionsAsync();
      } catch {
        // Notification permission prompt is best-effort
      }
    }

    const bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted') {
      return { started: false, mode: 'foreground_only', reason: 'BACKGROUND_PERMISSION_REQUIRED' };
    }

    const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
      BACKGROUND_LOCATION_TASK
    ).catch(() => false);

    if (alreadyRunning) {
      return { started: true, mode: 'background' };
    }

    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: TRACKING_INTERVAL_MS,
      distanceInterval: TRACKING_DISTANCE_METERS,
      deferredUpdatesInterval: TRACKING_INTERVAL_MS,
      showsBackgroundLocationIndicator: true,
      pausesUpdatesAutomatically: false,
      foregroundService: {
        notificationTitle: options.notificationTitle,
        notificationBody: options.notificationBody,
        notificationColor: '#1D4ED8',
      },
    });

    return { started: true, mode: 'background' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'BACKGROUND_TRACKING_UNAVAILABLE';
    return { started: false, mode: 'foreground_only', reason: msg };
  }
}

export async function stopBackgroundTracking(): Promise<void> {
  try {
    const isRunning = await Location.hasStartedLocationUpdatesAsync(
      BACKGROUND_LOCATION_TASK
    ).catch(() => false);
    if (isRunning) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch {
    // ignore teardown errors when task is not active
  }

  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // ignore
  }
}
