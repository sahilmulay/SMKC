-- 006_citizen_complaints_sqlite.sql (SQLite)
-- Stores citizen reviews and service complaints per municipal ward

CREATE TABLE IF NOT EXISTS citizen_complaints (
    id TEXT PRIMARY KEY,
    citizen_name TEXT NOT NULL,
    citizen_phone TEXT,
    ward_id TEXT REFERENCES wards(id) ON DELETE SET NULL,
    category TEXT NOT NULL DEFAULT 'CLEANLINESS',
    rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
    resolution_notes TEXT,
    resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_complaints_ward ON citizen_complaints(ward_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON citizen_complaints(status, created_at DESC);
