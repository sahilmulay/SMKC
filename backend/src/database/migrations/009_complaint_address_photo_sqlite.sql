-- 009_complaint_address_photo_sqlite.sql (SQLite)
ALTER TABLE citizen_complaints ADD COLUMN citizen_address TEXT;
ALTER TABLE citizen_complaints ADD COLUMN photo_path TEXT;
