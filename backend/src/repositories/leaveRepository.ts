import { db, IDatabaseConnection } from '../database/db';
import { config } from '../config';
import { v4 as uuidv4 } from 'uuid';

export interface HolidayRecord {
  id: string;
  holiday_date: string;
  title: string;
  created_at: string;
}

export interface EmployeeLeaveRecord {
  id: string;
  employee_id: string;
  leave_date: string;
  leave_type: string;
  reason: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approved_by: string | null;
  created_at: string;
  employee_name?: string;
  employee_code?: string;
  ward_number?: number;
}

export class LeaveRepository {
  private ready = false;

  constructor(private connection: IDatabaseConnection = db) {}

  async ensureTables(): Promise<void> {
    if (this.ready) return;
    const isPg = config.db.driver === 'postgres';

    await this.connection.execute(
      isPg
        ? `CREATE TABLE IF NOT EXISTS holidays (
            id VARCHAR(36) PRIMARY KEY,
            holiday_date VARCHAR(10) NOT NULL UNIQUE,
            title VARCHAR(150) NOT NULL,
            created_at TIMESTAMP NOT NULL
          )`
        : `CREATE TABLE IF NOT EXISTS holidays (
            id TEXT PRIMARY KEY,
            holiday_date TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            created_at TEXT NOT NULL
          )`
    );

    await this.connection.execute(
      isPg
        ? `CREATE TABLE IF NOT EXISTS employee_leaves (
            id VARCHAR(36) PRIMARY KEY,
            employee_id VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
            leave_date VARCHAR(10) NOT NULL,
            leave_type VARCHAR(40) NOT NULL DEFAULT 'CASUAL',
            reason TEXT,
            status VARCHAR(20) NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
            approved_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMP NOT NULL
          )`
        : `CREATE TABLE IF NOT EXISTS employee_leaves (
            id TEXT PRIMARY KEY,
            employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
            leave_date TEXT NOT NULL,
            leave_type TEXT NOT NULL DEFAULT 'CASUAL',
            reason TEXT,
            status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
            approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
            created_at TEXT NOT NULL
          )`
    );

    this.ready = true;
  }

  async listHolidays(): Promise<HolidayRecord[]> {
    await this.ensureTables();
    return await this.connection.query<HolidayRecord>(
      `SELECT * FROM holidays ORDER BY holiday_date ASC`
    );
  }

  async addHoliday(holidayDate: string, title: string): Promise<HolidayRecord> {
    await this.ensureTables();
    const id = uuidv4();
    const now = new Date().toISOString();
    await this.connection.execute(
      `INSERT INTO holidays (id, holiday_date, title, created_at) VALUES ($1, $2, $3, $4)`,
      [id, holidayDate, title, now]
    );
    return (await this.connection.queryOne<HolidayRecord>(
      `SELECT * FROM holidays WHERE id = $1`,
      [id]
    ))!;
  }

  async deleteHoliday(id: string): Promise<void> {
    await this.ensureTables();
    await this.connection.execute(`DELETE FROM holidays WHERE id = $1`, [id]);
  }

  async listLeaves(dateFilter?: string): Promise<EmployeeLeaveRecord[]> {
    await this.ensureTables();
    let sql = `
      SELECT
        l.*,
        (e.first_name || ' ' || e.last_name) AS employee_name,
        e.employee_code,
        w.ward_number
      FROM employee_leaves l
      JOIN employees e ON l.employee_id = e.id
      LEFT JOIN employee_ward_assignments a ON a.employee_id = e.id AND a.is_active = 1
      LEFT JOIN wards w ON a.ward_id = w.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (dateFilter) {
      sql += ` AND l.leave_date = $1`;
      params.push(dateFilter);
    }
    sql += ` ORDER BY l.leave_date DESC, l.created_at DESC`;
    return await this.connection.query<EmployeeLeaveRecord>(sql, params);
  }

  async createLeave(data: {
    employeeId: string;
    leaveDate: string;
    leaveType: string;
    reason?: string | null;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    approvedBy: string;
  }): Promise<EmployeeLeaveRecord> {
    await this.ensureTables();
    const id = uuidv4();
    const now = new Date().toISOString();
    await this.connection.execute(
      `INSERT INTO employee_leaves (id, employee_id, leave_date, leave_type, reason, status, approved_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        data.employeeId,
        data.leaveDate,
        data.leaveType,
        data.reason || null,
        data.status,
        data.approvedBy,
        now,
      ]
    );
    return (await this.connection.queryOne<EmployeeLeaveRecord>(
      `SELECT l.*, (e.first_name || ' ' || e.last_name) AS employee_name, e.employee_code
       FROM employee_leaves l JOIN employees e ON l.employee_id = e.id WHERE l.id = $1`,
      [id]
    ))!;
  }

  async updateLeaveStatus(
    id: string,
    status: 'PENDING' | 'APPROVED' | 'REJECTED',
    approvedBy: string
  ): Promise<void> {
    await this.ensureTables();
    await this.connection.execute(
      `UPDATE employee_leaves SET status = $1, approved_by = $2 WHERE id = $3`,
      [status, approvedBy, id]
    );
  }

  async getTodayExemptionSummary(dateStr: string): Promise<{
    date: string;
    isWeeklyOff: boolean;
    holiday: HolidayRecord | null;
    onLeaveEmployeeIds: string[];
  }> {
    await this.ensureTables();
    const dayOfWeek = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    const isWeeklyOff = dayOfWeek === 0; // Sunday weekly off
    const holiday = await this.connection.queryOne<HolidayRecord>(
      `SELECT * FROM holidays WHERE holiday_date = $1`,
      [dateStr]
    );
    const leaveRows = await this.connection.query<{ employee_id: string }>(
      `SELECT DISTINCT employee_id FROM employee_leaves WHERE leave_date = $1 AND status = 'APPROVED'`,
      [dateStr]
    );
    return {
      date: dateStr,
      isWeeklyOff,
      holiday: holiday ?? null,
      onLeaveEmployeeIds: leaveRows.map((r) => r.employee_id),
    };
  }
}

export const leaveRepository = new LeaveRepository();
