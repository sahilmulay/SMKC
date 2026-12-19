-- 004_task_photos_sqlite.sql (SQLite)
-- Stores Before & After cleaning/field task photographic evidence viewable by everyone

CREATE TABLE IF NOT EXISTS task_work_logs (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    ward_id TEXT REFERENCES wards(id) ON DELETE SET NULL,
    task_title TEXT NOT NULL,
    task_notes TEXT,
    status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
    before_photo_path TEXT NOT NULL,
    before_photo_hash TEXT NOT NULL,
    before_lat REAL NOT NULL,
    before_lng REAL NOT NULL,
    before_accuracy REAL,
    before_captured_at TEXT NOT NULL,
    after_photo_path TEXT,
    after_photo_hash TEXT,
    after_lat REAL,
    after_lng REAL,
    after_accuracy REAL,
    after_captured_at TEXT,
    after_notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_task_logs_employee ON task_work_logs(employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_logs_ward ON task_work_logs(ward_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_logs_status ON task_work_logs(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_logs_before_photo ON task_work_logs(before_photo_path);
CREATE INDEX IF NOT EXISTS idx_task_logs_after_photo ON task_work_logs(after_photo_path);
