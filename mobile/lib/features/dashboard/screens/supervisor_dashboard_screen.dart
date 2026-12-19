import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../shared/widgets/app_update_banner.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
import '../../attendance/providers/attendance_provider.dart';
import '../../attendance/screens/camera_capture_screen.dart';
import '../../authentication/providers/auth_provider.dart';
import '../../supervisor/providers/supervisor_provider.dart';
import '../../supervisor/screens/employee_location_detail_screen.dart';
import '../../tasks/screens/task_photos_gallery_screen.dart';

class SupervisorDashboardScreen extends ConsumerStatefulWidget {
  const SupervisorDashboardScreen({super.key});

  @override
  ConsumerState<SupervisorDashboardScreen> createState() =>
      _SupervisorDashboardScreenState();
}

class _SupervisorDashboardScreenState
    extends ConsumerState<SupervisorDashboardScreen> {
  final ScrollController _scrollController = ScrollController();
  final GlobalKey _listSectionKey = GlobalKey();
  int _selectedTab = 0; // 0: Active, 1: Staff, 2: Events
  bool _pendingEventsOnly = false;

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  String _formatShortTime(String? iso) {
    if (iso == null || iso.isEmpty) return '--:--';
    final idx = iso.indexOf('T');
    if (idx != -1 && iso.length >= idx + 6) {
      return iso.substring(idx + 1, idx + 6);
    }
    return iso;
  }

  void _jumpToTab(int tabIndex, {bool pendingOnly = false}) {
    setState(() {
      _selectedTab = tabIndex;
      if (tabIndex == 2) {
        _pendingEventsOnly = pendingOnly;
      }
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final ctx = _listSectionKey.currentContext;
      if (ctx != null) {
        Scrollable.ensureVisible(
          ctx,
          duration: const Duration(milliseconds: 260),
          curve: Curves.easeOut,
        );
      }
    });
  }

  void _showDraftBoundaryDialog(AppStrings l10n) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        title: Text(
          l10n.get('supDraftDialogTitle'),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
        ),
        content: Text(
          l10n.get('supDraftDialogBody'),
          style: const TextStyle(fontSize: 13, color: Color(0xFF334155), height: 1.4),
        ),
        actions: [
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF1D4ED8),
              foregroundColor: Colors.white,
            ),
            child: Text(l10n.get('closeBtn')),
          ),
        ],
      ),
    );
  }

  void _showSupervisorProfileDialog(
    Map<String, dynamic> user,
    List<Map<String, dynamic>> employees,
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

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        title: Text(
          fullName,
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${l10n.get('roleLabel')}: SUPERVISOR',
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8))),
            if (empCode.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text('ID: $empCode', style: const TextStyle(fontSize: 13, color: Color(0xFF334155))),
            ],
            if (wardsMap.isNotEmpty) ...[
              const SizedBox(height: 10),
              Text(
                '${l10n.get('supWardLabel')}:',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
              ),
              const SizedBox(height: 4),
              ...wardsMap.entries.map(
                (entry) => Padding(
                  padding: const EdgeInsets.only(bottom: 3),
                  child: Text(
                    '• ${l10n.get('supWardLabel')} ${entry.key} (${entry.value})',
                    style: const TextStyle(fontSize: 12, color: Color(0xFF334155)),
                  ),
                ),
              ),
            ],
          ],
        ),
        actions: [
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF1D4ED8),
              foregroundColor: Colors.white,
            ),
            child: Text(l10n.get('closeBtn')),
          ),
        ],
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
        backgroundColor: Colors.white,
        title: Text(
          l10n.get('supReviewDialogTitle'),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
        ),
        content: TextField(
          controller: notesController,
          maxLines: 3,
          decoration: InputDecoration(
            hintText: l10n.get('supReviewNotesHint'),
            border: const OutlineInputBorder(),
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
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF1D4ED8),
              foregroundColor: Colors.white,
            ),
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
            backgroundColor: const Color(0xFF15803D),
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
    final pendingEventsCount = supState.geofenceEvents
        .where((e) => (e['resolved'] ?? 0) == 0)
        .length;

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF0F172A),
        surfaceTintColor: Colors.white,
        elevation: 0,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(height: 1, color: const Color(0xFFE2E8F0)),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              l10n.get('appTitle'),
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
            ),
            Text(
              l10n.get('supervisorPortalTitle'),
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8)),
            ),
          ],
        ),
        actions: [
          PopupMenuButton<AppLang>(
            tooltip: l10n.get('language'),
            color: Colors.white,
            icon: const Icon(Icons.translate, color: Color(0xFF1D4ED8)),
            onSelected: (selected) => ref.read(languageProvider.notifier).setLanguage(selected),
            itemBuilder: (ctx) => AppLang.values
                .map(
                  (option) => PopupMenuItem<AppLang>(
                    value: option,
                    child: Row(
                      children: [
                        if (option == lang)
                          const Icon(Icons.check, size: 16, color: Color(0xFF1D4ED8))
                        else
                          const SizedBox(width: 16),
                        const SizedBox(width: 8),
                        Text(option.nativeLabel, style: const TextStyle(fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ),
                )
                .toList(),
          ),
          IconButton(
            tooltip: l10n.get('refresh'),
            icon: const Icon(Icons.refresh, color: Color(0xFF0F172A)),
            onPressed: (supState.isLoading && attState.isLoading)
                ? null
                : () {
                    ref.read(supervisorProvider.notifier).refreshAll();
                    if (authState.hasEmployeeProfile) {
                      ref.read(attendanceProvider.notifier).refreshTodayStatus();
                    }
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
          await ref.read(supervisorProvider.notifier).refreshAll();
          if (authState.hasEmployeeProfile) {
            await ref.read(attendanceProvider.notifier).refreshTodayStatus();
          }
        },
        child: ListView(
          controller: _scrollController,
          padding: const EdgeInsets.all(16),
          children: [
            // Clickable Draft Boundary Notice
            InkWell(
              onTap: () => _showDraftBoundaryDialog(l10n),
              borderRadius: BorderRadius.circular(10),
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFFFCD34D)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.info_outline, color: Color(0xFFB45309), size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        l10n.get('draftNoticeShort'),
                        style: const TextStyle(color: Color(0xFF92400E), fontSize: 12, fontWeight: FontWeight.w600),
                      ),
                    ),
                    const Icon(Icons.chevron_right, color: Color(0xFFB45309), size: 18),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Clickable Supervisor Identity Card
            InkWell(
              onTap: () => _showSupervisorProfileDialog(user, supState.employees, l10n),
              borderRadius: BorderRadius.circular(12),
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFCBD5E1)),
                ),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEFF6FF),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.supervisor_account, color: Color(0xFF1D4ED8), size: 24),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            fullName,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${l10n.get('roleLabel')}: SUPERVISOR',
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8)),
                          ),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right, color: Color(0xFF64748B), size: 20),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            const AppUpdateBanner(),

            // Supervisor Self Attendance Card (Check-In / Active Duty / Check-Out)
            if (authState.hasEmployeeProfile) ...[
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
              const SizedBox(height: 12),
              _buildSupervisorAttendanceCard(context, authState, attState, l10n),
              const SizedBox(height: 12),
            ],

            if (authState.hasEmployeeProfile && attState.status != AttendanceStatus.presentTracking) ...[
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFCBD5E1)),
                ),
                child: Column(
                  children: [
                    const Icon(Icons.lock_outline_rounded, size: 32, color: Color(0xFF64748B)),
                    const SizedBox(height: 8),
                    Text(
                      attState.status == AttendanceStatus.checkedOut
                          ? l10n.get('shiftCompletedTitle')
                          : l10n.get('supCheckInUnlockTitle'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      attState.status == AttendanceStatus.checkedOut
                          ? l10n.get('shiftCompletedDesc')
                          : l10n.get('supCheckInUnlockDesc'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                    ),
                  ],
                ),
              ),
            ] else ...[
              // Error banner if offline or API issue
              if (supState.errorMessage != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Text(
                    l10n.translateApiCode(supState.errorCode, fallback: supState.errorMessage),
                    style: const TextStyle(color: Color(0xFF7F1D1D), fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                ),

              // 3 Clickable KPI Summary Tiles
              Row(
                children: [
                  _KpiTile(
                    label: l10n.get('supAssignedStaff'),
                    value: supState.employees.length.toString(),
                    accent: const Color(0xFF1D4ED8),
                    active: _selectedTab == 1,
                    onTap: () => _jumpToTab(1),
                  ),
                  const SizedBox(width: 8),
                  _KpiTile(
                    label: l10n.get('supActiveDuty'),
                    value: supState.liveStaff.length.toString(),
                    accent: const Color(0xFF15803D),
                    active: _selectedTab == 0,
                    onTap: () => _jumpToTab(0),
                  ),
                  const SizedBox(width: 8),
                  _KpiTile(
                    label: l10n.get('supPendingEvents'),
                    value: pendingEventsCount.toString(),
                    accent: const Color(0xFFB45309),
                    active: _selectedTab == 2 && _pendingEventsOnly,
                    onTap: () => _jumpToTab(2, pendingOnly: true),
                  ),
                ],
              ),
              const SizedBox(height: 14),

              // Shared Before & After Cleaning / Work Photos Button
              SizedBox(
                width: double.infinity,
                height: 44,
                child: OutlinedButton.icon(
                  onPressed: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => const TaskPhotosGalleryScreen()),
                    );
                  },
                  icon: const Icon(Icons.photo_library_outlined, size: 18),
                  label: Text(
                    l10n.get('workPhotosSupBtn'),
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
                  ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: const Color(0xFF1D4ED8),
                    backgroundColor: Colors.white,
                    side: const BorderSide(color: Color(0xFF93C5FD)),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                ),
              ),
              const SizedBox(height: 14),

              // Tab Switcher Row
              Container(
                key: _listSectionKey,
                child: Row(
                  children: [
                    _TabButton(
                      label: '${l10n.get('supActiveTab')} (${supState.liveStaff.length})',
                      active: _selectedTab == 0,
                      onTap: () => setState(() => _selectedTab = 0),
                    ),
                    const SizedBox(width: 6),
                    _TabButton(
                      label: '${l10n.get('supStaffTab')} (${supState.employees.length})',
                      active: _selectedTab == 1,
                      onTap: () => setState(() => _selectedTab = 1),
                    ),
                    const SizedBox(width: 6),
                    _TabButton(
                      label: '${l10n.get('supEventsTab')} (${supState.geofenceEvents.length})',
                      active: _selectedTab == 2,
                      onTap: () => setState(() {
                        _selectedTab = 2;
                        _pendingEventsOnly = false;
                      }),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              if (supState.isLoading)
                const Padding(
                  padding: EdgeInsets.all(32),
                  child: Center(child: CircularProgressIndicator(color: Color(0xFF1D4ED8))),
                )
              else if (_selectedTab == 0)
                _buildActiveTab(supState, l10n)
              else if (_selectedTab == 1)
                _buildStaffTab(supState, l10n)
              else
                _buildEventsTab(context, supState, l10n),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildSupervisorAttendanceCard(
    BuildContext context,
    AuthState authState,
    AttendanceState attState,
    AppStrings l10n,
  ) {
    final record = attState.todayRecord;
    final checkInStr = _formatShortTime(record?['check_in_time']?.toString());
    final checkOutStr = _formatShortTime(record?['check_out_time']?.toString());
    final isCheckedIn = attState.status == AttendanceStatus.presentTracking;
    final isCheckedOut = attState.status == AttendanceStatus.checkedOut;

    Color dotColor = const Color(0xFFB45309);
    String statusTitle = l10n.get('notCheckedIn');
    if (isCheckedIn) {
      dotColor = const Color(0xFF15803D);
      statusTitle = l10n.get('activeDuty');
    } else if (isCheckedOut) {
      dotColor = const Color(0xFF1D4ED8);
      statusTitle = l10n.get('shiftCompleted');
    }

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFCBD5E1)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                l10n.get('supMyAttendance'),
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
              ),
              if (attState.isLoading)
                const SizedBox(
                  height: 14,
                  width: 14,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  statusTitle,
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: dotColor),
                ),
              ),
            ],
          ),
          if (record != null) ...[
            const SizedBox(height: 6),
            Text(
              '${l10n.get('checkInTime')}: $checkInStr'
              '${record['check_out_time'] != null ? ' • ${l10n.get('checkOutTime')}: $checkOutStr' : ''}',
              style: const TextStyle(fontSize: 12, color: Color(0xFF334155)),
            ),
          ],
          if (isCheckedIn && attState.offlinePendingCount > 0) ...[
            const SizedBox(height: 8),
            InkWell(
              onTap: attState.isSyncingQueue
                  ? null
                  : () => ref.read(attendanceProvider.notifier).syncOfflineQueueNow(),
              borderRadius: BorderRadius.circular(8),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFFBEB),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFFCD34D)),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '${attState.offlinePendingCount} ${l10n.get('queuedPointsLabel')}',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF92400E)),
                    ),
                    Text(
                      l10n.get('syncNowBtn'),
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF1D4ED8)),
                    ),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 12),
          SizedBox(
            height: 46,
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
                backgroundColor: isCheckedIn ? const Color(0xFFB91C1C) : const Color(0xFF15803D),
                foregroundColor: Colors.white,
                elevation: 0,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
              ),
              icon: Icon(isCheckedIn ? Icons.logout : Icons.camera_alt_outlined, size: 18),
              label: Text(
                isCheckedIn ? l10n.get('checkOutBtn') : l10n.get('checkInBtn'),
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildActiveTab(SupervisorState supState, AppStrings l10n) {
    if (supState.liveStaff.isEmpty) {
      return _EmptyCard(message: l10n.get('supNoActiveStaff'));
    }
    return Column(
      children: supState.liveStaff.map((item) {
        final empId = item['employee_id']?.toString() ?? '';
        final name = item['employee_name']?.toString() ?? 'Employee';
        final code = item['employee_code']?.toString() ?? '';
        final wardNum = item['ward_number']?.toString() ?? '-';
        final wardName = item['ward_name']?.toString() ?? '';
        final lat = item['latitude']?.toString() ?? '-';
        final lng = item['longitude']?.toString() ?? '-';
        final checkIn = _formatShortTime(item['check_in_time']?.toString());
        final statusText = l10n.translateStatus(item['latest_status']?.toString());

        return Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: InkWell(
            onTap: () => _openEmployeeDetail(
              employeeId: empId,
              name: name,
              liveRecord: item,
            ),
            borderRadius: BorderRadius.circular(10),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(10),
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
                          name,
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF0FDF4),
                          borderRadius: BorderRadius.circular(6),
                          border: Border.all(color: const Color(0xFF86EFAC)),
                        ),
                        child: Text(
                          statusText,
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF15803D)),
                        ),
                      ),
                      const SizedBox(width: 4),
                      const Icon(Icons.chevron_right, size: 18, color: Color(0xFF64748B)),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '$code • ${l10n.get('supWardLabel')} $wardNum ($wardName)',
                    style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      const Icon(Icons.location_on_outlined, size: 14, color: Color(0xFF1D4ED8)),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          '${l10n.get('checkInTime')}: $checkIn • GPS: $lat, $lng',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Color(0xFF0F172A)),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      }).toList(),
    );
  }

  Widget _buildStaffTab(SupervisorState supState, AppStrings l10n) {
    if (supState.employees.isEmpty) {
      return _EmptyCard(message: l10n.get('supNoStaffFound'));
    }
    return Column(
      children: supState.employees.map((emp) {
        final empId = emp['id']?.toString() ?? '';
        final name = emp['full_name']?.toString() ?? 'Employee';
        final code = emp['employee_code']?.toString() ?? '';
        final designation = emp['designation']?.toString() ?? '';
        final dept = emp['department_name']?.toString() ?? '';
        final wardNum = emp['ward_number']?.toString() ?? '-';
        final wardName = emp['ward_name']?.toString() ?? '';
        final phone = emp['phone']?.toString() ?? '';

        Map<String, dynamic>? liveRecord;
        for (final live in supState.liveStaff) {
          if (live['employee_id']?.toString() == empId) {
            liveRecord = live;
            break;
          }
        }

        return Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: InkWell(
            onTap: () => _openEmployeeDetail(
              employeeId: empId,
              name: name,
              liveRecord: liveRecord,
            ),
            borderRadius: BorderRadius.circular(10),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(10),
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
                          name,
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                        ),
                      ),
                      Text(
                        code,
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF1D4ED8)),
                      ),
                      const SizedBox(width: 4),
                      const Icon(Icons.chevron_right, size: 18, color: Color(0xFF64748B)),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '$designation • $dept',
                    style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${l10n.get('supWardLabel')} $wardNum ($wardName)${phone.isNotEmpty ? ' • $phone' : ''}',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Color(0xFF0F172A)),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Icon(
                        liveRecord != null ? Icons.my_location : Icons.place_outlined,
                        size: 14,
                        color: liveRecord != null ? const Color(0xFF15803D) : const Color(0xFF64748B),
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          liveRecord != null
                              ? '${l10n.get('supViewEmployee')} (${liveRecord['latitude']}, ${liveRecord['longitude']})'
                              : l10n.get('supViewEmployee'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: liveRecord != null ? const Color(0xFF15803D) : const Color(0xFF1D4ED8),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      }).toList(),
    );
  }

  Widget _buildEventsTab(
    BuildContext context,
    SupervisorState supState,
    AppStrings l10n,
  ) {
    final visibleEvents = _pendingEventsOnly
        ? supState.geofenceEvents.where((ev) => (ev['resolved'] ?? 0) == 0).toList()
        : supState.geofenceEvents;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Filter Chips inside Events tab
        Row(
          children: [
            ChoiceChip(
              label: Text(l10n.get('supFilterAllEvents'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
              selected: !_pendingEventsOnly,
              onSelected: (_) => setState(() => _pendingEventsOnly = false),
              selectedColor: const Color(0xFFEFF6FF),
            ),
            const SizedBox(width: 8),
            ChoiceChip(
              label: Text(l10n.get('supFilterPendingOnly'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
              selected: _pendingEventsOnly,
              onSelected: (_) => setState(() => _pendingEventsOnly = true),
              selectedColor: const Color(0xFFFFFBEB),
            ),
          ],
        ),
        const SizedBox(height: 10),
        if (visibleEvents.isEmpty)
          _EmptyCard(message: l10n.get('supNoEvents'))
        else
          ...visibleEvents.map((ev) {
            final resolved = (ev['resolved'] ?? 0) == 1;
            final empId = ev['employee_id']?.toString() ?? '';
            final empName = ev['employee_name']?.toString() ?? 'Employee';
            final wardNum = ev['ward_number']?.toString() ?? '-';
            final eventType = ev['event_type']?.toString() ?? 'TRANSITION';
            final time = _formatShortTime(ev['created_at']?.toString());
            final notes = ev['resolution_notes']?.toString();

            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: InkWell(
                onTap: () => _openEmployeeDetail(employeeId: empId, name: empName),
                borderRadius: BorderRadius.circular(10),
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(10),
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
                              '$empName (${l10n.get('supWardLabel')} $wardNum)',
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: resolved ? const Color(0xFFF0FDF4) : const Color(0xFFFFFBEB),
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(
                                color: resolved ? const Color(0xFF86EFAC) : const Color(0xFFFCD34D),
                              ),
                            ),
                            child: Text(
                              resolved ? l10n.get('supReviewedBadge') : l10n.get('supPendingBadge'),
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: resolved ? const Color(0xFF15803D) : const Color(0xFFB45309),
                              ),
                            ),
                          ),
                          const SizedBox(width: 4),
                          const Icon(Icons.chevron_right, size: 18, color: Color(0xFF64748B)),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '$eventType • $time',
                        style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                      ),
                      if (notes != null && notes.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          notes,
                          style: const TextStyle(fontSize: 12, color: Color(0xFF0F172A)),
                        ),
                      ],
                      const SizedBox(height: 8),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          TextButton(
                            onPressed: () => _openEmployeeDetail(employeeId: empId, name: empName),
                            child: Text(
                              l10n.get('supViewEmployee'),
                              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8)),
                            ),
                          ),
                          if (!resolved) ...[
                            const SizedBox(width: 8),
                            OutlinedButton(
                              onPressed: supState.isReviewing
                                  ? null
                                  : () => _openReviewDialog(context, ev, l10n),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: const Color(0xFF1D4ED8),
                                side: const BorderSide(color: Color(0xFF1D4ED8)),
                              ),
                              child: Text(l10n.get('supReviewBtn')),
                            ),
                          ],
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
      ],
    );
  }
}

