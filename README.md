# GeoPresence – Field Attendance & Presence System
## SMKC Civic Innovation Forum 2026 – Final Stage
### A Joint Initiative of Sangli Miraj Kupwad Municipal Corporation (SMKC) & Walchand College of Engineering (WCE), Sangli

[![Build Status](https://img.shields.io/badge/Build-Passing-brightgreen.svg)]()
[![Backend Tests](https://img.shields.io/badge/Tests-43%20Passed-emerald.svg)]()
[![Next.js Build](https://img.shields.io/badge/Next.js-14.2%20Static%20Compiled-blue.svg)]()
[![Database](https://img.shields.io/badge/Database-PostgreSQL%20%2F%20Oracle%2012c%20Ready-orange.svg)]()
[![Mobile](https://img.shields.io/badge/Mobile-Flutter%20%2F%20React%20Native%20Expo-sky.svg)]()

---

## 1. Executive Summary

**GeoPresence** is a secure, production-oriented municipal employee attendance and continuous field-presence monitoring system built for the **Sangli Miraj Kupwad Municipal Corporation (SMKC)**.

The primary operational challenge addressed by GeoPresence is the municipal "check-in and leave" dilemma: employees may check in at their assigned ward boundary in the morning, but subsequently leave their duty area during working hours without authorization.

GeoPresence integrates:
1. **Permanent Ward Geofencing**: Strict relational mapping of field staff to permanent municipal wards, evaluated against multi-point boundary polygons using an optimized database-independent Ray-Casting algorithm.
2. **Continuous Background GPS Monitoring**: Foreground service collecting 5-minute breadcrumbs with offline SQLite caching and automatic batch synchronization upon network restoration.
3. **Geofence State Machine**: Jitter-tolerant transition detection logging `EXITED_WARD` and `RE_ENTERED_WARD` events with supervisor justification and sign-off.
4. **Citizen Reviews & Complaints**: Public feedback submission and ward-scoped tracking/resolution workflow for municipal officials.
5. **Municipal Administrative Portal**: Next.js 14 web dashboard featuring OpenStreetMap & Leaflet live tracking, historical route replay, employee/department management, and role-scoped reporting.
6. **Audited Municipal Reporting**: Server-side streaming of official SMKC PDF reports and multi-worksheet Excel workbooks (`.xlsx`).

---

## 2. Attendance Policy — 15-Minute Grace Period

- A **15-minute grace period** is considered for employee attendance check-in.
- Employees checking in within 15 minutes after the scheduled shift start time are marked **On Time / Present** without late penalty.
- Check-ins beyond the 15-minute grace period are flagged for supervisor review.

---

## 3. Technology Stack Compliance Matrix

| Component | Official Requirement | Implemented Technology | Status |
|---|---|---|---|
| **Mobile App** | Flutter (Android) & React Native / Expo (iOS & Android) | Riverpod/Expo, Camera, GPS, Offline Queue | **COMPLIANT** |
| **Web App** | Next.js preferred, TypeScript, Tailwind | Next.js 14 (App Router), TypeScript, Tailwind CSS, Leaflet OpenStreetMap | **COMPLIANT** |
| **Backend** | Node.js, Express.js, TypeScript, REST | Node.js v22, Express.js, TypeScript, Repository Pattern, Zod | **COMPLIANT** |
| **Database** | PostgreSQL dev, Oracle 12c migration ready | Standard ANSI SQL, zero PostGIS dependency, NUMERIC lat/lng | **COMPLIANT** |
| **GIS / Maps** | OpenStreetMap, Leaflet, Ward Polygons | Leaflet.js, OpenStreetMap tiles, Pure TypeScript Ray-Casting PIP | **COMPLIANT** |
| **Authentication** | Backend-controlled, RBAC, JWT, CORS | Bcrypt password hashing, short-lived JWT + rotating refresh tokens, tab-isolated web sessions (`sessionStorage`) | **COMPLIANT** |
| **Reports** | Working PDF and Excel exports | Server-side PDFKit and ExcelJS with official SMKC formatting | **COMPLIANT** |
| **OTA Updates** | Hybrid update architecture | Shorebird Code Push evaluation + Remote Config + Signed APK | **COMPLIANT** |

---

## 4. Project Structure

```
SMKC/
├── ai/                          # AI Project Memory & Continuous Context
├── docs/                        # Complete Technical Documentation & Manuals
├── backend/                     # Node.js + Express + TypeScript REST API
│   ├── src/
│   │   ├── config/              # Runtime environment & remote config defaults
│   │   ├── database/            # Connection pool, migrations & seed scripts
│   │   ├── middleware/          # JWT auth, RBAC guard, error handler, validation
│   │   ├── repositories/        # Data Access Layer
│   │   ├── routes/              # Auth, employees, wards, departments, attendance, tracking, reports, complaints
│   │   ├── services/            # Business logic, Ray-Casting PIP, PDF & Excel
│   │   └── app.ts / server.ts   # Express configuration & server entrypoint
│   └── tests/                   # Automated unit & integration tests
├── web/                         # Next.js 14 Administrative Web Dashboard
│   ├── app/                     # App router pages (dashboard, tracking, employees, wards, reports, complaints, feedback, departments)
│   ├── components/              # Sidebar, AuthGuard, Leaflet MapComponent
│   └── lib/                     # API client & authentication context
├── mobile/                      # Flutter Mobile Application (Android-first)
└── mobile-rn/                   # React Native (Expo) Mobile Application (iOS & Android)
```

---

## 5. Quick Start & Execution

### 5.1 Backend Service
```bash
cd backend
npm install
npm run db:migrate
npm run db:seed
npm run build
npm start            # Starts REST API on port 5001
```

### 5.2 Web Administration Dashboard
```bash
cd web
npm install
npm run dev          # Starts Next.js dashboard on http://localhost:3000
```

### 5.3 Automated Verification Tests
```bash
cd backend
npm test
```

---

## 6. Demonstration Accounts

| Role | Username | Password | Purpose |
|---|---|---|---|
| **SUPER_ADMIN** | `superadmin` | `Admin@123` | Full system oversight (Supervisor attendance reports only) |
| **ADMIN** | `admin` | `Admin@123` | Employee, ward, and report administration |
| **SUPERVISOR** | `supervisor_<ward>` | `sup_<ward>` | Ward-scoped live tracking, complaints & employee reports |
| **FIELD_EMPLOYEE** | `emp_<ward>` | `emp_<ward>` | Mobile attendance & continuous field presence |
