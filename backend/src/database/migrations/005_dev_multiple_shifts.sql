-- 005_dev_multiple_shifts.sql (PostgreSQL — Testing/Dev Only)
-- Allows multiple check-in/check-out shifts per day during local testing

ALTER TABLE attendance DROP CONSTRAINT IF EXISTS uq_att_emp_date;
