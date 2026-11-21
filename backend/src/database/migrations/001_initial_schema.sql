-- ============================================================================
-- GeoPresence: Initial Schema Migration (PostgreSQL / ANSI SQL)
-- Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026
-- Portable design: Compatible with Oracle Database 12c
-- ============================================================================

-- 1. Departments Table
CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(36) PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    is_active SMALLINT NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

-- 2. Wards Table
CREATE TABLE IF NOT EXISTS wards (
    id VARCHAR(36) PRIMARY KEY,
    ward_number INTEGER NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    area_sq_km NUMERIC(8, 3),
    is_active SMALLINT NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

-- 3. Ward Boundary Points (Ordered vertices of the municipal polygon)
CREATE TABLE IF NOT EXISTS ward_boundary_points (
    id VARCHAR(36) PRIMARY KEY,
    ward_id VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE CASCADE,
    sequence_order INTEGER NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_ward_seq UNIQUE (ward_id, sequence_order)
);
CREATE INDEX IF NOT EXISTS idx_wbp_ward_seq ON ward_boundary_points(ward_id, sequence_order);

-- 4. Users Table (System Credentials & Authentication)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    is_active SMALLINT NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

-- 5. Roles Table
CREATE TABLE IF NOT EXISTS roles (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255),
    created_at TIMESTAMP NOT NULL
);

-- 6. User Roles Mapping Table
CREATE TABLE IF NOT EXISTS user_roles (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id VARCHAR(36) NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_user_role UNIQUE (user_id, role_id)
);
CREATE INDEX IF NOT EXISTS idx_ur_user ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_ur_role ON user_roles(role_id);

