# GeoPresence: System Architecture Document

```
+-----------------------------------------------------------------------------------+
|                                PRESENTATION TIER                                  |
|                                                                                   |
|   +------------------------------------+   +----------------------------------+   |
|   |       Flutter Mobile App           |   |       Next.js Web Admin          |   |
|   | (Field Employees & Supervisors)    |   | (Administrators & Dept Officers) |   |
|   |  - Android Foreground Tracking Svc |   |  - Responsive Desktop & Tablet   |   |
|   |  - Live Camera Capture (No Gallery)|   |  - OpenStreetMap / Leaflet Maps  |   |
|   |  - SQLite Offline Location Queue   |   |  - Real-Time Live Monitoring     |   |
|   |  - Riverpod State Management       |   |  - PDF / Excel Report Viewer     |   |
|   +-----------------+------------------+   +-----------------+----------------+   |
+---------------------|----------------------------------------|--------------------+
                      | HTTPS / REST (JSON)                    | HTTPS / REST (JSON)
                      +-------------------+--------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                               APPLICATION TIER                                    |
|                       Node.js + Express + TypeScript                              |
|                                                                                   |
|  +-------------------+  +-------------------+  +-------------------------------+  |
|  |   Security / Auth |  |  Business Engine  |  |      Specialized Modules      |  |
|  |  - JWT + Rotation |  |  - Attendance FSM |  |  - Point-in-Polygon Engine    |  |
|  |  - RBAC Guard     |  |  - Assignment FSM |  |  - GPS Jitter Filter          |  |
|  |  - Rate Limiter   |  |  - Audit Dispatch |  |  - PDFKit / ExcelJS Generator |  |
|  |  - Zod Validation |  |  - Photo Hasher   |  |  - Remote Config Engine       |  |
|  +-------------------+  +-------------------+  +-------------------------------+  |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  |                  DATA ACCESS LAYER / REPOSITORY PATTERN                     |  |
|  |  - Clean Interface Contracts (IUserRepository, IAttendanceRepository, etc.) |  |
|  |  - Portable ANSI SQL Execution (Parameterized, No Stored Procedures)        |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                                 STORAGE TIER                                      |
|                                                                                   |
|    +----------------------------------+    +----------------------------------+   |
|    |     PostgreSQL (Development)     |    |   Secure Object/File Storage     |   |
|    |   - 17 Portable Relational Tables|    |   - SHA-256 Hashed Attendance    |   |
|    |   - Prepared for Oracle 12c Migr.|    |     Photographs                  |   |
|    |   - Standard NUMERIC Geo Data    |    |   - Private Access Mediation     |   |
|    +----------------------------------+    +----------------------------------+   |
+-----------------------------------------------------------------------------------+
```

---

### Architectural Highlights

1. **Ray-Casting Point-in-Polygon Engine**:
   - Geofencing is computed in the Node.js application layer using an optimized ray-casting algorithm.
   - For any given GPS coordinate $(x, y)$, a horizontal ray is cast to infinity, counting intersections with each edge of the ordered ward polygon vertices $(v_i, v_{i+1})$. An odd number of intersections indicates the point is inside the polygon.
   - GPS Jitter Tolerance: A boundary buffer is applied; readings with high uncertainty radius (`accuracy > 30m`) are flagged as `UNCERTAIN` rather than false-positive violations.

2. **Attendance State Machine (FSM)**:
   - Validates that an employee has an active permanent ward assignment.
   - Verifies that check-in occurs within the assigned polygon boundary (or flags as outside based on admin policy).
   - Generates an active tracking session.
   - Check-out terminates the active session and computes duty hours.

3. **Continuous Background Tracking Engine**:
   - On Android, the tracking service executes as an Android Foreground Service with a persistent, non-dismissible notification.
   - Polling occurs every 5 minutes.
   - If the network is unavailable, locations are saved locally in SQLite with original hardware timestamps.
   - Batch upload synchronizes offline points while preserving capture timestamps vs. server receipt timestamps.
