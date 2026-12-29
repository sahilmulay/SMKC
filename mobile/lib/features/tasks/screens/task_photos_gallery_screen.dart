import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/network/api_client.dart';
import '../../../core/storage/secure_storage_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../shared/widgets/ui_components.dart';
import '../../authentication/providers/auth_provider.dart';
import '../providers/task_photos_provider.dart';
import 'task_camera_capture_screen.dart';

class TaskPhotosGalleryScreen extends ConsumerStatefulWidget {
  /// When true, omits the outer Scaffold/AppBar so it embeds cleanly in a tab shell.
  final bool embedded;

  const TaskPhotosGalleryScreen({
    super.key,
    this.embedded = false,
  });

  @override
  ConsumerState<TaskPhotosGalleryScreen> createState() =>
      _TaskPhotosGalleryScreenState();
}

class _TaskPhotosGalleryScreenState
    extends ConsumerState<TaskPhotosGalleryScreen> {
  int _activeTab = 0; // 0: Ward Photos, 1: My Tasks
  String _statusFilter = 'ALL'; // ALL, IN_PROGRESS, COMPLETED
  final ApiClient _apiClient = ApiClient();
  String? _accessToken;

  @override
  void initState() {
    super.initState();
    _loadTokenAndTasks();
  }

  Future<void> _loadTokenAndTasks() async {
    final token = await SecureStorageService().getAccessToken();
    if (mounted) {
      setState(() {
        _accessToken = token;
      });
      final authState = ref.read(authProvider);
      final hasEmployee = authState.user?['employee'] != null;
      await ref
          .read(taskPhotosProvider.notifier)
          .refreshTasks(includeMyTasks: hasEmployee);
    }
  }

  String _formatDateTime(String? iso) {
    if (iso == null || iso.isEmpty) return '--';
    try {
      final dt = DateTime.parse(iso).toLocal();
      return DateFormat('dd MMM, hh:mm a').format(dt);
    } catch (_) {
      return iso;
    }
  }

  Map<String, String>? get _authHeaders =>
      _accessToken != null ? {'Authorization': 'Bearer $_accessToken'} : null;

  void _openFullPhoto(String title, String imageUrl, String subtitle, AppStrings l10n) {
    showDialog(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(12),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        clipBehavior: Clip.antiAlias,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AppBar(
              backgroundColor: Colors.black,
              foregroundColor: Colors.white,
              elevation: 0,
              title: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      color: Colors.white,
                    ),
                  ),
                  Text(
                    subtitle,
                    style: const TextStyle(fontSize: 11, color: Colors.white70),
                  ),
                ],
              ),
              leading: IconButton(
                icon: const Icon(Icons.close_rounded, color: Colors.white),
                onPressed: () => Navigator.pop(ctx),
              ),
            ),
            Flexible(
              child: InteractiveViewer(
                child: Image.network(
                  imageUrl,
                  headers: _authHeaders,
                  fit: BoxFit.contain,
                  errorBuilder: (_, __, ___) => Padding(
                    padding: const EdgeInsets.all(32),
                    child: Text(
                      l10n.get('couldNotLoadPhoto'),
                      style: const TextStyle(color: Colors.white70),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openBeforeCapture() async {
    final result = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => const TaskCameraCaptureScreen()),
    );
    if (result == true && mounted) {
      await _loadTokenAndTasks();
    }
  }

  Future<void> _openAfterCapture(Map<String, dynamic> task) async {
    final result = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => TaskCameraCaptureScreen(
          existingTaskId: task['id'].toString(),
          existingTaskTitle: task['task_title']?.toString(),
        ),
      ),
    );
    if (result == true && mounted) {
      await _loadTokenAndTasks();
    }
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);
    final authState = ref.watch(authProvider);
    final taskState = ref.watch(taskPhotosProvider);
    final hasEmployee = authState.user?['employee'] != null;
    final currentEmployeeId = authState.user?['employee']?['id']?.toString();

    final filteredAll = taskState.allTasks.where((t) {
      if (_statusFilter == 'ALL') return true;
      return t['status']?.toString() == _statusFilter;
    }).toList();

    final bodyContent = Column(
      children: [
        // Sub-header: Segmented tab switcher + optional filter chips
        Container(
          color: AppColors.surface,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: SegmentedControl<int>(
                      value: _activeTab,
                      onChanged: (v) => setState(() => _activeTab = v),
                      options: [
                        SegmentedOption(
                          value: 0,
                          label: '${l10n.get('allPhotosTab')} (${taskState.allTasks.length})',
                        ),
                        SegmentedOption(
                          value: 1,
                          label: '${l10n.get('myTasksTab')} (${taskState.myTasks.length})',
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              if (_activeTab == 0) ...[
                const SizedBox(height: 10),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _buildFilterPill('ALL', l10n.get('filterAll')),
                      const SizedBox(width: 8),
                      _buildFilterPill('IN_PROGRESS', l10n.get('filterInProgress')),
                      const SizedBox(width: 8),
                      _buildFilterPill('COMPLETED', l10n.get('filterCompleted')),
                    ],
                  ),
                ),
              ],
              if (hasEmployee && widget.embedded) ...[
                const SizedBox(height: 10),
                SizedBox(
                  height: 44,
                  child: ElevatedButton.icon(
                    onPressed: _openBeforeCapture,
                    icon: const Icon(Icons.camera_alt_outlined, size: 18),
                    label: Text(l10n.get('newBeforePhotoBtn')),
                  ),
                ),
              ],
            ],
          ),
        ),
        const Divider(height: 1, color: AppColors.border),
        Expanded(
          child: _activeTab == 0
              ? _buildTaskList(
                  tasks: filteredAll,
                  isLoading: taskState.isLoading,
                  errorMessage: taskState.errorMessage,
                  currentEmployeeId: currentEmployeeId,
                  emptyMessage: l10n.get('noTasksUploaded'),
                  l10n: l10n,
                )
              : _buildTaskList(
                  tasks: taskState.myTasks,
                  isLoading: taskState.isLoading,
                  errorMessage: taskState.errorMessage,
                  currentEmployeeId: currentEmployeeId,
                  emptyMessage: hasEmployee
                      ? l10n.get('noMyTasksHint')
                      : l10n.get('noProfileTasksHint'),
                  l10n: l10n,
                ),
        ),
      ],
    );

    if (widget.embedded) {
      return Container(
        color: AppColors.canvas,
        child: bodyContent,
      );
    }

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Text(l10n.get('workPhotosTitle')),
        bottom: const AppBarHairline(),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: l10n.get('refresh'),
            onPressed: _loadTokenAndTasks,
          ),
        ],
      ),
      floatingActionButton: hasEmployee
          ? FloatingActionButton.extended(
              onPressed: _openBeforeCapture,
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
              elevation: 1,
              icon: const Icon(Icons.camera_alt_outlined, size: 20),
              label: Text(
                l10n.get('newBeforePhotoBtn'),
                style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
              ),
            )
          : null,
      body: bodyContent,
    );
  }

  Widget _buildFilterPill(String value, String label) {
    final selected = _statusFilter == value;
    return InkWell(
      onTap: () => setState(() => _statusFilter = value),
      borderRadius: BorderRadius.circular(AppRadius.pill),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? AppColors.primary : AppColors.surfaceSubtle,
          borderRadius: BorderRadius.circular(AppRadius.pill),
          border: Border.all(
            color: selected ? AppColors.primary : AppColors.border,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: selected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildTaskList({
    required List<Map<String, dynamic>> tasks,
    required bool isLoading,
    required String? errorMessage,
    required String? currentEmployeeId,
    required String emptyMessage,
    required AppStrings l10n,
  }) {
    if (isLoading && tasks.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.primary),
      );
    }

    if (errorMessage != null && tasks.isEmpty) {
      return Padding(
        padding: const EdgeInsets.all(20),
        child: NoticeBanner.danger(errorMessage),
      );
    }

    if (tasks.isEmpty) {
      return SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        child: EmptyStateCard(
          icon: Icons.photo_library_outlined,
          title: emptyMessage,
        ),
      );
    }

    return RefreshIndicator(
      color: AppColors.primary,
      onRefresh: _loadTokenAndTasks,
      child: ListView.separated(
        padding: EdgeInsets.fromLTRB(16, 16, 16, widget.embedded ? 24 : 92),
        itemCount: tasks.length,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (context, index) =>
            _buildTaskCard(tasks[index], currentEmployeeId, l10n),
      ),
    );
  }

  Widget _buildTaskCard(
    Map<String, dynamic> task,
    String? currentEmployeeId,
    AppStrings l10n,
  ) {
    final isCompleted = task['status']?.toString() == 'COMPLETED';
    final isOwner =
        currentEmployeeId != null && task['employee_id']?.toString() == currentEmployeeId;
    final taskTitle = task['task_title']?.toString() ?? '';
    final employeeName = task['employee_name']?.toString() ?? '';
    final employeeCode = task['employee_code']?.toString() ?? '';
    final wardNumber = task['ward_number']?.toString();
    final wardName = task['ward_name']?.toString() ?? '';

    final beforePath = task['before_photo_path']?.toString();
    final afterPath = task['after_photo_path']?.toString();
    final beforeUrl = beforePath != null ? _apiClient.taskPhotoUrl(beforePath) : null;
    final afterUrl = afterPath != null ? _apiClient.taskPhotoUrl(afterPath) : null;

    return SurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(taskTitle, style: AppTextStyles.cardTitle),
                    const SizedBox(height: 2),
                    Text(
                      '$employeeName ($employeeCode)'
                      '${wardNumber != null ? ' • ${l10n.get('supWardLabel')} $wardNumber' : ''}'
                      '${wardName.isNotEmpty ? ' ($wardName)' : ''}',
                      style: AppTextStyles.caption,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              isCompleted
                  ? StatusBadge.success(l10n.get('statusCompleted'))
                  : StatusBadge.warning(l10n.get('statusInProgress')),
            ],
          ),
          const SizedBox(height: 12),

          Row(
            children: [
              Expanded(
                child: _buildPhotoTile(
                  label: l10n.get('beforeBadge'),
                  badgeColor: AppColors.primary,
                  imageUrl: beforeUrl,
                  timestamp: _formatDateTime(task['before_captured_at']?.toString()),
                  l10n: l10n,
                  onTap: beforeUrl != null
                      ? () => _openFullPhoto(
                            '${l10n.get('beforeBadge')} — $taskTitle',
                            beforeUrl,
                            '$employeeName • ${_formatDateTime(task['before_captured_at']?.toString())}',
                            l10n,
                          )
                      : null,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _buildPhotoTile(
                  label: l10n.get('afterBadge'),
                  badgeColor: AppColors.success,
                  imageUrl: afterUrl,
                  timestamp: isCompleted
                      ? _formatDateTime(task['after_captured_at']?.toString())
                      : l10n.get('pendingUpload'),
                  l10n: l10n,
                  onTap: afterUrl != null
                      ? () => _openFullPhoto(
                            '${l10n.get('afterBadge')} — $taskTitle',
                            afterUrl,
                            '$employeeName • ${_formatDateTime(task['after_captured_at']?.toString())}',
                            l10n,
                          )
                      : null,
                ),
              ),
            ],
          ),

          if (task['task_notes'] != null &&
              task['task_notes'].toString().trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(
              '${l10n.get('beforeNotePrefix')}: ${task['task_notes']}',
              style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary),
            ),
          ],
          if (task['after_notes'] != null &&
              task['after_notes'].toString().trim().isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              '${l10n.get('afterNotePrefix')}: ${task['after_notes']}',
              style: AppTextStyles.caption.copyWith(color: AppColors.success),
            ),
          ],

          if (!isCompleted && isOwner) ...[
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              height: 44,
              child: ElevatedButton.icon(
                onPressed: () => _openAfterCapture(task),
                icon: const Icon(Icons.camera_alt_outlined, size: 18),
                label: Text(l10n.get('takeAfterLiveBtn')),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.success,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildPhotoTile({
    required String label,
    required Color badgeColor,
    required String? imageUrl,
    required String timestamp,
    required AppStrings l10n,
    VoidCallback? onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            height: 136,
            width: double.infinity,
            decoration: BoxDecoration(
              color: AppColors.surfaceSubtle,
              borderRadius: BorderRadius.circular(AppRadius.md),
              border: Border.all(color: AppColors.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (imageUrl != null)
                  Image.network(
                    imageUrl,
                    headers: _authHeaders,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const Center(
                      child: Icon(Icons.broken_image_outlined, color: AppColors.textMuted),
                    ),
                  )
                else
                  Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.schedule_rounded,
                          color: AppColors.textMuted,
                          size: 24,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          l10n.get('waitingAfterPhoto'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                Positioned(
                  top: 6,
                  left: 6,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: badgeColor.withOpacity(0.92),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: Text(
                      label,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.3,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 5),
          Text(
            timestamp,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11,
              color: AppColors.textMuted,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}
