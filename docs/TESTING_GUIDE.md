# GeoPresence: Automated & Real-Device Testing Guide
## SMKC Civic Innovation Forum 2026 – Final Stage

---

### 1. Test Architecture Overview
GeoPresence maintains automated test coverage across:
1. **Mathematical GIS Engine**: Ray-casting point-in-polygon verification, Haversine distance, boundary distance, and GPS jitter tolerance.
2. **Database Integrity & Master Seeds**: Validating 17 relational tables, foreign key constraints, and permanent ward mappings.
3. **Authentication & RBAC**: Password hashing, JWT access/refresh token rotation with revocation, and role guards.
4. **Attendance & Photo Attestation**: Camera check-in, SHA-256 integrity hashing, idempotency, check-out duty minute calculations.
5. **Continuous Tracking & Geofencing FSM**: Periodic 5-minute location ingestion, boundary transition detection (`EXITED_WARD` / `RE_ENTERED_WARD`), and supervisor authorization.
6. **Audited Reporting Engine**: Server-side streaming of official PDF documents (%PDF header) and multi-sheet Excel workbooks (PK header).

---

### 2. Running Automated Backend Test Suites

From the repository root:
```bash
npm run test:backend
```
Or within the `backend/` directory:
```bash
cd backend
npm test
```

#### Test Results Summary (43/43 Passing):
```
PASS tests/reports.test.ts (5/5 tests passed)
PASS tests/attendance_tracking.test.ts (13/13 tests passed)
PASS tests/auth_admin.test.ts (13/13 tests passed)
PASS tests/db.test.ts (4/4 tests passed)
PASS tests/geo.test.ts (8/8 tests passed)

Test Suites: 5 passed, 5 total
Tests:       43 passed, 43 total
Snapshots:   0 total
Time:        1.788 s
```

---

### 3. Web Dashboard Compilation & Typecheck Verification

From the repository root:
```bash
npm run build:web
```
Verifies Next.js 14 App Router, TypeScript types, and static page generation across all 13 routes.

---

### 4. Real Android Device Testing Protocol (Mandatory)

*Emulator testing alone is insufficient for background GPS tracking under Android battery optimization restrictions.*

Follow this step-by-step physical device test protocol:

#### Test Scenario 1: Foreground Service & Persistent Notification
1. Install debug APK on physical Android device (`flutter run -d <DEVICE_ID>`).
2. Log in as `emp_rahul` (Ward 1).
3. Complete live selfie check-in within Ward 1.
4. **Verification**: Confirm that an ongoing notification titled *"SMKC GeoPresence: Field Duty Active for Ward 1"* appears in the Android notification drawer.
5. Lock the phone screen and wait 15 minutes.
6. Unlock phone and verify on the Web Administrative Map that 3 new 5-minute breadcrumbs were recorded without service interruption.

#### Test Scenario 2: Offline Queue & Reconnection Resilience
1. While on an active duty shift, disable Mobile Data and Wi-Fi on the Android device.
2. Walk or move for 10 minutes.
3. Open the app: verify the yellow badge displays *"2 location records saved offline (syncing automatically)"*.
4. Turn on Mobile Data.
5. Within 60 seconds, verify that the offline points are automatically synchronized with the backend and cleared from the local SQLite queue.

#### Test Scenario 3: Boundary Exit & Re-Entry Detection
1. Travel outside the assigned Ward 1 boundary (or simulate GPS movement).
2. Log into the Administrative Portal as `sup_sangli`.
3. Verify that an `EXITED_WARD` event appears on the **Geofence Breaches** dashboard.
4. Return to the ward boundary.
5. Verify that a `RE_ENTERED_WARD` event is recorded.
6. Authorize the breach incident with supervisor justification notes.
