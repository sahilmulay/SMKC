import 'dart:io';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';

class TaskPhotosState {
  final bool isLoading;
  final List<Map<String, dynamic>> allTasks;
  final List<Map<String, dynamic>> myTasks;
  final String? errorMessage;

  const TaskPhotosState({
    this.isLoading = false,
    this.allTasks = const [],
    this.myTasks = const [],
    this.errorMessage,
  });

  TaskPhotosState copyWith({
    bool? isLoading,
    List<Map<String, dynamic>>? allTasks,
    List<Map<String, dynamic>>? myTasks,
    String? errorMessage,
  }) {
    return TaskPhotosState(
      isLoading: isLoading ?? this.isLoading,
      allTasks: allTasks ?? this.allTasks,
      myTasks: myTasks ?? this.myTasks,
      errorMessage: errorMessage,
    );
  }
}

class TaskPhotosNotifier extends StateNotifier<TaskPhotosState> {
  final ApiClient _apiClient;

  TaskPhotosNotifier(this._apiClient) : super(const TaskPhotosState());

  Future<void> refreshTasks({bool includeMyTasks = true}) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final allFuture = _apiClient.getAllTasks();
      final myFuture = includeMyTasks ? _apiClient.getMyTasks() : Future.value(<Map<String, dynamic>>[]);

      final all = await allFuture;
      List<Map<String, dynamic>> mine = const [];
      if (includeMyTasks) {
        try {
          mine = await myFuture;
        } catch (_) {
          // Non-field roles may not have personal employee tasks
          mine = const [];
        }
      }

      state = state.copyWith(
        isLoading: false,
        allTasks: all,
        myTasks: mine,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<({bool success, String? errorMessage})> submitBeforePhoto({
    required File photoFile,
    required double latitude,
    required double longitude,
    required double accuracy,
    required String taskTitle,
    String? taskNotes,
    String? deviceTimestamp,
  }) async {
    try {
      await _apiClient.submitBeforeTaskPhoto(
        photoFile: photoFile,
        latitude: latitude,
        longitude: longitude,
        accuracy: accuracy,
        taskTitle: taskTitle,
        taskNotes: taskNotes,
        deviceTimestamp: deviceTimestamp,
      );
      await refreshTasks();
      return (success: true, errorMessage: null);
    } catch (e) {
      return (success: false, errorMessage: ApiClient.formatError(e));
    }
  }

  Future<({bool success, String? errorMessage})> submitAfterPhoto({
    required String taskId,
    required File photoFile,
    required double latitude,
    required double longitude,
    required double accuracy,
    String? afterNotes,
    String? deviceTimestamp,
  }) async {
    try {
      await _apiClient.submitAfterTaskPhoto(
        taskId: taskId,
        photoFile: photoFile,
        latitude: latitude,
        longitude: longitude,
        accuracy: accuracy,
        afterNotes: afterNotes,
        deviceTimestamp: deviceTimestamp,
      );
      await refreshTasks();
      return (success: true, errorMessage: null);
    } catch (e) {
      return (success: false, errorMessage: ApiClient.formatError(e));
    }
  }
}

final taskPhotosProvider = StateNotifierProvider<TaskPhotosNotifier, TaskPhotosState>((ref) {
  return TaskPhotosNotifier(ApiClient());
});
