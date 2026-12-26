-- 006_citizen_complaints.sql (PostgreSQL)
-- Stores citizen reviews and service complaints per municipal ward

CREATE TABLE IF NOT EXISTS citizen_complaints (
    id VARCHAR(36) PRIMARY KEY,
    citizen_name VARCHAR(150) NOT NULL,
    citizen_phone VARCHAR(30),
    ward_id VARCHAR(36) REFERENCES wards(id) ON DELETE SET NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'CLEANLINESS',
    rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    description TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
    resolution_notes TEXT,
    resolved_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_complaints_ward ON citizen_complaints(ward_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON citizen_complaints(status, created_at DESC);
