import fs from 'fs';
import path from 'path';
import { db } from './db';
import { config } from '../config';

export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inString: false | "'" | '"' = false;
  let blockDepth = 0;

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const prevChar = i > 0 ? sql[i - 1] : '';

    if (!inString && (char === "'" || char === '"')) {
      inString = char;
      current += char;
    } else if (inString && char === inString && prevChar !== '\\') {
      inString = false;
      current += char;
    } else if (!inString) {
      const rest = sql.substring(i);
      // Track BEGIN ... END blocks in triggers or procedural statements
      if (/^\bBEGIN\b/i.test(rest) && !/^\bBEGIN\s*;/i.test(rest) && !/^\bBEGIN\s*TRANSACTION\b/i.test(rest)) {
        blockDepth++;
      } else if (/^\bEND\b/i.test(rest)) {
        if (blockDepth > 0) blockDepth--;
      }

      if (char === ';' && blockDepth === 0) {
        if (current.trim().length > 0) {
          statements.push(current.trim());
        }
        current = '';
        continue;
      }
      current += char;
    } else {
      current += char;
    }
  }

  if (current.trim().length > 0) {
    statements.push(current.trim());
  }

  return statements;
}

export async function runMigrations(): Promise<void> {
  console.log(`[Database Migration] Running schema migration using driver: ${config.db.driver}...`);

  const migrationFiles =
    config.db.driver === 'postgres'
      ? [
          path.join(__dirname, 'migrations/001_initial_schema.sql'),
          path.join(__dirname, 'migrations/003_versioned_boundaries.sql'),
          path.join(__dirname, 'migrations/004_task_photos.sql'),
          path.join(__dirname, 'migrations/006_citizen_complaints.sql'),
          path.join(__dirname, 'migrations/007_attendance_grace_period.sql'),
          path.join(__dirname, 'migrations/008_complaint_sla_ticket.sql'),
          path.join(__dirname, 'migrations/009_complaint_address_photo.sql'),
          ...(!config.isProduction
            ? [path.join(__dirname, 'migrations/005_dev_multiple_shifts.sql')]
            : []),
        ]
      : [
          path.join(__dirname, 'migrations/002_initial_schema_sqlite.sql'),
          path.join(__dirname, 'migrations/003_versioned_boundaries_sqlite.sql'),
          path.join(__dirname, 'migrations/004_task_photos_sqlite.sql'),
          path.join(__dirname, 'migrations/006_citizen_complaints_sqlite.sql'),
          path.join(__dirname, 'migrations/007_attendance_grace_period_sqlite.sql'),
          path.join(__dirname, 'migrations/008_complaint_sla_ticket_sqlite.sql'),
          path.join(__dirname, 'migrations/009_complaint_address_photo_sqlite.sql'),
        ];

  for (const migrationFile of migrationFiles) {
    if (!fs.existsSync(migrationFile)) {
      console.warn(`[Database Migration] Migration file not found: ${migrationFile}, skipping.`);
      continue;
    }

    console.log(`[Database Migration] Executing ${path.basename(migrationFile)}...`);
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

    // Split SQL statements while preserving procedural / trigger blocks
    const statements = splitSqlStatements(cleanedSql);

    for (const statement of statements) {
      try {
        await db.execute(statement);
      } catch (err: any) {
        // If table or column already exists / duplicate column, log and proceed if safe
        const msg = err.message || '';
        if (
          msg.includes('already exists') ||
          msg.includes('duplicate column name') ||
          msg.includes('no such column: sequence_order') ||
          (msg.includes('does not exist') && msg.includes('sequence_order'))
        ) {
          // Idempotent migration step
          continue;
        }
        console.error(`[Database Migration Error] Failed to execute statement in ${path.basename(migrationFile)}:\n${statement}`);
        throw err;
      }
    }
  }

  console.log(`[Database Migration] Schema migrations fully applied.`);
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
