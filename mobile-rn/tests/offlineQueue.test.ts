/// <reference types="jest" />

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
      removeItem: jest.fn(async (k: string) => {
        store.delete(k);
      }),
    },
  };
});

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  hasStartedLocationUpdatesAsync: jest.fn(async () => true),
  startLocationUpdatesAsync: jest.fn(async () => undefined),
  stopLocationUpdatesAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-task-manager', () => ({
  isTaskDefined: jest.fn(() => true),
  defineTask: jest.fn(),
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
}));

import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { offlineQueue } from '../src/storage/offlineQueue';
import { apiClient } from '../src/api/client';
import {
  BACKGROUND_LOCATION_TASK,
  startBackgroundTracking,
  stopBackgroundTracking,
} from '../src/services/backgroundTracking';

describe('Phase 2: Offline Queue & Background Tracking', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await offlineQueue.clearAll();
  });

  test('retains queued points when offline and deletes them after successful sync', async () => {
    await offlineQueue.enqueueLocation({
      userId: 'emp-1',
      latitude: 16.8524,
      longitude: 74.5815,
      accuracy: 12,
      timestamp: '2026-12-29T08:00:00.000Z',
    });
    await offlineQueue.enqueueLocation({
      userId: 'emp-1',
      latitude: 16.853,
      longitude: 74.582,
      accuracy: 15,
      timestamp: '2026-12-29T08:05:00.000Z',
    });

    expect(await offlineQueue.getPendingCount('emp-1')).toBe(2);

    const spy = jest
      .spyOn(apiClient, 'sendLocationBatch')
      .mockRejectedValueOnce(new Error('Network offline'));

    const offlineRes = await offlineQueue.flushOfflineQueue('emp-1');
    expect(offlineRes.failed).toBe(true);
    expect(offlineRes.pendingCount).toBe(2);

    spy.mockResolvedValueOnce({ ingestedCount: 2 });

    const onlineRes = await offlineQueue.flushOfflineQueue('emp-1');
    expect(onlineRes.failed).toBe(false);
    expect(onlineRes.syncedCount).toBe(2);
    expect(onlineRes.pendingCount).toBe(0);

    spy.mockRestore();
  });

  test('isolates queued points by userId', async () => {
    await offlineQueue.enqueueLocation({
      userId: 'emp-1',
      latitude: 16.85,
      longitude: 74.58,
      accuracy: 10,
      timestamp: '2026-12-29T08:00:00.000Z',
    });
    await offlineQueue.enqueueLocation({
      userId: 'emp-2',
      latitude: 16.86,
      longitude: 74.59,
      accuracy: 10,
      timestamp: '2026-12-29T08:00:00.000Z',
    });

    expect(await offlineQueue.getPendingCount('emp-1')).toBe(1);
    expect(await offlineQueue.getPendingCount('emp-2')).toBe(1);
  });

  test('starts 30-second background tracking and cleanly tears down notification on stop', async () => {
    (Location.hasStartedLocationUpdatesAsync as jest.Mock).mockResolvedValueOnce(false);

    const startRes = await startBackgroundTracking({
      notificationTitle: 'SMKC Duty',
      notificationBody: 'Tracking active',
    });

    expect(startRes.started).toBe(true);
    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledWith(
      BACKGROUND_LOCATION_TASK,
      expect.objectContaining({
        timeInterval: 30_000,
        distanceInterval: 15,
      })
    );

    (Location.hasStartedLocationUpdatesAsync as jest.Mock).mockResolvedValueOnce(true);
    await stopBackgroundTracking();

    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledWith(BACKGROUND_LOCATION_TASK);
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
  });
});
