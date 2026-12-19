import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SavedCredential {
  final String username;
  final String password;
  final String? fullName;
  final String? role;

  const SavedCredential({
    required this.username,
    required this.password,
    this.fullName,
    this.role,
  });

  Map<String, dynamic> toJson() => {
        'username': username,
        'password': password,
        'fullName': fullName,
        'role': role,
      };

  factory SavedCredential.fromJson(Map<String, dynamic> json) {
    return SavedCredential(
      username: json['username']?.toString() ?? '',
      password: json['password']?.toString() ?? '',
      fullName: json['fullName']?.toString(),
      role: json['role']?.toString(),
    );
  }
}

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
  static const String _keySavedCredentials = 'smkc_saved_credentials';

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

  /// Persists username and password in Android Keystore-backed encrypted storage
  /// independently of session tokens so logout never discards saved login credentials.
  Future<void> saveCredential({
    required String username,
    required String password,
    String? fullName,
    String? role,
  }) async {
    final cleanUser = username.trim();
    if (cleanUser.isEmpty || password.isEmpty) return;

    final existing = await getSavedCredentials();
    final updated = <SavedCredential>[
      SavedCredential(
        username: cleanUser,
        password: password,
        fullName: fullName,
        role: role,
      ),
      ...existing.where((item) => item.username != cleanUser),
    ];
    final capped = updated.take(10).map((e) => e.toJson()).toList();
    await _storage.write(key: _keySavedCredentials, value: jsonEncode(capped));
  }

  Future<List<SavedCredential>> getSavedCredentials() async {
    final raw = await _storage.read(key: _keySavedCredentials);
    if (raw == null || raw.isEmpty) return const [];
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! List) return const [];
      return decoded
          .whereType<Map>()
          .map((m) => SavedCredential.fromJson(Map<String, dynamic>.from(m)))
          .where((c) => c.username.isNotEmpty && c.password.isNotEmpty)
          .toList();
    } catch (_) {
      return const [];
    }
  }

  Future<void> removeSavedCredential(String username) async {
    final existing = await getSavedCredentials();
    final filtered = existing.where((c) => c.username != username).map((e) => e.toJson()).toList();
    await _storage.write(key: _keySavedCredentials, value: jsonEncode(filtered));
  }

  /// Clears active session tokens/profile/tracking state while preserving saved credentials.
  Future<void> clearAll() async {
    await _storage.delete(key: _keyAccessToken);
    await _storage.delete(key: _keyRefreshToken);
    await _storage.delete(key: _keyUserData);
    await _storage.delete(key: _keyTrackingSessionId);
  }
}
