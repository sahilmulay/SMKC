import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient } from '../api/client';

export interface QueuedLocationInput {
  userId?: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: string;
}

export interface QueuedLocation extends QueuedLocationInput {
  id: string;
}

const DB_NAME = 'smkc_geopresence_queue.db';
const FALLBACK_KEY = 'smkc_rn_offline_queue_fallback';

interface SQLiteDatabaseLike {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: unknown[]): Promise<unknown>;
  getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
  getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null>;
}

let dbPromise: Promise<SQLiteDatabaseLike | null> | null = null;
let flushingPromise: Promise<{ syncedCount: number; pendingCount: number; failed: boolean }> | null = null;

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
            timestamp TEXT NOT NULL,
            created_at TEXT NOT NULL
          );
        `);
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

export const offlineQueue = {
  async enqueueLocation(input: QueuedLocationInput): Promise<void> {
    const id = generateId();
    const userId = input.userId || '';
    const db = await getDb();

    if (db) {
      await db.runAsync(
        `INSERT INTO offline_location_queue (id, user_id, latitude, longitude, accuracy, timestamp, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id,
        userId,
        input.latitude,
        input.longitude,
        Math.max(0, input.accuracy),
        input.timestamp,
        new Date().toISOString()
      );
      return;
    }

    const items = await readFallbackQueue();
    items.push({ ...input, userId, id });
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
            timestamp: string;
          }>(
            `SELECT id, user_id, latitude, longitude, accuracy, timestamp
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
            timestamp: string;
          }>(
            `SELECT id, user_id, latitude, longitude, accuracy, timestamp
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
      return;
    }
    await writeFallbackQueue([]);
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
};
