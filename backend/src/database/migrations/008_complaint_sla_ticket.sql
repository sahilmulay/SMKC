-- 008_complaint_sla_ticket.sql (PostgreSQL)
ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS ticket_number VARCHAR(40);
ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS sla_hours INTEGER DEFAULT 24;
ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS due_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_complaints_ticket ON citizen_complaints(ticket_number);
