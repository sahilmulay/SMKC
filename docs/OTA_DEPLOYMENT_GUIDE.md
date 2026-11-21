# GeoPresence: Over-the-Air (OTA) & Application Update Guide
## SMKC Civic Innovation Forum 2026 – Final Stage

---

### 1. Hybrid Update Architecture Overview
GeoPresence employs a hybrid update architecture distinguishing between pure Dart UI/logic patches and native Android binary updates.

| Update Type | Mechanism | Channels | Distribution |
|---|---|---|---|
| **Dart Code Patches** | Shorebird Code Push | `development`, `staging`, `production` | Over-the-Air (OTA) background download |
| **Native Android Changes** | Signed APK / AAB | `production` | SMKC Enterprise Portal / In-App Notification |
| **System Parameters** | Remote Configuration API | Dynamic | Backend REST API `/config/mobile` |

---

### 2. Tier 1: Flutter Dart Code Updates (Shorebird Code Push)

#### 2.1 Shorebird Architecture & Prerequisites
- **Tool**: Shorebird CLI (`shorebird`).
- **Compatibility**: Compatible with Flutter 3.19+ and Android API 23+.
- **Network Dependency**: Connects to Shorebird patch distribution servers via HTTPS.

#### 2.2 Releasing a Base Binary
When creating an initial release:
```bash
# Navigate to mobile project directory
cd mobile

# Initialize Shorebird (first-time configuration)
shorebird init

# Build release APK for Android
shorebird release android
```

#### 2.3 Deploying an OTA Patch
For eligible Dart code changes (e.g. UI enhancements, text/label corrections, validator adjustments):
```bash
# Deploy to Development Channel
shorebird patch android --channel=development

# Deploy to Staging Channel (Verified by SMKC supervisors)
shorebird patch android --channel=staging

# Promote to Production Release
shorebird patch android --channel=production
```

#### 2.4 Automated Rollback Procedure
If an installed patch encounters a fatal crash during application startup:
1. Shorebird detects crash loops automatically.
2. The patch is rolled back immediately to the base release binary.
3. Telemetry is transmitted to the remote server to notify administrators.

---

### 3. Tier 2: Native Android Binary Releases

Native changes **cannot** and **must not** be delivered as Dart OTA patches:
- Additions or modifications to `AndroidManifest.xml` (e.g. Android 14 location foreground service permissions).
- Upgrades to native Android background service plugins.
- Android SDK version target updates.

#### Workflow for Mandatory Full Binary Updates:
1. Increment `version` in `mobile/pubspec.yaml` (e.g. `1.1.0+2`).
2. Build signed production APK:
   ```bash
   cd mobile
   flutter build apk --release
   ```
3. Upload the APK to the secure SMKC internal repository (`https://smkc.gov.in/downloads/geopresence-release.apk`).
4. Update `APP_MIN_SUPPORTED_VERSION=1.1.0` in the backend `.env` configuration.
5. When older mobile clients contact `/api/v1/config/version-check`, the app detects `mandatoryUpdate: true` and presents a non-dismissible dialog directing the employee to download and install the update.

---

### 4. Tier 3: Dynamic Remote Configuration

Dynamic parameters can be adjusted in real time without recompilation via `backend/.env`:
- `TRACKING_INTERVAL_SECONDS`: Adjust GPS recording frequency (default: 300s / 5 mins).
- `MIN_GPS_ACCURACY_METERS`: Threshold for acceptable GPS fix (default: 35.0m).
- `GEOFENCE_TOLERANCE_METERS`: Border tolerance buffer to prevent false-alarm jitter (default: 25.0m).
- `MAINTENANCE_MODE`: Boolean flag to signal temporary civic server maintenance.
