import { db, IDatabaseConnection } from '../database/db';
import { config } from '../config';
import { v4 as uuidv4 } from 'uuid';

export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface CitizenComplaint {
  id: string;
  ticket_number: string | null;
  citizen_name: string;
  citizen_phone: string | null;
  citizen_address: string | null;
  ward_id: string | null;
  category: string;
  rating: number | null;
  description: string;
  photo_path: string | null;
  status: ComplaintStatus;
  sla_hours: number | null;
  due_at: string | null;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  ward_number?: number | null;
  ward_name?: string | null;
  resolver_name?: string | null;
  is_escalated?: boolean;
}

function generateTicketNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SMKC-${year}-${rand}`;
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
          ticket_number VARCHAR(40),
          citizen_name VARCHAR(150) NOT NULL,
          citizen_phone VARCHAR(30),
          citizen_address TEXT,
          ward_id VARCHAR(36) REFERENCES wards(id) ON DELETE SET NULL,
          category VARCHAR(50) NOT NULL DEFAULT 'CLEANLINESS',
          rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
          description TEXT NOT NULL,
          photo_path VARCHAR(500),
          status VARCHAR(30) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
          sla_hours INTEGER DEFAULT 24,
          due_at TIMESTAMP,
          resolution_notes TEXT,
          resolved_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
          resolved_at TIMESTAMP,
          created_at TIMESTAMP NOT NULL,
          updated_at TIMESTAMP NOT NULL
        )`
      : `CREATE TABLE IF NOT EXISTS citizen_complaints (
          id TEXT PRIMARY KEY,
          ticket_number TEXT,
          citizen_name TEXT NOT NULL,
          citizen_phone TEXT,
          citizen_address TEXT,
          ward_id TEXT REFERENCES wards(id) ON DELETE SET NULL,
          category TEXT NOT NULL DEFAULT 'CLEANLINESS',
          rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
          description TEXT NOT NULL,
          photo_path TEXT,
          status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
          sla_hours INTEGER DEFAULT 24,
          due_at TEXT,
          resolution_notes TEXT,
          resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          resolved_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`;

    await this.connection.execute(sql);

    const alters = isPostgres
      ? [
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS ticket_number VARCHAR(40)',
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS sla_hours INTEGER DEFAULT 24',
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS due_at TIMESTAMP',
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS citizen_address TEXT',
          'ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS photo_path VARCHAR(500)',
        ]
      : [
          'ALTER TABLE citizen_complaints ADD COLUMN ticket_number TEXT',
          'ALTER TABLE citizen_complaints ADD COLUMN sla_hours INTEGER DEFAULT 24',
          'ALTER TABLE citizen_complaints ADD COLUMN due_at TEXT',
          'ALTER TABLE citizen_complaints ADD COLUMN citizen_address TEXT',
          'ALTER TABLE citizen_complaints ADD COLUMN photo_path TEXT',
        ];

    for (const stmt of alters) {
      try {
        await this.connection.execute(stmt);
      } catch {
        // Column already exists
      }
    }

    this.tableReady = true;
  }

  private enrichEscalation(row: CitizenComplaint): CitizenComplaint {
    const nowMs = Date.now();
    const fallbackDueMs = new Date(row.created_at).getTime() + (row.sla_hours ?? 24) * 3600000;
    const dueMs = row.due_at ? new Date(row.due_at).getTime() : fallbackDueMs;
    const isEscalated = row.status !== 'RESOLVED' && !Number.isNaN(dueMs) && nowMs >= dueMs;
    return {
      ...row,
      due_at: row.due_at || new Date(fallbackDueMs).toISOString(),
      sla_hours: row.sla_hours ?? 24,
      is_escalated: isEscalated,
    };
  }

  async findAll(filters?: {
    wardId?: string;
    wardIds?: string[];
    status?: string;
    escalatedOnly?: boolean;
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
    const rows = await this.connection.query<CitizenComplaint>(sql, params);
    const enriched = rows.map((r) => this.enrichEscalation(r));

    if (filters?.escalatedOnly) {
      return enriched.filter((r) => r.is_escalated);
    }
    return enriched;
  }

  async trackByQuery(query: string): Promise<CitizenComplaint[]> {
    await this.ensureTable();
    const cleaned = query.trim();
    if (!cleaned) return [];
    const rows = await this.connection.query<CitizenComplaint>(
      `SELECT
         c.*,
         w.ward_number,
         w.name AS ward_name,
         u.full_name AS resolver_name
       FROM citizen_complaints c
       LEFT JOIN wards w ON c.ward_id = w.id
       LEFT JOIN users u ON c.resolved_by = u.id
       WHERE UPPER(COALESCE(c.ticket_number, '')) = UPPER($1)
          OR COALESCE(c.citizen_phone, '') = $1
          OR c.id = $1
       ORDER BY c.created_at DESC
       LIMIT 10`,
      [cleaned]
    );
    return rows.map((r) => this.enrichEscalation(r));
  }

  async findById(id: string): Promise<CitizenComplaint | null> {
    await this.ensureTable();
    const row = await this.connection.queryOne<CitizenComplaint>(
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
    return row ? this.enrichEscalation(row) : null;
  }

  async findByPhotoPath(fileName: string): Promise<CitizenComplaint | null> {
    await this.ensureTable();
    const row = await this.connection.queryOne<CitizenComplaint>(
      'SELECT * FROM citizen_complaints WHERE photo_path = $1 LIMIT 1',
      [fileName]
    );
    return row || null;
  }

  async create(data: {
    citizenName: string;
    citizenPhone?: string | null;
    citizenAddress?: string | null;
    wardId?: string | null;
    category: string;
    rating?: number | null;
    description: string;
    photoPath?: string | null;
    slaHours?: number;
  }): Promise<CitizenComplaint> {
    await this.ensureTable();
    const id = uuidv4();
    const ticketNumber = generateTicketNumber();
    const slaHours = data.slaHours ?? 24;
    const nowDate = new Date();
    const now = nowDate.toISOString();
    const dueAt = new Date(nowDate.getTime() + slaHours * 3600000).toISOString();

    await this.connection.execute(
      `INSERT INTO citizen_complaints (
         id, ticket_number, citizen_name, citizen_phone, citizen_address, ward_id, category, rating,
         description, photo_path, status, sla_hours, due_at, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'OPEN', $11, $12, $13, $13)`,
      [
        id,
        ticketNumber,
        data.citizenName,
        data.citizenPhone || null,
        data.citizenAddress || null,
        data.wardId || null,
        data.category,
        data.rating ?? null,
        data.description,
        data.photoPath || null,
        slaHours,
        dueAt,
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
