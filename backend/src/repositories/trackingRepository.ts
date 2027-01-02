import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';
import { getIstDateString } from '../utils/istDate';

export interface LocationPoint {
  id: string;
  tracking_session_id: string;
  employee_id: string;
  attendance_id: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  device_timestamp: string;
  server_receipt_timestamp: string;
  geofence_status: string;
  is_mock: number;
  sync_status: string;
  created_at: string;
  attendance_status?: string;
  check_out_time?: string | null;
}

export interface GeofenceEvent {
  id: string;
  tracking_session_id: string;
  employee_id: string;
  ward_id: string;
  event_type: string;
  event_timestamp: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  resolved: number;
  reviewed_by: string | null;
  review_notes: string | null;
  reviewed_at: string | null;
  created_at: string;

  // Joined
  employee_code?: string;
  employee_name?: string;
  ward_number?: number;
  ward_name?: string;
  reviewer_name?: string;
}

export interface LiveTrackingStatus {
  employee_id: string;
  employee_code: string;
  employee_name: string;
  designation: string;
  role_name?: string;
  department_name: string;
  ward_id: string;
  ward_number: number;
  ward_name: string;
  attendance_id: string;
  check_in_time: string;
  tracking_session_id: string;
  tracking_status: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  last_updated: string;
  geofence_status: string;
  is_mock: number;
}

