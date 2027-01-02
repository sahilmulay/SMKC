# GeoPresence: Changelog
All notable changes to the GeoPresence project will be documented in this file.

## [2027-01-02] - React Native (`mobile-rn`), Live GIS Trail & Official 20-Ward Data
### Added & Updated
- **Map Trail UX (`web` & `mobile-rn`)**:
  - Replaced orange dashed trail with a **solid blue line** (`#1D4ED8`) with white outline.
  - Added **Green** Check-In marker, **Amber** stop markers only where a worker stops for **> 5 minutes** (35m radius), and **Red** Check-Out marker (`attendance_status === 'CHECKED_OUT'`).
  - Web Live GIS map now auto-refreshes the selected worker's trail alongside all active `S`/`E` markers without resetting zoom.
- **Official 20-Ward Annexure-9 Data (`backend` & `web`)**:
  - Added `008_official_ward_details.sql` migration with official SMKC ward names, populations (SC/ST), councilor counts, and landmarks for Wards 1–20.
- **Android Permission & GPS Auditing (`mobile-rn`)**:
  - Added `androidPermissions.ts` to check device GPS toggle, Camera, Foreground Location, **"Allow all the time"** Background Location, and **"Manage app if unused"** on every app open/resume.
- **30-Second Tracking & Supervisor Complaints (`mobile-rn`)**:
  - Lowered background/foreground tracking interval from 5 minutes to **30 seconds** (15m distance filter, High accuracy).
  - Added ward-scoped **Citizen Complaints & Reviews** (`OPEN` / `IN_PROGRESS` / `RESOLVED`) with photo preview to Supervisor Dashboard.

## [Unreleased] - 2026-11-20
### Added
- Workspace assessment and technology stack compliance review against official SMKC PDF document.
- Initialized local Git repository and created comprehensive `.gitignore`.
- Established AI memory framework (`ai/` directory):
  - `PROJECT_CONTEXT.md`
  - `PROJECT_RULES.md`
  - `CURRENT_STATUS.md`
  - `CHANGELOG.md`
  - `ROADMAP.md`
  - `DATABASE_SCHEMA.md`
  - `API_REFERENCE.md`
  - `ARCHITECTURE.md`
  - `OTA_UPDATE_STRATEGY.md`
  - `SECURITY_GUIDELINES.md`
- Proposed comprehensive multi-phase engineering plan and monorepo architecture.
