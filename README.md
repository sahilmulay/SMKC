# GeoPresence – Geo-tagged Photo-based Attendance & Field Presence System
## SMKC Civic Innovation Forum 2026 – Final Stage
### A Joint Initiative of Sangli Miraj Kupwad Municipal Corporation (SMKC) & Walchand College of Engineering (WCE), Sangli

[![Build Status](https://img.shields.io/badge/Build-Passing-brightgreen.svg)]()
[![Backend Tests](https://img.shields.io/badge/Tests-43%20Passed-emerald.svg)]()
[![Next.js Build](https://img.shields.io/badge/Next.js-14.2%20Static%20Compiled-blue.svg)]()
[![Database](https://img.shields.io/badge/Database-PostgreSQL%20%2F%20Oracle%2012c%20Ready-orange.svg)]()
[![Mobile](https://img.shields.io/badge/Mobile-Flutter%20%2F%20Android%20Native-sky.svg)]()

---

## 1. Executive Summary

**GeoPresence** is a secure, production-oriented municipal employee attendance and continuous field-presence monitoring system built for the **Sangli Miraj Kupwad Municipal Corporation (SMKC)**.

The primary operational challenge addressed by GeoPresence is the municipal "check-in and leave" dilemma: employees may check in at their assigned ward boundary in the morning, but subsequently leave their duty area during working hours without authorization.

GeoPresence integrates:
1. **Live Camera Photo Attendance**: Hardware-verified camera selfie attestation with SHA-256 cryptographic hashing (strictly prohibiting gallery selection).
2. **Permanent Ward Geofencing**: Strict relational mapping of field staff to permanent municipal wards, evaluated against multi-point boundary polygons using an optimized database-independent Ray-Casting algorithm.
3. **Continuous Background GPS Monitoring**: Android Foreground Service collecting 5-minute breadcrumbs with offline SQLite caching and automatic batch synchronization upon network restoration.
4. **Geofence State Machine**: Jitter-tolerant transition detection logging `EXITED_WARD` and `RE_ENTERED_WARD` events with supervisor justification and sign-off.
5. **Municipal Administrative Portal**: Next.js 14 web dashboard featuring OpenStreetMap & Leaflet live tracking, historical route replay, employee management, and ward boundary configuration.
6. **Audited Municipal Reporting**: Server-side streaming of official SMKC PDF reports and multi-worksheet Excel workbooks (.xlsx).

---

## 2. Technology Stack Compliance Matrix

| Component | Official Requirement | Implemented Technology | Status |
|---|---|---|---|
| **Mobile App** | Flutter (Dart), Android-first | Flutter 3.19+, Riverpod, Android Foreground Service, Camera, SQLite Queue | **COMPLIANT** |
| **Web App** | Next.js preferred, TypeScript, Tailwind | Next.js 14 (App Router), TypeScript, Tailwind CSS, Leaflet OpenStreetMap | **COMPLIANT** |
| **Backend** | Node.js, Express.js, TypeScript, REST | Node.js v22, Express.js, TypeScript, Repository Pattern, Zod | **COMPLIANT** |
| **Database** | PostgreSQL dev, Oracle 12c migration ready | Standard ANSI SQL (17 tables), zero PostGIS dependency, NUMERIC lat/lng | **COMPLIANT** |
| **GIS / Maps** | OpenStreetMap, Leaflet, Ward Polygons | Leaflet.js, OpenStreetMap tiles, Pure TypeScript Ray-Casting PIP | **COMPLIANT** |
| **Authentication** | Backend-controlled, RBAC, JWT, CORS | Bcrypt password hashing, short-lived JWT + rotating refresh tokens | **COMPLIANT** |
| **Reports** | Working PDF and Excel exports | Server-side PDFKit and ExcelJS with official SMKC formatting | **COMPLIANT** |
| **OTA Updates** | Hybrid update architecture | Shorebird Code Push evaluation + Remote Config + Signed APK | **COMPLIANT** |

---

## 3. Project Structure

```
SMKC/
├── ai/                          # AI Project Memory & Continuous Context
│   ├── PROJECT_CONTEXT.md       # Executive overview & background
│   ├── PROJECT_RULES.md         # 15 mandatory engineering rules
│   ├── CURRENT_STATUS.md        # Live implementation milestone tracker
│   ├── CHANGELOG.md             # Project change history
│   ├── ROADMAP.md               # Phased implementation plan
│   ├── DATABASE_SCHEMA.md       # 17 tables, types, constraints & Oracle mapping
│   ├── API_REFERENCE.md         # Complete REST API specification
│   ├── ARCHITECTURE.md          # Multi-tier system diagram & flow
│   ├── OTA_UPDATE_STRATEGY.md   # Hybrid Shorebird & APK update plan
│   └── SECURITY_GUIDELINES.md   # Security, RBAC matrix & privacy policies
├── docs/                        # Complete Technical Documentation & Manuals
│   ├── ER_DIAGRAM.md            # Mermaid entity-relationship diagram
│   ├── DATABASE_SETUP.md        # Database setup and migration guide
│   ├── API_DOCUMENTATION.md     # Detailed REST endpoint documentation
│   ├── INSTALLATION_GUIDE.md    # Step-by-step developer setup
│   ├── DEPLOYMENT_GUIDE.md      # Production SMKC server & Nginx guide
│   ├── MOBILE_USER_MANUAL.md    # Field employee mobile application manual
│   ├── ADMIN_USER_MANUAL.md     # Administrative portal user manual
│   ├── OTA_DEPLOYMENT_GUIDE.md  # Over-The-Air deployment manual
│   └── TESTING_GUIDE.md         # Automated and real Android device testing guide
├── backend/                     # Node.js + Express + TypeScript REST API
│   ├── src/
│   │   ├── config/              # Runtime environment & remote config defaults
│   │   ├── database/            # Connection pool, migrations & seed scripts
│   │   ├── middleware/          # JWT auth, RBAC guard, error handler, validation
│   │   ├── modules/             # Auth, employees, wards, attendance, tracking, reports
│   │   ├── repositories/        # Database Access Layer (Data Access Layer)
│   │   ├── services/            # Business logic, Ray-Casting PIP, PDF & Excel
│   │   ├── utils/               # GIS math, JWT crypto, error definitions
│   │   └── app.ts / server.ts   # Express configuration & server entrypoint
│   └── tests/                   # 43 automated unit & integration tests
├── web/                         # Next.js 14 Administrative Web Dashboard
│   ├── app/                     # App router pages (dashboard, tracking, employees, wards, reports)
│   ├── components/              # Sidebar, Leaflet MapComponent, modals
│   └── lib/                     # API client & authentication context
└── mobile/                      # Flutter Mobile Application (Android-first)
    ├── android/                 # AndroidManifest with Foreground Service & permissions
    └── lib/                     # Clean architecture (Riverpod, Dio, Offline SQLite)
```

---

## 4. Quick Start & Execution

### 4.1 Backend Service
```bash
cd backend
npm install
npm run db:migrate   # Executes 42 DDL statements across 17 tables
npm run db:seed      # Seeds wards, departments, and initial test accounts
npm run dev          # Starts REST API on http://localhost:5000
```

### 4.2 Web Administration Dashboard
```bash
cd web
npm install
npm run dev          # Starts Next.js dashboard on http://localhost:3000
```

### 4.3 Automated Verification Tests
```bash
cd backend
npm test             # Runs all 43 automated tests (100% pass rate)
```

---

## 5. Demonstration Accounts

| Role | Username | Password | Purpose |
|---|---|---|---|
| **SUPER_ADMIN** | `superadmin` | `Admin@123` | Full system oversight |
| **ADMIN** | `admin` | `Admin@123` | Employee, ward, and report administration |
| **SUPERVISOR** | `sup_sangli` | `Supervisor@123`| Sangli Wards 1 & 2 live tracking & breach review |
| **FIELD_EMPLOYEE** | `emp_rahul` | `Field@123` | Ward 1 (Rahul Patil - Sanitation Inspector) |
| **FIELD_EMPLOYEE** | `emp_amit` | `Field@123` | Ward 2 (Amit Kulkarni - Water Supply Engineer) |
