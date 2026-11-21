# GeoPresence: Database Setup & Migration Guide

### 1. Prerequisites
- **PostgreSQL**: Version 14, 15, or 16 installed locally or running in a Docker container.
- Alternatively, for automated unit tests, our Repository pattern includes an in-memory/embedded SQL database adapter ensuring 100% test isolation without requiring external network ports.
- **Node.js**: v20+ (Node.js v22 LTS is used).

---

### 2. Environment Configuration
Create a `.env` file in `backend/` using `backend/.env.example`:
```env
PORT=5000
NODE_ENV=development

# Database Configuration (PostgreSQL)
DB_HOST=localhost
DB_PORT=5432
DB_USER=smkc_user
DB_PASSWORD=smkc_secure_password
DB_NAME=geopresence_db
DB_SSL=false
DB_POOL_MIN=2
DB_POOL_MAX=20

# JWT Secrets
JWT_ACCESS_SECRET=smkc_geopresence_access_secret_key_2026_super_secure
JWT_REFRESH_SECRET=smkc_geopresence_refresh_secret_key_2026_super_secure
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_EXPIRATION=7d

# File Storage
UPLOAD_DIR=./uploads/attendance_photos
MAX_FILE_SIZE_BYTES=10485760 # 10MB
```

---

### 3. PostgreSQL Database Creation
If setting up a local PostgreSQL server:
```bash
# Connect to PostgreSQL as superuser
psql -U postgres

# Create database and application user
CREATE USER smkc_user WITH PASSWORD 'smkc_secure_password';
CREATE DATABASE geopresence_db OWNER smkc_user;
GRANT ALL PRIVILEGES ON DATABASE geopresence_db TO smkc_user;
```

---

### 4. Running Migrations & Seeding
From the `backend/` directory:
```bash
# Execute standard SQL migrations
npm run db:migrate

# Seed official Sangli-Miraj-Kupwad municipal wards, departments, and initial test accounts
npm run db:seed
```

---

### 5. Oracle Database 12c Migration Path
When deploying to SMKC's enterprise Oracle Database 12c infrastructure:
1. All table definitions use standard ANSI types (`VARCHAR2`, `NUMBER`, `TIMESTAMP`).
2. Run the provided Oracle conversion script `backend/src/database/migrations/oracle_12c_schema.sql`.
3. Switch backend database adapter to `oracle` mode via `DB_DIALECT=oracle` and configure `oracledb` connection pool.
4. Business logic, ray-casting point-in-polygon math, and tracking remain untouched in the Node.js service layer.
