import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface AuditLog {
  id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  old_values: string | null;
  new_values: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export class AuditRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async createAuditLog(entry: {
    userId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    oldValues?: any;
    newValues?: any;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<void> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await this.connection.execute(
      `INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        entry.userId || null,
        entry.action,
        entry.entityType,
        entry.entityId,
        entry.oldValues ? JSON.stringify(entry.oldValues) : null,
        entry.newValues ? JSON.stringify(entry.newValues) : null,
        entry.ipAddress || null,
        entry.userAgent || null,
        now,
      ]
    );
  }

  async getLogs(limit: number = 50, offset: number = 0): Promise<AuditLog[]> {
    return await this.connection.query<AuditLog>(
      'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
  }
}

export const auditRepository = new AuditRepository();
