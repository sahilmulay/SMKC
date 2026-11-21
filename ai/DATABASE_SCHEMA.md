# GeoPresence: Database Schema Specification
Designed for PostgreSQL (Development) with strict Oracle Database 12c Migration Compatibility.

---

### Portability Guidelines
1. **Identifiers**: Maximum 30 characters, snake_case, no reserved keywords.
2. **Primary Keys**: `VARCHAR(36)` containing UUID v4 strings (maps to `VARCHAR2(36)` in Oracle).
3. **Boolean Handling**: `BOOLEAN` in PostgreSQL; mapped to `SMALLINT` or `NUMBER(1)` with `CHECK (col IN (0, 1))` in Oracle.
4. **Timestamps**: ANSI `TIMESTAMP` without timezone (stored in UTC).
5. **No Database Logic**: Zero triggers, zero stored procedures, zero custom ENUM types.
6. **No PostGIS**: Spatial coordinates are stored as `NUMERIC(10, 7)` for latitude/longitude and `NUMERIC(6, 2)` for accuracy in meters.

---

### Entity Relationship & Tables (17 Tables)

#### 1. `departments`
- `id`: VARCHAR(36) PRIMARY KEY
- `code`: VARCHAR(20) NOT NULL UNIQUE (e.g. 'SWM', 'WATER', 'HEALTH')
- `name`: VARCHAR(100) NOT NULL
- `description`: VARCHAR(255)
- `is_active`: SMALLINT NOT NULL DEFAULT 1
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 2. `wards`
- `id`: VARCHAR(36) PRIMARY KEY
- `ward_number`: INTEGER NOT NULL UNIQUE (e.g. 1, 2, 3... 20)
- `name`: VARCHAR(100) NOT NULL (e.g. 'Sangli Gaonthan', 'Kupwad MIDC')
- `description`: VARCHAR(255)
- `area_sq_km`: NUMERIC(8, 3)
- `is_active`: SMALLINT NOT NULL DEFAULT 1
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 3. `ward_boundary_points`
- `id`: VARCHAR(36) PRIMARY KEY
- `ward_id`: VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE CASCADE
- `sequence_order`: INTEGER NOT NULL
- `latitude`: NUMERIC(10, 7) NOT NULL
- `longitude`: NUMERIC(10, 7) NOT NULL
- `created_at`: TIMESTAMP NOT NULL
- CONSTRAINT `uq_ward_seq`: UNIQUE (ward_id, sequence_order)

#### 4. `users`
- `id`: VARCHAR(36) PRIMARY KEY
- `username`: VARCHAR(50) NOT NULL UNIQUE
- `email`: VARCHAR(100) NOT NULL UNIQUE
- `password_hash`: VARCHAR(255) NOT NULL
- `full_name`: VARCHAR(100) NOT NULL
- `phone`: VARCHAR(20)
- `is_active`: SMALLINT NOT NULL DEFAULT 1
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 5. `roles`
- `id`: VARCHAR(36) PRIMARY KEY
- `name`: VARCHAR(50) NOT NULL UNIQUE (SUPER_ADMIN, ADMIN, DEPARTMENT_OFFICER, SUPERVISOR, FIELD_EMPLOYEE)
- `description`: VARCHAR(255)
- `created_at`: TIMESTAMP NOT NULL

#### 6. `user_roles`
- `id`: VARCHAR(36) PRIMARY KEY
- `user_id`: VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE
- `role_id`: VARCHAR(36) NOT NULL REFERENCES roles(id) ON DELETE CASCADE
- `created_at`: TIMESTAMP NOT NULL
- CONSTRAINT `uq_user_role`: UNIQUE (user_id, role_id)

