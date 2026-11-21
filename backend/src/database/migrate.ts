import fs from 'fs';
import path from 'path';
import { db } from './db';
import { config } from '../config';

export async function runMigrations(): Promise<void> {
  console.log(`[Database Migration] Running schema migration using driver: ${config.db.driver}...`);

  const migrationFile =
    config.db.driver === 'postgres'
      ? path.join(__dirname, 'migrations/001_initial_schema.sql')
      : path.join(__dirname, 'migrations/002_initial_schema_sqlite.sql');

  if (!fs.existsSync(migrationFile)) {
    throw new Error(`Migration file not found at: ${migrationFile}`);
  }

  const sqlContent = fs.readFileSync(migrationFile, 'utf-8');

  // Strip line comments (-- comment) and block comments (/* comment */)
  const cleanedSql = sqlContent
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => {
      const commentIndex = line.indexOf('--');
      return commentIndex >= 0 ? line.substring(0, commentIndex) : line;
    })
    .join('\n');

  // Split SQL statements by semicolon while ignoring empty statements
  const statements = cleanedSql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    try {
      await db.execute(statement);
    } catch (err: any) {
      console.error(`[Database Migration Error] Failed to execute statement:\n${statement}`);
      throw err;
    }
  }

  console.log(`[Database Migration] Successfully executed ${statements.length} DDL statements. Schema is fully initialized.`);
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log('[Database Migration] Done.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Database Migration] Fatal Error:', err);
      process.exit(1);
    });
}