export class TrackingRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async findActiveSession(employeeId: string): Promise<{ id: string; attendance_id: string; session_start: string; total_points: number; violation_count: number } | null> {
    const sql = `
      SELECT ts.id, ts.attendance_id, ts.session_start, ts.total_points, ts.violation_count
      FROM tracking_sessions ts
      WHERE ts.employee_id = $1 AND ts.status = 'ACTIVE'
    `;
    return await this.connection.queryOne(sql, [employeeId]);
  }

  async getLatestLocation(trackingSessionId: string): Promise<LocationPoint | null> {
    const sql = `
      SELECT * FROM location_history
      WHERE tracking_session_id = $1
      ORDER BY device_timestamp DESC
      LIMIT 1
    `;
    return await this.connection.queryOne<LocationPoint>(sql, [trackingSessionId]);
  }

  /**
   * Ingests a batch of continuous 5-minute GPS updates.
   * Records are immutable and preserved forever in location_history.
   * Includes duplicate and replay protection against re-transmitted offline batches.
   */
  async insertBatch(
    points: Array<{
      id?: string;
      trackingSessionId: string;
      employeeId: string;
      attendanceId: string;
      latitude: number;
      longitude: number;
      accuracy: number;
      deviceTimestamp: string;
      geofenceStatus: string;
      isMock?: number;
      syncStatus?: string;
    }>
  ): Promise<number> {
    if (points.length === 0) return 0;
    const now = new Date().toISOString();

    return await this.connection.transaction(async (trx) => {
      let count = 0;
      for (const p of points) {
        const id = p.id || uuidv4();

        // Idempotency / Replay protection: skip if point already exists by id or timestamp within session
        const existing = await trx.queryOne<{ id: string }>(
          `SELECT id FROM location_history
           WHERE id = $1 OR (tracking_session_id = $2 AND device_timestamp = $3)
           LIMIT 1`,
          [id, p.trackingSessionId, p.deviceTimestamp]
        );
        if (existing) {
          continue;
        }

        await trx.execute(
          `INSERT INTO location_history (
             id, tracking_session_id, employee_id, attendance_id,
             latitude, longitude, accuracy, device_timestamp, server_receipt_timestamp,
             geofence_status, is_mock, sync_status, created_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $9)`,
          [
            id,
            p.trackingSessionId,
            p.employeeId,
            p.attendanceId,
            p.latitude,
            p.longitude,
            p.accuracy,
            p.deviceTimestamp,
            now,
            p.geofenceStatus,
            p.isMock || 0,
            p.syncStatus || 'SYNCED',
          ]
        );
        count++;
      }

      // Increment total_points count in tracking_session only by newly inserted records
      if (count > 0) {
        const sessionId = points[0].trackingSessionId;
        await trx.execute(
          `UPDATE tracking_sessions
           SET total_points = total_points + $1, updated_at = $2
           WHERE id = $3`,
          [count, now, sessionId]
        );
      }

      return count;
    });
  }

  async recordGeofenceEvent(data: {
    trackingSessionId: string;
    employeeId: string;
    wardId: string;
    eventType: 'EXITED_WARD' | 'RE_ENTERED_WARD' | 'ACCURACY_DEGRADED';
    eventTimestamp: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    boundaryDatasetId?: string | null;
  }): Promise<GeofenceEvent> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await this.connection.transaction(async (trx) => {
      await trx.execute(
        `INSERT INTO geofence_events (
           id, tracking_session_id, employee_id, ward_id, event_type,
           event_timestamp, latitude, longitude, accuracy, boundary_dataset_id, resolved, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, $11)`,
        [
          id,
          data.trackingSessionId,
          data.employeeId,
          data.wardId,
          data.eventType,
          data.eventTimestamp,
          data.latitude,
          data.longitude,
          data.accuracy,
          data.boundaryDatasetId || null,
          now,
        ]
      );

      if (data.eventType === 'EXITED_WARD') {
        await trx.execute(
          `UPDATE tracking_sessions
           SET violation_count = violation_count + 1, updated_at = $1
           WHERE id = $2`,
          [now, data.trackingSessionId]
        );
      }
    });

    return (await this.connection.queryOne<GeofenceEvent>(
      'SELECT * FROM geofence_events WHERE id = $1',
      [id]
    ))!;
  }

  async getLiveTracking(filters?: { wardId?: string; departmentId?: string }): Promise<LiveTrackingStatus[]> {
    let sql = `
      SELECT 
        e.id AS employee_id,
        e.employee_code,
        (e.first_name || ' ' || e.last_name) AS employee_name,
        e.designation,
        (
          SELECT r.name
          FROM user_roles ur
          JOIN roles r ON ur.role_id = r.id
          WHERE ur.user_id = e.user_id
          LIMIT 1
        ) AS role_name,
        d.name AS department_name,
        w.id AS ward_id,
        w.ward_number,
        w.name AS ward_name,
        a.id AS attendance_id,
        a.check_in_time,
        ts.id AS tracking_session_id,
        ts.status AS tracking_status,
        lh.latitude,
        lh.longitude,
        lh.accuracy,
        lh.device_timestamp AS last_updated,
        lh.geofence_status,
        lh.is_mock
      FROM tracking_sessions ts
      JOIN attendance a ON ts.attendance_id = a.id
      JOIN employees e ON ts.employee_id = e.id
      JOIN departments d ON e.department_id = d.id
      JOIN employee_ward_assignments ewa ON e.id = ewa.employee_id AND ewa.is_active = 1
      JOIN wards w ON ewa.ward_id = w.id
      LEFT JOIN location_history lh ON lh.id = (
        SELECT id FROM location_history
        WHERE tracking_session_id = ts.id
        ORDER BY device_timestamp DESC
        LIMIT 1
      )
      WHERE ts.status = 'ACTIVE'
        AND a.check_out_time IS NULL
        AND a.attendance_date = $1
        AND EXISTS (
          SELECT 1 FROM user_sessions us
          WHERE us.user_id = e.user_id
            AND us.revoked_at IS NULL
            AND us.expires_at > $2
        )
    `;
    const today = getIstDateString();
    const nowIso = new Date().toISOString();
    const params: any[] = [today, nowIso];
    let pIdx = 3;

    if (filters?.wardId) {
      sql += ` AND w.id = $${pIdx++}`;
      params.push(filters.wardId);
    }
    if (filters?.departmentId) {
      sql += ` AND d.id = $${pIdx++}`;
      params.push(filters.departmentId);
    }

    sql += ' ORDER BY e.first_name ASC, lh.device_timestamp DESC NULLS LAST, a.check_in_time DESC';
    const rows = await this.connection.query<LiveTrackingStatus>(sql, params);
    const seenEmployees = new Set<string>();
    return rows.filter((row) => {
      if (seenEmployees.has(row.employee_id)) return false;
      seenEmployees.add(row.employee_id);
      return true;
    });
  }

  async getTrail(employeeId: string, dateStr: string): Promise<LocationPoint[]> {
    const sql = `
      SELECT lh.*, a.status AS attendance_status, a.check_out_time
      FROM location_history lh
      JOIN attendance a ON lh.attendance_id = a.id
      WHERE lh.employee_id = $1 AND a.attendance_date = $2
      ORDER BY lh.device_timestamp ASC
    `;
    return await this.connection.query<LocationPoint>(sql, [employeeId, dateStr]);
  }

  async getGeofenceEventById(eventId: string): Promise<{ id: string; ward_id: string; employee_id: string } | null> {
    return await this.connection.queryOne<{ id: string; ward_id: string; employee_id: string }>(
      'SELECT id, ward_id, employee_id FROM geofence_events WHERE id = $1',
      [eventId]
    );
  }

  async getGeofenceEvents(filters?: {
    employeeId?: string;
    wardId?: string;
    wardIds?: string[];
    resolved?: number;
  }): Promise<GeofenceEvent[]> {
    let sql = `
      SELECT 
        ge.*,
        e.employee_code,
        (e.first_name || ' ' || e.last_name) AS employee_name,
        w.ward_number,
        w.name AS ward_name,
        u.full_name AS reviewer_name
      FROM geofence_events ge
      JOIN employees e ON ge.employee_id = e.id
      JOIN wards w ON ge.ward_id = w.id
      LEFT JOIN users u ON ge.reviewed_by = u.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let pIdx = 1;

    if (filters?.employeeId) {
      sql += ` AND ge.employee_id = $${pIdx++}`;
      params.push(filters.employeeId);
    }
    if (filters?.wardId) {
      sql += ` AND ge.ward_id = $${pIdx++}`;
      params.push(filters.wardId);
    }
    if (filters?.wardIds) {
      if (filters.wardIds.length === 0) {
        return [];
      }
      const placeholders = filters.wardIds.map(() => `$${pIdx++}`).join(', ');
      sql += ` AND ge.ward_id IN (${placeholders})`;
      params.push(...filters.wardIds);
    }
    if (filters?.resolved !== undefined) {
      sql += ` AND ge.resolved = $${pIdx++}`;
      params.push(filters.resolved);
    }

    sql += ' ORDER BY ge.event_timestamp DESC';
    return await this.connection.query<GeofenceEvent>(sql, params);
  }

  async reviewGeofenceEvent(
    eventId: string,
    reviewedByUserId: string,
    notes: string
  ): Promise<GeofenceEvent | null> {
    const now = new Date().toISOString();
    await this.connection.execute(
      `UPDATE geofence_events
       SET resolved = 1, reviewed_by = $1, review_notes = $2, reviewed_at = $3
       WHERE id = $4`,
      [reviewedByUserId, notes, now, eventId]
    );

    return await this.connection.queryOne<GeofenceEvent>(
      `SELECT 
         ge.*,
         e.employee_code,
         (e.first_name || ' ' || e.last_name) AS employee_name,
         w.ward_number,
         w.name AS ward_name,
         u.full_name AS reviewer_name
       FROM geofence_events ge
       JOIN employees e ON ge.employee_id = e.id
       JOIN wards w ON ge.ward_id = w.id
       LEFT JOIN users u ON ge.reviewed_by = u.id
       WHERE ge.id = $1`,
      [eventId]
    );
  }
}

export const trackingRepository = new TrackingRepository();
