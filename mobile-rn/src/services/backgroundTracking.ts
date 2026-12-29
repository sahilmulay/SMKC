import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import { apiClient } from '../api/client';
import { offlineQueue } from '../storage/offlineQueue';
import { secureStorage } from '../storage/secureStorage';

export const BACKGROUND_GPS_TASK = 'SMKC_BACKGROUND_GPS_TASK';
const TRACKING_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

// Must be registered at module top-level before app renders.
TaskManager.defineTask(BACKGROUND_GPS_TASK, async ({ data, error }) => {
  if (error || !data) return;

  const { locations } = data as { locations?: Location.LocationObject[] };
  if (!locations || locations.length === 0) return;

  for (const loc of locations) {
    await offlineQueue.enqueueLocation({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracy: loc.coords.accuracy ?? 25,
      speed: loc.coords.speed,
      isMock: Boolean(loc.mocked),
      deviceTimestamp: new Date(loc.timestamp || Date.now()).toISOString(),
    });
  }

  // Attempt immediate background sync if session token exists
  const token = await secureStorage.getAccessToken();
  if (!token) return;

  const batch = await offlineQueue.getQueuedLocations(50);
  if (batch.length === 0) return;

  try {
    await apiClient.syncLocationBatch(
      batch.map((p) => ({
        latitude: p.latitude,
        longitude: p.longitude,
        accuracy: p.accuracy,
        isMock: p.isMock,
        timestamp: p.deviceTimestamp,
      }))
    );
    await offlineQueue.deleteLocations(
      batch.map((p) => p.id).filter((id): id is number => typeof id === 'number')
    );
  } catch {
    // Keep queued in SQLite; will retry on next 5-minute tick or foreground resume.
  }
});

export async function startBackgroundTracking(): Promise<boolean> {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') return false;

    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== 'granted') return false;

    const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_GPS_TASK);
    if (alreadyRunning) return true;

    await Location.startLocationUpdatesAsync(BACKGROUND_GPS_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: TRACKING_INTERVAL_MS,
      distanceInterval: 0,
      deferredUpdatesInterval: TRACKING_INTERVAL_MS,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'SMKC GeoPresence Duty Active',
        notificationBody: 'Recording 5-minute ward presence updates.',
        notificationColor: '#0F3D5E',
      },
    });
    return true;
  } catch {
    // Gracefully ignored in Expo Go where background tasks require a Dev/Release Build
    return false;
  }
}

export async function stopBackgroundTracking(): Promise<void> {
  try {
    const running = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_GPS_TASK);
    if (running) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_GPS_TASK);
    }
  } catch {
    // Ignore
  }
}