-- 7. Employees Table
CREATE TABLE IF NOT EXISTS employees (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    employee_code VARCHAR(30) NOT NULL UNIQUE,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    designation VARCHAR(100) NOT NULL,
    department_id VARCHAR(36) NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    phone VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TRANSFERRED')),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_emp_dept ON employees(department_id);
CREATE INDEX IF NOT EXISTS idx_emp_code ON employees(employee_code);

-- 8. Employee Ward Assignments (Permanent Municipal Ward Assignments)
CREATE TABLE IF NOT EXISTS employee_ward_assignments (
    id VARCHAR(36) PRIMARY KEY,
    employee_id VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    ward_id VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT,
    assigned_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    effective_from TIMESTAMP NOT NULL,
    effective_to TIMESTAMP,
    is_active SMALLINT NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    notes VARCHAR(255),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ewa_emp_active ON employee_ward_assignments(employee_id, is_active);
CREATE INDEX IF NOT EXISTS idx_ewa_ward ON employee_ward_assignments(ward_id);

-- 9. Ward Supervisor Assignments
CREATE TABLE IF NOT EXISTS ward_supervisor_assignments (
    id VARCHAR(36) PRIMARY KEY,
    supervisor_user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    ward_id VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT,
    assigned_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    effective_from TIMESTAMP NOT NULL,
    effective_to TIMESTAMP,
    is_active SMALLINT NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wsa_sup_active ON ward_supervisor_assignments(supervisor_user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_wsa_ward ON ward_supervisor_assignments(ward_id);

-- 10. Attendance Table
CREATE TABLE IF NOT EXISTS attendance (
    id VARCHAR(36) PRIMARY KEY,
    employee_id VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    ward_id VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT,
    attendance_date VARCHAR(10) NOT NULL, -- 'YYYY-MM-DD'
    check_in_time TIMESTAMP NOT NULL,
    check_in_lat NUMERIC(10, 7) NOT NULL,
    check_in_lng NUMERIC(10, 7) NOT NULL,
    check_in_accuracy NUMERIC(6, 2) NOT NULL,
    check_in_status VARCHAR(30) NOT NULL DEFAULT 'INSIDE_WARD' CHECK (check_in_status IN ('INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN')),
    check_out_time TIMESTAMP,
    check_out_lat NUMERIC(10, 7),
    check_out_lng NUMERIC(10, 7),
    check_out_accuracy NUMERIC(6, 2),
    check_out_status VARCHAR(30) CHECK (check_out_status IS NULL OR check_out_status IN ('INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN')),
    total_duty_minutes INTEGER NOT NULL DEFAULT 0,
    final_status VARCHAR(30) NOT NULL DEFAULT 'PRESENT' CHECK (final_status IN ('PRESENT', 'ABSENT', 'HALF_DAY', 'IRREGULAR')),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_att_emp_date UNIQUE (employee_id, attendance_date)
);
CREATE INDEX IF NOT EXISTS idx_att_date ON attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_att_emp ON attendance(employee_id);
CREATE INDEX IF NOT EXISTS idx_att_ward ON attendance(ward_id);

-- 11. Attendance Photos Table
CREATE TABLE IF NOT EXISTS attendance_photos (
    id VARCHAR(36) PRIMARY KEY,
    attendance_id VARCHAR(36) NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
    photo_type VARCHAR(20) NOT NULL CHECK (photo_type IN ('CHECK_IN', 'CHECK_OUT')),
    file_path VARCHAR(255) NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    mime_type VARCHAR(50) NOT NULL,
    photo_hash VARCHAR(64) NOT NULL,
    capture_timestamp TIMESTAMP NOT NULL,
    capture_lat NUMERIC(10, 7) NOT NULL,
    capture_lng NUMERIC(10, 7) NOT NULL,
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ap_att ON attendance_photos(attendance_id);

-- 12. Tracking Sessions Table
CREATE TABLE IF NOT EXISTS tracking_sessions (
    id VARCHAR(36) PRIMARY KEY,
    attendance_id VARCHAR(36) NOT NULL UNIQUE REFERENCES attendance(id) ON DELETE CASCADE,
    employee_id VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    session_start TIMESTAMP NOT NULL,
    session_end TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'STOPPED', 'EXPIRED')),
    total_points INTEGER NOT NULL DEFAULT 0,
    violation_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ts_emp_status ON tracking_sessions(employee_id, status);

-- 13. Location History Table (Immutable breadcrumb trail)
CREATE TABLE IF NOT EXISTS location_history (
    id VARCHAR(36) PRIMARY KEY,
    tracking_session_id VARCHAR(36) NOT NULL REFERENCES tracking_sessions(id) ON DELETE CASCADE,
    employee_id VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    attendance_id VARCHAR(36) NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    accuracy NUMERIC(6, 2) NOT NULL,
    device_timestamp TIMESTAMP NOT NULL,
    server_receipt_timestamp TIMESTAMP NOT NULL,
    geofence_status VARCHAR(30) NOT NULL CHECK (geofence_status IN ('INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN')),
    is_mock SMALLINT NOT NULL DEFAULT 0 CHECK (is_mock IN (0, 1)),
    sync_status VARCHAR(20) NOT NULL DEFAULT 'SYNCED' CHECK (sync_status IN ('SYNCED', 'OFFLINE_RECOVERED')),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lh_session ON location_history(tracking_session_id);
CREATE INDEX IF NOT EXISTS idx_lh_emp_time ON location_history(employee_id, device_timestamp);
CREATE INDEX IF NOT EXISTS idx_lh_status ON location_history(geofence_status);

-- 14. Geofence Events Table (Transition log & supervisor authorization)
CREATE TABLE IF NOT EXISTS geofence_events (
    id VARCHAR(36) PRIMARY KEY,
    tracking_session_id VARCHAR(36) NOT NULL REFERENCES tracking_sessions(id) ON DELETE CASCADE,
    employee_id VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    ward_id VARCHAR(36) NOT NULL REFERENCES wards(id) ON DELETE RESTRICT,
    event_type VARCHAR(30) NOT NULL CHECK (event_type IN ('EXITED_WARD', 'RE_ENTERED_WARD', 'ACCURACY_DEGRADED')),
    event_timestamp TIMESTAMP NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    accuracy NUMERIC(6, 2) NOT NULL,
    resolved SMALLINT NOT NULL DEFAULT 0 CHECK (resolved IN (0, 1)),
    reviewed_by VARCHAR(36) REFERENCES users(id) ON DELETE RESTRICT,
    review_notes VARCHAR(255),
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ge_emp ON geofence_events(employee_id);
CREATE INDEX IF NOT EXISTS idx_ge_ward ON geofence_events(ward_id);
CREATE INDEX IF NOT EXISTS idx_ge_resolved ON geofence_events(resolved);

-- 15. User Sessions Table (Refresh token tracking & revocation)
CREATE TABLE IF NOT EXISTS user_sessions (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(64) NOT NULL,
    user_agent VARCHAR(255),
    ip_address VARCHAR(45),
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_us_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_us_token_hash ON user_sessions(refresh_token_hash);

-- 16. Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(36) NOT NULL,
    old_values TEXT,
    new_values TEXT,
    ip_address VARCHAR(45),
    user_agent VARCHAR(255),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_al_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_al_user ON audit_logs(user_id);

-- 17. Report Jobs Table
CREATE TABLE IF NOT EXISTS report_jobs (
    id VARCHAR(36) PRIMARY KEY,
    requested_by VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    report_type VARCHAR(50) NOT NULL,
    format VARCHAR(10) NOT NULL CHECK (format IN ('PDF', 'EXCEL')),
    parameters TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
    file_path VARCHAR(255),
    error_message VARCHAR(255),
    created_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_rj_status ON report_jobs(status);
