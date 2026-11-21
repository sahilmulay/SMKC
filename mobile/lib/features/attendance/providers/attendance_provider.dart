import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/storage/offline_queue_db.dart';
import '../../../core/services/background_tracking_service.dart';

enum AttendanceStatus { notCheckedIn, presentTracking, checkedOut }

class AttendanceState {
  final AttendanceStatus status;
  final bool isLoading;
  final Map<String, dynamic>? todayRecord;
  final int offlinePendingCount;
  final String? errorMessage;

  AttendanceState({
    required this.status,
    required this.isLoading,
    this.todayRecord,
    this.offlinePendingCount = 0,
    this.errorMessage,
  });

  factory AttendanceState.initial() => AttendanceState(
        status: AttendanceStatus.notCheckedIn,
        isLoading: true,
      );

  AttendanceState copyWith({
    AttendanceStatus? status,
    bool? isLoading,
    Map<String, dynamic>? todayRecord,
    int? offlinePendingCount,
    String? errorMessage,
  }) {
    return AttendanceState(
      status: status ?? this.status,
      isLoading: isLoading ?? this.isLoading,
      todayRecord: todayRecord ?? this.todayRecord,
      offlinePendingCount: offlinePendingCount ?? this.offlinePendingCount,
      errorMessage: errorMessage,
    );
  }
}

class AttendanceNotifier extends StateNotifier<AttendanceState> {
  final ApiClient _apiClient;
  final OfflineQueueDb _offlineDb;

  AttendanceNotifier({ApiClient? apiClient, OfflineQueueDb? offlineDb})
      : _apiClient = apiClient ?? ApiClient(),
        _offlineDb = offlineDb ?? OfflineQueueDb(),
        super(AttendanceState.initial()) {
    refreshTodayStatus();
  }

  Future<void> refreshTodayStatus() async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final res = await _apiClient.getTodayStatus();
      final statusStr = res['status'] as String;
      final record = res['attendance'] as Map<String, dynamic>?;
      final pendingCount = await _offlineDb.getPendingCount();

      AttendanceStatus currentStatus = AttendanceStatus.notCheckedIn;
      if (statusStr == 'PRESENT_TRACKING') {
        currentStatus = AttendanceStatus.presentTracking;
      } else if (statusStr == 'CHECKED_OUT') {
        currentStatus = AttendanceStatus.checkedOut;
      }

      state = state.copyWith(
        status: currentStatus,
        isLoading: false,
        todayRecord: record,
        offlinePendingCount: pendingCount,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Unable to reach server. Checking offline cache.',
      );
    }
  }

  Future<bool> checkIn({
    required File photo,
    required double latitude,
    required double longitude,
    required double accuracy,
    required String wardName,
  }) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final record = await _apiClient.checkIn(
        photoFile: photo,
        latitude: latitude,
        longitude: longitude,
        accuracy: accuracy,
      );

      // Start Android Foreground Service for continuous 5-minute tracking
      await BackgroundTrackingService.startTracking(wardName);

      state = state.copyWith(
        status: AttendanceStatus.presentTracking,
        isLoading: false,
        todayRecord: record,
      );
      return true;
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.toString().replaceFirst('Exception: ', ''),
      );
      return false;
    }
  }

  Future<bool> checkOut({
    required File photo,
    required double latitude,
    required double longitude,
    required double accuracy,
  }) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final record = await _apiClient.checkOut(
        photoFile: photo,
        latitude: latitude,
        longitude: longitude,
        accuracy: accuracy,
      );

      // Stop Android Foreground Service
      await BackgroundTrackingService.stopTracking();

      state = state.copyWith(
        status: AttendanceStatus.checkedOut,
        isLoading: false,
        todayRecord: record,
      );
      return true;
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.toString().replaceFirst('Exception: ', ''),
      );
      return false;
    }
  }
}

final attendanceProvider = StateNotifierProvider<AttendanceNotifier, AttendanceState>((ref) {
  return AttendanceNotifier();
});
