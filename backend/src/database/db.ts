import { Pool, PoolClient } from 'pg';
import type sqlite3Type from 'sqlite3';
import fs from 'fs';
import path from 'path';
import { config } from '../config';

export interface IDatabaseConnection {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
  queryOne<T = any>(sql: string, params?: any[]): Promise<T | null>;
  execute(sql: string, params?: any[]): Promise<{ affectedRows: number }>;
  transaction<T>(callback: (trx: IDatabaseConnection) => Promise<T>): Promise<T>;
}

export interface ITransactionConnection extends IDatabaseConnection {
  commit(): Promise<void>;
  rollback(): Promise<void>;
}

class PostgresAdapter implements IDatabaseConnection {
  private pool: Pool;

  constructor() {
    const sslConfig = config.db.ssl ? { rejectUnauthorized: false } : false;
    this.pool = config.db.url
      ? new Pool({
          connectionString: config.db.url,
          ssl: sslConfig,
          max: 20,
          idleTimeoutMillis: 30000,
        })
      : new Pool({
          host: config.db.host,
          port: config.db.port,
          user: config.db.user,
          password: config.db.password,
          database: config.db.name,
          ssl: sslConfig,
          max: 20,
          idleTimeoutMillis: 30000,
        });
  }

  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    const res = await this.pool.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T = any>(sql: string, params: any[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async execute(sql: string, params: any[] = []): Promise<{ affectedRows: number }> {
    const res = await this.pool.query(sql, params);
    return { affectedRows: res.rowCount || 0 };
  }

  async transaction<T>(callback: (trx: IDatabaseConnection) => Promise<T>): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const trxAdapter: IDatabaseConnection = {
        query: async <R = any>(sql: string, params: any[] = []) => {
          const res = await client.query(sql, params);
          return res.rows as R[];
        },
        queryOne: async <R = any>(sql: string, params: any[] = []) => {
          const res = await client.query(sql, params);
          return (res.rows[0] as R) || null;
        },
        execute: async (sql: string, params: any[] = []) => {
          const res = await client.query(sql, params);
          return { affectedRows: res.rowCount || 0 };
        },
        transaction: async <R>(cb: (nestedTrx: IDatabaseConnection) => Promise<R>) => {
          return await cb(trxAdapter);
        },
      };
      const result = await callback(trxAdapter);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

class SQLiteAdapter implements IDatabaseConnection {
  private db: sqlite3Type.Database;
  private inTransaction: boolean = false;

  constructor(filePath: string) {
    const sqlite3 = require('sqlite3') as typeof sqlite3Type;
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new sqlite3.Database(filePath);
    this.db.run('PRAGMA foreign_keys = ON;');
  }

  /**
   * Convert $1, $2, ... placeholders to ?1, ?2, ... for exact SQLite positional parameter compatibility.
   */
  private formatSql(sql: string): string {
    return sql.replace(/\$(\d+)/g, '?$1');
  }

  query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    const formatted = this.formatSql(sql);
    return new Promise((resolve, reject) => {
      this.db.all(formatted, params, (err, rows) => {
        if (err) return reject(err);
        resolve((rows || []) as T[]);
      });
    });
  }

  async queryOne<T = any>(sql: string, params: any[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  execute(sql: string, params: any[] = []): Promise<{ affectedRows: number }> {
    const formatted = this.formatSql(sql);
    return new Promise((resolve, reject) => {
      this.db.run(formatted, params, function (err) {
        if (err) return reject(err);
        resolve({ affectedRows: this.changes || 0 });
      });
    });
  }

  async transaction<T>(callback: (trx: IDatabaseConnection) => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return await callback(this);
    }
    this.inTransaction = true;
    await this.execute('BEGIN TRANSACTION');
    try {
      const result = await callback(this);
      await this.execute('COMMIT');
      return result;
    } catch (err) {
      await this.execute('ROLLBACK');
      throw err;
    } finally {
      this.inTransaction = false;
    }
  }

  close(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.close((err) => {
        if (err) return reject(err);
        resolve();
      });
    });
  }
}

class DatabaseManager {
  private static instance: DatabaseManager;
  private adapter: IDatabaseConnection & { transaction<T>(cb: (trx: IDatabaseConnection) => Promise<T>): Promise<T>; close(): Promise<void> };

  private constructor() {
    if (config.db.driver === 'postgres') {
      this.adapter = new PostgresAdapter();
    } else {
      this.adapter = new SQLiteAdapter(config.db.sqlitePath);
    }
  }

  public static getInstance(): DatabaseManager {
    if (!DatabaseManager.instance) {
      DatabaseManager.instance = new DatabaseManager();
    }
    return DatabaseManager.instance;
  }

  public getAdapter(): IDatabaseConnection & { transaction<T>(cb: (trx: IDatabaseConnection) => Promise<T>): Promise<T>; close(): Promise<void> } {
    return this.adapter;
  }
}

export const db = DatabaseManager.getInstance().getAdapter();
