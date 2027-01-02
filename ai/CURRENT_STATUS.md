# GeoPresence: Current Status
**Last Updated**: 2027-01-02
**Current Phase**: Phase 11 – Expo React Native (`mobile-rn`), Railway Deployment, Live GIS & Citizen Portal (ACTIVE)

---

### Implementation Milestone Summary
- [x] **Phase 1: Foundation, Workspace Inspection & Database Architecture** (COMPLETED)
  - [x] Monorepo structure established (`backend`, `web`, `mobile`, `docs`, `ai`).
  - [x] Database abstraction layer with standard ANSI SQL & Oracle 12c compatibility.
  - [x] Relational database tables migrated successfully.
  - [x] Mathematical Ray-Casting & GIS Jitter tolerance engine verified with unit tests.
- [x] **Phase 2: Authentication & Municipal Administration** (COMPLETED)
  - [x] Bcrypt password hashing with cryptographically secure salts.
  - [x] Short-lived JWT access tokens + rotating refresh tokens with SHA-256 session tracking and revocation.
  - [x] Role-Based Access Control (RBAC) middleware enforcing 5 municipal roles.
  - [x] Full REST APIs for `/api/v1/auth`, `/api/v1/employees`, `/api/v1/wards`, `/api/v1/departments`.
  - [x] Atomic permanent ward assignment transfers with historical preservation.
- [x] **Phase 3: Attendance Workflow & Photo Verification** (COMPLETED)
  - [x] Attendance repository & photo storage adapter with SHA-256 integrity verification.
  - [x] Live camera photograph check-in and check-out with GPS attestation.
  - [x] Idempotency protection against network retries.
  - [x] Total duty minute calculation and session termination on check-out.
- [x] **Phase 4: Continuous Background GPS & Offline Engine** (COMPLETED)
  - [x] Android Foreground Service with ongoing persistent notification.
  - [x] 5-minute periodic background location collection engine.
  - [x] Encrypted local SQLite offline location queue with device timestamps.
  - [x] Batch synchronization API (`/api/v1/tracking/locations/batch`).
- [x] **Phase 5: Ward Geofencing & Violation Detection** (COMPLETED)
  - [x] Ray-Casting point-in-polygon verification against municipal ward vertices.
  - [x] Transition state machine detecting `EXITED_WARD` and `RE_ENTERED_WARD` events.
  - [x] Supervisor exception authorization and justification audit workflow.
- [x] **Phase 6: Next.js Administrative Dashboard** (COMPLETED)
  - [x] Next.js 14 App Router dashboard with Tailwind CSS & Lucide icons.
  - [x] Interactive Leaflet OpenStreetMap with 20-ward layer overlay and personnel markers.
  - [x] Prominent visual pill: *"Draft / Positional accuracy unverified (Approx ±1km)"*.
  - [x] Production build compiled with zero errors across all 13 routes.
- [x] **Phase 7: Audited Reporting Engine (PDF & Excel)** (COMPLETED)
  - [x] Server-side PDF generation using PDFKit with official SMKC municipal banner, stats, and tables.
  - [x] Multi-worksheet Excel workbook generation (.xlsx) using ExcelJS (`Daily Attendance` & `Geofence Violations`).
- [x] **Phase 8: OTA Strategy & Production Deployment** (COMPLETED)
  - [x] Hybrid update architecture: Shorebird Code Push evaluation + Remote Config + Signed APK release process.
  - [x] Docker Compose and Nginx reverse proxy configuration.
  - [x] Oracle Database 12c migration schema and guidelines.
- [x] **Phase 9: Quality Assurance & Demonstration Package** (COMPLETED)
  - [x] Complete technical documentation (10 manuals in `docs/` and 12 memory files in `ai/`).
