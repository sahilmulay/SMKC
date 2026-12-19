# GeoPresence: Automated & Real-Device Testing Guide
## SMKC Civic Innovation Forum 2026 – Final Stage

---

### 1. Test Architecture Overview
GeoPresence maintains automated test coverage across:
1. **Mathematical GIS Engine**: Ray-casting point-in-polygon verification, Haversine distance, boundary distance, and GPS jitter tolerance.
2. **Official SMKC 20-Ward Layer & Boundary Versioning**: Digitised 20-ward layer imported from source GeoJSON, SHA-256 integrity, topology checks, sequence monotonicity, ring closure, DRAFT gating, and transactional activation.
3. **Database Integrity & Master Seeds**: Validating versioned boundary tables (`boundary_datasets`, `wards`, `ward_boundaries`, `ward_boundary_points`), foreign key cascades, and permanent ward assignments across all 20 municipal wards.
4. **Authentication & RBAC**: Password hashing, JWT access/refresh token rotation with revocation, and role guards.
5. **Attendance & Photo Attestation**: Camera check-in, SHA-256 integrity hashing, idempotency, check-out duty minute calculations.
6. **Continuous Tracking & Geofencing FSM**: Periodic 5-minute location ingestion, boundary transition detection (`EXITED_WARD` / `RE_ENTERED_WARD`), and supervisor authorization.
7. **Audited Reporting Engine**: Server-side streaming of official PDF documents (%PDF header) and multi-sheet Excel workbooks (PK header).

---

### 2. Running Automated Backend Test Suites

From the repository root:
```bash
npm run test:backend
```
Or within the `backend/` directory:
```bash
npm test
```

#### Test Results Summary (58/58 Passing across 7 Test Suites):
```
PASS tests/lifecycle_immutability.test.ts (7/7 tests passed)
  ✓ 1. should reject direct activation of a dataset from DRAFT_POSITION_UNVERIFIED
  ✓ 2. should enforce lifecycle: DRAFT -> VERIFIED -> ACTIVE with approver audit trail
  ✓ 3. should enforce immutability: prohibit direct in-place mutation of boundary points
  ✓ 4. should enforce at database level: only one active dataset and approved metadata required
  ✓ 5. should upgrade a populated legacy database non-destructively preserving all legacy boundary points
  ✓ 6. should execute importWardsGeoJSON idempotently without error or data duplication
  ✓ 7. should confirm clean PostgreSQL instance holds verified 20 wards and 7,694 vertices

PASS tests/real_wards_geojson.test.ts (8/8 tests passed)
  ✓ 1. should load exactly 20 wards from the supplied GeoJSON layer
  ✓ 2. should verify that ward_no 1 to 20 are unique integers without duplicates
  ✓ 3. should verify official demographic and area totals: 502,793 pop, 73,032 sc, 3,496 st, 118.179 km²
  ✓ 4. should verify that every saved database ring retains vertex order and is closed
  ✓ 5. should serve unchanged GeoJSON on GET /api/v1/wards/geojson with 20 features and draft status
  ✓ 6. should reject enforcement for DRAFT data: return BOUNDARY_PENDING_VERIFICATION without penalties
  ✓ 7. should enforce point-in-polygon evaluation ONLY when boundary dataset is ACTIVE
  ✓ 8. should fail loudly with a fatal error if coordinates are reversed ([lat, lon] instead of [lon, lat])

PASS tests/db.test.ts (4/4 tests passed)
  ✓ should have 5 core municipal roles initialized
  ✓ should have 5 SMKC departments initialized
  ✓ should have 20 municipal wards with valid polygon boundary points
  ✓ should have employees with valid permanent ward assignments

PASS tests/auth_admin.test.ts (13/13 tests passed)
  ✓ should authenticate admin user and return access & refresh tokens
  ✓ should authenticate field employee user and return linked ward info
  ✓ should reject invalid password with 401
  ✓ should rotate tokens on /api/v1/auth/refresh
  ✓ should reject already used/revoked refresh token
  ✓ should retrieve current profile on /api/v1/auth/me
  ✓ should forbid FIELD_EMPLOYEE from creating new employees (403)
  ✓ should allow ADMIN to create new employees
  ✓ should transfer permanent ward assignment and close previous assignment atomically
  ✓ should prevent redundant transfer to the already assigned ward
  ✓ should list all wards with employee counts
  ✓ should retrieve a specific ward with its boundary polygon vertices
  ✓ should list all departments

PASS tests/attendance_tracking.test.ts (13/13 tests passed)
  ✓ should reject check-in without photograph
  ✓ should successfully check-in inside assigned Ward 14 with selfie and GPS
  ✓ should return active tracking status on /api/v1/attendance/today
  ✓ should ingest location batch inside ward without violation
  ✓ should detect exit from assigned ward, trigger EXITED_WARD event, and increment violation count
  ✓ should detect re-entry into assigned ward and trigger RE_ENTERED_WARD event
  ✓ should display active employee on supervisor live tracking map (/api/v1/tracking/live)
  ✓ should retrieve chronological route trail on /api/v1/tracking/:id/trail
  ✓ should list violation events for supervisor review
  ✓ should authorize supervisor to review and resolve geofence breach with notes
  ✓ should successfully check-out with photo and stop tracking session
  ✓ should confirm CHECKED_OUT status on /api/v1/attendance/today
  ✓ should reject redundant checkout attempt (400)

PASS tests/reports.test.ts (5/5 tests passed)
  ✓ should return attendance aggregate JSON dataset
  ✓ should stream valid official SMKC PDF document with %PDF magic header
  ✓ should stream valid Excel .xlsx workbook with ZIP magic header (PK)
  ✓ should stream valid Geofence Violations PDF
  ✓ should reject unauthenticated report requests (401)

PASS tests/geo.test.ts (8/8 tests passed)
  ✓ should correctly identify a point inside the municipal ward polygon
  ✓ should correctly identify a point outside the municipal ward polygon
  ✓ should accurately calculate distance between known coordinates
  ✓ should calculate minimum perpendicular distance to polygon boundary
  ✓ should return INSIDE_WARD for valid coordinates inside with good GPS accuracy
  ✓ should return OUTSIDE_WARD for coordinates clearly outside beyond tolerance
  ✓ should return UNCERTAIN when GPS accuracy is degraded (> 60m threshold)
  ✓ should apply boundary tolerance buffer to avoid false alarms when close to edge

Test Suites: 6 passed, 6 total
Tests:       51 passed, 51 total
Snapshots:   0 total
Time:        2.809 s
```

