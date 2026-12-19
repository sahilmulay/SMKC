import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../core/network/api_client.dart';
import '../../../core/permissions/permission_manager.dart';
import '../../../core/services/background_tracking_service.dart';
import '../../../core/storage/offline_queue_db.dart';
import '../../authentication/providers/auth_provider.dart';

enum AttendanceStatus { notCheckedIn, presentTracking, checkedOut }

class AttendanceState {
  final AttendanceStatus status;
  final bool isLoading;
  final bool isOfflineFallback;
  final bool isSyncingQueue;
  final double? uploadProgress;
  final Map<String, dynamic>? todayRecord;
  final int offlinePendingCount;
  final int failedRetryCount;
  final String? lastSyncTime;
  final String? syncStatusCode;
  final String? captureStatusCode;
  final String? errorCode;
  final String? errorMessage;
  final AppPermissionSnapshot? permissions;

  AttendanceState({
    required this.status,
    required this.isLoading,
    this.isOfflineFallback = false,
    this.isSyncingQueue = false,
    this.uploadProgress,
    this.todayRecord,
    this.offlinePendingCount = 0,
    this.failedRetryCount = 0,
    this.lastSyncTime,
    this.syncStatusCode,
    this.captureStatusCode,
    this.errorCode,
    this.errorMessage,
    this.permissions,
  });

  factory AttendanceState.initial({bool isLoading = true}) => AttendanceState(
        status: AttendanceStatus.notCheckedIn,
        isLoading: isLoading,
      );

  AttendanceState copyWith({
    AttendanceStatus? status,
    bool? isLoading,
    bool? isOfflineFallback,
    bool? isSyncingQueue,
    double? uploadProgress,
    bool clearUploadProgress = false,
    Map<String, dynamic>? todayRecord,
    bool clearTodayRecord = false,
    int? offlinePendingCount,
    int? failedRetryCount,
    String? lastSyncTime,
    String? syncStatusCode,
    String? captureStatusCode,
    String? errorCode,
    String? errorMessage,
    AppPermissionSnapshot? permissions,
  }) {
    return AttendanceState(
      status: status ?? this.status,
      isLoading: isLoading ?? this.isLoading,
      isOfflineFallback: isOfflineFallback ?? this.isOfflineFallback,
      isSyncingQueue: isSyncingQueue ?? this.isSyncingQueue,
      uploadProgress: clearUploadProgress ? null : (uploadProgress ?? this.uploadProgress),
      todayRecord: clearTodayRecord ? null : (todayRecord ?? this.todayRecord),
      offlinePendingCount: offlinePendingCount ?? this.offlinePendingCount,
      failedRetryCount: failedRetryCount ?? this.failedRetryCount,
      lastSyncTime: lastSyncTime ?? this.lastSyncTime,
      syncStatusCode: syncStatusCode,
      captureStatusCode: captureStatusCode ?? this.captureStatusCode,
      errorCode: errorCode,
      errorMessage: errorMessage,
      permissions: permissions ?? this.permissions,
    );
  }
}

class AttendanceNotifier extends StateNotifier<AttendanceState> with WidgetsBindingObserver {
  final ApiClient _apiClient;
  final OfflineQueueDb _offlineDb;
  final bool _isFieldEmployee;
  Timer? _uiQueuePollTimer;