- [x] **Phase 10: Official 20-Ward Layer & Versioned Boundary Architecture** (COMPLETED & DEFECTS REMEDIATED)
  - [x] Source archive preserved at `data/source/SMKC_Map.zip` (SHA-256: `5bbc143bdfd23da2c5ce1aa906f922611bf675cd8d25a6d6f91cf5814cfdbb0c`).
  - [x] GeoJSON preserved at `data/source/SMKC Map/smkc_wards_approx.geojson` (SHA-256: `18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637`).
  - [x] Noted missing `smkc_wards_image_px.geojson` and `regeoref.py` referenced in README.
  - [x] Versioned boundary schema implemented: `boundary_datasets`, `wards`, `ward_boundaries`, `ward_boundary_points`, with FK references in `attendance` and `geofence_events`.
  - [x] Imported all 20 real SMKC municipal wards with 7,694 vertices and 100% ring closure.
  - [x] Validated demographics (502,793 pop, 73,032 SC, 3,496 ST) and total corporation area (118.179 km²).
  - [x] Geofence engine gated: DRAFT status returns `BOUNDARY_PENDING_VERIFICATION` without false penalties until SMKC sign-off.
  - [x] Re-mapped test employees to real wards: Rahul Patil (Ward 14 Gaonbhag), Amit Kulkarni (Ward 19 Walchand), Suresh Shinde (Ward 05 Miraj Fort), Priya Kamble (Ward 01 Kupwad).
  - [x] Reversal test fails loudly if `[lat, lon]` is supplied instead of GeoJSON `[lon, lat]`.
  - [x] **Defect 1**: Clean PostgreSQL instance (`geopresence_clean_pg`) migration and import verified with full evidence in `docs/POSTGRES_MIGRATION_EVIDENCE.md`.
  - [x] **Defect 2**: Lifecycle transitions enforced: `DRAFT_POSITION_UNVERIFIED -> VERIFIED -> ACTIVE -> RETIRED`; reject direct `DRAFT -> ACTIVE`; database partial unique index `idx_bd_single_active` and approval check `chk_bd_active_approval`.
  - [x] **Defect 3**: Boundary dataset immutability enforced; direct in-place mutation of boundary points is prohibited with 400 Bad Request.
  - [x] **Defect 4**: Forward-only non-destructive migration (`003_versioned_boundaries.sql` and `sqlite.sql`) tested upgrading populated database without losing points.
  - [x] **Defect 5**: Idempotent repeat import in `import_wards_geojson.ts` by SHA-256 checksum without ID collisions or data loss.
  - [x] **Defect 6**: Map and geofence evaluations strictly share the identical immutable dataset version.
  - [x] **Defect 7**: Added automated test suite `tests/lifecycle_immutability.test.ts` (7/7 tests passing).
  - [x] **Defect 8**: `bd-smkc-approx-2025` strictly kept as `DRAFT_POSITION_UNVERIFIED` display-only layer.
  - [x] 58 automated unit and integration tests passing (100% pass rate).

---

### Automated Test Suite Execution Summary (51/51 Passing)
- `tests/real_wards_geojson.test.ts`: 8/8 tests passed (Real GeoJSON, 20 wards, demographics, ring closure, DRAFT gating, reversal rejection)
- `tests/geo.test.ts`: 8/8 tests passed (Ray-casting, Haversine, segment distance, accuracy jitter)
- `tests/db.test.ts`: 4/4 tests passed (20 wards, roles, departments, employee assignments)
- `tests/auth_admin.test.ts`: 13/13 tests passed (Auth, RBAC, refresh token rotation, employee transfer)
- `tests/attendance_tracking.test.ts`: 13/13 tests passed (Selfie check-in, 5-min batch, geofencing, checkout)
- `tests/reports.test.ts`: 5/5 tests passed (Streaming PDF and Excel workbooks)
- **Total Passing Tests**: 51/51 (100% pass rate).

---

### Phase 11 Updates (React Native `mobile-rn`, Web & Backend)
- [x] **Expo React Native Rebuild (`mobile-rn/`)**:
  - [x] Kept legacy Flutter `mobile/` intact as fallback; active mobile app is `mobile-rn/` (React Native `0.88.2`, Expo `~58.1.4`, TypeScript).
  - [x] Secure JWT token storage in `expo-secure-store` (no password persistence), configurable server URL, English / Marathi / Kannada localization + voice guidance (for field employees only).
  - [x] **30-second GPS tracking** (`backgroundTracking.ts`, `useForegroundTracking.ts`) with SQLite offline queue (`offlineQueue.ts`), offline photo queue, and image compression.
  - [x] **Startup & Resume Permission Audit** (`androidPermissions.ts`): checks Android device GPS toggle (`hasServicesEnabledAsync`), Foreground/Camera permissions, **"Allow all the time"** background location, and **"Manage app if unused"** / Battery Optimization settings.
  - [x] **Supervisor Mobile Console**: Ward-scoped Live GIS map, Before/After Work Photos verification, and Ward-scoped **Citizen Complaints & Reviews** (`OPEN` / `IN_PROGRESS` / `RESOLVED` + photo preview).
- [x] **Web Dashboard & Public Portal (`web/`)**:
  - [x] Live GIS Map auto-refreshes all active `S`/`E` markers and the selected worker's trail without resetting zoom.
  - [x] Solid blue route trails with **Green** Check-In dot, **Amber** stop markers (>5 min within 35m), and **Red** Check-Out dot.
  - [x] Public `/availability` (ward-level service status, privacy-safe) and `/feedback` (citizen complaint submission & ticket tracking).
- [x] **Backend & Official 20-Ward Data (`backend/`)**:
  - [x] Official SMKC Annexure-9 (03/09/2025) ward names, populations, SC/ST demographics, and landmarks applied via `008_official_ward_details.sql` while keeping `bd-smkc-approx-2025` as `DRAFT_POSITION_UNVERIFIED`.
  - [x] Single-device active session enforcement, 12-hour time formatting, and Railway + GitHub Actions EAS Update CI/CD.
