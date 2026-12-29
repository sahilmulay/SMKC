import * as SQLite from 'expo-sqlite';

export interface QueuedLocationPoint {
  id?: number;
  latitude: number;
  longitude: number;
  accuracy: number;
  speed?: number | null;
  isMock: boolean;
  deviceTimestamp: string;
}

export interface QueuedAttendanceSubmission {
  id?: number;
  isCheckIn: boolean;
  photoUri: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  isMock: boolean;
  deviceTimestamp: string;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('smkc_geopresence_queue.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS queued_locations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          accuracy REAL NOT NULL,
          speed REAL,
          is_mock INTEGER NOT NULL DEFAULT 0,
          device_timestamp TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS queued_attendance (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          is_check_in INTEGER NOT NULL,
          photo_uri TEXT NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          accuracy REAL NOT NULL,
          is_mock INTEGER NOT NULL DEFAULT 0,
          device_timestamp TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export const offlineQueue = {
  async enqueueLocation(point: QueuedLocationPoint): Promise<void> {
    try {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO queued_locations (latitude, longitude, accuracy, speed, is_mock, device_timestamp)
         VALUES (?, ?, ?, ?, ?, ?)`,
        point.latitude,
        point.longitude,
        point.accuracy,
        point.speed ?? null,
        point.isMock ? 1 : 0,
        point.deviceTimestamp
      );
    } catch {
      // Ignore if SQLite unavailable in test environment
    }
  },

  async getQueuedLocations(limit = 50): Promise<QueuedLocationPoint[]> {
    try {
      const db = await getDb();
      const rows = await db.getAllAsync<{
        id: number;
        latitude: number;
        longitude: number;
        accuracy: number;
        speed: number | null;
        is_mock: number;
        device_timestamp: string;
      }>(`SELECT * FROM queued_locations ORDER BY id ASC LIMIT ?`, limit);
      return rows.map((r) => ({
        id: r.id,
        latitude: r.latitude,
        longitude: r.longitude,
        accuracy: r.accuracy,
        speed: r.speed,
        isMock: r.is_mock === 1,
        deviceTimestamp: r.device_timestamp,
      }));
    } catch {
      return [];
    }
  },

  async deleteLocations(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    try {
      const db = await getDb();
      const placeholders = ids.map(() => '?').join(',');
      await db.runAsync(`DELETE FROM queued_locations WHERE id IN (${placeholders})`, ...ids);
    } catch {
      // Ignore
    }
  },

  async enqueueAttendance(item: QueuedAttendanceSubmission): Promise<void> {
    try {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO queued_attendance (is_check_in, photo_uri, latitude, longitude, accuracy, is_mock, device_timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        item.isCheckIn ? 1 : 0,
        item.photoUri,
        item.latitude,
        item.longitude,
        item.accuracy,
        item.isMock ? 1 : 0,
        item.deviceTimestamp
      );
    } catch {
      // Ignore
    }
  },

  async getQueuedAttendance(): Promise<QueuedAttendanceSubmission[]> {
    try {
      const db = await getDb();
      const rows = await db.getAllAsync<{
        id: number;
        is_check_in: number;
        photo_uri: string;
        latitude: number;
        longitude: number;
        accuracy: number;
        is_mock: number;
        device_timestamp: string;
      }>(`SELECT * FROM queued_attendance ORDER BY id ASC`);
      return rows.map((r) => ({
        id: r.id,
        isCheckIn: r.is_check_in === 1,
        photoUri: r.photo_uri,
        latitude: r.latitude,
        longitude: r.longitude,
        accuracy: r.accuracy,
        isMock: r.is_mock === 1,
        deviceTimestamp: r.device_timestamp,
      }));
    } catch {
      return [];
    }
  },

  async deleteAttendance(id: number): Promise<void> {
    try {
      const db = await getDb();
      await db.runAsync(`DELETE FROM queued_attendance WHERE id = ?`, id);
    } catch {
      // Ignore
    }
  },

  async getPendingCount(): Promise<number> {
    try {
      const db = await getDb();
      const loc = await db.getFirstAsync<{ c: number }>(
        `SELECT COUNT(*) AS c FROM queued_locations`
      );
      const att = await db.getFirstAsync<{ c: number }>(
        `SELECT COUNT(*) AS c FROM queued_attendance`
      );
      return (loc?.c ?? 0) + (att?.c ?? 0);
    } catch {
      return 0;
    }
  },
};
