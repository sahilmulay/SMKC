import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../authentication/providers/auth_provider.dart';

class SupervisorState {
  final bool isLoading;
  final bool isReviewing;
  final List<Map<String, dynamic>> liveStaff;
  final List<Map<String, dynamic>> employees;
  final List<Map<String, dynamic>> geofenceEvents;
  final String? errorCode;
  final String? errorMessage;

  const SupervisorState({
    required this.isLoading,
    this.isReviewing = false,
    this.liveStaff = const [],
    this.employees = const [],
    this.geofenceEvents = const [],
    this.errorCode,
    this.errorMessage,
  });

  factory SupervisorState.initial({bool isLoading = false}) =>
      SupervisorState(isLoading: isLoading);

  SupervisorState copyWith({
    bool? isLoading,
    bool? isReviewing,
    List<Map<String, dynamic>>? liveStaff,
    List<Map<String, dynamic>>? employees,
    List<Map<String, dynamic>>? geofenceEvents,
    String? errorCode,
    String? errorMessage,
    bool clearError = false,
  }) {
    return SupervisorState(
      isLoading: isLoading ?? this.isLoading,
      isReviewing: isReviewing ?? this.isReviewing,
      liveStaff: liveStaff ?? this.liveStaff,
      employees: employees ?? this.employees,
      geofenceEvents: geofenceEvents ?? this.geofenceEvents,
      errorCode: clearError ? null : (errorCode ?? this.errorCode),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class SupervisorNotifier extends StateNotifier<SupervisorState> {
  final bool _isSupervisor;
  final String? _selfEmployeeId;
  final ApiClient _apiClient;

  SupervisorNotifier({
    required bool isSupervisor,
    String? selfEmployeeId,
    ApiClient? apiClient,
  })  : _isSupervisor = isSupervisor,
        _selfEmployeeId = selfEmployeeId,
        _apiClient = apiClient ?? ApiClient(),
        super(SupervisorState.initial(isLoading: isSupervisor)) {
    if (_isSupervisor) {
      refreshAll();
    }
  }

  Future<void> refreshAll() async {
    if (!_isSupervisor || !mounted) return;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final results = await Future.wait([
        _apiClient.getLiveTracking(),
        _apiClient.getWardEmployees(),
        _apiClient.getGeofenceEvents(),
      ]);
      if (!mounted) return;
      final filteredLive = results[0]
          .where((e) => _selfEmployeeId == null || e['employee_id']?.toString() != _selfEmployeeId)
          .toList();
      final filteredEmployees = results[1]
          .where((e) => _selfEmployeeId == null || e['id']?.toString() != _selfEmployeeId)
          .toList();
      state = state.copyWith(
        isLoading: false,
        liveStaff: filteredLive,
        employees: filteredEmployees,
        geofenceEvents: results[2],
        clearError: true,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorCode: ApiClient.extractErrorCode(e),
        errorMessage: ApiClient.formatError(e),
      );
    }
  }

  Future<bool> reviewEvent(String eventId, String notes) async {
    if (!_isSupervisor || notes.trim().isEmpty) return false;
    state = state.copyWith(isReviewing: true, clearError: true);
    try {
      await _apiClient.reviewGeofenceEvent(eventId, notes.trim());
      await refreshAll();
      if (mounted) {
        state = state.copyWith(isReviewing: false);
      }
      return true;
    } catch (e) {
      if (mounted) {
        state = state.copyWith(
          isReviewing: false,
          errorCode: ApiClient.extractErrorCode(e),
          errorMessage: ApiClient.formatError(e),
        );
      }
      return false;
    }
  }
}

final supervisorProvider =
    StateNotifierProvider.autoDispose<SupervisorNotifier, SupervisorState>((ref) {
  final authState = ref.watch(authProvider);
  final selfEmpId = authState.user?['employee']?['id']?.toString();
  return SupervisorNotifier(
    isSupervisor: authState.isSupervisor,
    selfEmployeeId: selfEmpId,
  );
});
