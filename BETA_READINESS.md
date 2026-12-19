# GeoPresence – Beta Readiness Report
**Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026**  
**Release Status**: **Controlled Beta Candidate** (UAT Defects A–D Resolved & Full EN/MR/KN Voice Guidance Bundled; Physical Android Device Trial & Ward Georeferencing Pending)

---

> [!CAUTION]
> ### EXPLICIT GEOFENCE & BOUNDARY ENFORCEMENT STATEMENT
> **Ward geofence enforcement is DISABLED pending official SMKC georeferencing.**
> - Boundary dataset `bd-smkc-approx-2025` remains strictly in `DRAFT_POSITION_UNVERIFIED` status (CRS: `EPSG:4326`, declared positional offset buffer: `1000.00` meters, source GeoJSON SHA-256: `18cf0360bc3aafa040a5202c50bb1b068d31cd3e0738dae356a873637e3a4637`).
> - Zero boundary datasets are `ACTIVE`.
> - All check-in, check-out, and continuous location tracking evaluations under the draft layer yield `BOUNDARY_PENDING_VERIFICATION` with zero automated compliance breaches or salary/attendance penalties.
> - Direct mutation of imported boundary datasets and vertices is blocked in both the API (`WardService.updateBoundary`) and web dashboard (`wards/page.tsx`).

---

## 1. UAT Defects Resolved

| Defect | Observed Failure | Root Cause | Implemented Fix |
| :--- | :--- | :--- | :--- |
| **A. Blank Web Dashboard (`superadmin` at `/dashboard`)** | Sidebar/header rendered, but main content area appeared completely white (`flex-col` push below fold). | `web/app/globals.css` imported `leaflet/dist/leaflet.css` after `@tailwind utilities`, and stale `.next` assets omitted responsive utility classes (`.hidden`, `.lg:flex-row`). Consequently `<aside>` stacked vertically (`738px` tall) above `<main>` instead of beside it. | Moved `import 'leaflet/dist/leaflet.css'` into `web/components/MapComponent.tsx`, updated `web/package.json` `"build"` to `rm -rf .next && next build`, added global `ErrorBoundary` + `app/error.tsx` with friendly retry states across all routes. |
| **B. Mobile Role Isolation Leak** | Logging in as `superadmin` showed the field attendance dashboard and stale attendance data. | Mobile login allowed non-field roles into `DashboardScreen`, shared attendance state across users, and employee endpoints did not block management roles. | Enforced `FIELD_EMPLOYEE` checks on backend routes (`/attendance/check-in`, `/check-out`, `/today`, `/tracking/locations/batch`, `/employees/me` -> `403 FIELD_EMPLOYEE_REQUIRED`), added `NonFieldRoleScreen` on mobile for `SUPER_ADMIN`/`ADMIN`/`SUPERVISOR` showing account role + Sign Out only, gated `attendanceProvider` on `authState.isFieldEmployee`, and purged attendance/offline/tracking caches in `AuthNotifier` on logout and pre-login. |
| **C. Persistent Notification `#888` Persisted After Checkout** | Foreground notification `#888` remained active after check-out until Force Stop. | `flutter_background_service_android` runs `WatchdogReceiver` (5-second `AlarmManager` respawn). Calling OS `stopService()` before `service.stopSelf()` finished triggered `BackgroundService.onDestroy()` while `isManuallyStopped` was still `false`, causing `WatchdogReceiver` to restart the service with ID `888`. Also `SharedPreferences` per-isolate caching left stale `smkc_tracking_active` values. | Added `prefs.reload()` + timer cancellation + `setAsBackgroundService()` + `stopSelf()` with longer IPC grace window (`650ms`), AND upgraded `MainActivity.kt` (`stopTrackingServiceNow` -> `forceStopBackgroundTrackingService`) to synchronously commit `is_manually_stopped = true`, invoke `WatchdogReceiver.remove(applicationContext)`, stop `BackgroundService`, cancel notification `#888`, and re-sweep at `+350ms` & `+1200ms`. |
| **D. Offline Queue & 5-Min Sync Clarity** | Offline state and local queueing feedback were unclear across isolates. | UI and background worker needed lock-safe SQLite concurrency (`WAL`) and explicit offline/queued/syncing/synced banners with manual retry. | Enabled SQLite `PRAGMA journal_mode=WAL` + `busy_timeout=3000`, persisted location points locally before upload attempts, broadcast `queueUpdated` IPC events, and surfaced offline/queued/synced states + manual Sync action on the field dashboard. |

---

## 2. UI Simplification, Localization (EN / MR / KN) & Voice Guidance

