# GeoPresence: REST API Reference
Base URL: `/api/v1`

All responses follow the unified standard response envelope:
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation successful",
  "meta": { "timestamp": "2026-11-20T10:00:00Z" }
}
```
Error envelope:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid coordinates supplied",
    "details": [ ... ]
  },
  "meta": { "timestamp": "2026-11-20T10:00:00Z" }
}
```

---

### Endpoints Overview

#### 1. Authentication (`/api/v1/auth`)
- `POST /login`: Username/password login. Returns access token (JWT), sets HTTP-only refresh token.
- `POST /refresh`: Rotates refresh token, yields fresh short-lived access token.
- `POST /logout`: Revokes active refresh token session.
- `GET /me`: Returns current user info, role permissions, and linked employee/supervisor profile.

#### 2. Employees & Assignments (`/api/v1/employees`)
- `GET /`: List employees with pagination and filters (role: ADMIN, SUPERVISOR, DEPT_OFFICER).
- `POST /`: Create employee profile & credentials (role: ADMIN, SUPER_ADMIN).
- `GET /:id`: Retrieve specific employee profile with active ward assignment.
- `PUT /:id`: Update employee details.
- `POST /:id/assignment`: Create/transfer permanent ward assignment (closes previous active assignment atomically).
- `GET /:id/assignments`: View assignment history.

#### 3. Wards & Boundaries (`/api/v1/wards`)
- `GET /`: Retrieve all active wards and their summary stats.
- `POST /`: Create new ward (role: ADMIN).
- `GET /:id`: Retrieve specific ward including ordered polygon points.
- `PUT /:id/boundary`: Update ward polygon boundary points.

#### 4. Attendance Workflow (`/api/v1/attendance`)
- `POST /check-in`: Multipart form with selfie photo, latitude, longitude, accuracy, idempotency_key. Validates assignment & geofence boundary, records photo, initiates tracking session.
- `POST /check-out`: Multipart form with checkout selfie photo, coordinates, accuracy. Terminates tracking session, calculates total duty minutes.
- `GET /today`: Returns today's active attendance & tracking session for calling employee.
- `GET /history`: Returns attendance history with date filters.

#### 5. Continuous GPS Tracking (`/api/v1/tracking`)
- `POST /locations/batch`: Ingestion endpoint for 5-minute location updates (accepts single or batch array of offline-queued points).
- `GET /live`: Live positions of all active field staff with current inside/outside ward status (for supervisor/admin dashboard).
- `GET /:employeeId/trail`: Complete GPS breadcrumb history for an employee on a given date.

#### 6. Geofence Events (`/api/v1/geofence`)
- `GET /events`: Filterable list of violation and transition events (role: SUPERVISOR, ADMIN).
- `PUT /events/:id/review`: Supervisor review and justification authorization.

#### 7. Audited Reports (`/api/v1/reports`)
- `GET /attendance`: Filterable attendance aggregate data.
- `GET /attendance/pdf`: Stream municipal-standard attendance PDF.
- `GET /attendance/excel`: Stream multi-column styled Excel workbook.
- `GET /violations/pdf`: Stream geofence breach report.
- `GET /violations/excel`: Stream violation spreadsheet.

#### 8. Remote Config & App Updates (`/api/v1/config`)
- `GET /mobile`: Dynamic runtime parameters (tracking interval, accuracy threshold, jitter tolerance, maintenance mode).
- `GET /version-check`: App update metadata, minimum required version, OTA patch status, and download links.
