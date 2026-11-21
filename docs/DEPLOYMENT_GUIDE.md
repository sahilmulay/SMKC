# GeoPresence: Production Deployment Guide
SMKC Civic Innovation Forum 2026 – Final Stage

This guide details the deployment architecture on approved **Sangli Miraj Kupwad Municipal Corporation (SMKC)** server infrastructure.

---

### 1. Architectural Architecture & Network Topology

```
[ Citizen / Field Devices / Web Browsers ]
                 │
                 ▼ (HTTPS / Port 443)
       ┌──────────────────┐
       │   Nginx Proxy    │ (SSL Termination, Rate Limiting & Gzip)
       └─────────┬────────┘
                 │
       ┌─────────┴─────────┐
       ▼                   ▼
┌──────────────┐    ┌──────────────┐
│ Next.js Web  │    │ Node Backend │ (PM2 / Systemd Cluster)
│ (Port 3000)  │    │ (Port 5000)  │
└──────────────┘    └──────┬───────┘
                           │ (TCP / Port 5432 or 1521)
                           ▼
              ┌──────────────────────────┐
              │ PostgreSQL / Oracle 12c  │ (Private Network Only)
              └──────────────────────────┘
```

---

### 2. Docker & Docker Compose Deployment

A containerized deployment file `docker-compose.yml` is provided at the repository root:

```yaml
version: '3.8'

services:
  db:
    image: postgres:16-alpine
    container_name: smkc_geopresence_postgres
    restart: always
    environment:
      POSTGRES_USER: smkc_user
      POSTGRES_PASSWORD: smkc_secure_password
      POSTGRES_DB: geopresence_db
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "127.0.0.1:5432:5432"

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: smkc_geopresence_backend
    restart: always
    environment:
      NODE_ENV: production
      PORT: 5000
      DB_DRIVER: postgres
      DB_HOST: db
      DB_USER: smkc_user
      DB_PASSWORD: smkc_secure_password
      DB_NAME: geopresence_db
      JWT_ACCESS_SECRET: ${JWT_ACCESS_SECRET}
      JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET}
    depends_on:
      - db
    ports:
      - "5000:5000"

  web:
    build:
      context: ./web
      dockerfile: Dockerfile
    container_name: smkc_geopresence_web
    restart: always
    environment:
      NODE_ENV: production
      NEXT_PUBLIC_API_URL: https://geopresence.smkc.gov.in/api/v1
    ports:
      - "3000:3000"

volumes:
  postgres_data:
```

---

### 3. Nginx Reverse Proxy Configuration

Place the following configuration in `/etc/nginx/sites-available/geopresence.smkc.gov.in`:

```nginx
server {
    listen 80;
    server_name geopresence.smkc.gov.in;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name geopresence.smkc.gov.in;

    ssl_certificate /etc/ssl/certs/smkc_geopresence.crt;
    ssl_certificate_key /etc/ssl/private/smkc_geopresence.key;

    # Next.js Web Administration Portal
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Node.js REST API Backend
    location /api/v1/ {
        proxy_pass http://127.0.0.1:5000/api/v1/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Upload size for high-resolution attendance selfies
        client_max_body_size 15M;
    }
}
```

---

### 4. Oracle Database 12c Enterprise Migration

When connecting to SMKC's corporate Oracle Database 12c infrastructure:
1. Execute `backend/src/database/migrations/oracle_12c_schema.sql` on the Oracle schema.
2. In `backend/.env`:
   ```env
   DB_DRIVER=oracle
   DB_HOST=oracle12c.smkc.internal
   DB_PORT=1521
   DB_NAME=SMKCORCL
   DB_USER=GEOPRESENCE_APP
   DB_PASSWORD=SecureOraclePassword
   ```
3. Restart the backend service. All ray-casting point-in-polygon calculations, tracking session lifecycle, and photo integrity hashing remain handled by Node.js.