### Interface Design
- Redesigned both Web Dashboard (`web/`) and Android Flutter app (`mobile/`) onto a **plain white municipal UI** (`#FFFFFF` background, `#0F172A` high-contrast slate text, `#1D4ED8` primary municipal blue actions, green only for success/active duty, amber for warnings/draft notice, red only for destructive checkout/errors).

### Language Defaults & Persistence
- **English (`en`)**, **Marathi (`mr`, मराठी)**, and **Kannada (`kn`, ಕನ್ನಡ)** selectors on all screens (`mobile/lib/core/i18n/`, `web/lib/i18n.tsx`).
- **Role Defaults**: Mobile field employees default to **Marathi (`mr`)**; non-field accounts and Web Dashboard accounts default to **English (`en`)**. Saved preferences persist per user (`smkc_lang_<userId>`) and offline.

### Context-Specific Voice Guidance Manifest
All English (`en`), Marathi (`mr`), and Kannada (`kn`) voice recordings are stored as `.mp3` files under [mobile/assets/audio/](file:///Users/sahilashokmulay/Desktop/SMKC/mobile/assets/audio) (`24` files) and [web/public/audio/](file:///Users/sahilashokmulay/Desktop/SMKC/web/public/audio) (`21` wired web/shared MP3s + `3` original field MP3s retained) and mapped strictly per language and screen context in [voice_guidance.dart](file:///Users/sahilashokmulay/Desktop/SMKC/mobile/lib/core/voice/voice_guidance.dart) and [voiceManifest.ts](file:///Users/sahilashokmulay/Desktop/SMKC/web/lib/voiceManifest.ts):
- **Marathi (`mr`)**:
  - Bundled originals preserved unchanged: `checkin_mr.mp3` (`56 KB`), `startwork_mr.mp3` (`78 KB`), `done_mr.mp3` (`36 KB`)
  - Added from `marathi_audio_aoede.zip` (10 files): `login_mr.mp3`, `permissions_mr.mp3`, `offline_mr.mp3`, `checkout_mr.mp3`, `non_field_mr.mp3`, `web_dashboard_mr.mp3`, `live_tracking_mr.mp3`, `wards_mr.mp3`, `geofence_events_mr.mp3`, `reports_mr.mp3`
- **English (`en`)**: All 13 MP3s added from `english_audio_sulafat.zip` (`login_en.mp3`, `permissions_en.mp3`, `checkin_en.mp3`, `active_duty_en.mp3`, `offline_en.mp3`, `checkout_en.mp3`, `done_en.mp3`, `non_field_en.mp3`, `web_dashboard_en.mp3`, `live_tracking_en.mp3`, `wards_en.mp3`, `geofence_events_en.mp3`, `reports_en.mp3`)
- **Kannada (`kn`)**: All 13 MP3s added from `kannada_audio_sulafat.zip` (`login_kn.mp3`, `permissions_kn.mp3`, `checkin_kn.mp3`, `active_duty_kn.mp3`, `offline_kn.mp3`, `checkout_kn.mp3`, `done_kn.mp3`, `non_field_kn.mp3`, `web_dashboard_kn.mp3`, `live_tracking_kn.mp3`, `wards_kn.mp3`, `geofence_events_kn.mp3`, `reports_kn.mp3`)

---

## 3. Verification & UAT Evidence

1. **Backend Automated Test Suite & Build** (`cd backend && npm test && npm run build`):
   - **8/8 suites, 64/64 tests passed** (`3.672 s`), including test #6 in `security_hardening.test.ts` confirming `403 FIELD_EMPLOYEE_REQUIRED` for non-field accounts on employee-only mobile endpoints.
   - `tsc` exited with code **0**.
2. **Clean PostgreSQL Verification (`geopresence_pg_verify` temporary DB) & UAT DB (`geopresence_uat`)**:
   - Clean migrate (`001_initial_schema.sql`, `003_versioned_boundaries.sql`), seed, and idempotent `import_wards_geojson.ts` executed cleanly (`20` wards, `7,694` vertices, `active_datasets = 0`, `DRAFT_POSITION_UNVERIFIED`) and temp DB dropped.
   - `geopresence_uat` confirmed: `uat_wards = 20`, `uat_points = 7694`, `uat_active_datasets = 0`, `uat_draft_status = DRAFT_POSITION_UNVERIFIED`.
3. **Web Production Build & Live Browser UAT (`http://localhost:3000`)**:
   - `cd web && npm run build`: Next.js `14.2.35` compiled `13/13` routes (`0` errors); CSS bundle contains responsive Tailwind classes.
   - **Live Browser Walkthrough (All 4 Roles, `0` console errors, `0` failed backend API requests)**:
     - `superadmin` (`Admin@123`): Desktop (`1280x800`) `<aside>` `{x:0, y:0, w:256, h:800}` beside `<main>` `{x:256, y:0, w:1024, h:800}` with all 6 KPI cards & side-by-side panels (Defect A verified fixed); Tablet (`768x1024`) collapsed drawer + 3x2 KPI grid without overlap; EN / MR / KN switching and live audio playback verified (`login_en.mp3`, `login_kn.mp3`, `web_dashboard_en.mp3`, `web_dashboard_mr.mp3`, `web_dashboard_kn.mp3`, `reports_en.mp3`, `reports_kn.mp3` all `HTTP 206`, `0` 404s); all 7 authenticated sub-routes (`/tracking`, `/wards`, `/employees`, `/geofence-events`, `/reports`, `/departments`, `/settings`) & Sign Out verified.
     - `admin` (`Admin@123`): `/dashboard`, `/wards`, `/reports`, Sign Out verified (`HTTP 200`).
     - `sup_sangli` (`Supervisor@123`): Ward-scoped dashboard (`Total Field Staff: 2`, `Present Today: 1` live from emulator check-in), `/employees` scoped strictly to Ward 14 & Ward 19, `/tracking` 20-ward map, Sign Out verified.
     - `emp_rahul` (`Field@123`): Administrative dashboard blocked; renders `Use the Mobile App for Field Attendance` + `Sign Out` -> redirects cleanly to `/login`.
4. **Flutter Static Analysis, Unit/Widget Tests & Android Debug APK** (`cd mobile`):
   - `flutter analyze`: **No issues found!**
   - `flutter test`: **5/5 tests passed!** (including exhaustive validation that all `AppLang` × `VoiceContext` pairs resolve to existing language-matched MP3 assets).
   - `flutter build apk --debug`: `179M`, SHA-256 `c63e1c9b51298b961287e3734f37d384d28f891b60d7c97edb5c5369fac7a6f2`.
5. **Android Emulator UAT (`emulator-5554`, `Medium_Phone_API_36.1`, Android SDK 36)**:
   - **Defect B (`superadmin`)**: Rendered English `Web Management Account` screen with role (`SUPER_ADMIN`), Sign Out, and **zero** employee data or check-in controls (`docs/screenshots/mobile_non_field_superadmin.png`).
   - **EN / MR / KN Audio Playback**: Verified live native Kotlin `MediaPlayer` + `AudioTrack` playback in `logcat` across **Marathi** (`login_mr.mp3`, `checkin_mr.mp3`, `done_mr.mp3`), **English** (`login_en.mp3`), and **Kannada** (`login_kn.mp3`).
   - **Check-In, Offline Notice, Check-Out & Defect C Teardown**: Hardware camera photo + GPS stamp (`16.85400, 74.57200`) check-in activated foreground service notification `#888`; disabling emulator Wi-Fi/data immediately surfaced the Marathi offline banner; check-out completed cleanly and `dumpsys notification --noredact` + `dumpsys activity services` confirmed **no active notification `#888` and no running `BackgroundService`** at both **`T+4s` and `T+14s`** (past the 5-second `WatchdogReceiver` window).
   - **Kannada Switching**: Switched dashboard UI to Kannada (`ಕನ್ನಡ`) and verified Kannada text/audio playback (`docs/screenshots/mobile_dashboard_kn.png`, `docs/screenshots/mobile_login_audio_kn.png`).

---

## 4. Remaining Blockers & Scope Notes

1. **Physical Android Device UAT Pending**: Only Android emulator (`emulator-5554`) was connected via ADB; multi-vendor physical phone verification (OEM battery optimization/Doze, outdoor cellular dead-zone recovery, and hardware GPS jitter) remains unverified until tested on an attached physical handset.
2. **Unverified Ward Georeferencing (Primary Geo Blocker)**: `bd-smkc-approx-2025` (~1 km offset) stays `DRAFT_POSITION_UNVERIFIED` pending official SMKC GIS data or signed-off landmark georeferencing.
3. **Partial Dynamic/Header Labels & Emulator 5-Min Timer Note**: Dynamic database strings (employee names, ward names, job titles) and Web sidebar role/department labels (`SUPER_ADMIN`, `Municipal Commissioner Office`) remain in English/source casing when viewing MR/KN. On `emulator-5554`, disabling Wi-Fi/data verified the offline warning banner and offline guidance; the 5-minute periodic timer was not waited a full 300s during interactive checkout testing to generate a queued breadcrumb on screen (idempotent SQLite queue storage & replay deduplication are covered by backend test #4 in `security_hardening.test.ts` and `offline_queue_db.dart`).
4. **Exact Startup Reference**: Backend `node dist/server.js` (port `5000`, `geopresence_uat`), Web `npx next start -p 3000` (port `3000`).
