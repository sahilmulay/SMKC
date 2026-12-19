-- 004_task_photos.sql (PostgreSQL)
-- Stores Before & After cleaning/field task photographic evidence viewable by everyone

CREATE TABLE IF NOT EXISTS task_work_logs (
    id VARCHAR(36) PRIMARY KEY,
    employee_id VARCHAR(36) NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    ward_id VARCHAR(36) REFERENCES wards(id) ON DELETE SET NULL,
    task_title VARCHAR(255) NOT NULL,
    task_notes TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
    before_photo_path VARCHAR(500) NOT NULL,
    before_photo_hash VARCHAR(128) NOT NULL,
    before_lat NUMERIC(10, 7) NOT NULL,
    before_lng NUMERIC(10, 7) NOT NULL,
    before_accuracy NUMERIC(8, 2),
    before_captured_at TIMESTAMP NOT NULL,
    after_photo_path VARCHAR(500),
    after_photo_hash VARCHAR(128),
    after_lat NUMERIC(10, 7),
    after_lng NUMERIC(10, 7),
    after_accuracy NUMERIC(8, 2),
    after_captured_at TIMESTAMP,
    after_notes TEXT,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_task_logs_employee ON task_work_logs(employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_logs_ward ON task_work_logs(ward_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_logs_status ON task_work_logs(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_logs_before_photo ON task_work_logs(before_photo_path);
CREATE INDEX IF NOT EXISTS idx_task_logs_after_photo ON task_work_logs(after_photo_path);
