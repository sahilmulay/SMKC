import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  ward_id: string;
  attendance_date: string;
  check_in_time: string;
  check_in_lat: number;
  check_in_lng: number;
  check_in_accuracy: number;
  check_in_status: string;
  check_out_time: string | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_accuracy: number | null;
  check_out_status: string | null;
  total_duty_minutes: number;
  final_status: string;
  shift_start_time?: string;
  grace_period_minutes?: number;
  punctuality_status?: 'ON_TIME' | 'LATE' | string;
  late_minutes?: number;
  created_at: string;
  updated_at: string;

  // Joined fields
  employee_code?: string;
  employee_name?: string;
  designation?: string;
  department_name?: string;
  ward_number?: number;
  ward_name?: string;
  tracking_session_id?: string;
  tracking_status?: string;
  check_in_photo_path?: string;
  check_out_photo_path?: string;
}

export class AttendanceRepository {
  private columnsEnsured = false;

  constructor(private connection: IDatabaseConnection = db) {}

  async ensurePunctualityColumns(): Promise<void> {
    if (this.columnsEnsured) return;
    const alters = [
      "ALTER TABLE attendance ADD COLUMN shift_start_time TEXT DEFAULT '09:00'",
      'ALTER TABLE attendance ADD COLUMN grace_period_minutes INTEGER DEFAULT 15',
      "ALTER TABLE attendance ADD COLUMN punctuality_status TEXT DEFAULT 'ON_TIME'",
      'ALTER TABLE attendance ADD COLUMN late_minutes INTEGER DEFAULT 0',
    ];
    for (const stmt of alters) {
      try {
        await this.connection.execute(stmt);
      } catch {
        // Column already exists
      }
    }
    this.columnsEnsured = true;
  }

  async findTodayAttendance(employeeId: string, dateStr: string): Promise<AttendanceRecord | null> {
    await this.ensurePunctualityColumns();
    const sql = `
      SELECT 
        a.*,
        e.employee_code,
        (e.first_name || ' ' || e.last_name) AS employee_name,
        e.designation,
        d.name AS department_name,
        w.ward_number,
        w.name AS ward_name,
        ts.id AS tracking_session_id,
        ts.status AS tracking_status,
        (SELECT file_path FROM attendance_photos WHERE attendance_id = a.id AND photo_type = 'CHECK_IN' LIMIT 1) AS check_in_photo_path,
        (SELECT file_path FROM attendance_photos WHERE attendance_id = a.id AND photo_type = 'CHECK_OUT' LIMIT 1) AS check_out_photo_path
      FROM attendance a
      JOIN employees e ON a.employee_id = e.id
      JOIN departments d ON e.department_id = d.id
      JOIN wards w ON a.ward_id = w.id
      LEFT JOIN tracking_sessions ts ON a.id = ts.attendance_id
      WHERE a.employee_id = $1 AND a.attendance_date = $2
      ORDER BY a.created_at DESC
      LIMIT 1
    `;
    return await this.connection.queryOne<AttendanceRecord>(sql, [employeeId, dateStr]);
  }

  async findById(attendanceId: string, executor: IDatabaseConnection = this.connection): Promise<AttendanceRecord | null> {
    const sql = `
      SELECT 
        a.*,
        e.employee_code,
        (e.first_name || ' ' || e.last_name) AS employee_name,
        e.designation,
        d.name AS department_name,
        w.ward_number,
        w.name AS ward_name,
        ts.id AS tracking_session_id,
        ts.status AS tracking_status,
        (SELECT file_path FROM attendance_photos WHERE attendance_id = a.id AND photo_type = 'CHECK_IN' LIMIT 1) AS check_in_photo_path,
        (SELECT file_path FROM attendance_photos WHERE attendance_id = a.id AND photo_type = 'CHECK_OUT' LIMIT 1) AS check_out_photo_path
      FROM attendance a
      JOIN employees e ON a.employee_id = e.id
      JOIN departments d ON e.department_id = d.id
      JOIN wards w ON a.ward_id = w.id
      LEFT JOIN tracking_sessions ts ON a.id = ts.attendance_id
      WHERE a.id = $1
    `;
    return await executor.queryOne<AttendanceRecord>(sql, [attendanceId]);
  }