#### 7. `employees`
- `id`: VARCHAR(36) PRIMARY KEY
- `user_id`: VARCHAR(36) NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT
- `employee_code`: VARCHAR(30) NOT NULL UNIQUE
- `first_name`: VARCHAR(50) NOT NULL
- `last_name`: VARCHAR(50) NOT NULL
- `designation`: VARCHAR(100) NOT NULL
- `department_id`: VARCHAR(36) NOT NULL REFERENCES departments(id) ON DELETE RESTRICT
- `phone`: VARCHAR(20) NOT NULL
- `status`: VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' -- 'ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TRANSFERRED'
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 8. `employee_ward_assignments`
*Permanent ward assignments (one active assignment per employee at any given time).*
- `id`: VARCHAR(36) PRIMARY KEY
- `employee_id`: VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT
- `ward_id`: VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT
- `assigned_by`: VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT
- `effective_from`: TIMESTAMP NOT NULL
- `effective_to`: TIMESTAMP
- `is_active`: SMALLINT NOT NULL DEFAULT 1
- `notes`: VARCHAR(255)
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 9. `ward_supervisor_assignments`
- `id`: VARCHAR(36) PRIMARY KEY
- `supervisor_user_id`: VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT
- `ward_id`: VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT
- `assigned_by`: VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT
- `effective_from`: TIMESTAMP NOT NULL
- `effective_to`: TIMESTAMP
- `is_active`: SMALLINT NOT NULL DEFAULT 1
- `created_at`: TIMESTAMP NOT NULL

#### 10. `attendance`
*Single working shift per employee per date.*
- `id`: VARCHAR(36) PRIMARY KEY
- `employee_id`: VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT
- `ward_id`: VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT
- `attendance_date`: VARCHAR(10) NOT NULL -- 'YYYY-MM-DD'
- `check_in_time`: TIMESTAMP NOT NULL
- `check_in_lat`: NUMERIC(10, 7) NOT NULL
- `check_in_lng`: NUMERIC(10, 7) NOT NULL
- `check_in_accuracy`: NUMERIC(6, 2) NOT NULL
- `check_in_status`: VARCHAR(30) NOT NULL -- 'INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN'
- `check_out_time`: TIMESTAMP
- `check_out_lat`: NUMERIC(10, 7)
- `check_out_lng`: NUMERIC(10, 7)
- `check_out_accuracy`: NUMERIC(6, 2)
- `check_out_status`: VARCHAR(30)
- `total_duty_minutes`: INTEGER DEFAULT 0
- `final_status`: VARCHAR(30) NOT NULL DEFAULT 'PRESENT' -- 'PRESENT', 'ABSENT', 'HALF_DAY', 'IRREGULAR'
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL
- CONSTRAINT `uq_employee_date`: UNIQUE (employee_id, attendance_date)

#### 11. `attendance_photos`
- `id`: VARCHAR(36) PRIMARY KEY
- `attendance_id`: VARCHAR(36) NOT NULL REFERENCES attendance(id) ON DELETE CASCADE
- `photo_type`: VARCHAR(20) NOT NULL -- 'CHECK_IN', 'CHECK_OUT'
- `file_path`: VARCHAR(255) NOT NULL
- `file_size_bytes`: INTEGER NOT NULL
- `mime_type`: VARCHAR(50) NOT NULL
- `photo_hash`: VARCHAR(64) NOT NULL -- SHA-256 integrity hash
- `capture_timestamp`: TIMESTAMP NOT NULL
- `capture_lat`: NUMERIC(10, 7) NOT NULL
- `capture_lng`: NUMERIC(10, 7) NOT NULL
- `created_at`: TIMESTAMP NOT NULL

