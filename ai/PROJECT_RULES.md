# GeoPresence: Project Development Rules
## Mandatory Engineering Constraints for SMKC Civic Innovation Forum 2026

1. **Modular Architecture**: Never construct monolithic mega-files. Maintain strict separation of concerns across presentation, controllers, services, repositories, validators, and data access.
2. **Authentic Data Flow**: Never return mock or hardcoded statistics in production endpoints. All dashboard numbers, tracking coordinates, and reports must be derived dynamically from PostgreSQL.
3. **Zero Secret Leakage**: Database credentials, JWT secrets, and storage configurations must remain strictly in environment variables (`.env`). Never commit secrets to Git.
4. **Backend-Enforced Security & RBAC**: Never rely on frontend UI hiding for authorization. All API routes must enforce authentication middleware and strict RBAC validation.
5. **Strict Architectural Tiering**: Neither the Flutter mobile application nor the Next.js web dashboard may connect directly to the database. All interactions must proceed through `/api/v1/` REST endpoints.
6. **Empirical Verification**: Never claim a module or feature is complete without verifiable unit/integration tests and real execution logs.
7. **True Polygonal Geofencing**: Never substitute circular distance radiuses for municipal ward boundaries. All geofencing must evaluate against multi-point municipal boundary polygons.
8. **Immutability of GPS History**: Never overwrite, truncate, or update existing historical location records. All ingested GPS coordinates represent an immutable audit trail.
9. **Zero-Loss Offline Caching**: Never silently discard failed location updates. Mobile clients must persist location records in an offline queue with original capture timestamps and synchronize reliably upon network restoration.
10. **No Unapproved Third-Party Services**: Avoid external proprietary paid mapping APIs (Google Maps API, Mapbox billing). Utilize OpenStreetMap tiles, Leaflet, and standard mathematical ray-casting.
11. **Oracle Database 12c Portability**: Never introduce PostgreSQL-specific stored procedures, procedural PL/pgSQL triggers, proprietary SQL dialects, or PostGIS spatial extensions. Maintain standard ANSI SQL and repository abstraction.
12. **Technology Stack Preservation**: Adhere strictly to the mandated stack: Flutter (Dart) for mobile, Next.js (TypeScript + Tailwind) for web, Node.js + Express (TypeScript) for backend, and PostgreSQL/Oracle for database.
13. **Idempotency on Critical Mutations**: Enforce idempotency on attendance check-in and check-out to prevent duplicate billing or records caused by cellular retry storms.
14. **Active Documentation**: AI memory files in `ai/` and project documentation in `docs/` must be synchronized whenever architectural or schema decisions are modified.
