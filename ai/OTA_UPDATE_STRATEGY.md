# GeoPresence: Over-the-Air (OTA) & Application Update Architecture

### 1. Hybrid Update Architecture
GeoPresence employs a dual-tier hybrid update architecture designed to minimize field disruptions while maintaining strict municipal security standards:

```
                          Application Change Detected
                                      |
                     Is the change pure Dart code?
                                    /   \
                                  Yes    No (Native Android / Permissions / SDK)
                                  /       \
              Shorebird Code Push OTA       Full APK / AAB Distribution
              - Development Channel         - In-App Mandatory Update Prompt
              - Staging Channel             - Download from SMKC Secure Portal
              - Production Release          - Verification via SHA-256 Checksum
```

---

### 2. Tier 1: Flutter Dart Code Updates (Shorebird Code Push)
- **Scope**: UI modifications, business logic fixes, localization strings, validator adjustments, and API client updates.
- **Channels**:
  - `development`: Internal testing on developer builds.
  - `staging`: Validation by municipal supervisory panel on test devices.
  - `production`: Phased roll-out to active field employee devices.
- **Rollback Mechanism**: If the app crashes on launch after applying an OTA patch, Shorebird's automated rollback reverts to the base release instantly, notifying the remote telemetry endpoint.
- **Network Resilience**: OTA patches download asynchronously in the background and are applied cleanly upon subsequent app launch.

---

### 3. Tier 2: Native Android Updates (Full Binary Release)
- **Triggers**:
  - Modifications to `AndroidManifest.xml` (e.g. Android 14 foreground service types).
  - Background location service native plugin upgrades.
  - Hardware camera or biometric native interface changes.
  - Target Android SDK upgrades.
- **Workflow**:
  1. The app checks `/api/v1/config/version-check` during initialization.
  2. If `current_version < min_supported_version`, the app displays a non-dismissible modal with release notes and a direct download link to the signed SMKC APK.
  3. The user initiates download; Android Package Installer performs the update without losing local SQLite cached credentials.

---

### 4. Tier 3: Dynamic Remote Configuration
Managed via `/api/v1/config/mobile`:
- `gps_interval_seconds`: Target interval (default 300s / 5 mins; tunable to 180s in critical zones).
- `min_gps_accuracy_meters`: Threshold for acceptable GPS accuracy (default 35m).
- `geofence_tolerance_meters`: Boundary buffer to prevent GPS jitter alerts (default 25m).
- `offline_queue_batch_limit`: Maximum points per sync request (default 50).
- `maintenance_mode`: Boolean flag to display administrative maintenance announcements.
- `emergency_tracking_interval`: Configurable during severe civic emergency or flood monitoring.
