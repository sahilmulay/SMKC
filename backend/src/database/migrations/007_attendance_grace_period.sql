-- 007_attendance_grace_period.sql (PostgreSQL)
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS shift_start_time VARCHAR(10) DEFAULT '09:00';
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS grace_period_minutes INTEGER DEFAULT 15;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS punctuality_status VARCHAR(20) DEFAULT 'ON_TIME';
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS late_minutes INTEGER DEFAULT 0;