class _KpiTile extends StatelessWidget {
  final String label;
  final String value;
  final Color accent;
  final bool active;
  final VoidCallback onTap;

  const _KpiTile({
    required this.label,
    required this.value,
    required this.accent,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: active ? const Color(0xFFF8FAFC) : Colors.white,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: active ? accent : const Color(0xFFCBD5E1),
              width: active ? 1.5 : 1,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    value,
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: accent),
                  ),
                  Icon(Icons.chevron_right, size: 16, color: accent),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                label,
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF475569)),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TabButton extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;
  const _TabButton({required this.label, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: OutlinedButton(
        onPressed: onTap,
        style: OutlinedButton.styleFrom(
          backgroundColor: active ? const Color(0xFF1D4ED8) : Colors.white,
          foregroundColor: active ? Colors.white : const Color(0xFF0F172A),
          side: BorderSide(color: active ? const Color(0xFF1D4ED8) : const Color(0xFFCBD5E1)),
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        ),
        child: Text(
          label,
          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
          textAlign: TextAlign.center,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    );
  }
}

class _EmptyCard extends StatelessWidget {
  final String message;
  const _EmptyCard({required this.message});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Text(
        message,
        textAlign: TextAlign.center,
        style: const TextStyle(fontSize: 13, color: Color(0xFF475569)),
      ),
    );
  }
}
