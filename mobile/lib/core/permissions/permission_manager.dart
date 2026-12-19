import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:geolocator/geolocator.dart';
import '../config/app_config.dart';

enum LocationServiceStatus {
  ready,
  serviceDisabled,
  permissionDenied,
  permissionDeniedForever,
  timeout,
  poorAccuracy,
  error,
}

class LocationFetchResult {
  final LocationServiceStatus status;
  final Position? position;
  final String? errorMessage;

  LocationFetchResult({
    required this.status,
    this.position,
    this.errorMessage,
  });

  bool get isSuccess => status == LocationServiceStatus.ready && position != null;
}

class AppPermissionSnapshot {
  final bool locationServiceEnabled;
  final LocationPermission locationPermission;
  final bool notificationsEnabled;
  final bool ignoringBatteryOptimizations;

  const AppPermissionSnapshot({
    required this.locationServiceEnabled,
    required this.locationPermission,
    required this.notificationsEnabled,
    required this.ignoringBatteryOptimizations,
  });

  bool get hasForegroundLocation =>
      locationPermission == LocationPermission.whileInUse ||
      locationPermission == LocationPermission.always;

  bool get hasBackgroundLocation => locationPermission == LocationPermission.always;

  bool get allReadyForTracking =>
      locationServiceEnabled &&
      hasBackgroundLocation &&
      notificationsEnabled &&
      ignoringBatteryOptimizations;
}

class PermissionManager {
  static const MethodChannel _nativeChannel = MethodChannel('in.gov.smkc.geopresence/native');

  /// Inspects all Android runtime requirements for GeoPresence tracking.
  static Future<AppPermissionSnapshot> checkAllPermissions() async {
    bool serviceEnabled = false;
    LocationPermission locPerm = LocationPermission.denied;
    try {
      serviceEnabled = await Geolocator.isLocationServiceEnabled();
      locPerm = await Geolocator.checkPermission();
    } catch (_) {}

    bool notifEnabled = true;
    try {
      final androidNotif = FlutterLocalNotificationsPlugin()
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      if (androidNotif != null) {
        notifEnabled = await androidNotif.areNotificationsEnabled() ?? true;
      }
    } catch (_) {}

    bool ignoringBattery = true;
    try {
      ignoringBattery =
          await _nativeChannel.invokeMethod<bool>('isIgnoringBatteryOptimizations') ?? true;
    } catch (_) {
      ignoringBattery = true;
    }

    return AppPermissionSnapshot(
      locationServiceEnabled: serviceEnabled,
      locationPermission: locPerm,
      notificationsEnabled: notifEnabled,
      ignoringBatteryOptimizations: ignoringBattery,
    );
  }

  static Future<LocationPermission> requestForegroundLocation() async {
    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    return permission;
  }

  /// On Android 10+, requesting background location ("Allow all the time") requires
  /// whileInUse to be granted first, and then requesting again or opening App Settings.
  static Future<LocationPermission> requestBackgroundLocation() async {
    LocationPermission perm = await requestForegroundLocation();
    if (perm == LocationPermission.whileInUse) {
      perm = await Geolocator.requestPermission();
      if (perm != LocationPermission.always) {
        await openAppSettings();
      }
    } else if (perm == LocationPermission.deniedForever) {
      await openAppSettings();
    }
    return perm;
  }

  static Future<bool> requestNotificationPermission() async {
    try {
      final androidNotif = FlutterLocalNotificationsPlugin()
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      if (androidNotif != null) {
        return await androidNotif.requestNotificationsPermission() ?? true;
      }
    } catch (_) {}
    return true;
  }

  static Future<bool> requestBatteryOptimizationExemption() async {
    try {
      return await _nativeChannel.invokeMethod<bool>('requestIgnoreBatteryOptimizations') ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<void> openLocationSettings() async {
    await Geolocator.openLocationSettings();
  }

  static Future<void> openAppSettings() async {
    try {
      final opened = await _nativeChannel.invokeMethod<bool>('openAppSettings');
      if (opened == true) return;
    } catch (_) {}
    await Geolocator.openAppSettings();
  }

  /// Verifies location services and permissions, returning descriptive status.
  static Future<LocationServiceStatus> checkLocationPermission() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      return LocationServiceStatus.serviceDisabled;
    }

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied) {
        return LocationServiceStatus.permissionDenied;
      }
    }

    if (permission == LocationPermission.deniedForever) {
      return LocationServiceStatus.permissionDeniedForever;
    }

    return LocationServiceStatus.ready;
  }

  /// Fetches current high-accuracy GPS position with timeout and accuracy validation.
  static Future<LocationFetchResult> getCurrentPositionDetailed({
    Duration timeout = const Duration(seconds: 15),
    bool enforceAccuracy = false,
  }) async {
    try {
      final permStatus = await checkLocationPermission();
      if (permStatus != LocationServiceStatus.ready) {
        return LocationFetchResult(
          status: permStatus,
          errorMessage: getErrorMessage(permStatus),
        );
      }

      Position? position;
      try {
        position = await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high,
          timeLimit: const Duration(seconds: 6),
        );
      } catch (_) {
        position = await Geolocator.getLastKnownPosition();
      }

      position ??= await Geolocator.getLastKnownPosition();

      if (position == null) {
        return LocationFetchResult(
          status: LocationServiceStatus.timeout,
          errorMessage: getErrorMessage(LocationServiceStatus.timeout),
        );
      }

      if (enforceAccuracy && position.accuracy > AppConfig.minAccuracyThresholdMeters) {
        return LocationFetchResult(
          status: LocationServiceStatus.poorAccuracy,
          position: position,
          errorMessage:
              'GPS accuracy (±${position.accuracy.toStringAsFixed(1)}m) exceeds municipal threshold (±${AppConfig.minAccuracyThresholdMeters}m). Please move outdoors for clear sky view.',
        );
      }

      return LocationFetchResult(
        status: LocationServiceStatus.ready,
        position: position,
      );
    } catch (e) {
      return LocationFetchResult(
        status: LocationServiceStatus.error,
        errorMessage: 'Failed to acquire GPS fix: ${e.toString()}',
      );
    }
  }

  static Future<bool> checkAndRequestLocationPermission() async {
    final status = await checkLocationPermission();
    return status == LocationServiceStatus.ready;
  }

  static Future<Position?> getCurrentPosition() async {
    final result = await getCurrentPositionDetailed();
    return result.position;
  }

  static String getErrorMessage(LocationServiceStatus status) {
    switch (status) {
      case LocationServiceStatus.serviceDisabled:
        return 'Device GPS / Location services are turned OFF. Please enable Location in quick settings.';
      case LocationServiceStatus.permissionDenied:
        return 'Location permission was denied. GeoPresence requires GPS access for verified attendance.';
      case LocationServiceStatus.permissionDeniedForever:
        return 'Location permission is permanently denied. Grant access in Android App Settings.';
      case LocationServiceStatus.poorAccuracy:
        return 'GPS accuracy is insufficient. Please step into an open area with clear sky view.';
      case LocationServiceStatus.timeout:
        return 'Timed out waiting for GPS satellite fix. Ensure GPS is enabled outdoors.';
      case LocationServiceStatus.error:
        return 'An error occurred while accessing device location.';
      case LocationServiceStatus.ready:
        return 'Location service is ready.';
    }
  }
}
