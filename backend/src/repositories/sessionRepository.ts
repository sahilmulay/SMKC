import { db, IDatabaseConnection } from '../database/db';
import { v4 as uuidv4 } from 'uuid';

export interface UserSession {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  user_agent: string | null;
  ip_address: string | null;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export class SessionRepository {
  constructor(private connection: IDatabaseConnection = db) {}

  async createSession(
    userId: string,
    tokenHash: string,
    expiresAt: string,
    userAgent?: string,
    ipAddress?: string
  ): Promise<UserSession> {
    const id = uuidv4();
    const now = new Date().toISOString();

    await this.connection.execute(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, user_agent, ip_address, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, userId, tokenHash, userAgent || null, ipAddress || null, expiresAt, now]
    );

    return (await this.connection.queryOne<UserSession>(
      'SELECT * FROM user_sessions WHERE id = $1',
      [id]
    ))!;
  }

  async findActiveByUserId(userId: string): Promise<UserSession[]> {
    const now = new Date().toISOString();
    return await this.connection.query<UserSession>(
      `SELECT * FROM user_sessions
       WHERE user_id = $1
         AND revoked_at IS NULL
         AND expires_at > $2
       ORDER BY created_at DESC`,
      [userId, now]
    );
  }

  async findActiveByHash(tokenHash: string): Promise<UserSession | null> {
    const now = new Date().toISOString();
    return await this.connection.queryOne<UserSession>(
      `SELECT * FROM user_sessions
       WHERE refresh_token_hash = $1
         AND revoked_at IS NULL
         AND expires_at > $2`,
      [tokenHash, now]
    );
  }

  async findActiveById(id: string): Promise<UserSession | null> {
    const now = new Date().toISOString();
    return await this.connection.queryOne<UserSession>(
      `SELECT * FROM user_sessions
       WHERE id = $1
         AND revoked_at IS NULL
         AND expires_at > $2`,
      [id, now]
    );
  }

  async revokeSession(id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.connection.execute(
      'UPDATE user_sessions SET revoked_at = $1 WHERE id = $2',
      [now, id]
    );
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.connection.execute(
      'UPDATE user_sessions SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL',
      [now, userId]
    );
  }

  /**
   * Revoke all active sessions for supervisors and field employees (excludes SUPER_ADMIN / ADMIN and caller).
   */
  async revokeAllNonSuperAdminSessions(excludeUserId: string): Promise<number> {
    const now = new Date().toISOString();
    const result = (await this.connection.execute(
      `UPDATE user_sessions
       SET revoked_at = $1
       WHERE revoked_at IS NULL
         AND user_id != $2
         AND NOT EXISTS (
           SELECT 1 FROM user_roles ur
           JOIN roles r ON ur.role_id = r.id
           WHERE ur.user_id = user_sessions.user_id
             AND r.name IN ('SUPER_ADMIN', 'ADMIN')
         )`,
      [now, excludeUserId]
    )) as { changes?: number; rowCount?: number } | undefined;
    return result?.changes ?? result?.rowCount ?? 0;
  }
}

export const sessionRepository = new SessionRepository();
