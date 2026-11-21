# GeoPresence: REST API Documentation
Base URL: `http://<SERVER_IP>:5000/api/v1`

All responses follow the unified standard response envelope:
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation description",
  "meta": { "timestamp": "2026-11-21T10:00:00.000Z" }
}
```

---

### 1. Authentication Endpoints

#### POST `/auth/login`
- **Description**: Authenticate municipal staff using username and password.
- **Request Body**:
  ```json
  {
    "username": "admin",
    "password": "Admin@123"
  }
  ```
- **Response**: Returns `accessToken` (15m expiration), `refreshToken`, and user profile with role permissions and linked permanent ward assignment.

#### POST `/auth/refresh`
- **Description**: Rotates refresh tokens and issues fresh short-lived access token.
- **Request Body**:
  ```json
  {
    "refreshToken": "e4f8..."
  }
  ```

#### POST `/auth/logout`
- **Description**: Revokes active refresh token session immediately.

#### GET `/auth/me`
- **Header**: `Authorization: Bearer <JWT_ACCESS_TOKEN>`
- **Response**: Current authenticated official profile.

---

### 2. Employee Directory & Ward Assignment Endpoints

#### GET `/employees`
- **Roles**: `SUPER_ADMIN`, `ADMIN`, `DEPARTMENT_OFFICER`, `SUPERVISOR`
- **Query Parameters**: `departmentId`, `wardId`, `status`
- **Response**: Array of employees joined with department and active permanent ward assignment.

#### POST `/employees`
- **Roles**: `SUPER_ADMIN`, `ADMIN`
- **Request Body**:
  ```json
  {
    "username": "worker_vijay",
    "email": "vijay@smkc.gov.in",
    "password": "Password@123",
    "employeeCode": "SMKC-SWM-0505",
    "firstName": "Vijay",
    "lastName": "Shinde",
    "designation": "Field Drainage Technician",
    "departmentId": "dept-swm",
    "wardId": "ward-01",
    "phone": "9822998877"
  }
  ```

#### POST `/employees/:id/assignment`
- **Description**: Atomically transfers an employee permanently to another municipal ward, closing the previous assignment and preserving historical records.
- **Roles**: `SUPER_ADMIN`, `ADMIN`
- **Request Body**:
  ```json
  {
    "wardId": "ward-02",
    "notes": "Official transfer order #SMKC/SWM/71"
  }
  ```

#### GET `/employees/:id/assignments`
- **Description**: Retrieves full chronological assignment history for an employee.

---

### 3. Municipal Wards & Geofencing Endpoints

#### GET `/wards`
- **Response**: List of all municipal wards with employee count and area in sq. km.

#### GET `/wards/:id`
- **Response**: Specific ward details including ordered polygon boundary vertices.

#### POST `/wards`
- **Roles**: `SUPER_ADMIN`, `ADMIN`
- **Request Body**:
  ```json
  {
    "wardNumber": 5,
    "name": "Kupwad Outer Extension",
    "description": "Outer municipal boundary",
    "areaSqKm": 8.5,
    "boundaryPoints": [
      {"lat": 16.852, "lng": 74.568},
      {"lat": 16.856, "lng": 74.575},
      {"lat": 16.848, "lng": 74.579},
      {"lat": 16.845, "lng": 74.569}
    ]
  }
  ```

#### PUT `/wards/:id/boundary`
- **Description**: Updates the ordered vertices of a ward polygon.

---

### 4. Attendance & Field Check-In Endpoints

#### POST `/attendance/check-in`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `photo`: File (live camera capture, JPEG/PNG/WebP)
  - `latitude`: Number (e.g. 16.8540000)
  - `longitude`: Number (e.g. 74.5680000)
  - `accuracy`: Number (in meters)
  - `deviceTimestamp`: ISO-8601 string (optional)
  - `idempotencyKey`: UUID string (prevents duplicate submissions)
- **Response**: Initiates active tracking session and records check-in status (`INSIDE_WARD`, `OUTSIDE_WARD`, or `UNCERTAIN`).

#### POST `/attendance/check-out`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `photo`: File (live checkout selfie)
  - `latitude`: Number
  - `longitude`: Number
  - `accuracy`: Number
- **Response**: Concludes shift, computes total duty minutes, terminates continuous tracking session.

#### GET `/attendance/today`
- **Response**: Today's active attendance record and tracking session status.

---

### 5. Continuous GPS Tracking & GIS Endpoints

#### POST `/tracking/locations/batch`
- **Description**: Ingestion endpoint for continuous 5-minute background location updates or offline-queued points.
- **Request Body**:
  ```json
  {
    "locations": [
      {
        "latitude": 16.8550000,
        "longitude": 74.5690000,
        "accuracy": 12.0,
        "timestamp": "2026-11-21T09:05:00.000Z",
        "isMock": false
      }
    ]
  }
  ```

#### GET `/tracking/live`
- **Roles**: `SUPER_ADMIN`, `ADMIN`, `DEPARTMENT_OFFICER`, `SUPERVISOR`
- **Response**: Real-time positions of all active field staff with current inside/outside ward statuses.

#### GET `/tracking/:employeeId/trail?date=YYYY-MM-DD`
- **Response**: Ordered chronological GPS breadcrumbs for route replay.

---

### 6. Geofence Breaches & Exceptions Endpoints

#### GET `/geofence/events`
- **Roles**: `SUPER_ADMIN`, `ADMIN`, `DEPARTMENT_OFFICER`, `SUPERVISOR`
- **Query Parameters**: `wardId`, `employeeId`, `resolved` (0 or 1)
- **Response**: List of `EXITED_WARD` and `RE_ENTERED_WARD` transition events.

#### PUT `/geofence/events/:id/review`
- **Roles**: `SUPER_ADMIN`, `ADMIN`, `SUPERVISOR`
- **Request Body**:
  ```json
  {
    "notes": "Authorized emergency equipment pickup from Miraj workshop."
  }
  ```

---

### 7. Audited Reports Endpoints

#### GET `/reports/attendance/pdf`
- **Roles**: `SUPER_ADMIN`, `ADMIN`, `DEPARTMENT_OFFICER`, `SUPERVISOR`
- **Response**: Streamed PDF binary (`application/pdf`) with municipal banner, summary stats, and formatted records.

#### GET `/reports/attendance/excel`
- **Response**: Streamed Excel workbook (`.xlsx`) with multiple styled sheets (`Daily Attendance` and `Geofence Violations`).

#### GET `/reports/violations/pdf`
- **Response**: Streamed PDF report of geofence breach events.
