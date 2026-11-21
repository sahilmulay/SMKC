class AppConfig {
  static const String appName = 'SMKC GeoPresence';
  static const String appVersion = '1.0.0';

  // Base API configuration (Supports emulator 10.0.2.2 and local network IP)
  static String baseUrl = 'http://10.0.2.2:5000/api/v1';

  // Default Tracking & Geofence Parameters
  static const int defaultTrackingIntervalSeconds = 300; // 5 Minutes
  static const double minAccuracyThresholdMeters = 35.0;
  static const double geofenceToleranceMeters = 25.0;
  static const int offlineQueueMaxBatchSize = 50;

  static void setCustomBaseUrl(String url) {
    baseUrl = url;
  }
}
