import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/network/api_client.dart';
import '../../../core/storage/secure_storage_service.dart';
import '../../authentication/providers/auth_provider.dart';
import '../providers/task_photos_provider.dart';
import 'task_camera_capture_screen.dart';

class TaskPhotosGalleryScreen extends ConsumerStatefulWidget {
  const TaskPhotosGalleryScreen({super.key});

  @override
  ConsumerState<TaskPhotosGalleryScreen> createState() =>
      _TaskPhotosGalleryScreenState();
}

class _TaskPhotosGalleryScreenState
    extends ConsumerState<TaskPhotosGalleryScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  String _statusFilter = 'ALL'; // ALL, IN_PROGRESS, COMPLETED
  final ApiClient _apiClient = ApiClient();
  String? _accessToken;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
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

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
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
                  Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                  Text(subtitle, style: const TextStyle(fontSize: 11, color: Colors.white70)),
                ],
              ),
              leading: IconButton(
                icon: const Icon(Icons.close),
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

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF0F172A),
        elevation: 0,
        title: Text(
          l10n.get('workPhotosTitle'),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            tooltip: l10n.get('refresh'),
            onPressed: _loadTokenAndTasks,
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          labelColor: const Color(0xFF1D4ED8),
          unselectedLabelColor: const Color(0xFF64748B),
          indicatorColor: const Color(0xFF1D4ED8),
          tabs: [
            Tab(text: '${l10n.get('allPhotosTab')} (${taskState.allTasks.length})'),
            Tab(text: '${l10n.get('myTasksTab')} (${taskState.myTasks.length})'),
          ],
        ),
      ),
      floatingActionButton: hasEmployee
          ? FloatingActionButton.extended(
              onPressed: _openBeforeCapture,
              backgroundColor: const Color(0xFF1D4ED8),
              foregroundColor: Colors.white,
              icon: const Icon(Icons.camera_alt_rounded),
              label: Text(
                l10n.get('newBeforePhotoBtn'),
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
            )
          : null,
      body: TabBarView(
        controller: _tabController,
        children: [
          // Tab 1: Ward / Authorized Photos
          Column(
            children: [
              Container(
                color: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                child: Row(
                  children: [
                    _buildFilterChip('ALL', l10n.get('filterAll')),
                    const SizedBox(width: 8),
                    _buildFilterChip('IN_PROGRESS', l10n.get('filterInProgress')),
                    const SizedBox(width: 8),
                    _buildFilterChip('COMPLETED', l10n.get('filterCompleted')),
                  ],
                ),
              ),
              const Divider(height: 1, color: Color(0xFFE2E8F0)),
              Expanded(
                child: _buildTaskList(
                  tasks: filteredAll,
                  isLoading: taskState.isLoading,
                  errorMessage: taskState.errorMessage,
                  currentEmployeeId: currentEmployeeId,
                  emptyMessage: l10n.get('noTasksUploaded'),
                  l10n: l10n,
                ),
              ),
            ],
          ),

          // Tab 2: My Tasks
          _buildTaskList(
            tasks: taskState.myTasks,
            isLoading: taskState.isLoading,
            errorMessage: taskState.errorMessage,
            currentEmployeeId: currentEmployeeId,
            emptyMessage: hasEmployee
                ? l10n.get('noMyTasksHint')
                : l10n.get('noProfileTasksHint'),
            l10n: l10n,
          ),
        ],
      ),
    );
  }

  Widget _buildFilterChip(String value, String label) {
    final selected = _statusFilter == value;
    return ChoiceChip(
      label: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
      selected: selected,
      selectedColor: const Color(0xFFDBEAFE),
      onSelected: (_) => setState(() => _statusFilter = value),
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
      return const Center(child: CircularProgressIndicator());
    }

    if (errorMessage != null && tasks.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            errorMessage,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Color(0xFFDC2626)),
          ),
        ),
      );
    }

    if (tasks.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            emptyMessage,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Color(0xFF64748B), fontSize: 14),
          ),
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadTokenAndTasks,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 88),
        itemCount: tasks.length,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (context, index) => _buildTaskCard(tasks[index], currentEmployeeId, l10n),
      ),
    );
  }

  Widget _buildTaskCard(Map<String, dynamic> task, String? currentEmployeeId, AppStrings l10n) {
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

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  taskTitle,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.bold,
                    color: Color(0xFF0F172A),
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: isCompleted ? const Color(0xFFDCFCE7) : const Color(0xFFFEF3C7),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  isCompleted ? l10n.get('statusCompleted') : l10n.get('statusInProgress'),
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.bold,
                    color: isCompleted ? const Color(0xFF166534) : const Color(0xFF92400E),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            '$employeeName ($employeeCode)${wardNumber != null ? ' • ${l10n.get('supWardLabel')} $wardNumber' : ''}${wardName.isNotEmpty ? ' ($wardName)' : ''}',
            style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
          ),
          const SizedBox(height: 12),

          // Side-by-Side Before & After Photos
          Row(
            children: [
              Expanded(
                child: _buildPhotoTile(
                  label: l10n.get('beforeBadge'),
                  badgeColor: const Color(0xFF1D4ED8),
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
                  badgeColor: const Color(0xFF15803D),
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
            const SizedBox(height: 8),
            Text(
              '${l10n.get('beforeNotePrefix')}: ${task['task_notes']}',
              style: const TextStyle(fontSize: 12, color: Color(0xFF334155)),
            ),
          ],
          if (task['after_notes'] != null &&
              task['after_notes'].toString().trim().isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              '${l10n.get('afterNotePrefix')}: ${task['after_notes']}',
              style: const TextStyle(fontSize: 12, color: Color(0xFF166534)),
            ),
          ],

          if (!isCompleted && isOwner) ...[
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              height: 44,
              child: ElevatedButton.icon(
                onPressed: () => _openAfterCapture(task),
                icon: const Icon(Icons.camera_alt_rounded, size: 18),
                label: Text(
                  l10n.get('takeAfterLiveBtn'),
                  style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF15803D),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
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
            height: 140,
            width: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFFF1F5F9),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: const Color(0xFFCBD5E1)),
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
                      child: Icon(Icons.broken_image_outlined, color: Color(0xFF94A3B8)),
                    ),
                  )
                else
                  Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.hourglass_empty_rounded, color: Color(0xFF94A3B8), size: 28),
                        const SizedBox(height: 4),
                        Text(
                          l10n.get('waitingAfterPhoto'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)),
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
                      color: badgeColor,
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: Text(
                      label,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 4),
          Text(
            timestamp,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)),
          ),
        ],
      ),
    );
  }
}