  AttendanceNotifier({
    required bool isFieldEmployee,
    ApiClient? apiClient,
    OfflineQueueDb? offlineDb,
  })  : _isFieldEmployee = isFieldEmployee,
        _apiClient = apiClient ?? ApiClient(),
        _offlineDb = offlineDb ?? OfflineQueueDb(),
        super(AttendanceState.initial(isLoading: isFieldEmployee)) {
    if (!_isFieldEmployee) {
      return;
    }

    try {
      WidgetsBinding.instance.addObserver(this);
    } catch (_) {}

    _uiQueuePollTimer = Timer.periodic(const Duration(seconds: 15), (_) async {
      await _refreshLocalQueueStatsAndAutoSync();
    });

    refreshTodayStatus();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _isFieldEmployee) {
      _refreshLocalQueueStatsAndAutoSync();
    }
  }

  @override
  void dispose() {
    try {
      WidgetsBinding.instance.removeObserver(this);
    } catch (_) {}
    _uiQueuePollTimer?.cancel();
    super.dispose();
  }

  Future<void> _refreshLocalQueueStatsAndAutoSync() async {
    if (!_isFieldEmployee || !mounted) return;
    await BackgroundTrackingService.drainNativeCapturedPoints(offlineDb: _offlineDb);
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    final pendingCount = await _offlineDb.getPendingCount();
    final maxRetries = await _offlineDb.getMaxRetryCount();
    final lastSync = prefs.getString(BackgroundTrackingService.prefLastSyncTime);
    final diag = await BackgroundTrackingService.getNativeDiagnostics();

    state = state.copyWith(
      offlinePendingCount: pendingCount,
      failedRetryCount: maxRetries,
      lastSyncTime: lastSync,
      captureStatusCode: diag.captureStatus,
    );

    if (pendingCount > 0 && state.status == AttendanceStatus.presentTracking && !state.isSyncingQueue) {
      await syncOfflineQueueNow();
    }
  }

  Future<void> refreshPermissions() async {
    if (!_isFieldEmployee) return;
    final snap = await PermissionManager.checkAllPermissions();
    state = state.copyWith(permissions: snap);
  }

  Future<void> refreshTodayStatus() async {
    if (!_isFieldEmployee) {
      state = AttendanceState.initial(isLoading: false);
      return;
    }

    state = state.copyWith(isLoading: true, errorCode: null, errorMessage: null);
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    final permSnap = await PermissionManager.checkAllPermissions();

    try {
      final res = await _apiClient.getTodayStatus();
      final statusStr = res['status'] as String;
      final record = res['attendance'] as Map<String, dynamic>?;

      AttendanceStatus currentStatus = AttendanceStatus.notCheckedIn;
      if (statusStr == 'PRESENT_TRACKING') {
        currentStatus = AttendanceStatus.presentTracking;
        final wardLabel = record != null
            ? 'Ward ${record['ward_number'] ?? ''}: ${record['ward_name'] ?? 'Assigned Ward'}'
            : (prefs.getString(BackgroundTrackingService.prefTrackingWard) ?? 'Assigned Ward');
        await BackgroundTrackingService.startTracking(wardLabel);
      } else if (statusStr == 'CHECKED_OUT') {
        currentStatus = AttendanceStatus.checkedOut;
        await BackgroundTrackingService.stopTracking();
      } else {
        await BackgroundTrackingService.stopTracking();
      }

      if (record != null) {
        await prefs.setString('smkc_today_record', jsonEncode(record));
      } else {
        await prefs.remove('smkc_today_record');
      }

      String? syncCode;
      await BackgroundTrackingService.drainNativeCapturedPoints(offlineDb: _offlineDb);
      final pendingBefore = await _offlineDb.getPendingCount();
      if (pendingBefore > 0 && currentStatus == AttendanceStatus.presentTracking) {
        state = state.copyWith(isSyncingQueue: true);
        final syncRes = await BackgroundTrackingService.syncPendingQueueNow(
          offlineDb: _offlineDb,
          apiClient: _apiClient,
        );
        syncCode = syncRes.statusMessage;
      }

      final pendingCount = await _offlineDb.getPendingCount();
      final maxRetries = await _offlineDb.getMaxRetryCount();
      await prefs.reload();
      final lastSync = prefs.getString(BackgroundTrackingService.prefLastSyncTime);
      final diag = await BackgroundTrackingService.getNativeDiagnostics();

      state = state.copyWith(
        status: currentStatus,
        isLoading: false,
        isOfflineFallback: false,
        isSyncingQueue: false,
        todayRecord: record,
        clearTodayRecord: record == null,
        offlinePendingCount: pendingCount,
        failedRetryCount: maxRetries,
        lastSyncTime: lastSync,
        syncStatusCode: syncCode,
        captureStatusCode: diag.captureStatus,
        permissions: permSnap,
      );
    } catch (e) {
      await BackgroundTrackingService.drainNativeCapturedPoints(offlineDb: _offlineDb);
      final pendingCount = await _offlineDb.getPendingCount();
      final maxRetries = await _offlineDb.getMaxRetryCount();
      final lastSync = prefs.getString(BackgroundTrackingService.prefLastSyncTime);
      final diag = await BackgroundTrackingService.getNativeDiagnostics();
      final cachedStr = prefs.getString('smkc_today_record');
      Map<String, dynamic>? cachedRecord;
      AttendanceStatus recoveredStatus = AttendanceStatus.notCheckedIn;

      if (cachedStr != null) {
        try {
          final parsed = jsonDecode(cachedStr) as Map<String, dynamic>;
          final todayStr = DateTime.now().toUtc().toIso8601String().substring(0, 10);
          if (parsed['attendance_date'] == todayStr) {
            cachedRecord = parsed;
            if (parsed['check_out_time'] != null) {
              recoveredStatus = AttendanceStatus.checkedOut;
            } else if (parsed['check_in_time'] != null) {
              recoveredStatus = AttendanceStatus.presentTracking;
            }
          }
        } catch (_) {}
      }

      state = state.copyWith(
        status: recoveredStatus,
        isLoading: false,
        isOfflineFallback: true,
        isSyncingQueue: false,
        todayRecord: cachedRecord,
        offlinePendingCount: pendingCount,
        failedRetryCount: maxRetries,
        lastSyncTime: lastSync,
        captureStatusCode: diag.captureStatus,
        permissions: permSnap,
        errorCode: ApiClient.extractErrorCode(e),
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<void> syncOfflineQueueNow() async {
    if (!_isFieldEmployee) return;
    state = state.copyWith(isSyncingQueue: true, syncStatusCode: 'SYNCING');
    final result = await BackgroundTrackingService.syncPendingQueueNow(
      offlineDb: _offlineDb,
      apiClient: _apiClient,
    );
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    final pendingCount = await _offlineDb.getPendingCount();
    final maxRetries = await _offlineDb.getMaxRetryCount();
    final lastSync = prefs.getString(BackgroundTrackingService.prefLastSyncTime);

    state = state.copyWith(
      isSyncingQueue: false,
      offlinePendingCount: pendingCount,
      failedRetryCount: maxRetries,
      lastSyncTime: lastSync,
      syncStatusCode: result.statusMessage,
    );
  }

  Future<bool> checkIn({
    required File photo,
    required double latitude,
    required double longitude,
    required double accuracy,
    required String wardName,
    String? idempotencyKey,
  }) async {
    if (!_isFieldEmployee) return false;
    state = state.copyWith(isLoading: true, uploadProgress: 0.0, errorCode: null, errorMessage: null);
    try {
      final record = await _apiClient.checkIn(
        photoFile: photo,
        latitude: latitude,
        longitude: longitude,
        accuracy: accuracy,
        idempotencyKey: idempotencyKey,
        onSendProgress: (sent, total) {
          if (total > 0 && mounted) {
            state = state.copyWith(uploadProgress: sent / total);
          }
        },
      );

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('smkc_today_record', jsonEncode(record));

      await BackgroundTrackingService.startTracking(wardName);

      state = state.copyWith(
        status: AttendanceStatus.presentTracking,
        isLoading: false,
        isOfflineFallback: false,
        clearUploadProgress: true,
        todayRecord: record,
      );
      return true;
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        clearUploadProgress: true,
        errorCode: ApiClient.extractErrorCode(e),
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }

  Future<bool> checkOut({
    required File photo,
    required double latitude,
    required double longitude,
    required double accuracy,
    String? idempotencyKey,
  }) async {
    if (!_isFieldEmployee) return false;
    state = state.copyWith(isLoading: true, uploadProgress: 0.0, errorCode: null, errorMessage: null);
    try {
      // Flush any offline queued points BEFORE closing tracking session on the backend
      await BackgroundTrackingService.syncPendingQueueNow(
        offlineDb: _offlineDb,
        apiClient: _apiClient,
      );

      final record = await _apiClient.checkOut(
        photoFile: photo,
        latitude: latitude,
        longitude: longitude,
        accuracy: accuracy,
        idempotencyKey: idempotencyKey,
        onSendProgress: (sent, total) {
          if (total > 0 && mounted) {
            state = state.copyWith(uploadProgress: sent / total);
          }
        },
      );

      // Guaranteed complete foreground service + notification 888 teardown
      await BackgroundTrackingService.stopTracking();

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('smkc_today_record', jsonEncode(record));

      final pendingCount = await _offlineDb.getPendingCount();

      state = state.copyWith(
        status: AttendanceStatus.checkedOut,
        isLoading: false,
        isOfflineFallback: false,
        clearUploadProgress: true,
        todayRecord: record,
        offlinePendingCount: pendingCount,
      );
      return true;
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        clearUploadProgress: true,
        errorCode: ApiClient.extractErrorCode(e),
        errorMessage: ApiClient.formatError(e),
      );
      return false;
    }
  }
}

final attendanceProvider = StateNotifierProvider.autoDispose<AttendanceNotifier, AttendanceState>((ref) {
  final authState = ref.watch(authProvider);
  return AttendanceNotifier(isFieldEmployee: authState.hasEmployeeProfile);
});
