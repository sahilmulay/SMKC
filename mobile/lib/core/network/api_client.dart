import 'dart:async';
import 'dart:io';
import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../storage/secure_storage_service.dart';

class ApiClient {
  late final Dio dio;
  final SecureStorageService _storage;

  // Broadcast stream notifying AuthNotifier whenever refresh tokens fail permanently
  static final StreamController<String> _sessionExpiredController =
      StreamController<String>.broadcast();
  static Stream<String> get sessionExpiredStream => _sessionExpiredController.stream;

  // Mutex preventing concurrent refresh calls when parallel requests receive 401
  Future<bool>? _activeRefreshFuture;

  ApiClient({SecureStorageService? storage})
      : _storage = storage ?? SecureStorageService() {
    dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.baseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 20),
        headers: {
          'Accept': 'application/json',
        },
      ),
    );

    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          // Ensure baseUrl always reflects active AppConfig
          options.baseUrl = AppConfig.baseUrl;
          final token = await _storage.getAccessToken();
          if (token != null && !options.headers.containsKey('Authorization')) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          return handler.next(options);
        },
        onError: (DioException error, handler) async {
          final path = error.requestOptions.path;
          if (error.response?.statusCode == 401 &&
              !path.contains('/auth/refresh') &&
              !path.contains('/auth/login')) {
            final refreshed = await refreshToken();
            if (refreshed) {
              // Do not auto-retry consumed multipart FormData streams in interceptor;
              // checkIn() and checkOut() recreate fresh FormData instances explicitly.
              if (error.requestOptions.data is! FormData) {
                try {
                  final retryOptions = error.requestOptions;
                  final newAccess = await _storage.getAccessToken();
                  retryOptions.headers['Authorization'] = 'Bearer $newAccess';
                  final clonedResponse = await dio.fetch(retryOptions);
                  return handler.resolve(clonedResponse);
                } catch (retryErr) {
                  if (retryErr is DioException) {
                    return handler.next(retryErr);
                  }
                }
              }
            }
          }
          return handler.next(error);
        },
      ),
    );
  }

  /// Synchronizes concurrent refresh calls across requests so rotated tokens are never invalidated by races.
  Future<bool> refreshToken() {
    _activeRefreshFuture ??= _executeRefresh().whenComplete(() {
      _activeRefreshFuture = null;
    });
    return _activeRefreshFuture!;
  }

  Future<bool> _executeRefresh() async {
    final rt = await _storage.getRefreshToken();
    if (rt == null) return false;

    try {
      final refreshDio = Dio(
        BaseOptions(
          baseUrl: AppConfig.baseUrl,
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 10),
        ),
      );
      final response = await refreshDio.post(
        '/auth/refresh',
        data: {'refreshToken': rt},
      );

      if (response.statusCode == 200 && response.data['success'] == true) {
        final newAccess = response.data['data']['accessToken'];
        final newRefresh = response.data['data']['refreshToken'];
        await _storage.saveTokens(accessToken: newAccess, refreshToken: newRefresh);
        return true;
      }
    } on DioException catch (e) {
      // Only wipe credentials and force re-login when server explicitly rejects the refresh token (401/403)
      final status = e.response?.statusCode;
      if (status == 401 || status == 403) {
        await _storage.clearAll();
        _sessionExpiredController.add('Your duty session expired. Please sign in again.');
      }
    } catch (_) {}
    return false;
  }

  /// Extracts machine-readable API error code when present.
  static String? extractErrorCode(Object error) {
    if (error is DioException) {
      final data = error.response?.data;
      if (data is Map && data['error'] is Map && data['error']['code'] != null) {
        return data['error']['code'].toString();
      }
      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return 'NETWORK_TIMEOUT';
        case DioExceptionType.connectionError:
          return 'NETWORK_OFFLINE';
        default:
          if (error.response?.statusCode == 401) return 'UNAUTHORIZED';
      }
    } else if (error is SocketException) {
      return 'NETWORK_OFFLINE';
    }
    return null;
  }

  /// Converts Dio/network/server exceptions into clear, actionable messages for field officers.
  static String formatError(Object error) {
    if (error is DioException) {
      final data = error.response?.data;
      if (data is Map && data['error'] is Map && data['error']['message'] != null) {
        return data['error']['message'].toString();
      }
      if (data is Map && data['message'] != null) {
        return data['message'].toString();
      }
      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return 'Server connection timed out. Check mobile data/Wi-Fi signal and retry.';
        case DioExceptionType.connectionError:
          return 'No network connection to SMKC server (${AppConfig.baseUrl}). Verify internet connectivity.';
        case DioExceptionType.badResponse:
          final code = error.response?.statusCode ?? 0;
          if (code == 401) return 'Session expired or invalid credentials. Please sign in again.';
          if (code == 403) return 'You are not authorized to perform this municipal action.';
          if (code == 413) return 'Photograph file is too large (max 10 MB allowed).';
          if (code >= 500) return 'SMKC server encountered an internal error ($code). Please retry shortly.';
          return 'Request failed with server status $code.';
        default:
          return 'Network error while communicating with server. Please retry.';
      }
    }
    if (error is SocketException) {
      return 'Offline: unable to reach SMKC server. Please verify network connectivity.';
    }
    return error.toString().replaceFirst('Exception: ', '');
  }

  // --- Auth APIs ---
  Future<Map<String, dynamic>> login(String username, String password) async {
    final response = await dio.post(
      '/auth/login',
      data: {'username': username, 'password': password},
    );
    return response.data['data'];
  }

  Future<void> logout(String refreshToken) async {
    try {
      await dio.post('/auth/logout', data: {'refreshToken': refreshToken});
    } catch (_) {
      // Best-effort revocation; local tokens are still cleared
    }
  }

  Future<Map<String, dynamic>> getMe() async {
    final response = await dio.get('/auth/me');
    return response.data['data'];
  }

  // --- Attendance APIs ---
  Future<Map<String, dynamic>> checkIn({
    required File photoFile,
    required double latitude,
    required double longitude,
    required double accuracy,
    String? deviceTimestamp,
    String? idempotencyKey,
    void Function(int sent, int total)? onSendProgress,
  }) async {
    FormData createFormData() => FormData.fromMap({
      'latitude': latitude.toString(),
      'longitude': longitude.toString(),
      'accuracy': accuracy.toString(),
      'deviceTimestamp': deviceTimestamp ?? DateTime.now().toUtc().toIso8601String(),
      if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      'photo': MultipartFile.fromFileSync(
        photoFile.path,
        filename: 'checkin_selfie.jpg',
      ),
    });

    try {
      final response = await dio.post(
        '/attendance/check-in',
        data: createFormData(),
        onSendProgress: onSendProgress,
      );
      return response.data['data'];
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        final refreshed = await refreshToken();
        if (refreshed) {
          final response = await dio.post(
            '/attendance/check-in',
            data: createFormData(),
            onSendProgress: onSendProgress,
          );
          return response.data['data'];
        }
      }
      rethrow;
    }
  }

  Future<Map<String, dynamic>> checkOut({
    required File photoFile,
    required double latitude,
    required double longitude,
    required double accuracy,
    String? deviceTimestamp,
    String? idempotencyKey,
    void Function(int sent, int total)? onSendProgress,
  }) async {
    FormData createFormData() => FormData.fromMap({
      'latitude': latitude.toString(),
      'longitude': longitude.toString(),
      'accuracy': accuracy.toString(),
      'deviceTimestamp': deviceTimestamp ?? DateTime.now().toUtc().toIso8601String(),
      if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      'photo': MultipartFile.fromFileSync(
        photoFile.path,
        filename: 'checkout_selfie.jpg',
      ),
    });

    try {
      final response = await dio.post(
        '/attendance/check-out',
        data: createFormData(),
        onSendProgress: onSendProgress,
      );
      return response.data['data'];
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        final refreshed = await refreshToken();
        if (refreshed) {
          final response = await dio.post(
            '/attendance/check-out',
            data: createFormData(),
            onSendProgress: onSendProgress,
          );
          return response.data['data'];
        }
      }
      rethrow;
    }
  }

  Future<Map<String, dynamic>> getTodayStatus() async {
    final response = await dio.get('/attendance/today');
    return response.data['data'];
  }

  // --- Continuous Tracking Location Batch API ---
  Future<Map<String, dynamic>> syncLocationBatch(List<Map<String, dynamic>> locations) async {
    final response = await dio.post(
      '/tracking/locations/batch',
      data: {'locations': locations},
    );
    return response.data['data'];
  }

  // --- Remote Configuration ---
  Future<Map<String, dynamic>> getRemoteConfig() async {
    final response = await dio.get('/config/mobile');
    return response.data['data'];
  }

  // --- Supervisor Ward Monitoring & Event Review APIs ---
  Future<List<Map<String, dynamic>>> getLiveTracking() async {
    final response = await dio.get('/tracking/live');
    final list = response.data['data'] as List? ?? const [];
    return list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<List<Map<String, dynamic>>> getWardEmployees() async {
    final response = await dio.get('/employees');
    final list = response.data['data'] as List? ?? const [];
    return list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<List<Map<String, dynamic>>> getGeofenceEvents({int? resolved}) async {
    final response = await dio.get(
      '/geofence/events',
      queryParameters: resolved != null ? {'resolved': resolved} : null,
    );
    final list = response.data['data'] as List? ?? const [];
    return list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<Map<String, dynamic>> reviewGeofenceEvent(String eventId, String notes) async {
    final response = await dio.put(
      '/geofence/events/$eventId/review',
      data: {'notes': notes},
    );
    return Map<String, dynamic>.from(response.data['data'] as Map);
  }

  Future<Map<String, dynamic>> getEmployeeDetails(String employeeId) async {
    final response = await dio.get('/employees/$employeeId');
    return Map<String, dynamic>.from(response.data['data'] as Map);
  }

  Future<List<Map<String, dynamic>>> getEmployeeTrail(String employeeId, {String? date}) async {
    final response = await dio.get(
      '/tracking/$employeeId/trail',
      queryParameters: date != null ? {'date': date} : null,
    );
    final list = response.data['data'] as List? ?? const [];
    return list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<List<Map<String, dynamic>>> getEmployeeAttendanceHistory(String employeeId) async {
    final response = await dio.get(
      '/attendance/history',
      queryParameters: {'employeeId': employeeId},
    );
    final list = response.data['data'] as List? ?? const [];
    return list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  // --- Before & After Task Work Log APIs ---
  String taskPhotoUrl(String fileName) => '${AppConfig.baseUrl}/tasks/photos/$fileName';

  Future<List<Map<String, dynamic>>> getAllTasks({String? status, String? wardId}) async {
    final query = <String, dynamic>{};
    if (status != null && status.isNotEmpty) query['status'] = status;
    if (wardId != null && wardId.isNotEmpty) query['wardId'] = wardId;

    final response = await dio.get('/tasks', queryParameters: query.isNotEmpty ? query : null);
    final list = response.data['data'] as List? ?? const [];
    return list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<List<Map<String, dynamic>>> getMyTasks() async {
    final response = await dio.get('/tasks/my');
    final list = response.data['data'] as List? ?? const [];
    return list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<Map<String, dynamic>> submitBeforeTaskPhoto({
    required File photoFile,
    required double latitude,
    required double longitude,
    required double accuracy,
    required String taskTitle,
    String? taskNotes,
    String? deviceTimestamp,
  }) async {
    FormData createFormData() => FormData.fromMap({
      'taskTitle': taskTitle,
      if (taskNotes != null && taskNotes.trim().isNotEmpty) 'taskNotes': taskNotes.trim(),
      'latitude': latitude.toString(),
      'longitude': longitude.toString(),
      'accuracy': accuracy.toString(),
      'deviceTimestamp': deviceTimestamp ?? DateTime.now().toUtc().toIso8601String(),
      'photo': MultipartFile.fromFileSync(
        photoFile.path,
        filename: 'before_task.jpg',
      ),
    });

    try {
      final response = await dio.post('/tasks/before', data: createFormData());
      return Map<String, dynamic>.from(response.data['data'] as Map);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        final refreshed = await refreshToken();
        if (refreshed) {
          final response = await dio.post('/tasks/before', data: createFormData());
          return Map<String, dynamic>.from(response.data['data'] as Map);
        }
      }
      rethrow;
    }
  }

  Future<Map<String, dynamic>> submitAfterTaskPhoto({
    required String taskId,
    required File photoFile,
    required double latitude,
    required double longitude,
    required double accuracy,
    String? afterNotes,
    String? deviceTimestamp,
  }) async {
    FormData createFormData() => FormData.fromMap({
      if (afterNotes != null && afterNotes.trim().isNotEmpty) 'afterNotes': afterNotes.trim(),
      'latitude': latitude.toString(),
      'longitude': longitude.toString(),
      'accuracy': accuracy.toString(),
      'deviceTimestamp': deviceTimestamp ?? DateTime.now().toUtc().toIso8601String(),
      'photo': MultipartFile.fromFileSync(
        photoFile.path,
        filename: 'after_task.jpg',
      ),
    });

    try {
      final response = await dio.post('/tasks/$taskId/after', data: createFormData());
      return Map<String, dynamic>.from(response.data['data'] as Map);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        final refreshed = await refreshToken();
        if (refreshed) {
          final response = await dio.post('/tasks/$taskId/after', data: createFormData());
          return Map<String, dynamic>.from(response.data['data'] as Map);
        }
      }
      rethrow;
    }
  }
}
