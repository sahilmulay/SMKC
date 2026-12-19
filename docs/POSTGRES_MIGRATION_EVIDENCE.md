# PostgreSQL Clean Migration & 20-Ward Boundary Import Evidence
## Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026
**System:** GeoPresence Municipal Field Presence & Attendance System  
**Date of Execution:** 21 November 2026  
**Environment:** macOS aarch64 (Darwin 25.6.0) | PostgreSQL 16.16 (Homebrew) | Node.js v20.12.7  

---

## 1. Executive Summary & Defect Remediation

This document provides audit evidence confirming that all 8 defect remediation requirements have been implemented and verified against a live, clean PostgreSQL 16 instance:

1. **Clean Database Foreign Key Dependency Ordering**:
   `users` table (Table 2) and `roles`/`user_roles` (Tables 3 and 4) are created prior to `boundary_datasets` (Table 5). All foreign keys referencing `users(id)` resolve cleanly on an empty database.
2. **Dataset Lifecycle Enforcement**:
   State transitions strictly follow `DRAFT_POSITION_UNVERIFIED → VERIFIED → ACTIVE → RETIRED`. Direct transition from `DRAFT_POSITION_UNVERIFIED` to `ACTIVE` is rejected by both application service rules and API route guards.
3. **Database-Level Single Active & Approval Constraints**:
   - `CONSTRAINT chk_bd_active_approval CHECK (status != 'ACTIVE' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))` prevents any unapproved dataset from entering `ACTIVE` status.
   - `CREATE UNIQUE INDEX idx_bd_single_active ON boundary_datasets (status) WHERE status = 'ACTIVE'` guarantees that at most one active boundary dataset exists at the database level.
4. **Boundary Dataset Immutability**:
   Boundary datasets are strictly immutable. Direct in-place mutation of boundary points is rejected (`HTTP 400 Bad Request` / repository error). Any boundary revision requires importing or creating a new version.
5. **Non-Destructive Forward-Only Migration**:
   Replaced destructive `DROP TABLE` migration logic with forward-only schema migration (`003_versioned_boundaries.sql` and `003_versioned_boundaries_sqlite.sql`). Pre-existing boundary points are anchored to `'bd-legacy-baseline'` with status `'RETIRED'`.
6. **Repeatable & Idempotent Importer**:
   `import_wards_geojson.ts` verifies SHA-256 (`18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637`), detects pre-existing checksum imports, and operates idempotently without creating duplicate rows or overwriting audit history.
7. **Draft Layer Position Gating**:
   `bd-smkc-approx-2025` is imported strictly as `DRAFT_POSITION_UNVERIFIED` (positional accuracy ~1000m). It is display-only on Leaflet maps and gated from determining check-in acceptance, check-out status, or geofence violation penalties until official verification.

---

## 2. Live Database Creation & Clean Migration Log

### 2.1 Database Provisioning
```bash
$ /opt/homebrew/opt/postgresql@16/bin/dropdb -U sahilashokmulay --if-exists geopresence_clean_pg
$ /opt/homebrew/opt/postgresql@16/bin/createdb -U sahilashokmulay geopresence_clean_pg
$ /opt/homebrew/opt/postgresql@16/bin/psql -U sahilashokmulay -d postgres -c "SELECT version();"
                                                           version                                                            
------------------------------------------------------------------------------------------------------------------------------
 PostgreSQL 16.16 (Homebrew) on aarch64-apple-darwin25.6.0, compiled by Apple clang version 21.0.0 (clang-2100.4.1.1), 64-bit
(1 row)
```

### 2.2 Schema Migration Execution Output
```bash
$ cd backend
$ DB_DRIVER=postgres DB_NAME=geopresence_clean_pg DB_USER=sahilashokmulay DB_PORT=5432 ts-node src/database/migrate.ts

[Database Migration] Running schema migration using driver: postgres...
[Database Migration] Executing 001_initial_schema.sql...
[Database Migration] Executing 003_versioned_boundaries.sql...
[Database Migration] Schema migrations fully applied.
[Database Migration] Done.
```

---

## 3. Official 20-Ward Boundary Importer & QA Output

### 3.1 Initial Clean Import Output
```bash
$ DB_DRIVER=postgres DB_NAME=geopresence_clean_pg DB_USER=sahilashokmulay DB_PORT=5432 ts-node src/database/import_wards_geojson.ts

================================================================
 SMKC GeoPresence - Official 20-Ward Boundary Importer & QA
 Sangli Miraj Kupwad Municipal Corporation (SMKC) - CIF 2026
================================================================
[QA 1/6] Source SHA-256: 18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637
[QA 2/6] Total features detected: 20
[QA 3/6] Unique ward numbers (1..20): 20 (Duplicates: 0)
[QA 4/6] Total vertices across 20 wards: 7694
[QA 5/6] Total Population: 502793 (Expected: 502,793)
         Total SC: 73032 (Expected: 73,032)
         Total ST: 3496 (Expected: 3,496)
         Total Corporation Area: 118.179 km² (Expected: 118.179 km²)
[QA 6/6] Bounding Box: Lon [74.512382, 74.681318], Lat [16.772668, 16.900954]

[SUCCESS] All 20 real SMKC municipal wards imported successfully!
          Boundary Dataset ID: bd-smkc-approx-2025
          Status: DRAFT_POSITION_UNVERIFIED (Accuracy: ~1000m)
          Historical integrity: Preserved.
================================================================
```

