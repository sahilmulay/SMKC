-- ============================================================================
-- GeoPresence: Oracle Database 12c Schema Definition
-- Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026
-- Enterprise Migration Specification
-- ============================================================================

-- 1. Departments Table
CREATE TABLE departments (
    id VARCHAR2(36) PRIMARY KEY,
    code VARCHAR2(20) NOT NULL UNIQUE,
    name VARCHAR2(100) NOT NULL,
    description VARCHAR2(255),
    is_active NUMBER(1) DEFAULT 1 NOT NULL CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

-- 2. Wards Table
CREATE TABLE wards (
    id VARCHAR2(36) PRIMARY KEY,
    ward_number NUMBER(6) NOT NULL UNIQUE,
    name VARCHAR2(100) NOT NULL,
    description VARCHAR2(255),
    area_sq_km NUMBER(8, 3),
    is_active NUMBER(1) DEFAULT 1 NOT NULL CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

-- 3. Ward Boundary Points
CREATE TABLE ward_boundary_points (
    id VARCHAR2(36) PRIMARY KEY,
    ward_id VARCHAR2(36) NOT NULL REFERENCES wards(id) ON DELETE CASCADE,
    sequence_order NUMBER(6) NOT NULL,
    latitude NUMBER(10, 7) NOT NULL,
    longitude NUMBER(10, 7) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_ward_seq UNIQUE (ward_id, sequence_order)
);
CREATE INDEX idx_wbp_ward_seq ON ward_boundary_points(ward_id, sequence_order);

-- 4. Users Table
CREATE TABLE users (
    id VARCHAR2(36) PRIMARY KEY,
    username VARCHAR2(50) NOT NULL UNIQUE,
    email VARCHAR2(100) NOT NULL UNIQUE,
    password_hash VARCHAR2(255) NOT NULL,
    full_name VARCHAR2(100) NOT NULL,
    phone VARCHAR2(20),
    is_active NUMBER(1) DEFAULT 1 NOT NULL CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

-- 5. Roles Table
CREATE TABLE roles (
    id VARCHAR2(36) PRIMARY KEY,
    name VARCHAR2(50) NOT NULL UNIQUE,
    description VARCHAR2(255),
    created_at TIMESTAMP NOT NULL
);

-- 6. User Roles Mapping Table
CREATE TABLE user_roles (
    id VARCHAR2(36) PRIMARY KEY,
    user_id VARCHAR2(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id VARCHAR2(36) NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_user_role UNIQUE (user_id, role_id)
);
CREATE INDEX idx_ur_user ON user_roles(user_id);
CREATE INDEX idx_ur_role ON user_roles(role_id);

-- 7. Employees Table
CREATE TABLE employees (
    id VARCHAR2(36) PRIMARY KEY,
    user_id VARCHAR2(36) NOT NULL UNIQUE REFERENCES users(id),
    employee_code VARCHAR2(30) NOT NULL UNIQUE,
    first_name VARCHAR2(50) NOT NULL,
    last_name VARCHAR2(50) NOT NULL,
    designation VARCHAR2(100) NOT NULL,
    department_id VARCHAR2(36) NOT NULL REFERENCES departments(id),
    phone VARCHAR2(20) NOT NULL,
    status VARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL CHECK (status IN ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TRANSFERRED')),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_emp_dept ON employees(department_id);
CREATE INDEX idx_emp_code ON employees(employee_code);

-- 8. Employee Ward Assignments
CREATE TABLE employee_ward_assignments (
    id VARCHAR2(36) PRIMARY KEY,
    employee_id VARCHAR2(36) NOT NULL REFERENCES employees(id),
    ward_id VARCHAR2(36) NOT NULL REFERENCES wards(id),
    assigned_by VARCHAR2(36) NOT NULL REFERENCES users(id),
    effective_from TIMESTAMP NOT NULL,
    effective_to TIMESTAMP,
    is_active NUMBER(1) DEFAULT 1 NOT NULL CHECK (is_active IN (0, 1)),
    notes VARCHAR2(255),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_ewa_emp_active ON employee_ward_assignments(employee_id, is_active);
CREATE INDEX idx_ewa_ward ON employee_ward_assignments(ward_id);

-- 9. Ward Supervisor Assignments
CREATE TABLE ward_supervisor_assignments (
    id VARCHAR2(36) PRIMARY KEY,
    supervisor_user_id VARCHAR2(36) NOT NULL REFERENCES users(id),
    ward_id VARCHAR2(36) NOT NULL REFERENCES wards(id),
    assigned_by VARCHAR2(36) NOT NULL REFERENCES users(id),
    effective_from TIMESTAMP NOT NULL,
    effective_to TIMESTAMP,
    is_active NUMBER(1) DEFAULT 1 NOT NULL CHECK (is_active IN (0, 1)),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_wsa_sup_active ON ward_supervisor_assignments(supervisor_user_id, is_active);
CREATE INDEX idx_wsa_ward ON ward_supervisor_assignments(ward_id);

-- 10. Attendance Table
CREATE TABLE attendance (
    id VARCHAR2(36) PRIMARY KEY,
    employee_id VARCHAR2(36) NOT NULL REFERENCES employees(id),
    ward_id VARCHAR2(36) NOT NULL REFERENCES wards(id),
    attendance_date VARCHAR2(10) NOT NULL,
    check_in_time TIMESTAMP NOT NULL,
    check_in_lat NUMBER(10, 7) NOT NULL,
    check_in_lng NUMBER(10, 7) NOT NULL,
    check_in_accuracy NUMBER(6, 2) NOT NULL,
    check_in_status VARCHAR2(30) DEFAULT 'INSIDE_WARD' NOT NULL CHECK (check_in_status IN ('INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN')),
    check_out_time TIMESTAMP,
    check_out_lat NUMBER(10, 7),
    check_out_lng NUMBER(10, 7),
    check_out_accuracy NUMBER(6, 2),
    check_out_status VARCHAR2(30) CHECK (check_out_status IS NULL OR check_out_status IN ('INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN')),
    total_duty_minutes NUMBER(6) DEFAULT 0 NOT NULL,
    final_status VARCHAR2(30) DEFAULT 'PRESENT' NOT NULL CHECK (final_status IN ('PRESENT', 'ABSENT', 'HALF_DAY', 'IRREGULAR')),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT uq_att_emp_date UNIQUE (employee_id, attendance_date)
);
CREATE INDEX idx_att_date ON attendance(attendance_date);
CREATE INDEX idx_att_emp ON attendance(employee_id);
CREATE INDEX idx_att_ward ON attendance(ward_id);

-- 11. Attendance Photos Table
CREATE TABLE attendance_photos (
    id VARCHAR2(36) PRIMARY KEY,
    attendance_id VARCHAR2(36) NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
    photo_type VARCHAR2(20) NOT NULL CHECK (photo_type IN ('CHECK_IN', 'CHECK_OUT')),
    file_path VARCHAR2(255) NOT NULL,
    file_size_bytes NUMBER(10) NOT NULL,
    mime_type VARCHAR2(50) NOT NULL,
    photo_hash VARCHAR2(64) NOT NULL,
    capture_timestamp TIMESTAMP NOT NULL,
    capture_lat NUMBER(10, 7) NOT NULL,
    capture_lng NUMBER(10, 7) NOT NULL,
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_ap_att ON attendance_photos(attendance_id);

-- 12. Tracking Sessions Table
CREATE TABLE tracking_sessions (
    id VARCHAR2(36) PRIMARY KEY,
    attendance_id VARCHAR2(36) NOT NULL UNIQUE REFERENCES attendance(id) ON DELETE CASCADE,
    employee_id VARCHAR2(36) NOT NULL REFERENCES employees(id),
    session_start TIMESTAMP NOT NULL,
    session_end TIMESTAMP,
    status VARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL CHECK (status IN ('ACTIVE', 'STOPPED', 'EXPIRED')),
    total_points NUMBER(8) DEFAULT 0 NOT NULL,
    violation_count NUMBER(6) DEFAULT 0 NOT NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_ts_emp_status ON tracking_sessions(employee_id, status);

-- 13. Location History Table
CREATE TABLE location_history (
    id VARCHAR2(36) PRIMARY KEY,
    tracking_session_id VARCHAR2(36) NOT NULL REFERENCES tracking_sessions(id) ON DELETE CASCADE,
    employee_id VARCHAR2(36) NOT NULL REFERENCES employees(id),
    attendance_id VARCHAR2(36) NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
    latitude NUMBER(10, 7) NOT NULL,
    longitude NUMBER(10, 7) NOT NULL,
    accuracy NUMBER(6, 2) NOT NULL,
    device_timestamp TIMESTAMP NOT NULL,
    server_receipt_timestamp TIMESTAMP NOT NULL,
    geofence_status VARCHAR2(30) NOT NULL CHECK (geofence_status IN ('INSIDE_WARD', 'OUTSIDE_WARD', 'UNCERTAIN')),
    is_mock NUMBER(1) DEFAULT 0 NOT NULL CHECK (is_mock IN (0, 1)),
    sync_status VARCHAR2(20) DEFAULT 'SYNCED' NOT NULL CHECK (sync_status IN ('SYNCED', 'OFFLINE_RECOVERED')),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_lh_session ON location_history(tracking_session_id);
CREATE INDEX idx_lh_emp_time ON location_history(employee_id, device_timestamp);
CREATE INDEX idx_lh_status ON location_history(geofence_status);

-- 14. Geofence Events Table
CREATE TABLE geofence_events (
    id VARCHAR2(36) PRIMARY KEY,
    tracking_session_id VARCHAR2(36) NOT NULL REFERENCES tracking_sessions(id) ON DELETE CASCADE,
    employee_id VARCHAR2(36) NOT NULL REFERENCES employees(id),
    ward_id VARCHAR2(36) NOT NULL REFERENCES wards(id),
    event_type VARCHAR2(30) NOT NULL CHECK (event_type IN ('EXITED_WARD', 'RE_ENTERED_WARD', 'ACCURACY_DEGRADED')),
    event_timestamp TIMESTAMP NOT NULL,
    latitude NUMBER(10, 7) NOT NULL,
    longitude NUMBER(10, 7) NOT NULL,
    accuracy NUMBER(6, 2) NOT NULL,
    resolved NUMBER(1) DEFAULT 0 NOT NULL CHECK (resolved IN (0, 1)),
    reviewed_by VARCHAR2(36) REFERENCES users(id),
    review_notes VARCHAR2(255),
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_ge_emp ON geofence_events(employee_id);
CREATE INDEX idx_ge_ward ON geofence_events(ward_id);
CREATE INDEX idx_ge_resolved ON geofence_events(resolved);

-- 15. User Sessions Table
CREATE TABLE user_sessions (
    id VARCHAR2(36) PRIMARY KEY,
    user_id VARCHAR2(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR2(64) NOT NULL,
    user_agent VARCHAR2(255),
    ip_address VARCHAR2(45),
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_us_user ON user_sessions(user_id);
CREATE INDEX idx_us_token_hash ON user_sessions(refresh_token_hash);

-- 16. Audit Logs Table
CREATE TABLE audit_logs (
    id VARCHAR2(36) PRIMARY KEY,
    user_id VARCHAR2(36) REFERENCES users(id),
    action VARCHAR2(50) NOT NULL,
    entity_type VARCHAR2(50) NOT NULL,
    entity_id VARCHAR2(36) NOT NULL,
    old_values CLOB,
    new_values CLOB,
    ip_address VARCHAR2(45),
    user_agent VARCHAR2(255),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_al_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_al_user ON audit_logs(user_id);

-- 17. Report Jobs Table
CREATE TABLE report_jobs (
    id VARCHAR2(36) PRIMARY KEY,
    requested_by VARCHAR2(36) NOT NULL REFERENCES users(id),
    report_type VARCHAR2(50) NOT NULL,
    format VARCHAR2(10) NOT NULL CHECK (format IN ('PDF', 'EXCEL')),
    parameters CLOB NOT NULL,
    status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
    file_path VARCHAR2(255),
    error_message VARCHAR2(255),
    created_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP
);
CREATE INDEX idx_rj_status ON report_jobs(status);
