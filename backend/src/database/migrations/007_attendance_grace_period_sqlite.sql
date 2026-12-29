-- 007_attendance_grace_period_sqlite.sql (SQLite)
ALTER TABLE attendance ADD COLUMN shift_start_time TEXT DEFAULT '09:00';
ALTER TABLE attendance ADD COLUMN grace_period_minutes INTEGER DEFAULT 15;
ALTER TABLE attendance ADD COLUMN punctuality_status TEXT DEFAULT 'ON_TIME';
ALTER TABLE attendance ADD COLUMN late_minutes INTEGER DEFAULT 0;
