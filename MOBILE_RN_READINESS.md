# SMKC GeoPresence — React Native (Expo) Rebuild Readiness (`mobile-rn`)

> **Important**: The existing Flutter application in `mobile/` remains intact and untouched as the reference/fallback implementation.

---

## 1. Setup Commands

```bash
cd /Users/sahilashokmulay/Desktop/SMKC/mobile-rn
npm install
```

### Verification Commands
```bash
npm run typecheck   # TypeScript check (tsc --noEmit)
npm test            # Jest unit tests
```

---

## 2. Expo Go Testing Instructions (Phase 1)

1. Start the local SMKC backend & web dashboard from the repository root:
   ```bash
   npm run start:local
   ```
2. Start Expo Go dev server:
   ```bash
   cd mobile-rn
   npx expo start
   ```
3. Open **Expo Go** on an Android phone (on the same Wi-Fi, or with tunnel `npx expo start --tunnel`) and scan the QR code.
4. On the Login screen, tap **Server URL** at the bottom to point to:
   - Local Wi-Fi: `http://<MAC_WIFI_IP>:5001/api/v1`
   - Or temporary Cloudflare Tunnel: `https://<tunnel>.trycloudflare.com/api/v1`

---

## 3. When a Development Build Is Required (Phase 2)

Expo Go **cannot** run native background foreground services or custom background location tasks reliably when the screen is locked.  
Phase 2 will use an **Expo Development Build** (`npx expo prebuild` / `eas build --profile development`) to add:
- Background GPS foreground service (`expo-task-manager` + `expo-location` background updates every 5 minutes)
- Local SQLite offline location queue (`expo-sqlite`)
- Persistent active-duty notification and clean teardown on checkout
- Battery optimization exemption prompts

---

## 4. Environment Variables & API Setup

| Variable | Description | Default |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_BASE_URL` | Optional API base URL override | Unconfigured (`""` — user configures on first launch) |

Backend contracts reused without modification:
- `POST /api/v1/auth/login`, `/auth/refresh`, `/auth/logout`, `GET /api/v1/auth/me`
- `GET /api/v1/attendance/today`, `POST /api/v1/attendance/check-in`, `POST /api/v1/attendance/check-out`
- `GET /api/v1/employees`, `GET /api/v1/tracking/live`
- Ward boundaries remain `DRAFT_POSITION_UNVERIFIED` with geofence penalties disabled.

---

## 5. Test Accounts (20-Ward Seed)

| Role | Username | Password |
| :--- | :--- | :--- |
| **Ward 5 Employee 1** | `emp_5` | `emp_5` |
| **Ward 5 Employee 2** | `emp_5_2` | `emp_5_2` |
| **Ward 5 Supervisor** | `supervisor_5` | `sup_5` |
| **Admin (Non-field)** | `admin` | `Admin@123` |

---

## 6. Feature Status

### Completed (Phase 1 — Expo Go)
- [x] Expo + TypeScript scaffold in `mobile-rn/`
- [x] Secure token storage (`expo-secure-store`) + automatic refresh rotation
- [x] Persisted Server URL configuration (Local Wi-Fi preset + custom Tunnel URL)
- [x] Role-aware navigation (`EmployeeDashboardScreen`, `SupervisorDashboardScreen`, `NonFieldRoleScreen`)
- [x] English, Marathi, and Kannada localization with persisted preference
- [x] White municipal UI (no gradients, high-contrast readable text, green Check-In, red Logout)
- [x] Rule-based `GuidanceEngine` + `NextStepGuidanceCard` with bundled MP3s (`expo-av`) + locale-checked `expo-speech` fallback + per-account mute
- [x] Live camera photo capture & foreground GPS Check-In / Check-Out flow (`expo-camera` + `expo-location`)

### Pending (Phase 2 — Development Build)
- [ ] Local SQLite offline location queue & retry sync
- [ ] Background 5-minute GPS foreground service
- [ ] Persistent duty tracking notification & checkout teardown
- [ ] Physical-device stress verification for background tracking & offline sync
