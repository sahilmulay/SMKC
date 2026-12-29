import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/guidance/voice_service.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/permissions/permission_manager.dart';
import '../../../core/theme/app_theme.dart';
import '../../../shared/widgets/app_update_banner.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
import '../../../shared/widgets/ui_components.dart';
import '../../attendance/providers/attendance_provider.dart';
import '../../attendance/screens/camera_capture_screen.dart';
import '../../authentication/providers/auth_provider.dart';
import '../../tasks/providers/task_photos_provider.dart';
import '../../tasks/screens/task_camera_capture_screen.dart';
import '../../tasks/screens/task_photos_gallery_screen.dart';

class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  int _currentIndex = 0; // 0: Duty, 1: Photos, 2: Account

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

  String _formatTime(String? iso) {
    if (iso == null || iso.isEmpty) return '--:--';
    try {
      return DateTime.parse(iso).toLocal().toString().substring(11, 16);
    } catch (_) {
      return '--:--';
    }
  }

  void _confirmLogout(AppStrings l10n) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.get('signOutConfirmTitle'), style: AppTextStyles.cardTitle),
        content: Text(l10n.get('signOutConfirmDesc'), style: AppTextStyles.caption),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(l10n.get('supReviewCancel')),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              ref.read(authProvider.notifier).logout();
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.danger,
              minimumSize: const Size(88, 40),
            ),
            child: Text(l10n.get('signOut')),
          ),
        ],
      ),
    );
  }

  void _showDraftPolicyDialog(AppStrings l10n) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.get('supDraftDialogTitle'), style: AppTextStyles.cardTitle),
        content: Text(l10n.get('supDraftDialogBody'), style: AppTextStyles.caption),
        actions: [
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx),
            style: ElevatedButton.styleFrom(minimumSize: const Size(80, 40)),
            child: Text(l10n.get('closeBtn')),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);
    final attendanceState = ref.watch(attendanceProvider);
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    final user = authState.user;
    final userId = user?['id']?.toString();
    final employee = user?['employee'] as Map<String, dynamic>?;

    final employeeName = employee?['fullName']?.toString() ?? user?['fullName']?.toString() ?? '';
    final employeeCode = employee?['employeeCode']?.toString() ?? '';
    final designation = employee?['designation']?.toString() ?? '';
    final departmentName = employee?['departmentName']?.toString() ?? '';
    final wardNumber = employee?['wardNumber']?.toString() ?? '-';
    final wardName = employee?['wardName']?.toString() ?? '';

    final titles = [
      l10n.get('todayShift'),
      l10n.get('workPhotosTitle'),
      l10n.get('navAccount'),
    ];

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(titles[_currentIndex]),
            if (_currentIndex == 0 && wardNumber != '-')
              Text(
                '${l10n.get('supWardLabel')} $wardNumber • $wardName',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w500,
                  color: AppColors.textMuted,
                ),
              ),
          ],
        ),
        bottom: const AppBarHairline(),
        actions: [
          if (_currentIndex != 2)
            IconButton(
              tooltip: l10n.get('refresh'),
              icon: const Icon(Icons.refresh_rounded),
              onPressed: () {
                ref.read(attendanceProvider.notifier).refreshTodayStatus();
                if (_currentIndex == 1) {
                  ref.read(taskPhotosProvider.notifier).refreshTasks(includeMyTasks: true);
                }
              },
            ),
        ],
      ),
      body: IndexedStack(
        index: _currentIndex,
        children: [
          _buildDutyTab(
            authState: authState,
            attendanceState: attendanceState,
            lang: lang,
            l10n: l10n,
            userId: userId,
            employeeName: employeeName,
            wardNumber: wardNumber,
            wardName: wardName,
          ),
          const TaskPhotosGalleryScreen(embedded: true),
          _buildAccountTab(
            attendanceState: attendanceState,
            lang: lang,
            l10n: l10n,
            userId: userId,
            employeeName: employeeName,
            employeeCode: employeeCode,
            designation: designation,
            departmentName: departmentName,
            wardNumber: wardNumber,
            wardName: wardName,
          ),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: AppColors.surface,
          border: Border(top: BorderSide(color: AppColors.border)),
        ),
        child: NavigationBar(
          selectedIndex: _currentIndex,
          onDestinationSelected: (idx) => setState(() => _currentIndex = idx),
          destinations: [
            NavigationDestination(
              icon: const Icon(Icons.schedule_outlined),
              selectedIcon: const Icon(Icons.schedule_rounded),
              label: l10n.get('navDuty'),
            ),
            NavigationDestination(
              icon: const Icon(Icons.photo_library_outlined),
              selectedIcon: const Icon(Icons.photo_library_rounded),
              label: l10n.get('navPhotos'),
            ),
            NavigationDestination(
              icon: const Icon(Icons.person_outline_rounded),
              selectedIcon: const Icon(Icons.person_rounded),
              label: l10n.get('navAccount'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDutyTab({
    required AuthState authState,
    required AttendanceState attendanceState,
    required AppLang lang,
    required AppStrings l10n,
    required String? userId,
    required String employeeName,
    required String wardNumber,
    required String wardName,
  }) {
    final isTracking = attendanceState.status == AttendanceStatus.presentTracking;
    final isCheckedOut = attendanceState.status == AttendanceStatus.checkedOut;
    final perms = attendanceState.permissions;
    final record = attendanceState.todayRecord;
    final checkInStr = _formatTime(record?['check_in_time']?.toString());
    final checkOutStr = _formatTime(record?['check_out_time']?.toString());
    final dutyMins = record?['total_duty_minutes']?.toString();

    return RefreshIndicator(
      color: AppColors.primary,
      onRefresh: () async {
        await ref.read(attendanceProvider.notifier).refreshTodayStatus();
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: [
          const AppUpdateBanner(),

          if (attendanceState.isOfflineFallback || authState.isOfflineSession) ...[
            NoticeBanner.danger(l10n.get('offlineBanner')),
            const SizedBox(height: 12),
          ],

          // Primary Shift Status Hero Card
          SurfaceCard(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    InitialsAvatar(name: employeeName, size: 42),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            employeeName,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${l10n.get('permanentWard')}: $wardNumber ($wardName)',
                            style: AppTextStyles.caption,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                    if (attendanceState.isLoading)
                      const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: AppColors.primary,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                const Divider(),
                const SizedBox(height: 14),

                // Status badge
                Row(
                  children: [
                    if (isTracking)
                      StatusBadge.success(l10n.get('activeDuty'), showDot: true)
                    else if (isCheckedOut)
                      StatusBadge.info(l10n.get('shiftCompleted'), showDot: true)
                    else
                      StatusBadge.warning(l10n.get('notCheckedIn'), showDot: true),
                  ],
                ),
                const SizedBox(height: 14),

                // Shift time metrics row
                Row(
                  children: [
                    _MetricColumn(
                      label: l10n.get('checkInTime'),
                      value: record != null ? checkInStr : '--:--',
                    ),
                    Container(width: 1, height: 34, color: AppColors.divider),
                    _MetricColumn(
                      label: l10n.get('checkOutTime'),
                      value: record?['check_out_time'] != null ? checkOutStr : '--:--',
                    ),
                    Container(width: 1, height: 34, color: AppColors.divider),
                    _MetricColumn(
                      label: l10n.get('mins'),
                      value: dutyMins ?? '--',
                    ),
                  ],
                ),

                if (record != null) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceSubtle,
                      borderRadius: BorderRadius.circular(AppRadius.sm + 2),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.my_location_rounded, size: 15, color: AppColors.textMuted),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            '${l10n.get('geofenceStatus')}: ${l10n.translateStatus(record['check_in_status']?.toString())}',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                const SizedBox(height: 16),

                // Primary Action Button — hidden cleanly once shift is completed
                if (isCheckedOut)
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.successBg,
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      border: Border.all(color: AppColors.successBorder),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.check_circle_outline_rounded,
                            color: AppColors.success, size: 22),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                l10n.get('shiftCompletedTitle'),
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.success,
                                ),
                              ),
                              const SizedBox(height: 1),
                              Text(
                                l10n.get('shiftCompletedDesc'),
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.success,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  SizedBox(
                    height: 52,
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
                        isTracking ? Icons.logout_rounded : Icons.camera_alt_outlined,
                        size: 20,
                      ),
                      label: Text(
                        isTracking ? l10n.get('checkOutBtn') : l10n.get('checkInBtn'),
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: isTracking ? AppColors.danger : AppColors.success,
                        foregroundColor: Colors.white,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Next-Step Voice Guidance Card
          NextStepGuidanceCard(
            decision: _resolveGuidanceDecision(
              lang,
              userId,
              attendanceState,
              ref.watch(taskPhotosProvider).myTasks.any((t) => t['status'] == 'IN_PROGRESS'),
            ),
          ),

          // Quick Work Photos Card while on active duty
          if (isTracking) ...[
            const SizedBox(height: 14),
            SurfaceCard(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.photo_camera_outlined,
                          size: 18, color: AppColors.primary),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          l10n.get('workPhotosTitle'),
                          style: AppTextStyles.cardTitle,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(l10n.get('workPhotosDesc'), style: AppTextStyles.caption),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => setState(() => _currentIndex = 1),
                          child: Text(l10n.get('viewAllBtn')),
                        ),
                      ),
                      const SizedBox(width: 10),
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
                          icon: const Icon(Icons.add_a_photo_outlined, size: 17),
                          label: Text(l10n.get('beforePhotoBtn')),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],

          // Actionable Offline Queue Notice (only shown when items are queued or syncing)
          if (attendanceState.offlinePendingCount > 0 || attendanceState.isSyncingQueue) ...[
            const SizedBox(height: 14),
            SurfaceCard(
              color: AppColors.warningBg,
              borderColor: AppColors.warningBorder,
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  Icon(
                    attendanceState.isSyncingQueue
                        ? Icons.sync_rounded
                        : Icons.cloud_upload_outlined,
                    color: AppColors.warning,
                    size: 20,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      attendanceState.isSyncingQueue
                          ? l10n.get('syncingNow')
                          : '${attendanceState.offlinePendingCount} ${l10n.get('queuedPointsLabel')}',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppColors.warning,
                      ),
                    ),
                  ),
                  if (!attendanceState.isSyncingQueue)
                    TextButton(
                      onPressed: () =>
                          ref.read(attendanceProvider.notifier).syncOfflineQueueNow(),
                      child: Text(l10n.get('syncNowBtn')),
                    ),
                ],
              ),
            ),
          ],

          // Actionable Permissions Warning (only when incomplete)
          if (perms != null && !perms.allReadyForTracking && !isCheckedOut) ...[
            const SizedBox(height: 14),
            SurfaceCard(
              borderColor: AppColors.warningBorder,
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.location_off_outlined,
                          color: AppColors.warning, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          l10n.get('permissionsTitle'),
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (!perms.locationServiceEnabled)
                    _PermissionRow(
                      label: l10n.get('gpsDisabledMsg'),
                      actionLabel: l10n.get('enableGps'),
                      onPressed: () async {
                        await PermissionManager.openLocationSettings();
                        await ref.read(attendanceProvider.notifier).refreshPermissions();
                      },
                    ),
                  if (perms.locationPermission != LocationPermission.always)
                    _PermissionRow(
                      label: l10n.get('bgLocNeededMsg'),
                      actionLabel: l10n.get('grant'),
                      onPressed: () async {
                        await PermissionManager.requestBackgroundLocation();
                        await ref.read(attendanceProvider.notifier).refreshPermissions();
                      },
                    ),
                  if (!perms.notificationsEnabled)
                    _PermissionRow(
                      label: l10n.get('notifNeededMsg'),
                      actionLabel: l10n.get('allow'),
                      onPressed: () async {
                        await PermissionManager.requestNotificationPermission();
                        await ref.read(attendanceProvider.notifier).refreshPermissions();
                      },
                    ),
                  if (!perms.ignoringBatteryOptimizations)
                    _PermissionRow(
                      label: l10n.get('batteryNeededMsg'),
                      actionLabel: l10n.get('allow'),
                      onPressed: () async {
                        await PermissionManager.requestBatteryOptimizationExemption();
                        await ref.read(attendanceProvider.notifier).refreshPermissions();
                      },
                    ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 14),
          NoticeBanner.warning(
            l10n.get('draftNoticeShort'),
            onTap: () => _showDraftPolicyDialog(l10n),
          ),
        ],
      ),
    );
  }

  Widget _buildAccountTab({
    required AttendanceState attendanceState,
    required AppLang lang,
    required AppStrings l10n,
    required String? userId,
    required String employeeName,
    required String employeeCode,
    required String designation,
    required String departmentName,
    required String wardNumber,
    required String wardName,
  }) {
    final voiceState = ref.watch(voiceServiceProvider);
    final perms = attendanceState.permissions;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        // Employee Identity Card
        SurfaceCard(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              InitialsAvatar(name: employeeName, size: 50),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      employeeName,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '$designation • $departmentName',
                      style: AppTextStyles.caption,
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: [
                        if (employeeCode.isNotEmpty) StatusBadge.info(employeeCode),
                        StatusBadge.neutral('${l10n.get('supWardLabel')} $wardNumber'),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),

        SectionHeader(title: l10n.get('preferencesSection')),
        SurfaceCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                l10n.get('language'),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              LanguageSegmentedControl(
                current: lang,
                onChanged: (option) =>
                    ref.read(languageProvider.notifier).setLanguage(option, userId: userId),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        SurfaceCard(
          padding: EdgeInsets.zero,
          child: SettingsListRow(
            icon: voiceState.isMuted
                ? Icons.volume_off_outlined
                : Icons.volume_up_outlined,
            title: l10n.get('guidanceCardHeader'),
            subtitle: voiceState.isMuted
                ? l10n.get('voiceMuteLabel')
                : l10n.get('voiceUnmuteLabel'),
            trailing: Switch.adaptive(
              value: !voiceState.isMuted,
              activeColor: AppColors.primary,
              onChanged: (_) => ref.read(voiceServiceProvider.notifier).toggleMute(),
            ),
          ),
        ),
        const SizedBox(height: 20),

        SectionHeader(title: l10n.get('systemStatusSection')),
        SurfaceCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              SettingsListRow(
                icon: attendanceState.offlinePendingCount > 0
                    ? Icons.cloud_queue_rounded
                    : Icons.cloud_done_outlined,
                iconColor: attendanceState.offlinePendingCount > 0
                    ? AppColors.warning
                    : AppColors.success,
                title: l10n.get('offlineQueueTitle'),
                subtitle: attendanceState.offlinePendingCount > 0
                    ? '${attendanceState.offlinePendingCount} ${l10n.get('queuedPointsLabel')}'
                    : l10n.get('allSyncedLabel'),
                trailing: attendanceState.offlinePendingCount > 0
                    ? TextButton(
                        onPressed: attendanceState.isSyncingQueue
                            ? null
                            : () =>
                                ref.read(attendanceProvider.notifier).syncOfflineQueueNow(),
                        child: Text(l10n.get('syncNowBtn')),
                      )
                    : null,
              ),
              const Divider(indent: 60),
              SettingsListRow(
                icon: Icons.gps_fixed_rounded,
                iconColor: (perms?.allReadyForTracking ?? true)
                    ? AppColors.success
                    : AppColors.warning,
                title: l10n.get('permissionsTitle'),
                subtitle: (perms?.allReadyForTracking ?? true)
                    ? l10n.get('goodAccuracy')
                    : l10n.get('bgLocNeededMsg'),
                onTap: () => ref.read(attendanceProvider.notifier).refreshPermissions(),
              ),
              const Divider(indent: 60),
              SettingsListRow(
                icon: Icons.policy_outlined,
                title: l10n.get('boundaryPolicyTitle'),
                subtitle: '$wardNumber • $wardName',
                onTap: () => _showDraftPolicyDialog(l10n),
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),

        SurfaceCard(
          padding: EdgeInsets.zero,
          borderColor: AppColors.dangerBorder,
          child: SettingsListRow(
            icon: Icons.logout_rounded,
            iconColor: AppColors.danger,
            iconBgColor: AppColors.dangerBg,
            title: l10n.get('signOut'),
            titleColor: AppColors.danger,
            onTap: () => _confirmLogout(l10n),
          ),
        ),
      ],
    );
  }
}

class _MetricColumn extends StatelessWidget {
  final String label;
  final String value;

  const _MetricColumn({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        children: [
          Text(
            value,
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w500,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }
}

class _PermissionRow extends StatelessWidget {
  final String label;
  final String actionLabel;
  final VoidCallback onPressed;

  const _PermissionRow({
    required this.label,
    required this.actionLabel,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Row(
        children: [
          Expanded(
            child: Text(label, style: AppTextStyles.caption),
          ),
          const SizedBox(width: 10),
          OutlinedButton(
            onPressed: onPressed,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.primary,
              side: const BorderSide(color: AppColors.primary),
              minimumSize: const Size(64, 36),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            ),
            child: Text(actionLabel, style: const TextStyle(fontSize: 12)),
          ),
        ],
      ),
    );
  }
}