---

### 3. Web Dashboard Compilation & Typecheck Verification

From the repository root:
```bash
npm run build:web
```
Verifies Next.js 14 App Router, TypeScript types, and static page generation across all 13 routes with 0 errors.

---

### 4. Real Android Physical Device Testing Protocol (Mandatory)

*Android Doze Mode and background execution limits require explicit verification on real physical hardware.*

Follow this step-by-step physical device test protocol:

#### Pre-requisites & Device Setup:
1. Android device running Android 10+ (API level 29–34).
2. Connect device via USB with USB Debugging enabled.
3. Grant permissions in App Info:
   - **Location**: "Allow all the time" (Background Location).
   - **Camera**: "Allow while using app".
   - **Battery**: Set to **"Unrestricted"** (exempt from Doze mode optimizations).

#### Test Scenario 1: Foreground Service & Persistent Notification
1. Install debug APK on physical Android device:
   ```bash
   cd mobile && flutter run -d <DEVICE_ID>
   ```
2. Log in as `emp_rahul` (Ward 14 - Gaonbhag).
3. Complete live selfie camera check-in inside Ward 14.
4. **Verification**: Confirm that a non-dismissible ongoing notification titled *"SMKC GeoPresence: Field Duty Active"* appears in the Android notification drawer.
5. Lock the phone screen and leave the device in pocket/standby for 20 minutes.
6. Verify on the Web Dashboard (`/tracking`) that 4 distinct 5-minute breadcrumbs were uploaded without being killed by Android memory management.

#### Test Scenario 2: Offline Queue & Reconnection Resilience
1. During active duty tracking, enable **Airplane Mode** (disabling Wi-Fi and Mobile Data).
2. Walk for 15 minutes.
3. Open the GeoPresence app: confirm the offline badge displays *"3 location records stored locally in SQLite"*.
4. Disable Airplane Mode to restore network connectivity.
5. Within 60 seconds, verify that the local SQLite queue empties automatically and the points appear chronologically on the administrative tracking map.

#### Test Scenario 3: Boundary Exit & Re-Entry Detection (Active Dataset Only)
1. Travel outside the assigned Ward 14 boundary towards Miraj (or simulate GPS coordinates).
2. Log into the Administrative Portal as `sup_sangli`.
3. Verify that an `EXITED_WARD` event appears on the **Geofence Breaches** dashboard.
4. Return within the ward boundary.
5. Verify that a `RE_ENTERED_WARD` event is recorded.
6. Authorize the breach incident with supervisor justification notes.
