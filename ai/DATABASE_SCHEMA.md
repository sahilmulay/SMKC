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

### Entity Relationship & Tables (Versioned Boundary Architecture)

#### 1. `boundary_datasets` (Boundary Dataset Versioning & Accuracy Tracking)
- `id`: VARCHAR(36) PRIMARY KEY
- `name`: VARCHAR(100) NOT NULL (e.g. 'SMKC 20 Wards Approximate Layer')
- `source_filename`: VARCHAR(255) NOT NULL (e.g. 'smkc_wards_approx.geojson')
- `source_checksum`: VARCHAR(64) NOT NULL (SHA-256)
- `crs`: VARCHAR(50) NOT NULL (e.g. 'EPSG:4326')
- `status`: VARCHAR(40) NOT NULL CHECK (status IN ('DRAFT_POSITION_UNVERIFIED', 'VERIFIED', 'ACTIVE', 'RETIRED'))
- `positional_accuracy_meters`: NUMERIC(10, 2) (e.g. 1000.0)
- `approved_by`: VARCHAR(36) REFERENCES users(id)
- `approved_at`: TIMESTAMP
- `metadata_json`: TEXT (Topology QA report, bounds, demographic totals)
- `created_at`: TIMESTAMP NOT NULL

#### 2. `departments`
- `id`: VARCHAR(36) PRIMARY KEY
- `code`: VARCHAR(20) NOT NULL UNIQUE (e.g. 'SWM', 'WSS', 'HEALTH', 'PWD', 'TOWN_PLANNING')
- `name`: VARCHAR(100) NOT NULL
- `description`: VARCHAR(255)
- `is_active`: SMALLINT NOT NULL DEFAULT 1
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 3. `wards` (Stable Municipal Ward Registry)
- `id`: VARCHAR(36) PRIMARY KEY
- `ward_number`: INTEGER NOT NULL UNIQUE (1 to 20)
- `name`: VARCHAR(100) NOT NULL (e.g. 'Ward 14 - Gaonbhag', 'Ward 19 - Government Colony')
- `locality`: VARCHAR(255) (Treat empty as NULL)
- `description`: VARCHAR(255)
- `area_sq_km`: NUMERIC(8, 3) (Matches official Corporation area total: 118.179 km²)
- `population`: INTEGER (Total across 20 wards: 502,793)
- `sc_pop`: INTEGER (Total across 20 wards: 73,032)
- `st_pop`: INTEGER (Total across 20 wards: 3,496)
- `is_active`: SMALLINT NOT NULL DEFAULT 1
- `created_at`: TIMESTAMP NOT NULL
- `updated_at`: TIMESTAMP NOT NULL

#### 4. `ward_boundaries` (Versioned GeoJSON Polygons per Boundary Dataset)
- `id`: VARCHAR(36) PRIMARY KEY
- `ward_id`: VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE CASCADE
- `boundary_dataset_id`: VARCHAR(36) NOT NULL REFERENCES boundary_datasets(id) ON DELETE CASCADE
- `geojson_geometry`: TEXT NOT NULL (GeoJSON Polygon/MultiPolygon JSON string)
- `area_km2`: NUMERIC(8, 3)
- `population`: INTEGER
- `sc_pop`: INTEGER
- `st_pop`: INTEGER
- `locality`: VARCHAR(255)
- `created_at`: TIMESTAMP NOT NULL
- CONSTRAINT `uq_ward_dataset`: UNIQUE (ward_id, boundary_dataset_id)

#### 5. `ward_boundary_points` (Ordered Ring Vertices for In-Memory PIP Calculations)
- `id`: VARCHAR(36) PRIMARY KEY
- `boundary_dataset_id`: VARCHAR(36) NOT NULL REFERENCES boundary_datasets(id) ON DELETE CASCADE
- `ward_id`: VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE CASCADE
- `ring_index`: INTEGER NOT NULL DEFAULT 0 (0 for outer boundary, 1..n for interior holes)
- `sequence_no`: INTEGER NOT NULL (Preserves source vertex order)
- `longitude`: NUMERIC(10, 7) NOT NULL (WGS84 EPSG:4326)
- `latitude`: NUMERIC(10, 7) NOT NULL (WGS84 EPSG:4326)
- `created_at`: TIMESTAMP NOT NULL
- CONSTRAINT `uq_wbp_ds_ward_ring_seq`: UNIQUE (boundary_dataset_id, ward_id, ring_index, sequence_no)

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
