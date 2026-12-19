import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/network/api_client.dart';
import '../../../core/services/background_tracking_service.dart';
import '../../../core/storage/offline_queue_db.dart';
import '../../../core/storage/secure_storage_service.dart';

class AuthState {
  final bool isAuthenticated;
  final bool isLoading;
  final bool isOfflineSession;
  final Map<String, dynamic>? user;
  final String? errorCode;
  final String? errorMessage;

  AuthState({
    required this.isAuthenticated,
    required this.isLoading,
    this.isOfflineSession = false,
    this.user,
    this.errorCode,
    this.errorMessage,
  });

  bool get isFieldEmployee {
    if (!isAuthenticated || user == null) return false;
    final roles = (user!['roles'] as List?)?.map((e) => e.toString()).toList() ?? [];
    return roles.contains('FIELD_EMPLOYEE') && user!['employee'] != null;
  }

  bool get isSupervisor {
    if (!isAuthenticated || user == null || isFieldEmployee) return false;
    return roles.contains('SUPERVISOR');
  }

  bool get hasEmployeeProfile =>
      isAuthenticated &&
      user != null &&
      user!['employee'] != null &&
      (roles.contains('FIELD_EMPLOYEE') || roles.contains('SUPERVISOR'));

  List<String> get roles =>
      (user?['roles'] as List?)?.map((e) => e.toString()).toList() ?? const [];

  factory AuthState.initial() => AuthState(isAuthenticated: false, isLoading: true);

  AuthState copyWith({
    bool? isAuthenticated,
    bool? isLoading,
    bool? isOfflineSession,
    Map<String, dynamic>? user,
    bool clearUser = false,
    String? errorCode,
    String? errorMessage,
  }) {
    return AuthState(
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      isLoading: isLoading ?? this.isLoading,
      isOfflineSession: isOfflineSession ?? this.isOfflineSession,
      user: clearUser ? null : (user ?? this.user),
      errorCode: errorCode,
      errorMessage: errorMessage,
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  final Ref _ref;
  final ApiClient _apiClient;
  final SecureStorageService _storage;
  StreamSubscription<String>? _sessionExpiredSub;

  AuthNotifier(
    this._ref, {
    ApiClient? apiClient,
    SecureStorageService? storage,
  })  : _apiClient = apiClient ?? ApiClient(),
        _storage = storage ?? SecureStorageService(),
        super(AuthState.initial()) {
    _sessionExpiredSub = ApiClient.sessionExpiredStream.listen((reason) async {
      await _purgeUserSessionData();
      state = AuthState(
        isAuthenticated: false,
        isLoading: false,
        errorCode: 'UNAUTHORIZED',
        errorMessage: reason,
      );
    });
    checkSession();
  }

  @override
  void dispose() {
    _sessionExpiredSub?.cancel();
    super.dispose();
  }

  /// Completely wipes employee-specific state, tracking service, offline queue, and cached attendance
  /// while preserving user language preferences and configured API URL.
  Future<void> _purgeUserSessionData() async {
    await BackgroundTrackingService.stopTracking();
    await BackgroundTrackingService.clearNativeQueue();
    try {
      await OfflineQueueDb().clearAll();
    } catch (_) {}
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove('smkc_today_record');
      await prefs.remove(BackgroundTrackingService.prefTrackingActive);
      await prefs.remove(BackgroundTrackingService.prefTrackingWard);
      await prefs.remove(BackgroundTrackingService.prefLastSyncTime);
      await prefs.remove(BackgroundTrackingService.prefLastSyncStatus);
    } catch (_) {}
    await _storage.clearAll();
  }

  Future<void> _applyRoleLanguage(Map<String, dynamic> user) async {
    final uid = user['id']?.toString() ?? '';
    final roles = (user['roles'] as List?)?.map((e) => e.toString()).toList() ?? [];
    final isField = roles.contains('FIELD_EMPLOYEE') && user['employee'] != null;
    if (uid.isNotEmpty) {
      await _ref.read(languageProvider.notifier).applyUserPreference(
            userId: uid,
            isFieldEmployee: isField,
          );
    }
  }

  Future<void> checkSession() async {
    final token = await _storage.getAccessToken();
    if (token == null) {
      state = state.copyWith(isAuthenticated: false, isLoading: false, clearUser: true);
      return;
    }

    try {
      final me = await _apiClient.getMe();
      await _storage.saveUserData(me);
      await _applyRoleLanguage(me);
      state = state.copyWith(
        isAuthenticated: true,
        isLoading: false,
        isOfflineSession: false,
        user: me,
      );
    } on DioException catch (e) {
      final code = e.response?.statusCode;
      if (code == 401 || code == 403) {
        await _purgeUserSessionData();
        state = AuthState(
          isAuthenticated: false,
          isLoading: false,
          errorCode: 'UNAUTHORIZED',
          errorMessage: 'Session expired. Please sign in again.',
        );
      } else {
        final cachedUser = await _storage.getUserData();
        if (cachedUser != null) {
          await _applyRoleLanguage(cachedUser);
          state = state.copyWith(
            isAuthenticated: true,
            isLoading: false,
            isOfflineSession: true,
            user: cachedUser,
          );
        } else {
          state = state.copyWith(isAuthenticated: false, isLoading: false, clearUser: true);
        }
      }
    } catch (_) {
      final cachedUser = await _storage.getUserData();
      if (cachedUser != null) {
        await _applyRoleLanguage(cachedUser);
        state = state.copyWith(
          isAuthenticated: true,
          isLoading: false,
          isOfflineSession: true,
          user: cachedUser,
        );
      } else {
        state = state.copyWith(isAuthenticated: false, isLoading: false, clearUser: true);
      }
    }
  }

  Future<bool> login(String username, String password) async {
    state = state.copyWith(isLoading: true, errorCode: null, errorMessage: null);
    // Clear any leftover employee/tracking state before establishing a new user session
    await _purgeUserSessionData();

    try {
      final data = await _apiClient.login(username, password);
      await _storage.saveTokens(
        accessToken: data['accessToken'],
        refreshToken: data['refreshToken'],
      );
      final userMap = data['user'] as Map<String, dynamic>;
      await _storage.saveUserData(userMap);
      await _storage.saveCredential(
        username: username,
        password: password,
        fullName: userMap['fullName']?.toString(),
        role: (userMap['roles'] as List?)?.isNotEmpty == true
            ? userMap['roles'][0].toString()
            : null,
      );
      await _applyRoleLanguage(userMap);

      state = state.copyWith(
        isAuthenticated: true,
        isLoading: false,
        isOfflineSession: false,
        user: userMap,
      );
      return true;
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        clearUser: true,
        errorCode: ApiClient.extractErrorCode(e),
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }

  Future<void> logout() async {
    final rt = await _storage.getRefreshToken();
    if (rt != null) {
      await _apiClient.logout(rt);
    }
    await _purgeUserSessionData();
    state = AuthState(isAuthenticated: false, isLoading: false);
  }

  Future<List<SavedCredential>> getSavedCredentials() async {
    return await _storage.getSavedCredentials();
  }

  Future<void> removeSavedCredential(String username) async {
    await _storage.removeSavedCredential(username);
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(ref);
});
