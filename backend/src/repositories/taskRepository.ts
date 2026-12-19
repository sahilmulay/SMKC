import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface TaskWorkLogRecord {
  id: string;
  employee_id: string;
  ward_id: string | null;
  task_title: string;
  task_notes: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  before_photo_path: string;
  before_photo_hash: string;
  before_lat: number;
  before_lng: number;
  before_accuracy: number | null;
  before_captured_at: string;
  after_photo_path: string | null;
  after_photo_hash: string | null;
  after_lat: number | null;
  after_lng: number | null;
  after_accuracy: number | null;
  after_captured_at: string | null;
  after_notes: string | null;
  created_at: string;
  updated_at: string;

  // Joined metadata
  employee_code?: string;
  employee_name?: string;
  designation?: string;
  department_name?: string;
  ward_number?: number | null;
  ward_name?: string | null;
}

export interface CreateBeforeTaskInput {
  employeeId: string;
  wardId: string | null;
  taskTitle: string;
  taskNotes?: string | null;
  beforePhotoPath: string;
  beforePhotoHash: string;
  beforeLat: number;
  beforeLng: number;
  beforeAccuracy: number | null;
  beforeCapturedAt: string;
}

export interface CompleteAfterTaskInput {
  taskId: string;
  afterPhotoPath: string;
  afterPhotoHash: string;
  afterLat: number;
  afterLng: number;
  afterAccuracy: number | null;
  afterCapturedAt: string;
  afterNotes?: string | null;
}

export interface TaskQueryFilter {
  employeeId?: string;
  wardId?: string;
  wardIds?: string[];
  status?: string;
  date?: string;
  limit?: number;
}

export class TaskRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  private baseSelectSql(): string {
    return `
      SELECT
        t.*,
        e.employee_code,
        (e.first_name || ' ' || e.last_name) AS employee_name,
        e.designation,
        d.name AS department_name,
        w.ward_number,
        w.name AS ward_name
      FROM task_work_logs t
      JOIN employees e ON t.employee_id = e.id
      LEFT JOIN departments d ON e.department_id = d.id
      LEFT JOIN wards w ON t.ward_id = w.id
    `;
  }

  async createBeforeTask(input: CreateBeforeTaskInput): Promise<TaskWorkLogRecord> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await this.connection.execute(
      `INSERT INTO task_work_logs (
        id, employee_id, ward_id, task_title, task_notes, status,
        before_photo_path, before_photo_hash, before_lat, before_lng, before_accuracy, before_captured_at,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        id,
        input.employeeId,
        input.wardId,
        input.taskTitle,
        input.taskNotes ?? null,
        input.beforePhotoPath,
        input.beforePhotoHash,
        input.beforeLat,
        input.beforeLng,
        input.beforeAccuracy,
        input.beforeCapturedAt,
        now,
        now,
      ]
    );

    const created = await this.findById(id);
    if (!created) {
      throw new Error('Failed to load created task work log');
    }
    return created;
  }

  async completeAfterTask(input: CompleteAfterTaskInput): Promise<TaskWorkLogRecord> {
    const now = new Date().toISOString();

    await this.connection.execute(
      `UPDATE task_work_logs
       SET status = 'COMPLETED',
           after_photo_path = $1,
           after_photo_hash = $2,
           after_lat = $3,
           after_lng = $4,
           after_accuracy = $5,
           after_captured_at = $6,
           after_notes = $7,
           updated_at = $8
       WHERE id = $9`,
      [
        input.afterPhotoPath,
        input.afterPhotoHash,
        input.afterLat,
        input.afterLng,
        input.afterAccuracy,
        input.afterCapturedAt,
        input.afterNotes ?? null,
        now,
        input.taskId,
      ]
    );

    const updated = await this.findById(input.taskId);
    if (!updated) {
      throw new Error('Failed to load updated task work log');
    }
    return updated;
  }

  async findById(id: string): Promise<TaskWorkLogRecord | null> {
    const rows = await this.connection.query<TaskWorkLogRecord>(
      `${this.baseSelectSql()} WHERE t.id = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  async listAll(filter: TaskQueryFilter = {}): Promise<TaskWorkLogRecord[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.employeeId) {
      params.push(filter.employeeId);
      conditions.push(`t.employee_id = $${params.length}`);
    }
    if (filter.wardId) {
      params.push(filter.wardId);
      conditions.push(`t.ward_id = $${params.length}`);
    }
    if (filter.wardIds && filter.wardIds.length > 0) {
      const placeholders = filter.wardIds.map((id) => {
        params.push(id);
        return `$${params.length}`;
      });
      conditions.push(`t.ward_id IN (${placeholders.join(', ')})`);
    } else if (filter.wardIds && filter.wardIds.length === 0) {
      return [];
    }
    if (filter.status && (filter.status === 'IN_PROGRESS' || filter.status === 'COMPLETED')) {
      params.push(filter.status);
      conditions.push(`t.status = $${params.length}`);
    }
    if (filter.date) {
      params.push(`${filter.date}%`);
      conditions.push(`CAST(t.before_captured_at AS TEXT) LIKE $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(Math.max(filter.limit ?? 100, 1), 300);
    params.push(limit);

    return this.connection.query<TaskWorkLogRecord>(
      `${this.baseSelectSql()}
       ${whereClause}
       ORDER BY t.created_at DESC
       LIMIT $${params.length}`,
      params
    );
  }

  async isTaskPhoto(fileName: string): Promise<boolean> {
    const rows = await this.connection.query<{ id: string }>(
      `SELECT id FROM task_work_logs
       WHERE before_photo_path = $1 OR after_photo_path = $1
       LIMIT 1`,
      [fileName]
    );
    return rows.length > 0;
  }

  async findPhotoOwnership(fileName: string): Promise<{ employee_id: string; ward_id: string | null } | null> {
    const rows = await this.connection.query<{ employee_id: string; ward_id: string | null }>(
      `SELECT employee_id, ward_id FROM task_work_logs
       WHERE before_photo_path = $1 OR after_photo_path = $1
       LIMIT 1`,
      [fileName]
    );
    return rows[0] ?? null;
  }
}

export const taskRepository = new TaskRepository();
