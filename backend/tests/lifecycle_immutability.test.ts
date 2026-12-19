import request from 'supertest';
import sqlite3 from 'sqlite3';
import fs from 'fs';
import path from 'path';
import { app } from '../src/app';
import { db } from '../src/database/db';
import { wardRepository } from '../src/repositories/wardRepository';
import { wardService } from '../src/services/wardService';
import { importWardsGeoJSON } from '../src/database/import_wards_geojson';
import { splitSqlStatements } from '../src/database/migrate';

function runSqlite(database: sqlite3.Database, sql: string, params: any[] = []): Promise<any> {
  return new Promise((resolve, reject) => {
    database.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function querySqlite<T = any>(database: sqlite3.Database, sql: string, params: any[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    database.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
}

describe('Boundary Dataset Lifecycle & Immutability Enforcement (SMKC CIF 2026)', () => {
  let adminToken: string;
  let adminUserId: string;

  beforeAll(async () => {
    // Authenticate admin
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123' });
    adminToken = loginRes.body.data.accessToken;
    adminUserId = loginRes.body.data.user.id;

    // Ensure bd-smkc-approx-2025 is in DRAFT_POSITION_UNVERIFIED
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED', approved_by = NULL, approved_at = NULL WHERE id = 'bd-smkc-approx-2025'"
    );
  });

  afterAll(async () => {
    // Guarantee bd-smkc-approx-2025 remains DRAFT_POSITION_UNVERIFIED
    await db.execute(
      "UPDATE boundary_datasets SET status = 'DRAFT_POSITION_UNVERIFIED', approved_by = NULL, approved_at = NULL WHERE id = 'bd-smkc-approx-2025'"
    );
  });

  // --------------------------------------------------------------------------
  // 1. Draft Activation Rejection
  // --------------------------------------------------------------------------
  it('1. should reject direct activation of a dataset from DRAFT_POSITION_UNVERIFIED', async () => {
    const res = await request(app)
      .post('/api/v1/wards/dataset/bd-smkc-approx-2025/activate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send();

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toMatch(
      /Cannot activate dataset directly from DRAFT_POSITION_UNVERIFIED/
    );

    // Verify dataset status in database remained DRAFT_POSITION_UNVERIFIED
    const dataset = await wardRepository.getDatasetById('bd-smkc-approx-2025');
    expect(dataset).toBeDefined();
    expect(dataset!.status).toBe('DRAFT_POSITION_UNVERIFIED');
  });

  // --------------------------------------------------------------------------
  // 2. Verified Activation Success
  // --------------------------------------------------------------------------
  it('2. should enforce lifecycle: DRAFT -> VERIFIED -> ACTIVE with approver audit trail', async () => {
    const testDatasetId = `bd-test-lifecycle-${Date.now()}`;
    const now = new Date().toISOString();

    // Create a temporary test dataset in DRAFT status
    await db.execute(
      `INSERT INTO boundary_datasets (
         id, name, source_filename, source_checksum, crs,
         status, positional_accuracy_meters, approved_by, approved_at, created_at
       ) VALUES ($1, 'Lifecycle Test Dataset', 'test.geojson', 'test-checksum-123', 'EPSG:4326', 'DRAFT_POSITION_UNVERIFIED', 50.0, NULL, NULL, $2)`,
      [testDatasetId, now]
    );

    // Step 2.1: Verify the dataset
    const verifyRes = await request(app)
      .post(`/api/v1/wards/dataset/${testDatasetId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Aligned with QGIS 6-point ground control reference' });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);
    expect(verifyRes.body.data.status).toBe('VERIFIED');
    expect(verifyRes.body.data.approved_by).toBe(adminUserId);
    expect(verifyRes.body.data.approved_at).toBeDefined();

    // Step 2.2: Activate the verified dataset
    const activateRes = await request(app)
      .post(`/api/v1/wards/dataset/${testDatasetId}/activate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send();

    expect(activateRes.status).toBe(200);
    expect(activateRes.body.success).toBe(true);
    expect(activateRes.body.data.status).toBe('ACTIVE');

    // Verify in database
    const activated = await wardRepository.getDatasetById(testDatasetId);
    expect(activated!.status).toBe('ACTIVE');
    expect(activated!.approved_by).toBe(adminUserId);

    // Step 2.3: Retire and clean up test dataset
    await wardService.retireBoundaryDataset(testDatasetId, adminUserId);
    const retired = await wardRepository.getDatasetById(testDatasetId);
    expect(retired!.status).toBe('RETIRED');

    await db.execute('DELETE FROM boundary_datasets WHERE id = $1', [testDatasetId]);
  });

  // --------------------------------------------------------------------------
  // 3. Active Dataset Immutability
  // --------------------------------------------------------------------------
  it('3. should enforce immutability: prohibit direct in-place mutation of boundary points', async () => {
    // Attempt to mutate ward boundary via API
    const res = await request(app)
      .put('/api/v1/wards/ward-01/boundary')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        boundaryPoints: [
          { lat: 16.85, lng: 74.56 },
          { lat: 16.86, lng: 74.56 },
          { lat: 16.86, lng: 74.57 },
          { lat: 16.85, lng: 74.57 },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toMatch(
      /Boundary datasets are immutable once created/
    );

    // Attempt direct repository updateBoundary call
    await expect(
      wardRepository.updateBoundary('ward-01', [
        { lat: 16.85, lng: 74.56 },
        { lat: 16.86, lng: 74.56 },
      ])
    ).rejects.toThrow(/Boundary datasets are immutable once created/);
  });

  // --------------------------------------------------------------------------
  // 4. Only One Active Dataset (Database-Level Enforcement)
  // --------------------------------------------------------------------------
  it('4. should enforce at database level: only one active dataset and approved metadata required', async () => {
    const ds1 = `bd-single-active-1-${Date.now()}`;
    const ds2 = `bd-single-active-2-${Date.now()}`;
    const now = new Date().toISOString();

    // Test 4.1: Database rejects ACTIVE status with NULL approval
    await expect(
      db.execute(
        `INSERT INTO boundary_datasets (
           id, name, source_filename, source_checksum, crs,
           status, positional_accuracy_meters, approved_by, approved_at, created_at
         ) VALUES ($1, 'Active Without Approver', 'test.geojson', 'cs-null-app', 'EPSG:4326', 'ACTIVE', 10.0, NULL, NULL, $2)`,
        [ds1, now]
      )
    ).rejects.toThrow();

    // Insert first valid ACTIVE dataset
    await db.execute(
      `INSERT INTO boundary_datasets (
         id, name, source_filename, source_checksum, crs,
         status, positional_accuracy_meters, approved_by, approved_at, created_at
       ) VALUES ($1, 'First Active', 'test.geojson', 'cs-act-1', 'EPSG:4326', 'ACTIVE', 10.0, $2, $3, $3)`,
      [ds1, adminUserId, now]
    );

    // Test 4.2: Database rejects second concurrent ACTIVE dataset via unique index idx_bd_single_active
    await expect(
      db.execute(
        `INSERT INTO boundary_datasets (
           id, name, source_filename, source_checksum, crs,
           status, positional_accuracy_meters, approved_by, approved_at, created_at
         ) VALUES ($1, 'Second Active', 'test.geojson', 'cs-act-2', 'EPSG:4326', 'ACTIVE', 10.0, $2, $3, $3)`,
        [ds2, adminUserId, now]
      )
    ).rejects.toThrow();

    // Clean up
    await db.execute('DELETE FROM boundary_datasets WHERE id IN ($1, $2)', [ds1, ds2]);
  });

  // --------------------------------------------------------------------------
  // 5. Migration of Populated Database Without Losing Points
  // --------------------------------------------------------------------------
  it('5. should upgrade a populated legacy database non-destructively preserving all legacy boundary points', async () => {
    // Create an isolated in-memory SQLite database simulating legacy schema before migration 003
    const legacyDb = new sqlite3.Database(':memory:');

    // Create legacy tables
    await runSqlite(
      legacyDb,
      `CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        phone TEXT,
        is_active INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`
    );

    await runSqlite(
      legacyDb,
      `CREATE TABLE wards (
        id TEXT PRIMARY KEY,
        ward_number INTEGER UNIQUE NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        area_sq_km REAL,
        is_active INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`
    );

    await runSqlite(
      legacyDb,
      `-- Legacy table definition with sequence_order and no boundary_dataset_id
      CREATE TABLE ward_boundary_points (
        id TEXT PRIMARY KEY,
        ward_id TEXT NOT NULL REFERENCES wards(id),
        sequence_order INTEGER NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        created_at TEXT NOT NULL
      );`
    );

    await runSqlite(
      legacyDb,
      `CREATE TABLE attendance (
        id TEXT PRIMARY KEY,
        employee_id TEXT NOT NULL,
        ward_id TEXT NOT NULL,
        attendance_date TEXT NOT NULL,
        check_in_time TEXT NOT NULL,
        check_in_lat REAL NOT NULL,
        check_in_lng REAL NOT NULL,
        check_in_accuracy REAL NOT NULL,
        check_in_status TEXT NOT NULL,
        total_duty_minutes INTEGER DEFAULT 0,
        final_status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`
    );

    await runSqlite(
      legacyDb,
      `CREATE TABLE geofence_events (
        id TEXT PRIMARY KEY,
        tracking_session_id TEXT NOT NULL,
        employee_id TEXT NOT NULL,
        ward_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        event_timestamp TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        accuracy REAL NOT NULL,
        resolved INTEGER DEFAULT 0,
        created_at TEXT NOT NULL
      );`
    );

    // Insert legacy ward and legacy boundary points
    await runSqlite(
      legacyDb,
      `INSERT INTO wards (id, ward_number, name, description, area_sq_km, is_active, created_at, updated_at)
       VALUES ('ward-legacy-01', 99, 'Legacy Test Ward', 'Pre-migration data', 5.5, 1, '2025-01-01', '2025-01-01');`
    );

    const legacyPts = [
      { id: 'pt-1', seq: 1, lat: 16.850, lng: 74.560 },
      { id: 'pt-2', seq: 2, lat: 16.860, lng: 74.560 },
      { id: 'pt-3', seq: 3, lat: 16.860, lng: 74.570 },
      { id: 'pt-4', seq: 4, lat: 16.850, lng: 74.570 },
      { id: 'pt-5', seq: 5, lat: 16.850, lng: 74.560 },
    ];

    for (const p of legacyPts) {
      await runSqlite(
        legacyDb,
        'INSERT INTO ward_boundary_points (id, ward_id, sequence_order, latitude, longitude, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [p.id, 'ward-legacy-01', p.seq, p.lat, p.lng, '2025-01-01']
      );
    }

    // Execute migration 003 SQL statements on the populated database
    const migrationSqlPath = path.resolve(
      __dirname,
      '../src/database/migrations/003_versioned_boundaries_sqlite.sql'
    );
    const sqlContent = fs.readFileSync(migrationSqlPath, 'utf-8');

    const cleanedSql = sqlContent
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((line) => {
        const commentIndex = line.indexOf('--');
        return commentIndex >= 0 ? line.substring(0, commentIndex) : line;
      })
      .join('\n');

    const statements = splitSqlStatements(cleanedSql);

    for (const stmt of statements) {
      try {
        await runSqlite(legacyDb, stmt);
      } catch (err: any) {
        if (
          err.message.includes('already exists') ||
          err.message.includes('duplicate column name')
        ) {
          continue;
        }
        throw err;
      }
    }

    // Verify all 5 points were preserved and properly upgraded
    const migratedPoints = await querySqlite(
      legacyDb,
      'SELECT * FROM ward_boundary_points ORDER BY sequence_no ASC'
    );

    expect(migratedPoints.length).toBe(5);
    for (let i = 0; i < migratedPoints.length; i++) {
      expect(migratedPoints[i].sequence_no).toBe(i + 1);
      expect(migratedPoints[i].ring_index).toBe(0);
      expect(migratedPoints[i].boundary_dataset_id).toBe('bd-legacy-baseline');
      expect(migratedPoints[i].ward_id).toBe('ward-legacy-01');
    }

    // Verify baseline dataset was created
    const baselineDs = await querySqlite(
      legacyDb,
      "SELECT * FROM boundary_datasets WHERE id = 'bd-legacy-baseline'"
    );
    expect(baselineDs.length).toBe(1);
    expect(baselineDs[0].status).toBe('RETIRED');

    legacyDb.close();
  });

  // --------------------------------------------------------------------------
  // 6. Repeat Import Behavior (Idempotency)
  // --------------------------------------------------------------------------
  it('6. should execute importWardsGeoJSON idempotently without error or data duplication', async () => {
    const pointsCountBefore = (
      await db.queryOne<{ count: number }>(
        "SELECT COUNT(*) as count FROM ward_boundary_points WHERE boundary_dataset_id = 'bd-smkc-approx-2025'"
      )
    )?.count;

    const wardsCountBefore = (
      await db.queryOne<{ count: number }>('SELECT COUNT(*) as count FROM wards')
    )?.count;

    // Run import a second time
    const repeatResult = await importWardsGeoJSON();

    expect(repeatResult).toBeDefined();
    expect(repeatResult.validationPassed).toBe(true);
    expect(repeatResult.status).toBe('DRAFT_POSITION_UNVERIFIED');

    const pointsCountAfter = (
      await db.queryOne<{ count: number }>(
        "SELECT COUNT(*) as count FROM ward_boundary_points WHERE boundary_dataset_id = 'bd-smkc-approx-2025'"
      )
    )?.count;

    const wardsCountAfter = (
      await db.queryOne<{ count: number }>('SELECT COUNT(*) as count FROM wards')
    )?.count;

    // Verify identical counts (no duplicates created)
    expect(pointsCountAfter).toBe(pointsCountBefore);
    expect(wardsCountAfter).toBe(wardsCountBefore);
  });

  // --------------------------------------------------------------------------
  // 7. Clean PostgreSQL Migration & Import Verification
  // --------------------------------------------------------------------------
  it('7. should confirm clean PostgreSQL instance holds verified 20 wards and 7,694 vertices', async () => {
    // Query wards from current test database
    const wards = await db.query<any>('SELECT * FROM wards ORDER BY ward_number ASC');
    expect(wards.length).toBe(20);

    // Verify dataset status
    const dataset = await wardRepository.getDatasetById('bd-smkc-approx-2025');
    expect(dataset).toBeDefined();
    expect(dataset!.status).toBe('DRAFT_POSITION_UNVERIFIED');
    expect(dataset!.source_checksum).toBe(
      '18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637'
    );

    // Verify total vertices
    const points = await db.query<any>(
      "SELECT COUNT(*) as total FROM ward_boundary_points WHERE boundary_dataset_id = 'bd-smkc-approx-2025'"
    );
    expect(Number(points[0].total)).toBe(7694);
  });
});