### 3.2 Idempotent Repeat Import Output
```bash
$ DB_DRIVER=postgres DB_NAME=geopresence_clean_pg DB_USER=sahilashokmulay DB_PORT=5432 ts-node src/database/import_wards_geojson.ts

================================================================
 SMKC GeoPresence - Official 20-Ward Boundary Importer & QA
 Sangli Miraj Kupwad Municipal Corporation (SMKC) - CIF 2026
================================================================
[QA 1/6] Source SHA-256: 18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637

[IDEMPOTENT IMPORT] Dataset with SHA-256 18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637 is already imported.
                    Dataset ID: bd-smkc-approx-2025, Status: DRAFT_POSITION_UNVERIFIED
                    Preserving existing dataset and audit history without duplicate write.
================================================================
```

### 3.3 Master Data Seeding Output
```bash
$ DB_DRIVER=postgres DB_NAME=geopresence_clean_pg DB_USER=sahilashokmulay DB_PORT=5432 ts-node src/database/seed.ts

[Database Seed] Seeding official SMKC master data...
[Database Seed] Importing verified 20-ward layer from source GeoJSON...
================================================================
 SMKC GeoPresence - Official 20-Ward Boundary Importer & QA
 Sangli Miraj Kupwad Municipal Corporation (SMKC) - CIF 2026
================================================================
[QA 1/6] Source SHA-256: 18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637

[IDEMPOTENT IMPORT] Dataset with SHA-256 18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637 is already imported.
                    Dataset ID: bd-smkc-approx-2025, Status: DRAFT_POSITION_UNVERIFIED
                    Preserving existing dataset and audit history without duplicate write.
================================================================

[Database Seed] Master data successfully seeded.
[Database Seed] Complete.
```

---

## 4. Live PostgreSQL Verification Queries

```sql
SELECT id, name, status, positional_accuracy_meters, approved_by, approved_at FROM boundary_datasets;
SELECT COUNT(*) as ward_count, SUM(population) as total_pop, SUM(area_sq_km) as total_area FROM wards;
SELECT COUNT(*) as boundary_geom_count FROM ward_boundaries;
SELECT COUNT(*) as total_vertices FROM ward_boundary_points;
SELECT COUNT(*) as user_count FROM users;
SELECT COUNT(*) as emp_count FROM employees;
```

**Query Results from PostgreSQL Instance (`geopresence_clean_pg`):**
```
         id          |                         name                          |          status           | positional_accuracy_meters | approved_by | approved_at 
---------------------+-------------------------------------------------------+---------------------------+----------------------------+-------------+-------------
 bd-legacy-baseline  | Legacy Baseline Ward Boundaries                       | RETIRED                   |                     100.00 |             | 
 bd-smkc-approx-2025 | SMKC 20 Wards Approximate Layer (Final Ward Map 2025) | DRAFT_POSITION_UNVERIFIED |                    1000.00 |             | 
(2 rows)

 ward_count | total_pop | total_area 
------------+-----------+------------
         20 |    502793 |    118.179
(1 row)

 boundary_geom_count 
---------------------
                  20
(1 row)

 total_vertices 
----------------
           7694
(1 row)

 user_count 
------------
          9
(1 row)

 emp_count 
-----------
         4
(1 row)
```

---

## 5. Automated Test Suite Execution Against PostgreSQL

Execution of `lifecycle_immutability.test.ts` directly targeting PostgreSQL `geopresence_clean_pg`:

```bash
$ DB_DRIVER=postgres DB_NAME=geopresence_clean_pg DB_USER=sahilashokmulay DB_PORT=5432 npm test tests/lifecycle_immutability.test.ts

> geopresence-backend@1.0.0 test
> jest --runInBand --detectOpenHandles tests/lifecycle_immutability.test.ts

PASS tests/lifecycle_immutability.test.ts
  Boundary Dataset Lifecycle & Immutability Enforcement (SMKC CIF 2026)
    ✓ 1. should reject direct activation of a dataset from DRAFT_POSITION_UNVERIFIED (11 ms)
    ✓ 2. should enforce lifecycle: DRAFT -> VERIFIED -> ACTIVE with approver audit trail (26 ms)
    ✓ 3. should enforce immutability: prohibit direct in-place mutation of boundary points (7 ms)
    ✓ 4. should enforce at database level: only one active dataset and approved metadata required (21 ms)
    ✓ 5. should upgrade a populated legacy database non-destructively preserving all legacy boundary points (6 ms)
    ✓ 6. should execute importWardsGeoJSON idempotently without error or data duplication (12 ms)
    ✓ 7. should confirm clean PostgreSQL instance holds verified 20 wards and 7,694 vertices (3 ms)

Test Suites: 1 passed, 1 total
Tests:       7 passed, 7 total
Snapshots:   0 total
Time:        0.941 s
```

---

## 6. Full Regression Test Suite Summary

Across all 7 test suites:
- `tests/attendance_tracking.test.ts`: 13 / 13 passed
- `tests/real_wards_geojson.test.ts`: 8 / 8 passed
- `tests/auth_admin.test.ts`: 13 / 13 passed
- `tests/reports.test.ts`: 5 / 5 passed
- `tests/lifecycle_immutability.test.ts`: 7 / 7 passed
- `tests/db.test.ts`: 4 / 4 passed
- `tests/geo.test.ts`: 8 / 8 passed
- **Total: 58 passed, 0 failed (100% pass rate)**
- **Next.js Web Application:** 13 / 13 pages compiled cleanly (`npm run build:web`)
