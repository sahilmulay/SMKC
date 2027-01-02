-- 008_complaint_sla_ticket_sqlite.sql (SQLite)
ALTER TABLE citizen_complaints ADD COLUMN ticket_number TEXT;
ALTER TABLE citizen_complaints ADD COLUMN sla_hours INTEGER DEFAULT 24;
ALTER TABLE citizen_complaints ADD COLUMN due_at TEXT;
CREATE INDEX IF NOT EXISTS idx_complaints_ticket ON citizen_complaints(ticket_number);
