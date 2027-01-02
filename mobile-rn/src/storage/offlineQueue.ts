import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient, ApiError } from '../api/client';
import { deleteOfflinePhotoFile, persistOfflinePhoto } from '../utils/photoUtils';

export interface QueuedLocationInput {
  userId?: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  isMock?: boolean;
  timestamp: string;
}

export interface QueuedLocation extends QueuedLocationInput {
  id: string;
}

export type QueuedPhotoKind =
  | 'attendance_checkin'
  | 'attendance_checkout'
  | 'task_before'
  | 'task_after';

export interface QueuedPhotoInput {
  userId?: string;
  kind: QueuedPhotoKind;
  photoUri: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  isMock?: boolean;
  deviceTimestamp: string;
  taskId?: string;
  taskTitle?: string;
  notes?: string;
}

export interface QueuedPhoto extends QueuedPhotoInput {
  id: string;
  createdAt: string;
}

const DB_NAME = 'smkc_geopresence_queue.db';
const FALLBACK_KEY = 'smkc_rn_offline_queue_fallback';
const FALLBACK_PHOTOS_KEY = 'smkc_rn_offline_photo_queue_fallback';

interface SQLiteDatabaseLike {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: unknown[]): Promise<unknown>;
  getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
  getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null>;
}

let dbPromise: Promise<SQLiteDatabaseLike | null> | null = null;
let flushingPromise: Promise<{ syncedCount: number; pendingCount: number; failed: boolean }> | null = null;
let flushingPhotosPromise: Promise<{ syncedCount: number; pendingCount: number; failed: boolean }> | null = null;

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function getDb(): Promise<SQLiteDatabaseLike | null> {
  if (!dbPromise) {
    dbPromise = (async () => {
      try {
        const SQLite = require('expo-sqlite') as {
          openDatabaseAsync?: (name: string) => Promise<SQLiteDatabaseLike>;
        };
        if (!SQLite?.openDatabaseAsync) return null;
        const db = await SQLite.openDatabaseAsync(DB_NAME);
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS offline_location_queue (
            id TEXT PRIMARY KEY NOT NULL,
            user_id TEXT NOT NULL DEFAULT '',
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            accuracy REAL NOT NULL,
            is_mock INTEGER NOT NULL DEFAULT 0,
            timestamp TEXT NOT NULL,
            created_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS offline_photo_queue (
            id TEXT PRIMARY KEY NOT NULL,
            user_id TEXT NOT NULL DEFAULT '',
            kind TEXT NOT NULL,
            photo_uri TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            accuracy REAL NOT NULL,
            is_mock INTEGER NOT NULL DEFAULT 0,
            device_timestamp TEXT NOT NULL,
            task_id TEXT,
            task_title TEXT,
            notes TEXT,
            created_at TEXT NOT NULL
          );
        `);
        // Migrate existing installs that lacked is_mock column
        try {
          await db.execAsync(
            'ALTER TABLE offline_location_queue ADD COLUMN is_mock INTEGER NOT NULL DEFAULT 0;'
          );
        } catch {
          // Column already exists
        }
        return db;
      } catch {
        return null;
      }
    })();
  }
  return dbPromise;
}

async function readFallbackQueue(): Promise<QueuedLocation[]> {
  try {
    const raw = await AsyncStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeFallbackQueue(items: QueuedLocation[]): Promise<void> {
  try {
    await AsyncStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

async function readFallbackPhotoQueue(): Promise<QueuedPhoto[]> {
  try {
    const raw = await AsyncStorage.getItem(FALLBACK_PHOTOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeFallbackPhotoQueue(items: QueuedPhoto[]): Promise<void> {
  try {
    await AsyncStorage.setItem(FALLBACK_PHOTOS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function isTransientUploadError(err: unknown): boolean {
  if (err instanceof ApiError) {
    if (err.statusCode === 0 || err.statusCode >= 500 || err.statusCode === 408 || err.statusCode === 429) {
      return true;
    }
    return err.code === 'NETWORK_OFFLINE' || err.code === 'NETWORK_TIMEOUT';
  }
  return true;
}

export const offlineQueue = {
  async enqueueLocation(input: QueuedLocationInput): Promise<void> {
    const id = generateId();
    const userId = input.userId || '';
    const isMockInt = input.isMock ? 1 : 0;
    const db = await getDb();

    if (db) {
      await db.runAsync(
        `INSERT INTO offline_location_queue (id, user_id, latitude, longitude, accuracy, is_mock, timestamp, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        userId,
        input.latitude,
        input.longitude,
        Math.max(0, input.accuracy),
        isMockInt,
        input.timestamp,
        new Date().toISOString()
      );
      return;
    }

    const items = await readFallbackQueue();
    items.push({ ...input, userId, id, isMock: Boolean(input.isMock) });
    await writeFallbackQueue(items);
  },

  async getPendingCount(userId?: string): Promise<number> {
    const db = await getDb();
    if (db) {
      if (userId) {
        const row = await db.getFirstAsync<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM offline_location_queue WHERE user_id = ? OR user_id = ?',
          userId,
          ''
        );
        return Number(row?.cnt ?? 0);
      }
      const row = await db.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM offline_location_queue'
      );
      return Number(row?.cnt ?? 0);
    }

    const items = await readFallbackQueue();
    if (!userId) return items.length;
    return items.filter((item) => !item.userId || item.userId === userId).length;
  },

  async getPendingLocations(limit = 50, userId?: string): Promise<QueuedLocation[]> {
    const db = await getDb();
    if (db) {
      const rows = userId
        ? await db.getAllAsync<{
            id: string;
            user_id: string;
            latitude: number;
            longitude: number;
            accuracy: number;
            is_mock?: number;
            timestamp: string;
          }>(
            `SELECT id, user_id, latitude, longitude, accuracy, is_mock, timestamp
             FROM offline_location_queue
             WHERE user_id = ? OR user_id = ?
             ORDER BY timestamp ASC
             LIMIT ?`,
            userId,
            '',
            limit
          )
        : await db.getAllAsync<{
            id: string;
            user_id: string;
            latitude: number;
            longitude: number;
            accuracy: number;
            is_mock?: number;
            timestamp: string;
          }>(
            `SELECT id, user_id, latitude, longitude, accuracy, is_mock, timestamp
             FROM offline_location_queue
             ORDER BY timestamp ASC
             LIMIT ?`,
            limit
          );
      return rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        latitude: r.latitude,
        longitude: r.longitude,
        accuracy: r.accuracy,
        isMock: Boolean(r.is_mock),
        timestamp: r.timestamp,
      }));
    }

    const items = await readFallbackQueue();
    const filtered = userId
      ? items.filter((item) => !item.userId || item.userId === userId)
      : items;
    return filtered.slice(0, limit);
  },

  async deleteLocations(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await getDb();
    if (db) {
      const placeholders = ids.map(() => '?').join(', ');
      await db.runAsync(
        `DELETE FROM offline_location_queue WHERE id IN (${placeholders})`,
        ...ids
      );
      return;
    }

    const idSet = new Set(ids);
    const items = await readFallbackQueue();
    await writeFallbackQueue(items.filter((item) => !idSet.has(item.id)));
  },

  async clearAll(): Promise<void> {
    const db = await getDb();
    if (db) {
      await db.runAsync('DELETE FROM offline_location_queue');
      await db.runAsync('DELETE FROM offline_photo_queue');
      return;
    }
    await writeFallbackQueue([]);
    await writeFallbackPhotoQueue([]);
  },

  async flushOfflineQueue(
    userId?: string
  ): Promise<{ syncedCount: number; pendingCount: number; failed: boolean }> {
    if (flushingPromise) return flushingPromise;

    flushingPromise = (async () => {
      let syncedCount = 0;
      let failed = false;

      try {
        while (true) {
          const batch = await offlineQueue.getPendingLocations(50, userId);
          if (batch.length === 0) break;

          await apiClient.sendLocationBatch(
            batch.map((item) => ({
              id: item.id,
              latitude: item.latitude,
              longitude: item.longitude,
              accuracy: item.accuracy,
              isMock: Boolean(item.isMock),
              timestamp: item.timestamp,
            }))
          );

          await offlineQueue.deleteLocations(batch.map((item) => item.id));
          syncedCount += batch.length;
        }
      } catch {
        failed = true;
      }

      const pendingCount = await offlineQueue.getPendingCount(userId);
      return { syncedCount, pendingCount, failed };
    })();

    try {
      return await flushingPromise;
    } finally {
      flushingPromise = null;
    }
  },

  async enqueuePhoto(input: QueuedPhotoInput): Promise<QueuedPhoto> {
    const id = generateId();
    const userId = input.userId || '';
    const createdAt = new Date().toISOString();
    const storedUri = await persistOfflinePhoto(input.photoUri, id);
    const record: QueuedPhoto = {
      ...input,
      id,
      userId,
      photoUri: storedUri,
      isMock: Boolean(input.isMock),
      createdAt,
    };

    const db = await getDb();
    if (db) {
      await db.runAsync(
        `INSERT INTO offline_photo_queue
         (id, user_id, kind, photo_uri, latitude, longitude, accuracy, is_mock, device_timestamp, task_id, task_title, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        record.id,
        record.userId || '',
        record.kind,
        record.photoUri,
        record.latitude,
        record.longitude,
        Math.max(0, record.accuracy),
        record.isMock ? 1 : 0,
        record.deviceTimestamp,
        record.taskId ?? null,
        record.taskTitle ?? null,
        record.notes ?? null,
        record.createdAt
      );
      return record;
    }

    const items = await readFallbackPhotoQueue();
    items.push(record);
    await writeFallbackPhotoQueue(items);
    return record;
  },

  async getPendingPhotoCount(userId?: string): Promise<number> {
    const db = await getDb();
    if (db) {
      if (userId) {
        const row = await db.getFirstAsync<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM offline_photo_queue WHERE user_id = ? OR user_id = ?',
          userId,
          ''
        );
        return Number(row?.cnt ?? 0);
      }
      const row = await db.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM offline_photo_queue'
      );
      return Number(row?.cnt ?? 0);
    }

    const items = await readFallbackPhotoQueue();
    if (!userId) return items.length;
    return items.filter((item) => !item.userId || item.userId === userId).length;
  },

  async getPendingPhotos(userId?: string): Promise<QueuedPhoto[]> {
    const db = await getDb();
    if (db) {
      const rows = userId
        ? await db.getAllAsync<{
            id: string;
            user_id: string;
            kind: QueuedPhotoKind;
            photo_uri: string;
            latitude: number;
            longitude: number;
            accuracy: number;
            is_mock?: number;
            device_timestamp: string;
            task_id?: string | null;
            task_title?: string | null;
            notes?: string | null;
            created_at: string;
          }>(
            `SELECT id, user_id, kind, photo_uri, latitude, longitude, accuracy, is_mock, device_timestamp, task_id, task_title, notes, created_at
             FROM offline_photo_queue
             WHERE user_id = ? OR user_id = ?
             ORDER BY created_at ASC`,
            userId,
            ''
          )
        : await db.getAllAsync<{
            id: string;
            user_id: string;
            kind: QueuedPhotoKind;
            photo_uri: string;
            latitude: number;
            longitude: number;
            accuracy: number;
            is_mock?: number;
            device_timestamp: string;
            task_id?: string | null;
            task_title?: string | null;
            notes?: string | null;
            created_at: string;
          }>(
            `SELECT id, user_id, kind, photo_uri, latitude, longitude, accuracy, is_mock, device_timestamp, task_id, task_title, notes, created_at
             FROM offline_photo_queue
             ORDER BY created_at ASC`
          );

      return rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        kind: r.kind,
        photoUri: r.photo_uri,
        latitude: r.latitude,
        longitude: r.longitude,
        accuracy: r.accuracy,
        isMock: Boolean(r.is_mock),
        deviceTimestamp: r.device_timestamp,
        taskId: r.task_id ?? undefined,
        taskTitle: r.task_title ?? undefined,
        notes: r.notes ?? undefined,
        createdAt: r.created_at,
      }));
    }

    const items = await readFallbackPhotoQueue();
    return userId
      ? items.filter((item) => !item.userId || item.userId === userId)
      : items;
  },

  async deletePhoto(id: string, photoUri?: string): Promise<void> {
    if (photoUri) {
      await deleteOfflinePhotoFile(photoUri);
    }
    const db = await getDb();
    if (db) {
      await db.runAsync('DELETE FROM offline_photo_queue WHERE id = ?', id);
      return;
    }
    const items = await readFallbackPhotoQueue();
    await writeFallbackPhotoQueue(items.filter((item) => item.id !== id));
  },

  async flushPhotoQueue(
    userId?: string
  ): Promise<{ syncedCount: number; pendingCount: number; failed: boolean }> {
    if (flushingPhotosPromise) return flushingPhotosPromise;

    flushingPhotosPromise = (async () => {
      let syncedCount = 0;
      let failed = false;

      const items = await offlineQueue.getPendingPhotos(userId);
      for (const item of items) {
        try {
          if (item.kind === 'attendance_checkin' || item.kind === 'attendance_checkout') {
            await apiClient.submitAttendancePhoto({
              isCheckIn: item.kind === 'attendance_checkin',
              photoUri: item.photoUri,
              latitude: item.latitude,
              longitude: item.longitude,
              accuracy: item.accuracy,
              isMock: item.isMock,
              deviceTimestamp: item.deviceTimestamp,
            });
          } else if (item.kind === 'task_before') {
            await apiClient.submitBeforeTaskPhoto({
              photoUri: item.photoUri,
              latitude: item.latitude,
              longitude: item.longitude,
              accuracy: item.accuracy,
              taskTitle: item.taskTitle || 'Field Task',
              taskNotes: item.notes,
              deviceTimestamp: item.deviceTimestamp,
            });
          } else if (item.kind === 'task_after' && item.taskId) {
            await apiClient.submitAfterTaskPhoto({
              taskId: item.taskId,
              photoUri: item.photoUri,
              latitude: item.latitude,
              longitude: item.longitude,
              accuracy: item.accuracy,
              afterNotes: item.notes,
              deviceTimestamp: item.deviceTimestamp,
            });
          }

          await offlineQueue.deletePhoto(item.id, item.photoUri);
          syncedCount += 1;
        } catch (err) {
          if (isTransientUploadError(err)) {
            failed = true;
            break;
          }
          // Non-retryable 4xx (e.g., already checked out / already submitted): drop stale entry
          await offlineQueue.deletePhoto(item.id, item.photoUri);
        }
      }

      const pendingCount = await offlineQueue.getPendingPhotoCount(userId);
      return { syncedCount, pendingCount, failed };
    })();

    try {
      return await flushingPhotosPromise;
    } finally {
      flushingPhotosPromise = null;
    }
  },
};
