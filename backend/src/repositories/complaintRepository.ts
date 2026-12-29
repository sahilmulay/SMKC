import { db, IDatabaseConnection } from '../database/db';
import { config } from '../config';
import { v4 as uuidv4 } from 'uuid';

export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface CitizenComplaint {
  id: string;
  ticket_code: string | null;
  citizen_name: string;
  citizen_phone: string | null;
  ward_id: string | null;
  category: string;
  rating: number | null;
  description: string;
  photo_path: string | null;
  latitude: number | null;
  longitude: number | null;
  status: ComplaintStatus;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  ward_number?: number | null;
  ward_name?: string | null;
  resolver_name?: string | null;
}

function generateTicketCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `SMKC-${datePart}-${randPart}`;
}

export class ComplaintRepository {
  private tableReady = false;

  constructor(private connection: IDatabaseConnection = db) {}

  async ensureTable(): Promise<void> {
    if (this.tableReady) return;
    const isPostgres = config.db.driver === 'postgres';
    const sql = isPostgres
      ? `CREATE TABLE IF NOT EXISTS citizen_complaints (
          id VARCHAR(36) PRIMARY KEY,
          ticket_code VARCHAR(32),
          citizen_name VARCHAR(150) NOT NULL,
          citizen_phone VARCHAR(30),
          ward_id VARCHAR(36) REFERENCES wards(id) ON DELETE SET NULL,
          category VARCHAR(50) NOT NULL DEFAULT 'CLEANLINESS',
          rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
          description TEXT NOT NULL,
          photo_path TEXT,
          latitude DOUBLE PRECISION,
          longitude DOUBLE PRECISION,
          status VARCHAR(30) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
          resolution_notes TEXT,
          resolved_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
          resolved_at TIMESTAMP,
          created_at TIMESTAMP NOT NULL,
          updated_at TIMESTAMP NOT NULL
        )`
      : `CREATE TABLE IF NOT EXISTS citizen_complaints (
          id TEXT PRIMARY KEY,
          ticket_code TEXT,
          citizen_name TEXT NOT NULL,
          citizen_phone TEXT,
          ward_id TEXT REFERENCES wards(id) ON DELETE SET NULL,
          category TEXT NOT NULL DEFAULT 'CLEANLINESS',
          rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
          description TEXT NOT NULL,
          photo_path TEXT,
          latitude REAL,
          longitude REAL,
          status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
          resolution_notes TEXT,
          resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          resolved_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`;

    await this.connection.execute(sql);

    // Ensure new columns exist on pre-existing tables
    const newCols = isPostgres
      ? [
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS ticket_code VARCHAR(32)',
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS photo_path TEXT',
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION',
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION',
        ]
      : [
          'ALTER TABLE citizen_complaints ADD COLUMN ticket_code TEXT',
          'ALTER TABLE citizen_complaints ADD COLUMN photo_path TEXT',
          'ALTER TABLE citizen_complaints ADD COLUMN latitude REAL',
          'ALTER TABLE citizen_complaints ADD COLUMN longitude REAL',
        ];

    for (const alterSql of newCols) {
      try {
        await this.connection.execute(alterSql);
      } catch {
        // Column already exists
      }
    }

    this.tableReady = true;
  }

  async findAll(filters?: {
    wardId?: string;
    wardIds?: string[];
    status?: string;
  }): Promise<CitizenComplaint[]> {
    await this.ensureTable();
    let sql = `
      SELECT
        c.*,
        w.ward_number,
        w.name AS ward_name,
        u.full_name AS resolver_name
      FROM citizen_complaints c
      LEFT JOIN wards w ON c.ward_id = w.id
      LEFT JOIN users u ON c.resolved_by = u.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let pIdx = 1;

    if (filters?.wardId) {
      sql += ` AND c.ward_id = $${pIdx++}`;
      params.push(filters.wardId);
    }
    if (filters?.wardIds) {
      if (filters.wardIds.length === 0) {
        return [];
      }
      const placeholders = filters.wardIds.map(() => `$${pIdx++}`).join(', ');
      sql += ` AND c.ward_id IN (${placeholders})`;
      params.push(...filters.wardIds);
    }
    if (filters?.status) {
      sql += ` AND c.status = $${pIdx++}`;
      params.push(filters.status);
    }

    sql += ' ORDER BY c.created_at DESC';
    return await this.connection.query<CitizenComplaint>(sql, params);
  }

  async findById(id: string): Promise<CitizenComplaint | null> {
    await this.ensureTable();
    return await this.connection.queryOne<CitizenComplaint>(
      `SELECT
         c.*,
         w.ward_number,
         w.name AS ward_name,
         u.full_name AS resolver_name
       FROM citizen_complaints c
       LEFT JOIN wards w ON c.ward_id = w.id
       LEFT JOIN users u ON c.resolved_by = u.id
       WHERE c.id = $1`,
      [id]
    );
  }

  async findByTicketCode(ticketCode: string): Promise<CitizenComplaint | null> {
    await this.ensureTable();
    return await this.connection.queryOne<CitizenComplaint>(
      `SELECT
         c.id, c.ticket_code, c.category, c.status, c.resolution_notes,
         c.resolved_at, c.created_at, c.updated_at, c.ward_id,
         w.ward_number, w.name AS ward_name
       FROM citizen_complaints c
       LEFT JOIN wards w ON c.ward_id = w.id
       WHERE UPPER(c.ticket_code) = UPPER($1)`,
      [ticketCode.trim()]
    );
  }

  async create(data: {
    citizenName: string;
    citizenPhone?: string | null;
    wardId?: string | null;
    category: string;
    rating?: number | null;
    description: string;
    photoPath?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<CitizenComplaint> {
    await this.ensureTable();
    const id = uuidv4();
    const ticketCode = generateTicketCode();
    const now = new Date().toISOString();

    await this.connection.execute(
      `INSERT INTO citizen_complaints (
         id, ticket_code, citizen_name, citizen_phone, ward_id, category, rating,
         description, photo_path, latitude, longitude, status, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'OPEN', $12, $12)`,
      [
        id,
        ticketCode,
        data.citizenName,
        data.citizenPhone || null,
        data.wardId || null,
        data.category,
        data.rating ?? null,
        data.description,
        data.photoPath || null,
        data.latitude ?? null,
        data.longitude ?? null,
        now,
      ]
    );

    return (await this.findById(id))!;
  }

  async updateStatus(
    id: string,
    data: {
      status: ComplaintStatus;
      resolutionNotes?: string | null;
      resolvedByUserId: string;
    }
  ): Promise<CitizenComplaint | null> {
    await this.ensureTable();
    const now = new Date().toISOString();
    const resolvedAt = data.status === 'RESOLVED' ? now : null;

    await this.connection.execute(
      `UPDATE citizen_complaints
       SET status = $1,
           resolution_notes = $2,
           resolved_by = $3,
           resolved_at = $4,
           updated_at = $5
       WHERE id = $6`,
      [
        data.status,
        data.resolutionNotes ?? null,
        data.resolvedByUserId,
        resolvedAt,
        now,
        id,
      ]
    );

    return await this.findById(id);
  }
}

export const complaintRepository = new ComplaintRepository();
