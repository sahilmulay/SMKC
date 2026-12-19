import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/permissions/permission_manager.dart';
import '../../../shared/widgets/app_update_banner.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
import '../../authentication/providers/auth_provider.dart';
import '../../attendance/providers/attendance_provider.dart';
import '../../attendance/screens/camera_capture_screen.dart';
import '../../tasks/providers/task_photos_provider.dart';
import '../../tasks/screens/task_camera_capture_screen.dart';
import '../../tasks/screens/task_photos_gallery_screen.dart';

class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  GuidanceDecision _resolveGuidanceDecision(
    AppLang lang,
    String? userId,
    AttendanceState state,
    bool hasInProgressTask,
  ) {
    final perms = state.permissions;
    final attState = state.status == AttendanceStatus.presentTracking
        ? GuidanceAttendanceState.presentTracking
        : state.status == AttendanceStatus.checkedOut
            ? GuidanceAttendanceState.checkedOut
            : GuidanceAttendanceState.notCheckedIn;

    return GuidanceEngine.evaluate(
      GuidanceInput(
        userId: userId,
        userRole: GuidanceRole.fieldEmployee,
        language: lang,
        screen: GuidanceScreen.dashboard,
        attendanceState: attState,
        gpsEnabled: perms?.locationServiceEnabled ?? true,
        locationPermissionGranted: perms == null ||
            perms.locationPermission == LocationPermission.always ||
            perms.locationPermission == LocationPermission.whileInUse,
        cameraPermissionGranted: true,
        isOnline: !state.isOfflineFallback,
        offlinePendingCount: state.offlinePendingCount,
        isSyncingOfflineQueue: state.isSyncingQueue,
        trackingServiceActive: state.status == AttendanceStatus.presentTracking,
        hasInProgressTask: hasInProgressTask,
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authProvider);
    final attendanceState = ref.watch(attendanceProvider);
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    final user = authState.user;
    final userId = user?['id']?.toString();
    final employee = user?['employee'] as Map<String, dynamic>?;

    final employeeName = employee?['fullName'] ?? user?['fullName'] ?? '';
    final employeeCode = employee?['employeeCode'] ?? '';
    final designation = employee?['designation'] ?? '';
    final departmentName = employee?['departmentName'] ?? '';
    final wardNumber = employee?['wardNumber']?.toString() ?? '-';
    final wardName = employee?['wardName'] ?? '';

    final isTracking = attendanceState.status == AttendanceStatus.presentTracking;
    final isCheckedOut = attendanceState.status == AttendanceStatus.checkedOut;
    final perms = attendanceState.permissions;

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF0F172A),
        elevation: 0,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(color: const Color(0xFFE2E8F0), height: 1),
        ),
        title: Text(
          l10n.get('appTitle'),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
        ),
        actions: [
          PopupMenuButton<AppLang>(
            tooltip: l10n.get('language'),
            icon: const Icon(Icons.translate_rounded, color: Color(0xFF1D4ED8)),
            onSelected: (selected) =>
                ref.read(languageProvider.notifier).setLanguage(selected, userId: userId),
            itemBuilder: (_) => AppLang.values
                .map(
                  (l) => PopupMenuItem<AppLang>(
                    value: l,
                    child: Row(
                      children: [
                        if (l == lang) const Icon(Icons.check, size: 16, color: Color(0xFF1D4ED8)),
                        if (l == lang) const SizedBox(width: 6),
                        Text(l.nativeLabel, style: const TextStyle(fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ),
                )
                .toList(),
          ),
          IconButton(
            tooltip: l10n.get('refresh'),
            icon: const Icon(Icons.refresh, color: Color(0xFF0F172A)),
            onPressed: () {
              ref.read(attendanceProvider.notifier).refreshTodayStatus();
            },
          ),
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: TextButton.icon(
              onPressed: () => ref.read(authProvider.notifier).logout(),
              icon: const Icon(Icons.logout, size: 16, color: Colors.white),
              label: Text(
                l10n.get('logoutBtn'),
                style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold),
              ),
              style: TextButton.styleFrom(
                backgroundColor: const Color(0xFFDC2626),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                minimumSize: Size.zero,
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
              ),
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await ref.read(attendanceProvider.notifier).refreshTodayStatus();
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Compact Draft Boundary Safety Notice
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFFFCD34D)),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(Icons.info_outline, color: Color(0xFFB45309), size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        l10n.get('draftNoticeShort'),
                        style: const TextStyle(
                          color: Color(0xFF78350F),
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              const AppUpdateBanner(),

              // Rule-based Next-Step Guidance Card
              NextStepGuidanceCard(
                decision: _resolveGuidanceDecision(
                  lang,
                  userId,
                  attendanceState,
                  ref.watch(taskPhotosProvider).myTasks.any((t) => t['status'] == 'IN_PROGRESS'),
                ),
              ),
              const SizedBox(height: 12),

              // Offline Connectivity Banner
              if (attendanceState.isOfflineFallback || authState.isOfflineSession)
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.wifi_off, color: Color(0xFFB91C1C), size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          l10n.get('offlineBanner'),
                          style: const TextStyle(
                            color: Color(0xFF7F1D1D),
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

              // Plain White Employee Card
              Container(
                padding: const EdgeInsets.all(16.0),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFCBD5E1)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            employeeName,
                            style: const TextStyle(
                              color: Color(0xFF0F172A),
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: const Color(0xFFBFDBFE)),
                          ),
                          child: Text(
                            employeeCode,
                            style: const TextStyle(
                              color: Color(0xFF1E40AF),
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '$designation • $departmentName',
                      style: const TextStyle(color: Color(0xFF475569), fontSize: 12),
                    ),
                    const Divider(color: Color(0xFFE2E8F0), height: 20),
                    Row(
                      children: [
                        const Icon(Icons.location_city, color: Color(0xFF1D4ED8), size: 18),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            '${l10n.get('permanentWard')}: $wardNumber ($wardName)',
                            style: const TextStyle(
                              color: Color(0xFF0F172A),
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // Today's Shift Status Card
              Container(
                padding: const EdgeInsets.all(16.0),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFCBD5E1)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          l10n.get('todayShift'),
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF334155),
                          ),
                        ),
                        if (attendanceState.isLoading)
                          const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF1D4ED8)),
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Container(
                          width: 12,
                          height: 12,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: isTracking
                                ? const Color(0xFF15803D)
                                : isCheckedOut
                                    ? const Color(0xFF1D4ED8)
                                    : const Color(0xFFB45309),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            isTracking
                                ? l10n.get('activeDuty')
                                : isCheckedOut
                                    ? l10n.get('shiftCompleted')
                                    : l10n.get('notCheckedIn'),
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.bold,
                              color: isTracking
                                  ? const Color(0xFF166534)
                                  : isCheckedOut
                                      ? const Color(0xFF1E40AF)
                                      : const Color(0xFF92400E),
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (attendanceState.todayRecord != null) ...[
                      const SizedBox(height: 10),
                      Text(
                        '${l10n.get('checkInTime')}: ${attendanceState.todayRecord!['check_in_time'] != null ? DateTime.parse(attendanceState.todayRecord!['check_in_time']).toLocal().toString().substring(11, 16) : '-'}',
                        style: const TextStyle(fontSize: 13, color: Color(0xFF334155)),
                      ),
                      Text(
                        '${l10n.get('geofenceStatus')}: ${l10n.translateStatus(attendanceState.todayRecord!['check_in_status']?.toString())}',
                        style: const TextStyle(fontSize: 13, color: Color(0xFF334155)),
                      ),
                      if (attendanceState.todayRecord!['check_out_time'] != null)
                        Text(
                          '${l10n.get('checkOutTime')}: ${DateTime.parse(attendanceState.todayRecord!['check_out_time']).toLocal().toString().substring(11, 16)} (${attendanceState.todayRecord!['total_duty_minutes']} ${l10n.get('mins')})',
                          style: const TextStyle(fontSize: 13, color: Color(0xFF334155)),
                        ),
                    ],
                  ],
                ),
              ),
              // Before & After Cleaning / Task Photos Card (strictly active ONLY between Check-In and Check-Out)
              if (isTracking) ...[
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF8FAFC),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFCBD5E1)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.photo_library_outlined, size: 18, color: Color(0xFF1D4ED8)),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              l10n.get('workPhotosTitle'),
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF0F172A),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        l10n.get('workPhotosDesc'),
                        style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: () {
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => const TaskPhotosGalleryScreen(),
                                  ),
                                );
                              },
                              icon: const Icon(Icons.visibility_outlined, size: 17),
                              label: Text(l10n.get('viewAllBtn'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: const Color(0xFF1D4ED8),
                                side: const BorderSide(color: Color(0xFF93C5FD)),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: ElevatedButton.icon(
                              onPressed: () {
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => const TaskCameraCaptureScreen(),
                                  ),
                                );
                              },
                              icon: const Icon(Icons.camera_alt_rounded, size: 17),
                              label: Text(l10n.get('beforePhotoBtn'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: const Color(0xFF1D4ED8),
                                foregroundColor: Colors.white,
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 12),

              // Visible Offline Location Queue Card (shown during active shift or whenever queued/synced points exist)
              if (isTracking ||
                  attendanceState.offlinePendingCount > 0 ||
                  attendanceState.lastSyncTime != null ||
                  attendanceState.syncStatusCode != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: attendanceState.offlinePendingCount > 0
                        ? const Color(0xFFFFFBEB)
                        : const Color(0xFFF8FAFC),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: attendanceState.offlinePendingCount > 0
                          ? const Color(0xFFFCD34D)
                          : const Color(0xFFCBD5E1),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            attendanceState.isSyncingQueue
                                ? Icons.sync_rounded
                                : attendanceState.offlinePendingCount > 0
                                    ? Icons.cloud_queue_rounded
                                    : Icons.cloud_done_rounded,
                            color: attendanceState.offlinePendingCount > 0
                                ? const Color(0xFFB45309)
                                : const Color(0xFF15803D),
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              attendanceState.isSyncingQueue
                                  ? l10n.get('syncingNow')
                                  : attendanceState.offlinePendingCount > 0
                                      ? '${attendanceState.offlinePendingCount} ${l10n.get('queuedPointsLabel')}'
                                      : l10n.get('allSyncedLabel'),
                              style: const TextStyle(
                                color: Color(0xFF0F172A),
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                          if (attendanceState.offlinePendingCount > 0)
                            OutlinedButton(
                              onPressed: attendanceState.isSyncingQueue
                                  ? null
                                  : () => ref.read(attendanceProvider.notifier).syncOfflineQueueNow(),
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: Color(0xFF1D4ED8)),
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                minimumSize: const Size(48, 36),
                              ),
                              child: Text(
                                attendanceState.isSyncingQueue
                                    ? l10n.get('syncingNow')
                                    : l10n.get('syncNowBtn'),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.bold,
                                  color: Color(0xFF1D4ED8),
                                ),
                              ),
                            ),
                        ],
                      ),
                      if (attendanceState.captureStatusCode != null &&
                          attendanceState.captureStatusCode != 'CAPTURE_OK' &&
                          attendanceState.captureStatusCode != 'CAPTURE_LISTENING')
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            'GPS Status: ${attendanceState.captureStatusCode}',
                            style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12, fontWeight: FontWeight.w600),
                          ),
                        ),
                      if (attendanceState.failedRetryCount > 0)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            '${l10n.get('retryCountLabel')}: ${attendanceState.failedRetryCount}',
                            style: const TextStyle(color: Color(0xFF92400E), fontSize: 12),
                          ),
                        ),
                      if (attendanceState.lastSyncTime != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            '${l10n.get('lastSyncLabel')}: ${DateTime.tryParse(attendanceState.lastSyncTime!)?.toLocal().toString().substring(11, 19) ?? attendanceState.lastSyncTime}',
                            style: const TextStyle(color: Color(0xFF475569), fontSize: 12),
                          ),
                        ),
                    ],
                  ),
                ),

              // Android Permissions Readiness Card
              if (perms != null && !perms.allReadyForTracking && !isCheckedOut)
                Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFFCD34D)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.security_update_warning, color: Color(0xFFB45309), size: 18),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              l10n.get('permissionsTitle'),
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF0F172A),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      if (!perms.locationServiceEnabled)
                        _buildPermissionFixRow(
                          l10n.get('gpsDisabledMsg'),
                          l10n.get('enableGps'),
                          () async {
                            await PermissionManager.openLocationSettings();
                            await ref.read(attendanceProvider.notifier).refreshPermissions();
                          },
                        ),
                      if (perms.locationPermission != LocationPermission.always)
                        _buildPermissionFixRow(
                          l10n.get('bgLocNeededMsg'),
                          l10n.get('grant'),
                          () async {
                            await PermissionManager.requestBackgroundLocation();
                            await ref.read(attendanceProvider.notifier).refreshPermissions();
                          },
                        ),
                      if (!perms.notificationsEnabled)
                        _buildPermissionFixRow(
                          l10n.get('notifNeededMsg'),
                          l10n.get('allow'),
                          () async {
                            await PermissionManager.requestNotificationPermission();
                            await ref.read(attendanceProvider.notifier).refreshPermissions();
                          },
                        ),
                      if (!perms.ignoringBatteryOptimizations)
                        _buildPermissionFixRow(
                          l10n.get('batteryNeededMsg'),
                          l10n.get('allow'),
                          () async {
                            await PermissionManager.requestBatteryOptimizationExemption();
                            await ref.read(attendanceProvider.notifier).refreshPermissions();
                          },
                        ),
                    ],
                  ),
                ),

              const SizedBox(height: 6),

              // Primary Action Button (Check-In when not active, Check-Out when active)
              Semantics(
                button: true,
                label: isTracking ? l10n.get('checkOutBtn') : l10n.get('checkInBtn'),
                child: SizedBox(
                  height: 60,
                  child: ElevatedButton.icon(
                    onPressed: attendanceState.isLoading
                        ? null
                        : () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => CameraCaptureScreen(
                                  isCheckIn: !isTracking,
                                  wardName: 'Ward $wardNumber: $wardName',
                                ),
                              ),
                            );
                          },
                    icon: Icon(
                      isTracking ? Icons.logout_rounded : Icons.camera_alt_rounded,
                      size: 26,
                    ),
                    label: Text(
                      isTracking ? l10n.get('checkOutBtn') : l10n.get('checkInBtn'),
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: isTracking ? const Color(0xFFB91C1C) : const Color(0xFF15803D),
                      foregroundColor: Colors.white,
                      elevation: 0,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
              ),

              if (isCheckedOut)
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0FDF4),
                    border: Border.all(color: const Color(0xFF86EFAC)),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    children: [
                      const Icon(Icons.check_circle_outline, color: Color(0xFF15803D), size: 40),
                      const SizedBox(height: 8),
                      Text(
                        l10n.get('shiftCompletedTitle'),
                        style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF14532D),
                          fontSize: 16,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        l10n.get('shiftCompletedDesc'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 13, color: Color(0xFF166534)),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildPermissionFixRow(String label, String actionLabel, VoidCallback onPressed) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: const TextStyle(fontSize: 12, color: Color(0xFF334155)),
            ),
          ),
          const SizedBox(width: 8),
          OutlinedButton(
            onPressed: onPressed,
            style: OutlinedButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              minimumSize: const Size(64, 40),
              side: const BorderSide(color: Color(0xFF1D4ED8)),
            ),
            child: Text(
              actionLabel,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF1D4ED8)),
            ),
          ),
        ],
      ),
    );
  }
}
