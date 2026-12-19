import 'package:shared_preferences/shared_preferences.dart';

enum AppEnvironment { development, staging, production }

class AppConfig {
  static const String appName = 'SMKC GeoPresence';
  static const String appVersion = '1.0.0';

  // Compile-time environment configuration:
  // flutter build apk --debug --dart-define=ENV=development --dart-define=API_BASE_URL=http://<WIFI_IP>:5001/api/v1
  static const String _envDefine = String.fromEnvironment('ENV', defaultValue: 'development');
  static const String _apiUrlDefine = String.fromEnvironment('API_BASE_URL', defaultValue: '');
  static const String _localWifiUrlDefine = String.fromEnvironment('LOCAL_WIFI_API_URL', defaultValue: '');

  static const String devBaseUrl = 'http://10.0.2.2:5001/api/v1';
  static const String usbLocalBaseUrl = 'http://127.0.0.1:5001/api/v1';
  static const String stagingBaseUrl = 'https://staging-geopresence.smkc.gov.in/api/v1';
  static const String prodBaseUrl = 'https://geopresence.smkc.gov.in/api/v1';

  static String get localWifiBaseUrl {
    if (_localWifiUrlDefine.isNotEmpty) return _localWifiUrlDefine;
    if (_apiUrlDefine.isNotEmpty &&
        !_apiUrlDefine.contains('10.0.2.2') &&
        !_apiUrlDefine.contains('127.0.0.1')) {
      return _apiUrlDefine;
    }
    return '';
  }

  static AppEnvironment get environment {
    switch (_envDefine.toLowerCase()) {
      case 'prod':
      case 'production':
        return AppEnvironment.production;
      case 'staging':
        return AppEnvironment.staging;
      case 'dev':
      case 'development':
      default:
        return AppEnvironment.development;
    }
  }

  static bool get isDevelopment => environment == AppEnvironment.development;
  static String get environmentLabel => environment.name.toUpperCase();

  static String _defaultBaseUrlForEnv() {
    if (_apiUrlDefine.isNotEmpty) return _apiUrlDefine;
    switch (environment) {
      case AppEnvironment.production:
        return prodBaseUrl;
      case AppEnvironment.staging:
        return stagingBaseUrl;
      case AppEnvironment.development:
        return devBaseUrl;
    }
  }

  static String baseUrl = _defaultBaseUrlForEnv();

  // Default Tracking & Geofence Parameters
  static const int defaultTrackingIntervalSeconds = 300; // 5 Minutes
  static const double minAccuracyThresholdMeters = 35.0;
  static const double geofenceToleranceMeters = 25.0;
  static const int offlineQueueMaxBatchSize = 50;

  static const String _prefBaseUrlKey = 'smkc_api_base_url';
  static const String _prefBuildDefineKey = 'smkc_api_build_define';

  static bool isValidBaseUrl(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty || trimmed.contains('<') || trimmed.contains('>')) {
      return false;
    }
    final uri = Uri.tryParse(trimmed);
    return uri != null &&
        (uri.scheme == 'http' || uri.scheme == 'https') &&
        uri.host.isNotEmpty;
  }

  static Future<void> loadSavedBaseUrl() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.reload();
      final saved = prefs.getString(_prefBaseUrlKey);
      final lastBuildDefine = prefs.getString(_prefBuildDefineKey);

      // Apply updated compile-time local testing URL automatically on new APK install
      if (_apiUrlDefine.isNotEmpty && lastBuildDefine != _apiUrlDefine) {
        baseUrl = _apiUrlDefine;
        await prefs.setString(_prefBaseUrlKey, baseUrl);
        await prefs.setString(_prefBuildDefineKey, _apiUrlDefine);
        return;
      }

      if (saved != null && saved.isNotEmpty) {
        // Migrate legacy port 5000 local URLs (macOS AirPlay conflict) to port 5001
        if (saved.contains(':5000/api/v1') &&
            (saved.contains('127.0.0.1') ||
                saved.contains('10.0.2.2') ||
                saved.contains('localhost'))) {
          baseUrl = _apiUrlDefine.isNotEmpty
              ? _apiUrlDefine
              : saved.replaceFirst(':5000/api/v1', ':5001/api/v1');
          await prefs.setString(_prefBaseUrlKey, baseUrl);
        } else {
          baseUrl = saved;
        }
      } else {
        baseUrl = _defaultBaseUrlForEnv();
      }
    } catch (_) {
      baseUrl = _defaultBaseUrlForEnv();
    }
  }

  static Future<void> setCustomBaseUrl(String url) async {
    final trimmed = url.trim().replaceAll(RegExp(r'/+$'), '');
    baseUrl = trimmed.isEmpty ? _defaultBaseUrlForEnv() : trimmed;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefBaseUrlKey, baseUrl);
      if (_apiUrlDefine.isNotEmpty) {
        await prefs.setString(_prefBuildDefineKey, _apiUrlDefine);
      }
    } catch (_) {}
  }

  static Future<void> resetBaseUrlToEnvironmentDefault() async {
    baseUrl = _defaultBaseUrlForEnv();
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_prefBaseUrlKey);
      if (_apiUrlDefine.isNotEmpty) {
        await prefs.setString(_prefBuildDefineKey, _apiUrlDefine);
      } else {
        await prefs.remove(_prefBuildDefineKey);
      }
    } catch (_) {}
  }
}