  /**
   * Atomic Check-In:
   * 1. Inserts attendance record.
   * 2. Inserts check-in selfie photo metadata.
   * 3. Initializes active continuous tracking session.
   */
  async createCheckIn(data: {
    employeeId: string;
    wardId: string;
    attendanceDate: string;
    checkInTime: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    checkInStatus: string;
    boundaryDatasetId?: string | null;
    shiftStartTime?: string;
    gracePeriodMinutes?: number;
    punctualityStatus?: 'ON_TIME' | 'LATE';
    lateMinutes?: number;
    photo: {
      filePath: string;
      fileSizeBytes: number;
      mimeType: string;
      photoHash: string;
    };
  }): Promise<AttendanceRecord> {
    await this.ensurePunctualityColumns();
    const attendanceId = uuidv4();
    const photoId = uuidv4();
    const trackingSessionId = uuidv4();
    const now = new Date().toISOString();

    return await this.connection.transaction(async (trx) => {
      // 1. Insert Attendance
      await trx.execute(
        `INSERT INTO attendance (
           id, employee_id, ward_id, attendance_date,
           check_in_time, check_in_lat, check_in_lng, check_in_accuracy,
           check_in_status, boundary_dataset_id, total_duty_minutes, final_status,
           shift_start_time, grace_period_minutes, punctuality_status, late_minutes,
           created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, 'PRESENT', $11, $12, $13, $14, $15, $15)`,
        [
          attendanceId,
          data.employeeId,
          data.wardId,
          data.attendanceDate,
          data.checkInTime,
          data.latitude,
          data.longitude,
          data.accuracy,
          data.checkInStatus,
          data.boundaryDatasetId || null,
          data.shiftStartTime || '09:00',
          data.gracePeriodMinutes ?? 15,
          data.punctualityStatus || 'ON_TIME',
          data.lateMinutes ?? 0,
          now,
        ]
      );

      // 2. Insert Check-In Photo Metadata
      await trx.execute(
        `INSERT INTO attendance_photos (
           id, attendance_id, photo_type, file_path, file_size_bytes,
           mime_type, photo_hash, capture_timestamp, capture_lat, capture_lng, created_at
         )
         VALUES ($1, $2, 'CHECK_IN', $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          photoId,
          attendanceId,
          data.photo.filePath,
          data.photo.fileSizeBytes,
          data.photo.mimeType,
          data.photo.photoHash,
          data.checkInTime,
          data.latitude,
          data.longitude,
          now,
        ]
      );

      // 3. Initiate Active Continuous Tracking Session
      await trx.execute(
        `INSERT INTO tracking_sessions (
           id, attendance_id, employee_id, session_start, status,
           total_points, violation_count, created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, 'ACTIVE', 1, 0, $5, $5)`,
        [trackingSessionId, attendanceId, data.employeeId, data.checkInTime, now]
      );

      // 4. Record initial check-in breadcrumb in location_history
      const lhId = uuidv4();
      await trx.execute(
        `INSERT INTO location_history (
           id, tracking_session_id, employee_id, attendance_id,
           latitude, longitude, accuracy, device_timestamp, server_receipt_timestamp,
           geofence_status, is_mock, sync_status, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, 'SYNCED', $9)`,
        [
          lhId,
          trackingSessionId,
          data.employeeId,
          attendanceId,
          data.latitude,
          data.longitude,
          data.accuracy,
          data.checkInTime,
          now,
          data.checkInStatus,
        ]
      );

      return (await this.findById(attendanceId, trx))!;
    });
  }

  /**
   * Atomic Check-Out:
   * 1. Updates attendance record with checkout info & total duty minutes.
   * 2. Inserts checkout photo metadata.
   * 3. Terminates the active tracking session (status = 'STOPPED').
   */
  async createCheckOut(data: {
    attendanceId: string;
    checkOutTime: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    checkOutStatus: string;
    totalDutyMinutes: number;
    photo: {
      filePath: string;
      fileSizeBytes: number;
      mimeType: string;
      photoHash: string;
    };
  }): Promise<AttendanceRecord> {
    const photoId = uuidv4();
    const now = new Date().toISOString();

    return await this.connection.transaction(async (trx) => {
      // 1. Update Attendance
      await trx.execute(
        `UPDATE attendance
         SET check_out_time = $1, check_out_lat = $2, check_out_lng = $3,
             check_out_accuracy = $4, check_out_status = $5,
             total_duty_minutes = $6, updated_at = $7
         WHERE id = $8`,
        [
          data.checkOutTime,
          data.latitude,
          data.longitude,
          data.accuracy,
          data.checkOutStatus,
          data.totalDutyMinutes,
          now,
          data.attendanceId,
        ]
      );

      // 2. Insert Check-Out Photo Metadata
      await trx.execute(
        `INSERT INTO attendance_photos (
           id, attendance_id, photo_type, file_path, file_size_bytes,
           mime_type, photo_hash, capture_timestamp, capture_lat, capture_lng, created_at
         )
         VALUES ($1, $2, 'CHECK_OUT', $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          photoId,
          data.attendanceId,
          data.photo.filePath,
          data.photo.fileSizeBytes,
          data.photo.mimeType,
          data.photo.photoHash,
          data.checkOutTime,
          data.latitude,
          data.longitude,
          now,
        ]
      );

      // 3. Stop Active Tracking Session
      await trx.execute(
        `UPDATE tracking_sessions
         SET session_end = $1, status = 'STOPPED', updated_at = $2
         WHERE attendance_id = $3`,
        [data.checkOutTime, now, data.attendanceId]
      );

      return (await this.findById(data.attendanceId, trx))!;
    });
  }

