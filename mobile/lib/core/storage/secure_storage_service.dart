import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SecureStorageService {
  final FlutterSecureStorage _storage;

  SecureStorageService()
      : _storage = const FlutterSecureStorage(
          aOptions: AndroidOptions(encryptedSharedPreferences: true),
        );

  static const String _keyAccessToken = 'smkc_jwt_access';
  static const String _keyRefreshToken = 'smkc_jwt_refresh';
  static const String _keyUserData = 'smkc_user_profile';
  static const String _keyTrackingSessionId = 'smkc_active_tracking_session';

  Future<void> saveTokens({required String accessToken, required String refreshToken}) async {
    await _storage.write(key: _keyAccessToken, value: accessToken);
    await _storage.write(key: _keyRefreshToken, value: refreshToken);
  }

  Future<String?> getAccessToken() async {
    return await _storage.read(key: _keyAccessToken);
  }

  Future<String?> getRefreshToken() async {
    return await _storage.read(key: _keyRefreshToken);
  }

  Future<void> saveUserData(Map<String, dynamic> userMap) async {
    await _storage.write(key: _keyUserData, value: jsonEncode(userMap));
  }

  Future<Map<String, dynamic>?> getUserData() async {
    final str = await _storage.read(key: _keyUserData);
    if (str == null) return null;
    try {
      return jsonDecode(str) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  Future<void> saveActiveTrackingSession(String sessionId) async {
    await _storage.write(key: _keyTrackingSessionId, value: sessionId);
  }

  Future<String?> getActiveTrackingSession() async {
    return await _storage.read(key: _keyTrackingSessionId);
  }

  Future<void> clearAll() async {
    await _storage.deleteAll();
  }
}
