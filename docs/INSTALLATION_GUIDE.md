# GeoPresence: Local Installation & Developer Setup Guide
Sangli Miraj Kupwad Municipal Corporation (SMKC) Civic Innovation Forum 2026

---

### 1. Prerequisites
- **Operating System**: macOS, Linux (Ubuntu 20.04+), or Windows 10/11 with WSL2.
- **Node.js**: v20.x or v22.x LTS.
- **Database**: PostgreSQL 14/15/16 (or embedded zero-setup SQLite fallback).
- **Mobile Development**: Flutter 3.19+ and Android Studio with Android SDK 34.

---

### 2. Monorepo Setup

```bash
# Clone the repository
git clone https://github.com/smkc-civic/geopresence.git
cd SMKC

# Install backend dependencies
cd backend
npm install

# Install web dashboard dependencies
cd ../web
npm install
```

---

### 3. Database Migration & Master Seeding

From the `backend/` directory:
```bash
cd backend

# Execute database schema migrations (creates all 17 tables)
npm run db:migrate

# Seed official SMKC master data (Wards 1-4 with polygons, departments, test users)
npm run db:seed
```

---

### 4. Running the Backend Service

```bash
cd backend
npm run dev
```
The REST API will start on `http://localhost:5000`.
Health check endpoint: `http://localhost:5000/health`.

---

### 5. Running the Web Administration Dashboard

```bash
cd web
npm run dev
```
Open your browser and navigate to `http://localhost:3000`.

---

### 6. Running the Flutter Mobile Application

```bash
cd mobile

# Fetch Flutter packages
flutter pub get

# Run on Android device or emulator
flutter run
```
*Note for Android Emulator*: The mobile app default configuration points to `http://10.0.2.2:5000/api/v1` to seamlessly reach your host machine's Node.js backend.

---

### 7. Pre-Seeded Demonstration Accounts

| Role | Username | Password | Purpose |
|---|---|---|---|
| **SUPER_ADMIN** | `superadmin` | `Admin@123` | Full municipal system administration |
| **ADMIN** | `admin` | `Admin@123` | Staff, departments, wards, and report generation |
| **DEPARTMENT_OFFICER**| `officer_swm` | `Officer@123` | SWM Department presence & reports |
| **SUPERVISOR** | `sup_sangli` | `Supervisor@123`| Sangli Wards 1 & 2 live monitoring & violation review |
| **SUPERVISOR** | `sup_miraj` | `Supervisor@123`| Miraj Wards 3 & 4 live monitoring |
| **FIELD_EMPLOYEE** | `emp_rahul` | `Field@123` | Permanent Ward 1 (Sanitation Inspector) |
| **FIELD_EMPLOYEE** | `emp_amit` | `Field@123` | Permanent Ward 2 (Water Supply Technician) |
| **FIELD_EMPLOYEE** | `emp_suresh` | `Field@123` | Permanent Ward 3 (Health Officer) |
| **FIELD_EMPLOYEE** | `emp_priya` | `Field@123` | Permanent Ward 4 (Roads Maintenance) |