  async findPhotoOwnership(fileName: string): Promise<{ employee_id: string; ward_id: string } | null> {
    const sql = `
      SELECT a.employee_id, a.ward_id
      FROM attendance_photos ap
      JOIN attendance a ON ap.attendance_id = a.id
      WHERE ap.file_path = $1
      LIMIT 1
    `;
    return await this.connection.queryOne<{ employee_id: string; ward_id: string }>(sql, [fileName]);
  }

  async findHistory(filters: {
    employeeId?: string;
    wardId?: string;
    wardIds?: string[];
    departmentId?: string;
    startDate?: string;
    endDate?: string;
    subjectType?: 'SUPERVISOR' | 'EMPLOYEE' | 'ALL';
  }): Promise<AttendanceRecord[]> {
    await this.ensurePunctualityColumns();
    let sql = `
      SELECT 
        a.*,
        e.employee_code,
        (e.first_name || ' ' || e.last_name) AS employee_name,
        e.designation,
        d.name AS department_name,
        w.ward_number,
        w.name AS ward_name,
        ts.id AS tracking_session_id,
        ts.status AS tracking_status,
        ts.total_points,
        ts.violation_count,
        (SELECT file_path FROM attendance_photos WHERE attendance_id = a.id AND photo_type = 'CHECK_IN' LIMIT 1) AS check_in_photo_path,
        (SELECT file_path FROM attendance_photos WHERE attendance_id = a.id AND photo_type = 'CHECK_OUT' LIMIT 1) AS check_out_photo_path
      FROM attendance a
      JOIN employees e ON a.employee_id = e.id
      JOIN departments d ON e.department_id = d.id
      JOIN wards w ON a.ward_id = w.id
      LEFT JOIN tracking_sessions ts ON a.id = ts.attendance_id
      WHERE 1=1
    `;
    const params: any[] = [];
    let pIdx = 1;

    if (filters.employeeId) {
      sql += ` AND a.employee_id = $${pIdx++}`;
      params.push(filters.employeeId);
    }
    if (filters.wardId) {
      sql += ` AND a.ward_id = $${pIdx++}`;
      params.push(filters.wardId);
    }
    if (filters.wardIds) {
      if (filters.wardIds.length === 0) {
        return [];
      }
      const placeholders = filters.wardIds.map(() => `$${pIdx++}`).join(', ');
      sql += ` AND a.ward_id IN (${placeholders})`;
      params.push(...filters.wardIds);
    }
    if (filters.departmentId) {
      sql += ` AND e.department_id = $${pIdx++}`;
      params.push(filters.departmentId);
    }
    if (filters.startDate) {
      sql += ` AND a.attendance_date >= $${pIdx++}`;
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      sql += ` AND a.attendance_date <= $${pIdx++}`;
      params.push(filters.endDate);
    }
    if (filters.subjectType === 'SUPERVISOR') {
      sql += ` AND EXISTS (
        SELECT 1 FROM user_roles ur JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = e.user_id AND r.name = 'SUPERVISOR'
      )`;
    } else if (filters.subjectType === 'EMPLOYEE') {
      sql += ` AND NOT EXISTS (
        SELECT 1 FROM user_roles ur JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = e.user_id AND r.name = 'SUPERVISOR'
      )`;
    }

    sql += ' ORDER BY a.attendance_date DESC, a.check_in_time DESC';
    return await this.connection.query<AttendanceRecord>(sql, params);
  }
}

export const attendanceRepository = new AttendanceRepository();
