import 'dart:io';
import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../storage/secure_storage_service.dart';

class ApiClient {
  late final Dio dio;
  final SecureStorageService _storage;

  ApiClient({SecureStorageService? storage})
      : _storage = storage ?? SecureStorageService() {
    dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.baseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        headers: {
          'Accept': 'application/json',
        },
      ),
    );

    // Interceptor for JWT injection and auto-refresh
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _storage.getAccessToken();
          if (token != null && !options.headers.containsKey('Authorization')) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          return handler.next(options);
        },
        onError: (DioException error, handler) async {
          if (error.response?.statusCode == 401) {
            // Attempt token refresh
            final refreshToken = await _storage.getRefreshToken();
            if (refreshToken != null) {
              try {
                final refreshResponse = await dio.post(
                  '/auth/refresh',
                  data: {'refreshToken': refreshToken},
                );

                if (refreshResponse.statusCode == 200) {
                  final newAccess = refreshResponse.data['data']['accessToken'];
                  final newRefresh = refreshResponse.data['data']['refreshToken'];
                  await _storage.saveTokens(accessToken: newAccess, refreshToken: newRefresh);

                  // Retry the original request
                  final retryOptions = error.requestOptions;
                  retryOptions.headers['Authorization'] = 'Bearer $newAccess';
                  final clonedResponse = await dio.fetch(retryOptions);
                  return handler.resolve(clonedResponse);
                }
              } catch (_) {
                await _storage.clearAll();
              }
            }
          }
          return handler.next(error);
        },
      ),
    );
  }

  // --- Auth APIs ---
  Future<Map<String, dynamic>> login(String username, String password) async {
    final response = await dio.post(
      '/auth/login',
      data: {'username': username, 'password': password},
    );
    return response.data['data'];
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
  }) async {
    final formData = FormData.fromMap({
      'latitude': latitude.toString(),
      'longitude': longitude.toString(),
      'accuracy': accuracy.toString(),
      'deviceTimestamp': deviceTimestamp ?? DateTime.now().toUtc().toIso8601String(),
      if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      'photo': await MultipartFile.fromFile(
        photoFile.path,
        filename: 'checkin_selfie.jpg',
      ),
    });

    final response = await dio.post('/attendance/check-in', data: formData);
    return response.data['data'];
  }

  Future<Map<String, dynamic>> checkOut({
    required File photoFile,
    required double latitude,
    required double longitude,
    required double accuracy,
    String? deviceTimestamp,
  }) async {
    final formData = FormData.fromMap({
      'latitude': latitude.toString(),
      'longitude': longitude.toString(),
      'accuracy': accuracy.toString(),
      'deviceTimestamp': deviceTimestamp ?? DateTime.now().toUtc().toIso8601String(),
      'photo': await MultipartFile.fromFile(
        photoFile.path,
        filename: 'checkout_selfie.jpg',
      ),
    });

    final response = await dio.post('/attendance/check-out', data: formData);
    return response.data['data'];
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
}
