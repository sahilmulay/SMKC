import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/guidance/voice_service.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../shared/widgets/app_update_banner.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
import '../../../shared/widgets/ui_components.dart';
import '../../attendance/providers/attendance_provider.dart';
import '../../attendance/screens/camera_capture_screen.dart';
import '../../authentication/providers/auth_provider.dart';
import '../../supervisor/providers/supervisor_provider.dart';
import '../../supervisor/screens/employee_location_detail_screen.dart';
import '../../tasks/providers/task_photos_provider.dart';
import '../../tasks/screens/task_photos_gallery_screen.dart';

class SupervisorDashboardScreen extends ConsumerStatefulWidget {
  const SupervisorDashboardScreen({super.key});

  @override
  ConsumerState<SupervisorDashboardScreen> createState() =>
      _SupervisorDashboardScreenState();
}

class _SupervisorDashboardScreenState
    extends ConsumerState<SupervisorDashboardScreen> {
  int _currentIndex = 0; // 0: Overview, 1: Team, 2: Alerts, 3: Photos
  int _teamSegment = 0; // 0: On Duty, 1: All Staff
  bool _pendingEventsOnly = false;

  String _formatShortTime(String? iso) {
    if (iso == null || iso.isEmpty) return '--:--';
    final idx = iso.indexOf('T');
    if (idx != -1 && iso.length >= idx + 6) {
      return iso.substring(idx + 1, idx + 6);
    }
    return iso;
  }

  void _showDraftBoundaryDialog(AppStrings l10n) {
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

  void _showAccountSheet(
    Map<String, dynamic> user,
    List<Map<String, dynamic>> employees,
    AppLang lang,
    AppStrings l10n,
  ) {
    final fullName = user['fullName']?.toString() ?? user['username']?.toString() ?? 'Supervisor';
    final empMap = user['employee'] as Map<String, dynamic>?;
    final empCode = empMap?['employeeCode']?.toString() ?? '';
    final wardsMap = <String, String>{};
    for (final emp in employees) {
      final wNum = emp['ward_number']?.toString();
      final wName = emp['ward_name']?.toString();
      if (wNum != null && wNum.isNotEmpty) {
        wardsMap[wNum] = wName ?? '';
      }
    }

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Consumer(
        builder: (ctx, sheetRef, _) {
          final currentLang = sheetRef.watch(languageProvider);
          final sheetL10n = AppStrings(currentLang);
          final voiceState = sheetRef.watch(voiceServiceProvider);

          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 36,
                      height: 4,
                      decoration: BoxDecoration(
                        color: AppColors.borderStrong,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      InitialsAvatar(name: fullName, size: 46),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(fullName, style: AppTextStyles.cardTitle.copyWith(fontSize: 16)),
                            const SizedBox(height: 3),
                            Wrap(
                              spacing: 6,
                              children: [
                                StatusBadge.info('SUPERVISOR'),
                                if (empCode.isNotEmpty) StatusBadge.neutral(empCode),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  if (wardsMap.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: wardsMap.entries
                          .map((e) => StatusBadge.neutral(
                              '${sheetL10n.get('supWardLabel')} ${e.key} (${e.value})'))
                          .toList(),
                    ),
                  ],
                  const SizedBox(height: 16),
                  const Divider(),
                  const SizedBox(height: 14),
                  Text(
                    sheetL10n.get('language'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  LanguageSegmentedControl(
                    current: currentLang,
                    onChanged: (option) =>
                        sheetRef.read(languageProvider.notifier).setLanguage(option),
                  ),
                  const SizedBox(height: 12),
                  SurfaceCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        SettingsListRow(
                          icon: voiceState.isMuted
                              ? Icons.volume_off_outlined
                              : Icons.volume_up_outlined,
                          title: sheetL10n.get('guidanceCardHeader'),
                          subtitle: voiceState.isMuted
                              ? sheetL10n.get('voiceMuteLabel')
                              : sheetL10n.get('voiceUnmuteLabel'),
                          trailing: Switch.adaptive(
                            value: !voiceState.isMuted,
                            activeColor: AppColors.primary,
                            onChanged: (_) =>
                                sheetRef.read(voiceServiceProvider.notifier).toggleMute(),
                          ),
                        ),
                        const Divider(indent: 60),
                        SettingsListRow(
                          icon: Icons.policy_outlined,
                          title: sheetL10n.get('boundaryPolicyTitle'),
                          onTap: () {
                            Navigator.pop(ctx);
                            _showDraftBoundaryDialog(sheetL10n);
                          },
                        ),
                        const Divider(indent: 60),
                        SettingsListRow(
                          icon: Icons.logout_rounded,
                          iconColor: AppColors.danger,
                          iconBgColor: AppColors.dangerBg,
                          title: sheetL10n.get('signOut'),
                          titleColor: AppColors.danger,
                          onTap: () {
                            Navigator.pop(ctx);
                            _confirmLogout(sheetL10n);
                          },
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  void _openEmployeeDetail({
    required String employeeId,
    String? name,
    Map<String, dynamic>? liveRecord,
  }) {
    if (employeeId.isEmpty) return;
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => EmployeeLocationDetailScreen(
          employeeId: employeeId,
          initialName: name,
          initialLiveRecord: liveRecord,
        ),
      ),
    );
  }

  Future<void> _openReviewDialog(
    BuildContext context,
    Map<String, dynamic> event,
    AppStrings l10n,
  ) async {
    final notesController = TextEditingController();
    final eventId = event['id']?.toString() ?? '';
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.get('supReviewDialogTitle'), style: AppTextStyles.cardTitle),
        content: TextField(
          controller: notesController,
          maxLines: 3,
          decoration: InputDecoration(
            hintText: l10n.get('supReviewNotesHint'),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(l10n.get('supReviewCancel')),
          ),
          ElevatedButton(
            onPressed: () {
              final text = notesController.text.trim();
              if (text.isNotEmpty) {
                Navigator.pop(ctx, text);
              }
            },
            style: ElevatedButton.styleFrom(minimumSize: const Size(88, 40)),
            child: Text(l10n.get('supReviewSubmit')),
          ),
        ],
      ),
    );
    notesController.dispose();

    if (result != null && eventId.isNotEmpty) {
      final ok = await ref.read(supervisorProvider.notifier).reviewEvent(eventId, result);
      if (ok && mounted && context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(l10n.get('supReviewSuccess')),
            backgroundColor: AppColors.success,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);
    final supState = ref.watch(supervisorProvider);
    final attState = ref.watch(attendanceProvider);
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    final user = authState.user ?? const {};
    final fullName = user['fullName']?.toString() ?? user['username']?.toString() ?? 'Supervisor';
    final isLocked = authState.hasEmployeeProfile &&
        attState.status != AttendanceStatus.presentTracking;
    final pendingEventsCount = supState.geofenceEvents
        .where((e) => (e['resolved'] ?? 0) == 0)
        .length;

    final titles = [
      l10n.get('supervisorPortalTitle'),
      l10n.get('navTeam'),
      l10n.get('navAlerts'),
      l10n.get('workPhotosTitle'),
    ];

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Text(titles[_currentIndex]),
        bottom: const AppBarHairline(),
        actions: [
          IconButton(
            tooltip: l10n.get('refresh'),
            icon: const Icon(Icons.refresh_rounded),
            onPressed: (supState.isLoading && attState.isLoading)
                ? null
                : () {
                    ref.read(supervisorProvider.notifier).refreshAll();
                    if (authState.hasEmployeeProfile) {
                      ref.read(attendanceProvider.notifier).refreshTodayStatus();
                    }
                    if (_currentIndex == 3) {
                      ref.read(taskPhotosProvider.notifier).refreshTasks(
                            includeMyTasks: authState.hasEmployeeProfile,
                          );
                    }
                  },
          ),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: InkWell(
              onTap: () => _showAccountSheet(user, supState.employees, lang, l10n),
              borderRadius: BorderRadius.circular(20),
              child: InitialsAvatar(name: fullName, size: 34),
            ),
          ),
        ],
      ),
      body: IndexedStack(
        index: _currentIndex,
        children: [
          _buildOverviewTab(
            authState: authState,
            supState: supState,
            attState: attState,
            lang: lang,
            l10n: l10n,
            user: user,
            fullName: fullName,
            isLocked: isLocked,
            pendingEventsCount: pendingEventsCount,
          ),
          isLocked
              ? _buildLockedTabView(attState, l10n)
              : _buildTeamTab(supState, l10n),
          isLocked
              ? _buildLockedTabView(attState, l10n)
              : _buildAlertsTab(context, supState, l10n),
          isLocked
              ? _buildLockedTabView(attState, l10n)
              : const TaskPhotosGalleryScreen(embedded: true),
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
              icon: const Icon(Icons.dashboard_outlined),
              selectedIcon: const Icon(Icons.dashboard_rounded),
              label: l10n.get('navOverview'),
            ),
            NavigationDestination(
              icon: const Icon(Icons.groups_outlined),
              selectedIcon: const Icon(Icons.groups_rounded),
              label: l10n.get('navTeam'),
            ),
            NavigationDestination(
              icon: Badge(
                isLabelVisible: !isLocked && pendingEventsCount > 0,
                backgroundColor: AppColors.warning,
                label: Text('$pendingEventsCount'),
                child: const Icon(Icons.notifications_none_rounded),
              ),
              selectedIcon: Badge(
                isLabelVisible: !isLocked && pendingEventsCount > 0,
                backgroundColor: AppColors.warning,
                label: Text('$pendingEventsCount'),
                child: const Icon(Icons.notifications_rounded),
              ),
              label: l10n.get('navAlerts'),
            ),
            NavigationDestination(
              icon: const Icon(Icons.photo_library_outlined),
              selectedIcon: const Icon(Icons.photo_library_rounded),
              label: l10n.get('navPhotos'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildLockedTabView(AttendanceState attState, AppStrings l10n) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        EmptyStateCard(
          icon: Icons.lock_outline_rounded,
          title: attState.status == AttendanceStatus.checkedOut
              ? l10n.get('shiftCompletedTitle')
              : l10n.get('supCheckInUnlockTitle'),
          message: attState.status == AttendanceStatus.checkedOut
              ? l10n.get('shiftCompletedDesc')
              : l10n.get('supCheckInUnlockDesc'),
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 46,
          child: ElevatedButton(
            onPressed: () => setState(() => _currentIndex = 0),
            child: Text(l10n.get('navOverview')),
          ),
        ),
      ],
    );
  }

  Widget _buildOverviewTab({
    required AuthState authState,
    required SupervisorState supState,
    required AttendanceState attState,
    required AppLang lang,
    required AppStrings l10n,
    required Map<String, dynamic> user,
    required String fullName,
    required bool isLocked,
    required int pendingEventsCount,
  }) {
    return RefreshIndicator(
      color: AppColors.primary,
      onRefresh: () async {
        await ref.read(supervisorProvider.notifier).refreshAll();
        if (authState.hasEmployeeProfile) {
          await ref.read(attendanceProvider.notifier).refreshTodayStatus();
        }
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: [
          const AppUpdateBanner(),

          if (supState.errorMessage != null && !isLocked) ...[
            NoticeBanner.danger(
              l10n.translateApiCode(supState.errorCode, fallback: supState.errorMessage),
            ),
            const SizedBox(height: 12),
          ],

          // Supervisor Attendance Hero Card (when account has employee profile)
          if (authState.hasEmployeeProfile) ...[
            _buildSupervisorAttendanceCard(context, authState, attState, fullName, l10n),
            const SizedBox(height: 14),
            NextStepGuidanceCard(
              decision: GuidanceEngine.evaluate(
                GuidanceInput(
                  userId: user['id']?.toString(),
                  userRole: GuidanceRole.supervisor,
                  language: lang,
                  screen: GuidanceScreen.supervisorDashboard,
                  attendanceState: attState.status == AttendanceStatus.presentTracking
                      ? GuidanceAttendanceState.presentTracking
                      : attState.status == AttendanceStatus.checkedOut
                          ? GuidanceAttendanceState.checkedOut
                          : GuidanceAttendanceState.notCheckedIn,
                  gpsEnabled: attState.permissions?.locationServiceEnabled ?? true,
                ),
              ),
            ),
            const SizedBox(height: 14),
          ],

          if (isLocked)
            EmptyStateCard(
              icon: Icons.lock_outline_rounded,
              title: attState.status == AttendanceStatus.checkedOut
                  ? l10n.get('shiftCompletedTitle')
                  : l10n.get('supCheckInUnlockTitle'),
              message: attState.status == AttendanceStatus.checkedOut
                  ? l10n.get('shiftCompletedDesc')
                  : l10n.get('supCheckInUnlockDesc'),
            )
          else ...[
            // Crisp 3-Column KPI Strip
            SectionHeader(title: l10n.get('navOverview')),
            Row(
              children: [
                _KpiCard(
                  label: l10n.get('supActiveDuty'),
                  value: supState.liveStaff.length.toString(),
                  accent: AppColors.success,
                  onTap: () => setState(() {
                    _teamSegment = 0;
                    _currentIndex = 1;
                  }),
                ),
                const SizedBox(width: 10),
                _KpiCard(
                  label: l10n.get('supAssignedStaff'),
                  value: supState.employees.length.toString(),
                  accent: AppColors.primary,
                  onTap: () => setState(() {
                    _teamSegment = 1;
                    _currentIndex = 1;
                  }),
                ),
                const SizedBox(width: 10),
                _KpiCard(
                  label: l10n.get('supPendingEvents'),
                  value: pendingEventsCount.toString(),
                  accent: pendingEventsCount > 0 ? AppColors.warning : AppColors.textMuted,
                  onTap: () => setState(() {
                    _pendingEventsOnly = true;
                    _currentIndex = 2;
                  }),
                ),
              ],
            ),
            const SizedBox(height: 18),

            // Quick Actions Grouped List
            SurfaceCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  SettingsListRow(
                    icon: Icons.groups_outlined,
                    iconColor: AppColors.primary,
                    title: l10n.get('supStaffTab'),
                    subtitle: '${supState.liveStaff.length} / ${supState.employees.length}',
                    onTap: () => setState(() => _currentIndex = 1),
                  ),
                  const Divider(indent: 60),
                  SettingsListRow(
                    icon: Icons.photo_library_outlined,
                    iconColor: AppColors.accent,
                    title: l10n.get('workPhotosTitle'),
                    subtitle: l10n.get('workPhotosDesc'),
                    onTap: () => setState(() => _currentIndex = 3),
                  ),
                  const Divider(indent: 60),
                  SettingsListRow(
                    icon: Icons.notifications_none_rounded,
                    iconColor: pendingEventsCount > 0 ? AppColors.warning : AppColors.textMuted,
                    title: l10n.get('supEventsTab'),
                    subtitle: '$pendingEventsCount ${l10n.get('supPendingBadge')}',
                    onTap: () => setState(() {
                      _pendingEventsOnly = pendingEventsCount > 0;
                      _currentIndex = 2;
                    }),
                  ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 14),
          NoticeBanner.warning(
            l10n.get('draftNoticeShort'),
            onTap: () => _showDraftBoundaryDialog(l10n),
          ),
        ],
      ),
    );
  }

  Widget _buildSupervisorAttendanceCard(
    BuildContext context,
    AuthState authState,
    AttendanceState attState,
    String fullName,
    AppStrings l10n,
  ) {
    final record = attState.todayRecord;
    final checkInStr = _formatShortTime(record?['check_in_time']?.toString());
    final checkOutStr = _formatShortTime(record?['check_out_time']?.toString());
    final isCheckedIn = attState.status == AttendanceStatus.presentTracking;
    final isCheckedOut = attState.status == AttendanceStatus.checkedOut;

    return SurfaceCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              InitialsAvatar(name: fullName, size: 42),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(fullName, style: AppTextStyles.cardTitle.copyWith(fontSize: 16)),
                    const SizedBox(height: 2),
                    Text(l10n.get('supMyAttendance'), style: AppTextStyles.caption),
                  ],
                ),
              ),
              if (attState.isLoading)
                const SizedBox(
                  height: 16,
                  width: 16,
                  child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.primary),
                ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              if (isCheckedIn)
                StatusBadge.success(l10n.get('activeDuty'), showDot: true)
              else if (isCheckedOut)
                StatusBadge.info(l10n.get('shiftCompleted'), showDot: true)
              else
                StatusBadge.warning(l10n.get('notCheckedIn'), showDot: true),
            ],
          ),
          if (record != null) ...[
            const SizedBox(height: 8),
            Text(
              '${l10n.get('checkInTime')}: $checkInStr'
              '${record['check_out_time'] != null ? '  •  ${l10n.get('checkOutTime')}: $checkOutStr' : ''}',
              style: AppTextStyles.caption.copyWith(
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ],
          if (isCheckedIn && attState.offlinePendingCount > 0) ...[
            const SizedBox(height: 10),
            NoticeBanner.warning(
              '${attState.offlinePendingCount} ${l10n.get('queuedPointsLabel')}',
              onTap: attState.isSyncingQueue
                  ? null
                  : () => ref.read(attendanceProvider.notifier).syncOfflineQueueNow(),
              trailing: Text(
                l10n.get('syncNowBtn'),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
            ),
          ],
          if (!isCheckedOut) ...[
            const SizedBox(height: 14),
            SizedBox(
              height: 48,
              child: ElevatedButton.icon(
                onPressed: attState.isLoading
                    ? null
                    : () async {
                        final empMap = authState.user?['employee'] as Map<String, dynamic>?;
                        final wardLabel = empMap != null
                            ? 'Ward ${empMap['wardNumber'] ?? ''}: ${empMap['wardName'] ?? 'Assigned Ward'}'
                            : 'Assigned Ward';
                        final ok = await Navigator.push<bool>(
                          context,
                          MaterialPageRoute(
                            builder: (_) => CameraCaptureScreen(
                              isCheckIn: !isCheckedIn,
                              wardName: wardLabel,
                            ),
                          ),
                        );
                        if (ok == true) {
                          ref.read(attendanceProvider.notifier).refreshTodayStatus();
                          ref.read(supervisorProvider.notifier).refreshAll();
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: isCheckedIn ? AppColors.danger : AppColors.success,
                ),
                icon: Icon(
                  isCheckedIn ? Icons.logout_rounded : Icons.camera_alt_outlined,
                  size: 18,
                ),
                label: Text(
                  isCheckedIn ? l10n.get('checkOutBtn') : l10n.get('checkInBtn'),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildTeamTab(SupervisorState supState, AppStrings l10n) {
    return Column(
      children: [
        Container(
          color: AppColors.surface,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: SegmentedControl<int>(
            value: _teamSegment,
            onChanged: (v) => setState(() => _teamSegment = v),
            options: [
              SegmentedOption(
                value: 0,
                label: '${l10n.get('supActiveTab')} (${supState.liveStaff.length})',
              ),
              SegmentedOption(
                value: 1,
                label: '${l10n.get('supStaffTab')} (${supState.employees.length})',
              ),
            ],
          ),
        ),
        const Divider(height: 1, color: AppColors.border),
        Expanded(
          child: RefreshIndicator(
            color: AppColors.primary,
            onRefresh: () => ref.read(supervisorProvider.notifier).refreshAll(),
            child: supState.isLoading
                ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
                : _teamSegment == 0
                    ? _buildActiveList(supState, l10n)
                    : _buildAllStaffList(supState, l10n),
          ),
        ),
      ],
    );
  }

  Widget _buildActiveList(SupervisorState supState, AppStrings l10n) {
    if (supState.liveStaff.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          EmptyStateCard(
            icon: Icons.person_off_outlined,
            title: l10n.get('supNoActiveStaff'),
          ),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: supState.liveStaff.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final item = supState.liveStaff[index];
        final empId = item['employee_id']?.toString() ?? '';
        final name = item['employee_name']?.toString() ?? 'Employee';
        final code = item['employee_code']?.toString() ?? '';
        final wardNum = item['ward_number']?.toString() ?? '-';
        final wardName = item['ward_name']?.toString() ?? '';
        final checkIn = _formatShortTime(item['check_in_time']?.toString());
        final statusText = l10n.translateStatus(item['latest_status']?.toString());

        return SurfaceCard(
          padding: const EdgeInsets.all(14),
          onTap: () => _openEmployeeDetail(
            employeeId: empId,
            name: name,
            liveRecord: item,
          ),
          child: Row(
            children: [
              InitialsAvatar(
                name: name,
                size: 40,
                backgroundColor: AppColors.successBg,
                foregroundColor: AppColors.success,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: AppTextStyles.cardTitle),
                    const SizedBox(height: 2),
                    Text(
                      '$code • ${l10n.get('supWardLabel')} $wardNum ($wardName)',
                      style: AppTextStyles.caption,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        StatusBadge.success(statusText, showDot: true),
                        Text(
                          '${l10n.get('checkInTime')}: $checkIn',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textMuted,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.textMuted),
            ],
          ),
        );
      },
    );
  }

  Widget _buildAllStaffList(SupervisorState supState, AppStrings l10n) {
    if (supState.employees.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          EmptyStateCard(
            icon: Icons.groups_outlined,
            title: l10n.get('supNoStaffFound'),
          ),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: supState.employees.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final emp = supState.employees[index];
        final empId = emp['id']?.toString() ?? '';
        final name = emp['full_name']?.toString() ?? 'Employee';
        final code = emp['employee_code']?.toString() ?? '';
        final designation = emp['designation']?.toString() ?? '';
        final wardNum = emp['ward_number']?.toString() ?? '-';
        final phone = emp['phone']?.toString() ?? '';

        Map<String, dynamic>? liveRecord;
        for (final live in supState.liveStaff) {
          if (live['employee_id']?.toString() == empId) {
            liveRecord = live;
            break;
          }
        }
        final isOnline = liveRecord != null;

        return SurfaceCard(
          padding: const EdgeInsets.all(14),
          onTap: () => _openEmployeeDetail(
            employeeId: empId,
            name: name,
            liveRecord: liveRecord,
          ),
          child: Row(
            children: [
              InitialsAvatar(name: name, size: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(name, style: AppTextStyles.cardTitle),
                        ),
                        if (isOnline)
                          StatusBadge.success(l10n.get('supActiveTab'), showDot: true),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '$code • $designation',
                      style: AppTextStyles.caption,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${l10n.get('supWardLabel')} $wardNum${phone.isNotEmpty ? ' • $phone' : ''}',
                      style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 4),
              const Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.textMuted),
            ],
          ),
        );
      },
    );
  }

  Widget _buildAlertsTab(
    BuildContext context,
    SupervisorState supState,
    AppStrings l10n,
  ) {
    final visibleEvents = _pendingEventsOnly
        ? supState.geofenceEvents.where((ev) => (ev['resolved'] ?? 0) == 0).toList()
        : supState.geofenceEvents;

    return Column(
      children: [
        Container(
          color: AppColors.surface,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: SegmentedControl<bool>(
            value: _pendingEventsOnly,
            onChanged: (v) => setState(() => _pendingEventsOnly = v),
            options: [
              SegmentedOption(value: false, label: l10n.get('supFilterAllEvents')),
              SegmentedOption(value: true, label: l10n.get('supFilterPendingOnly')),
            ],
          ),
        ),
        const Divider(height: 1, color: AppColors.border),
        Expanded(
          child: RefreshIndicator(
            color: AppColors.primary,
            onRefresh: () => ref.read(supervisorProvider.notifier).refreshAll(),
            child: visibleEvents.isEmpty
                ? ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      EmptyStateCard(
                        icon: Icons.verified_user_outlined,
                        title: l10n.get('supNoEvents'),
                      ),
                    ],
                  )
                : ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: visibleEvents.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (context, index) {
                      final ev = visibleEvents[index];
                      final resolved = (ev['resolved'] ?? 0) == 1;
                      final empId = ev['employee_id']?.toString() ?? '';
                      final empName = ev['employee_name']?.toString() ?? 'Employee';
                      final wardNum = ev['ward_number']?.toString() ?? '-';
                      final eventType = ev['event_type']?.toString() ?? 'TRANSITION';
                      final time = _formatShortTime(ev['created_at']?.toString());
                      final notes = ev['resolution_notes']?.toString();

                      return SurfaceCard(
                        padding: const EdgeInsets.all(14),
                        onTap: () => _openEmployeeDetail(employeeId: empId, name: empName),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '$empName • ${l10n.get('supWardLabel')} $wardNum',
                                    style: AppTextStyles.cardTitle,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                resolved
                                    ? StatusBadge.success(l10n.get('supReviewedBadge'))
                                    : StatusBadge.warning(l10n.get('supPendingBadge')),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text(
                              '$eventType • $time',
                              style: AppTextStyles.caption.copyWith(
                                fontFeatures: const [FontFeature.tabularFigures()],
                              ),
                            ),
                            if (notes != null && notes.isNotEmpty) ...[
                              const SizedBox(height: 8),
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(
                                  color: AppColors.surfaceSubtle,
                                  borderRadius: BorderRadius.circular(AppRadius.sm + 2),
                                ),
                                child: Text(
                                  notes,
                                  style: AppTextStyles.caption.copyWith(
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ),
                            ],
                            const SizedBox(height: 10),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.end,
                              children: [
                                TextButton(
                                  onPressed: () =>
                                      _openEmployeeDetail(employeeId: empId, name: empName),
                                  child: Text(l10n.get('supViewEmployee')),
                                ),
                                if (!resolved) ...[
                                  const SizedBox(width: 6),
                                  ElevatedButton(
                                    onPressed: supState.isReviewing
                                        ? null
                                        : () => _openReviewDialog(context, ev, l10n),
                                    style: ElevatedButton.styleFrom(
                                      minimumSize: const Size(84, 38),
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 14, vertical: 6),
                                    ),
                                    child: Text(l10n.get('supReviewBtn')),
                                  ),
                                ],
                              ],
                            ),
                          ],
                        ),
                      );
                    },
                  ),
          ),
        ),
      ],
    );
  }
}

class _KpiCard extends StatelessWidget {
  final String label;
  final String value;
  final Color accent;
  final VoidCallback onTap;

  const _KpiCard({
    required this.label,
    required this.value,
    required this.accent,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: SurfaceCard(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              value,
              style: AppTextStyles.tabularNumber.copyWith(color: accent),
            ),
            const SizedBox(height: 4),
            Text(
              label,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w500,
                color: AppColors.textSecondary,
                height: 1.25,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
