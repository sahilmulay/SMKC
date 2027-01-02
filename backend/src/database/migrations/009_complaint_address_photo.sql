-- 009_complaint_address_photo.sql (PostgreSQL)
ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS citizen_address TEXT;
ALTER TABLE citizen_complaints ADD COLUMN IF NOT EXISTS photo_path VARCHAR(500);
