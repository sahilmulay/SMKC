# GeoPresence: Security & Data Privacy Guidelines
SMKC Civic Innovation Forum 2026 – Final Stage

### 1. Cryptography & Authentication
- **Password Storage**: Passwords hashed using `bcrypt` (work factor 12) or `argon2id` with cryptographically random per-user salts.
- **JWT Tokens**:
  - Access Token: Short-lived (15 minutes), signed with HMAC-SHA256 or RS256, carrying user ID and RBAC roles.
  - Refresh Token: Long-lived (7 days), stored securely in database table `user_sessions` as a SHA-256 hash.
  - Refresh Token Rotation: Every refresh call invalidates the old token and issues a new pair. Reuse of an invalidated token triggers automatic session revocation across all devices.
- **Client-Side Storage**: Access tokens stored in `flutter_secure_storage` (Android Keystore) on mobile and HTTP-only, SameSite Secure cookies on the web dashboard.

---

### 2. Role-Based Access Control (RBAC) Matrix
| Endpoint / Resource | SUPER_ADMIN | ADMIN | DEPARTMENT_OFFICER | SUPERVISOR | FIELD_EMPLOYEE |
|---|---|---|---|---|---|
| Manage Wards & Boundaries | Full | Full | Read-Only | Read-Only | Read-Only (Assigned) |
| Manage Employees & Assignments | Full | Full | Read (Dept) | Read (Ward) | None |
| Check-in / Check-out | None | None | None | None | Self |
| Continuous GPS Ingestion | None | None | None | None | Self (Active Session) |
| Live Field Presence Map | Full | Full | Filtered (Dept) | Filtered (Ward)| None |
| Authorize Geofence Violations | Full | Full | None | Ward Employees | None |
| Generate Official Reports | Full | Full | Filtered (Dept) | Filtered (Ward)| None |
| View Audit Logs | Full | None | None | None | None |

---

### 3. Continuous Tracking Ethics & Privacy
- **Duty-Bound Tracking**: Tracking executes strictly during an active attendance session (post check-in and prior to check-out).
- **Persistent Visibility**: Android foreground notification is permanently visible on the device status bar stating *"SMKC GeoPresence: Field tracking active for Ward [N]"*.
- **Mock Location Attestation**: When `is_mock` or `isFromMockProvider()` is detected by the Android Location API, it is recorded as a security risk flag in `location_history` without aborting tracking to preserve continuous evidence.
- **Zero Third-Party Leaks**: Official SMKC employee data, attendance selfies, and GPS coordinates are never sent to third-party public analytics or cloud AI APIs.

---

### 4. File Upload & Storage Hardening
- **MIME & Magic Bytes Verification**: Uploaded images validated for `image/jpeg` or `image/png` binary headers.
- **Integrity Attestation**: The backend calculates SHA-256 checksums of incoming photos and stores them in `attendance_photos.photo_hash`.
- **Private Storage**: Photos are stored outside web roots; images can only be retrieved via authenticated `/api/v1/photos/:id` endpoints with appropriate RBAC validation.
