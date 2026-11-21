# GeoPresence: Project Context
## Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026 – Final Stage

---

### 1. Executive Summary
**GeoPresence** is an enterprise-grade municipal employee attendance and continuous field-presence monitoring system built for the **Sangli Miraj Kupwad Municipal Corporation (SMKC)** in partnership with **Walchand College of Engineering (WCE), Sangli**.

The primary operational challenge addressed by GeoPresence is the "check-in and leave" problem: municipal field staff (sanitation inspectors, water supply technicians, tax collectors, civil maintenance officers, and encroachment auditors) may check in at the boundary of their assigned municipal ward in the morning, but subsequently leave the ward during duty hours without authorization.

A conventional static check-in application cannot detect this evasion. GeoPresence solves this by coupling:
1. **Photo-based Attendance Verification**: High-resolution live camera capture (strictly preventing gallery photo selection) with device timestamp and GPS coordinate attestation.
2. **Permanent Ward Assignment & Geofencing**: Strict relational mapping of employees to permanent municipal wards with polygonal boundary geofencing using a database-independent ray-casting algorithm.
3. **Continuous Background Tracking**: An Android foreground service operating on a configurable 5-minute interval with offline caching, device-to-server synchronization, and battery optimization adherence.
4. **Intelligent Geofence Event Transition Engine**: Jitter-tolerant state machine tracking inside/outside transitions, alerting supervisors of `EXITED_WARD` and `RE_ENTERED_WARD` events with audit capability.
5. **Municipal Administrative Dashboard**: A responsive Next.js web application equipped with OpenStreetMap (Leaflet) live monitoring, historical route replays, exception management, and administrative control.
6. **Server-Side Audited Reporting**: Automated generation of cryptographic and municipal-standard PDF and Excel (.xlsx) attendance, violation, and movement reports.

---

### 2. Stakeholders & Organization
- **Municipal Body**: Sangli Miraj Kupwad Municipal Corporation (SMKC), Maharashtra, India.
- **Academic & Technology Partner**: Walchand College of Engineering (WCE), Sangli.
- **Governing Competition**: SMKC Civic Innovation Forum 2026 (Round 2 / Final Stage).
- **Target Deployment**: Dedicated on-premise SMKC server infrastructure governed by SMKC IT Department.

---

### 3. Core Architectural Principles
- **No Direct Frontend/Mobile Database Access**: All operations are mediated exclusively through the Node.js/Express REST API layer with strict JSON communication.
- **Database Portability & Oracle Migration Ready**: Developed on PostgreSQL using standard ANSI SQL, standard data types (UUID v4 strings, ISO-8601 timestamps, NUMERIC coordinates), without database-specific procedures, triggers, or PostGIS dependencies, guaranteeing seamless migration to **Oracle Database 12c**.
- **Defense-in-Depth Security**: Argon2id/bcrypt password hashing, short-lived JWT access tokens with rotating refresh tokens, Role-Based Access Control (RBAC), parameterized queries, strict input validation (Zod), and audited access.
- **Battery-Conscious Offline-Resilient Mobile Engine**: Android-first Flutter application utilizing native Android Foreground Service with continuous notification, local SQLite offline queue, and tamper-resistant timestamping.
