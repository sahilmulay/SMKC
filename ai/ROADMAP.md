# GeoPresence: Project Roadmap
SMKC Civic Innovation Forum 2026 – Final Stage

```
Phase 1: Foundation & Database
  ├── Workspace, Git, AI Memory & Documentation
  ├── Monorepo Setup (backend, web, mobile)
  ├── 17 Portable Database Tables & Migrations (PostgreSQL / Oracle 12c ready)
  └── Realistic SMKC Seed Data (Sangli, Miraj, Kupwad wards & staff)
Phase 2: Authentication & Administration
  ├── Argon2id / bcrypt Password Hashing
  ├── JWT Access & Refresh Token Rotation with Revocation
  ├── Role-Based Access Control (RBAC) Middleware
  └── Full Management APIs (Employees, Departments, Wards, Permanent Assignments)
Phase 3: Mobile Application & Attendance Workflow
  ├── Flutter (Dart) Clean Architecture with Riverpod
  ├── Live Camera Capture & Metadata Attestation
  ├── GPS Accuracy & Spoof Detection Verification
  └── Check-in & Check-out Endpoints with Idempotency Protection
Phase 4: Continuous GPS Tracking & Offline Engine
  ├── Native Android Foreground Service & Persistent Notification
  ├── 5-Minute Configurable Location Polling Engine
  ├── Local SQLite Offline Location Queue with Device Timestamps
  └── Batch Synchronization & Duplicate Prevention API
Phase 5: Ward-Based Geofencing Engine
  ├── Ray-Casting Point-in-Polygon Mathematical Engine (Node.js)
  ├── GPS Jitter Filter & Distance Threshold Tolerance
  ├── State Machine for Inside/Outside/Exit/Re-Entry Transitions
  └── Supervisor Review & Exception Management Workflow
Phase 6: Next.js Administrative Web Dashboard
  ├── Responsive Modern Dashboard with Tailwind CSS & Lucide Icons
  ├── Interactive Leaflet Map with OpenStreetMap Integration
  ├── Real-Time Employee Geofence Markers & Trail Replays
  └── Comprehensive CRUD Modals & Confirmation Dialogs
Phase 7: Audited Reporting Engine
  ├── High-Resolution PDF Attendance & Violation Reports (PDFKit)
  ├── Multi-Worksheet Formatted Excel Reports (ExcelJS)
  ├── Dynamic Filtering (Date range, Ward, Department, Status)
  └── Asynchronous Report Generation Queue
Phase 8: OTA Update Strategy & Production Deployment
  ├── Hybrid Update Strategy: Shorebird Dart Code Push & Native APK Workflow
  ├── Remote Configuration API for Dynamic System Parameters
  ├── Production Docker Compose & Systemd Unit Configuration
  └── SMKC IT Department Deployment & Security Compliance Guide
Phase 9: Quality Assurance & Verification
  ├── Automated Backend Unit & Integration Tests
  ├── Mobile Logic & Geofence Algorithm Test Suites
  ├── Web E2E Verification & API Contract Verification
  └── Comprehensive System Demonstration Package
```
