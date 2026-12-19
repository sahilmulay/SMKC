import 'dart:io';
import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:intl/intl.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/permissions/permission_manager.dart';
import '../providers/task_photos_provider.dart';

class TaskCameraCaptureScreen extends ConsumerStatefulWidget {
  final String? existingTaskId;
  final String? existingTaskTitle;

  const TaskCameraCaptureScreen({
    super.key,
    this.existingTaskId,
    this.existingTaskTitle,
  });

  bool get isBeforeMode => existingTaskId == null;

  @override
  ConsumerState<TaskCameraCaptureScreen> createState() =>
      _TaskCameraCaptureScreenState();
}

class _TaskCameraCaptureScreenState
    extends ConsumerState<TaskCameraCaptureScreen> {
  static const List<String> _presetKeys = [
    'presetRoadSweeping',
    'presetDrainageCleaning',
    'presetGarbageCollection',
    'presetPublicCleaning',
    'presetParkMaintenance',
  ];

  CameraController? _cameraController;
  List<CameraDescription>? _cameras;
  int _selectedCameraIndex = 0;

  Position? _currentPosition;
  bool _isLoadingGps = true;
  String? _gpsErrorMessage;

  bool _isCameraInitializing = true;
  String? _cameraErrorCode;

  XFile? _capturedFile;
  DateTime? _capturedTimestamp;
  bool _isSubmitting = false;
  String? _submissionErrorMessage;

  late final TextEditingController _titleController;
  final TextEditingController _notesController = TextEditingController();
  bool _titleInitialized = false;

  @override
  void initState() {
    super.initState();
    _titleController = TextEditingController(
      text: widget.existingTaskTitle ?? '',
    );
    _initializeHardware();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_titleInitialized && widget.isBeforeMode && _titleController.text.isEmpty) {
      final l10n = AppStrings(ref.read(languageProvider));
      _titleController.text = l10n.get(_presetKeys.first);
      _titleInitialized = true;
    }
  }

  Future<void> _initializeHardware() async {
    await Future.wait([
      _fetchGpsLocation(),
      _initializeCamera(),
    ]);
  }

  Future<void> _fetchGpsLocation() async {
    setState(() {
      _isLoadingGps = true;
      _gpsErrorMessage = null;
    });

    final result = await PermissionManager.getCurrentPositionDetailed(
      timeout: const Duration(seconds: 15),
    );

    if (!mounted) return;
    if (result.isSuccess) {
      setState(() {
        _currentPosition = result.position;
        _isLoadingGps = false;
      });
    } else {
      setState(() {
        _isLoadingGps = false;
        _gpsErrorMessage = result.errorMessage;
      });
    }
  }

  Future<void> _initializeCamera() async {
    setState(() {
      _isCameraInitializing = true;
      _cameraErrorCode = null;
    });

    try {
      _cameras = await availableCameras();
      if (_cameras == null || _cameras!.isEmpty) {
        if (mounted) {
          setState(() {
            _isCameraInitializing = false;
            _cameraErrorCode = 'noCameraHardware';
          });
        }
        return;
      }

      final backIdx = _cameras!.indexWhere(
        (c) => c.lensDirection == CameraLensDirection.back,
      );
      _selectedCameraIndex = backIdx >= 0 ? backIdx : 0;
      await _startCameraController(_cameras![_selectedCameraIndex]);
    } catch (e) {
      if (mounted) {
        setState(() {
          _isCameraInitializing = false;
          _cameraErrorCode = 'cameraPermRequired';
        });
      }
    }
  }

  Future<void> _startCameraController(CameraDescription cameraDescription) async {
    final prev = _cameraController;
    final controller = CameraController(
      cameraDescription,
      ResolutionPreset.medium,
      enableAudio: false,
      imageFormatGroup: ImageFormatGroup.jpeg,
    );

    _cameraController = controller;
    if (prev != null) {
      await prev.dispose();
    }

    try {
      await controller.initialize();
      if (mounted) {
        setState(() {
          _isCameraInitializing = false;
          _cameraErrorCode = null;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isCameraInitializing = false;
          _cameraErrorCode = 'cameraPermRequired';
        });
      }
    }
  }

  Future<void> _switchCamera() async {
    if (_cameras == null || _cameras!.length < 2) return;
    setState(() {
      _isCameraInitializing = true;
      _selectedCameraIndex = (_selectedCameraIndex + 1) % _cameras!.length;
    });
    await _startCameraController(_cameras![_selectedCameraIndex]);
  }

  Future<void> _captureLivePhoto() async {
    if (_cameraController == null || !_cameraController!.value.isInitialized) return;
    if (_cameraController!.value.isTakingPicture) return;

    try {
      final file = await _cameraController!.takePicture();
      if (mounted) {
        setState(() {
          _capturedFile = file;
          _capturedTimestamp = DateTime.now();
          _submissionErrorMessage = null;
        });
      }
    } catch (e) {
      if (mounted) {
        final l10n = AppStrings(ref.read(languageProvider));
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(l10n.get('cameraPermRequired')),
            backgroundColor: const Color(0xFFDC2626),
          ),
        );
      }
    }
  }

  void _retakePhoto() {
    setState(() {
      _capturedFile = null;
      _capturedTimestamp = null;
      _submissionErrorMessage = null;
    });
  }

  Future<void> _submitPhoto(AppStrings l10n) async {
    if (_capturedFile == null) return;
    if (_currentPosition == null) {
      setState(() {
        _submissionErrorMessage = l10n.get('gpsRequiredMsg');
      });
      return;
    }

    if (widget.isBeforeMode && _titleController.text.trim().isEmpty) {
      setState(() {
        _submissionErrorMessage = l10n.get('taskTitleRequiredMsg');
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _submissionErrorMessage = null;
    });

    final notifier = ref.read(taskPhotosProvider.notifier);
    final result = widget.isBeforeMode
        ? await notifier.submitBeforePhoto(
            photoFile: File(_capturedFile!.path),
            latitude: _currentPosition!.latitude,
            longitude: _currentPosition!.longitude,
            accuracy: _currentPosition!.accuracy,
            taskTitle: _titleController.text.trim(),
            taskNotes: _notesController.text.trim(),
            deviceTimestamp: _capturedTimestamp?.toUtc().toIso8601String(),
          )
        : await notifier.submitAfterPhoto(
            taskId: widget.existingTaskId!,
            photoFile: File(_capturedFile!.path),
            latitude: _currentPosition!.latitude,
            longitude: _currentPosition!.longitude,
            accuracy: _currentPosition!.accuracy,
            afterNotes: _notesController.text.trim(),
            deviceTimestamp: _capturedTimestamp?.toUtc().toIso8601String(),
          );

    if (!mounted) return;

    if (result.success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            widget.isBeforeMode
                ? l10n.get('beforeSuccessMsg')
                : l10n.get('afterSuccessMsg'),
          ),
          backgroundColor: const Color(0xFF15803D),
        ),
      );
      Navigator.pop(context, true);
    } else {
      setState(() {
        _isSubmitting = false;
        _submissionErrorMessage =
            result.errorMessage ?? l10n.get('errNETWORK_OFFLINE');
      });
    }
  }

  @override
  void dispose() {
    _cameraController?.dispose();
    _titleController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);
    final isBefore = widget.isBeforeMode;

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
          isBefore ? l10n.get('beforeCleaningTitle') : l10n.get('afterCleaningTitle'),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
        ),
        actions: [
          if (_capturedFile == null && (_cameras?.length ?? 0) > 1)
            IconButton(
              icon: const Icon(Icons.cameraswitch_outlined),
              tooltip: l10n.get('switchCamera'),
              onPressed: _switchCamera,
            ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Live Camera Only Policy Banner
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: isBefore ? const Color(0xFFEFF6FF) : const Color(0xFFF0FDF4),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(
                  color: isBefore ? const Color(0xFFBFDBFE) : const Color(0xFFBBF7D0),
                ),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.camera_alt_rounded,
                    size: 18,
                    color: isBefore ? const Color(0xFF1D4ED8) : const Color(0xFF15803D),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      isBefore
                          ? l10n.get('liveCameraPolicyBefore')
                          : '${l10n.get('liveCameraPolicyAfter')} (${widget.existingTaskTitle ?? ''})',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: isBefore ? const Color(0xFF1E40AF) : const Color(0xFF166534),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // GPS Status Card
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: const Color(0xFFF8FAFC),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Row(
                children: [
                  Icon(
                    _currentPosition != null ? Icons.gps_fixed : Icons.gps_not_fixed,
                    size: 18,
                    color: _currentPosition != null
                        ? const Color(0xFF15803D)
                        : const Color(0xFFB45309),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _isLoadingGps
                        ? Text(
                            l10n.get('acquiringGpsShort'),
                            style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
                          )
                        : _currentPosition != null
                            ? Text(
                                'GPS: ${_currentPosition!.latitude.toStringAsFixed(5)}, ${_currentPosition!.longitude.toStringAsFixed(5)} (±${_currentPosition!.accuracy.toStringAsFixed(0)}m)',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFF0F172A),
                                ),
                              )
                            : Text(
                                _gpsErrorMessage ?? l10n.get('gpsRequiredMsg'),
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFFDC2626),
                                ),
                              ),
                  ),
                  TextButton(
                    onPressed: _fetchGpsLocation,
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    child: Text(l10n.get('refreshBtn'), style: const TextStyle(fontSize: 12)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // Task Title (Before Mode)
            if (isBefore) ...[
              Text(
                l10n.get('taskTypeLabel'),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: _presetKeys.map((presetKey) {
                  final presetLabel = l10n.get(presetKey);
                  final selected = _titleController.text.trim() == presetLabel;
                  return ChoiceChip(
                    label: Text(presetLabel, style: const TextStyle(fontSize: 12)),
                    selected: selected,
                    selectedColor: const Color(0xFFDBEAFE),
                    onSelected: (_) {
                      setState(() {
                        _titleController.text = presetLabel;
                      });
                    },
                  );
                }).toList(),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _titleController,
                decoration: InputDecoration(
                  labelText: l10n.get('taskTitleLabel'),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                ),
              ),
              const SizedBox(height: 10),
            ],

            // Optional Notes
            TextField(
              controller: _notesController,
              maxLines: 2,
              decoration: InputDecoration(
                labelText: isBefore
                    ? l10n.get('beforeNotesHint')
                    : l10n.get('afterNotesHint'),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              ),
            ),
            const SizedBox(height: 14),

            // Live Camera Preview OR Captured Photo Preview
            Container(
              height: 360,
              decoration: BoxDecoration(
                color: Colors.black,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFCBD5E1)),
              ),
              clipBehavior: Clip.antiAlias,
              child: _capturedFile != null
                  ? Stack(
                      fit: StackFit.expand,
                      children: [
                        Image.file(File(_capturedFile!.path), fit: BoxFit.cover),
                        Positioned(
                          left: 10,
                          bottom: 10,
                          right: 10,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: Colors.black.withOpacity(0.7),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              '${l10n.get('capturedLabel')}: ${DateFormat('dd MMM yyyy, hh:mm a').format(_capturedTimestamp ?? DateTime.now())}',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ),
                      ],
                    )
                  : _isCameraInitializing
                      ? const Center(
                          child: CircularProgressIndicator(color: Colors.white),
                        )
                      : _cameraErrorCode != null
                          ? Center(
                              child: Padding(
                                padding: const EdgeInsets.all(20),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(Icons.videocam_off, color: Colors.white70, size: 42),
                                    const SizedBox(height: 10),
                                    Text(
                                      l10n.get(_cameraErrorCode!),
                                      textAlign: TextAlign.center,
                                      style: const TextStyle(color: Colors.white),
                                    ),
                                    const SizedBox(height: 12),
                                    ElevatedButton(
                                      onPressed: _initializeCamera,
                                      child: Text(l10n.get('retryCameraBtn')),
                                    ),
                                  ],
                                ),
                              ),
                            )
                          : (_cameraController != null &&
                                  _cameraController!.value.isInitialized)
                              ? CameraPreview(_cameraController!)
                              : const SizedBox.shrink(),
            ),
            const SizedBox(height: 14),

            if (_submissionErrorMessage != null) ...[
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFFECACA)),
                ),
                child: Text(
                  _submissionErrorMessage!,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFFB91C1C),
                  ),
                ),
              ),
              const SizedBox(height: 12),
            ],

            // Action Buttons
            if (_capturedFile == null)
              SizedBox(
                height: 50,
                child: ElevatedButton.icon(
                  onPressed: (_isCameraInitializing || _cameraErrorCode != null)
                      ? null
                      : _captureLivePhoto,
                  icon: const Icon(Icons.camera_alt),
                  label: Text(
                    isBefore ? l10n.get('captureBeforeBtn') : l10n.get('captureAfterBtn'),
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor:
                        isBefore ? const Color(0xFF1D4ED8) : const Color(0xFF15803D),
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                ),
              )
            else
              Row(
                children: [
                  Expanded(
                    child: SizedBox(
                      height: 48,
                      child: OutlinedButton.icon(
                        onPressed: _isSubmitting ? null : _retakePhoto,
                        icon: const Icon(Icons.refresh),
                        label: Text(l10n.get('retakeBtn')),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: const Color(0xFF0F172A),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 2,
                    child: SizedBox(
                      height: 48,
                      child: ElevatedButton.icon(
                        onPressed: _isSubmitting ? null : () => _submitPhoto(l10n),
                        icon: _isSubmitting
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.cloud_upload_rounded),
                        label: Text(
                          _isSubmitting
                              ? l10n.get('uploadingText')
                              : (isBefore ? l10n.get('submitBeforeBtn') : l10n.get('submitAfterBtn')),
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor:
                              isBefore ? const Color(0xFF1D4ED8) : const Color(0xFF15803D),
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