#### 12. `tracking_sessions`
- `id`: VARCHAR(36) PRIMARY KEY
- `attendance_id`: VARCHAR(36) NOT NULL UNIQUE REFERENCES attendance(id) ON DELETE CASCADE
- `employee_id`: VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT
- `session_start`: TIMESTAMP NOT NULL
- `session_end`: TIMESTAMP
- `status`: VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' -- 'ACTIVE', 'STOPPED', 'EXPIRED'
- `total_points`: INTEGER NOT NULL DEFAULT 0
- `violation_count`: INTEGER NOT NULL DEFAULT 0
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 13. `location_history`
*Immutable GPS trail.*
- `id`: VARCHAR(36) PRIMARY KEY
- `tracking_session_id`: VARCHAR(36) NOT NULL REFERENCES tracking_sessions(id) ON DELETE CASCADE
- `employee_id`: VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT
- `attendance_id`: VARCHAR(36) NOT NULL REFERENCES attendance(id) ON DELETE CASCADE
- `latitude`: NUMERIC(10, 7) NOT NULL
- `longitude`: NUMERIC(10, 7) NOT NULL
- `accuracy`: NUMERIC(6, 2) NOT NULL
- `device_timestamp`: TIMESTAMP NOT NULL
- `server_receipt_timestamp`: TIMESTAMP NOT NULL
- `geofence_status`: VARCHAR(30) NOT NULL -- 'INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN'
- `is_mock`: SMALLINT NOT NULL DEFAULT 0
- `sync_status`: VARCHAR(20) NOT NULL DEFAULT 'SYNCED' -- 'SYNCED', 'OFFLINE_RECOVERED'
- `created_at`: TIMESTAMP NOT NULL

#### 14. `geofence_events`
- `id`: VARCHAR(36) PRIMARY KEY
- `tracking_session_id`: VARCHAR(36) NOT NULL REFERENCES tracking_sessions(id) ON DELETE CASCADE
- `employee_id`: VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT
- `ward_id`: VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT
- `event_type`: VARCHAR(30) NOT NULL -- 'EXITED_WARD', 'RE_ENTERED_WARD', 'ACCURACY_DEGRADED'
- `event_timestamp`: TIMESTAMP NOT NULL
- `latitude`: NUMERIC(10, 7) NOT NULL
- `longitude`: NUMERIC(10, 7) NOT NULL
- `accuracy`: NUMERIC(6, 2) NOT NULL
- `resolved`: SMALLINT NOT NULL DEFAULT 0
- `reviewed_by`: VARCHAR(36) REFERENCES users(id) ON DELETE RESTRICT
- `review_notes`: VARCHAR(255)
- `reviewed_at`: TIMESTAMP
- `created_at`: TIMESTAMP NOT NULL

#### 15. `user_sessions`
- `id`: VARCHAR(36) PRIMARY KEY
- `user_id`: VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE
- `refresh_token_hash`: VARCHAR(64) NOT NULL
- `user_agent`: VARCHAR(255)
- `ip_address`: VARCHAR(45)
- `expires_at`: TIMESTAMP NOT NULL
- `revoked_at`: TIMESTAMP
- `created_at`: TIMESTAMP NOT NULL

#### 16. `audit_logs`
- `id`: VARCHAR(36) PRIMARY KEY
- `user_id`: VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL
- `action`: VARCHAR(50) NOT NULL -- e.g. 'EMPLOYEE_ASSIGNMENT_CHANGED', 'GEOFENCE_EVENT_RESOLVED'
- `entity_type`: VARCHAR(50) NOT NULL
- `entity_id`: VARCHAR(36) NOT NULL
- `old_values`: TEXT
- `new_values`: TEXT
- `ip_address`: VARCHAR(45)
- `user_agent`: VARCHAR(255)
- `created_at`: TIMESTAMP NOT NULL

#### 17. `report_jobs`
- `id`: VARCHAR(36) PRIMARY KEY
- `requested_by`: VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT
- `report_type`: VARCHAR(50) NOT NULL -- 'DAILY_ATTENDANCE', 'MONTHLY_ATTENDANCE', 'VIOLATIONS', 'TRACKING_TRAIL'
- `format`: VARCHAR(10) NOT NULL -- 'PDF', 'EXCEL'
- `parameters`: TEXT NOT NULL -- JSON encoded filter parameters
- `status`: VARCHAR(20) NOT NULL DEFAULT 'PENDING' -- 'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'
- `file_path`: VARCHAR(255)
- `error_message`: VARCHAR(255)
- `created_at`: TIMESTAMP NOT NULL
- `completed_at`: TIMESTAMP
