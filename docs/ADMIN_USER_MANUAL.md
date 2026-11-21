# GeoPresence: Administrative Portal User Manual
## Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026

---

### 1. System Access & Roles
The GeoPresence Administration Portal is accessible via any modern desktop or tablet web browser at `https://geopresence.smkc.gov.in` (or `http://localhost:3000` in development).

Role-Based Permissions:
- **SUPER_ADMIN**: Full municipal system oversight, administrator management, and audit logs.
- **ADMIN**: Employee registration, permanent ward assignments, ward boundary configuration, and reporting.
- **DEPARTMENT_OFFICER**: Department-specific attendance and presence monitoring.
- **SUPERVISOR**: Ward-specific live tracking, employee movement trails, and geofence exception review.

---

### 2. Overview Dashboard
The Overview page delivers real-time key performance indicators (KPIs) derived directly from live database records:
- **Total Field Staff**: Count of registered municipal employees.
- **Present Today**: Employees who have checked in today.
- **Actively Tracking**: Personnel with active duty tracking sessions.
- **Inside Assigned Ward**: Personnel currently verified within their designated boundary polygon.
- **Outside Assigned Ward**: Personnel currently detected outside their assigned ward.
- **Total Geofence Events**: Aggregate exit and re-entry events.

---

### 3. Live GIS Tracking Map
1. Click **Live GIS Tracking** in the left navigation sidebar.
2. The map displays the official municipal boundaries of Sangli, Miraj, and Kupwad rendered as blue polygons over OpenStreetMap tiles.
3. Active personnel appear as circular markers:
   - **Green Marker**: Employee is inside their assigned ward boundary.
   - **Red Marker**: Employee is outside their assigned ward boundary.
4. Click on any employee marker to view their name, code, designation, GPS accuracy radius, and last update timestamp.
5. Click **Replay Movement Trail** in the sidebar to render the employee's chronological breadcrumb route across the municipal map.
6. Use the top filters to isolate staff by **Municipal Ward** or **Department**, or search by employee name.

---

### 4. Employee Management & Permanent Ward Transfers
1. Click **Employees & Wards** in the sidebar.
2. To register a new worker, click **Add Municipal Employee** (Admin only). Fill in official code, designation, department, and permanent ward.
3. **Permanent Ward Transfer**:
   - Locate the employee in the directory.
   - Click **Transfer Ward**.
   - Select the target municipal ward and enter official justification notes (e.g. administrative order number).
   - Click **Confirm Permanent Transfer**. The system atomically deactivates the previous assignment and designates the new active ward.
4. Click **History** to view the chronological log of all historical ward postings for an employee.

---

### 5. Municipal Ward & Polygon Configuration
1. Click **Municipal Wards** in the sidebar.
2. View all municipal divisions, area in sq. km, and active staff counts.
3. Click **Configure Polygon** to review or update the ordered GPS vertices forming the boundary polygon.

---

### 6. Geofence Breaches & Supervisor Exceptions
1. Click **Geofence Breaches** in the sidebar.
2. Review incidents where employees exited their assigned municipal boundaries during working hours.
3. To authorize an exception (e.g. employee sent on official municipal duty outside their ward):
   - Click **Authorize**.
   - Enter supervisor review notes and justification.
   - Click **Sign Off & Authorize**. The event is permanently marked as resolved and audited.

---

### 7. Official Reporting & Document Exports
1. Click **Official Reports** in the sidebar.
2. Select your desired date range, department, or municipal ward filters.
3. Preview the matching attendance records in the live table.
4. Choose an export format:
   - **Export Attendance PDF**: Downloads a certified SMKC municipal document with official headers, summary statistics, formatted tables, and page numbers.
   - **Export Excel (.xlsx)**: Downloads a multi-worksheet workbook with styled columns, auto-formatting, and separate sheets for Attendance and Geofence Violations.
   - **Violations PDF**: Downloads a dedicated report of all out-of-ward movement incidents.
