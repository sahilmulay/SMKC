import 'dart:io';
import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:camera/camera.dart';
import 'package:geolocator/geolocator.dart';
import 'package:intl/intl.dart';
import 'package:uuid/uuid.dart';
import '../../../core/config/app_config.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/permissions/permission_manager.dart';
import '../../../core/theme/app_theme.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
import '../../../shared/widgets/ui_components.dart';
import '../../authentication/providers/auth_provider.dart';
import '../providers/attendance_provider.dart';

class CameraCaptureScreen extends ConsumerStatefulWidget {
  final bool isCheckIn;
  final String wardName;

  const CameraCaptureScreen({
    super.key,
    required this.isCheckIn,
    required this.wardName,
  });

  @override
  ConsumerState<CameraCaptureScreen> createState() => _CameraCaptureScreenState();
}

class _CameraCaptureScreenState extends ConsumerState<CameraCaptureScreen> {
  CameraController? _cameraController;
  List<CameraDescription>? _cameras;
  int _selectedCameraIndex = 0;
  Position? _currentPosition;
  bool _isLoadingGps = true;
  String? _gpsErrorMessage;
  bool _isCameraInitializing = true;
  String? _cameraErrorMessage;

  XFile? _capturedFile;
  bool _isSubmitting = false;
  String? _submissionErrorMessage;
  DateTime? _capturedTimestamp;
  String? _attemptIdempotencyKey;

  @override
  void initState() {
    super.initState();
    _initializeHardware();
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
        _gpsErrorMessage = null;
      });
    } else {
      setState(() {
        _isLoadingGps = false;
        _gpsErrorMessage = result.errorMessage ?? 'Unable to acquire GPS fix.';
      });
    }
  }

  Future<void> _initializeCamera() async {
    setState(() {
      _isCameraInitializing = true;
      _cameraErrorMessage = null;
    });

    try {
      _cameras = await availableCameras();
      if (_cameras == null || _cameras!.isEmpty) {
        if (mounted) {
          setState(() {
            _isCameraInitializing = false;
            _cameraErrorMessage = 'noCamera';
          });
        }
        return;
      }

      int frontCamIndex = _cameras!.indexWhere(
        (cam) => cam.lensDirection == CameraLensDirection.front,
      );
      _selectedCameraIndex = frontCamIndex >= 0 ? frontCamIndex : 0;

      await _startCameraController(_cameras![_selectedCameraIndex]);
    } catch (e) {
      if (mounted) {
        setState(() {
          _isCameraInitializing = false;
          _cameraErrorMessage = e.toString();
        });
      }
    }
  }

  Future<void> _startCameraController(CameraDescription description) async {
    if (_cameraController != null) {
      await _cameraController!.dispose();
    }

    final controller = CameraController(
      description,
      ResolutionPreset.medium,
      enableAudio: false,
      imageFormatGroup: ImageFormatGroup.jpeg,
    );

    _cameraController = controller;

    try {
      await controller.initialize();
      if (mounted) {
        setState(() {
          _isCameraInitializing = false;
          _cameraErrorMessage = null;
        });
      }
    } on CameraException catch (e) {
      if (mounted) {
        setState(() {
          _isCameraInitializing = false;
          _cameraErrorMessage = e.description ?? e.code;
        });
      }
    }
  }

  Future<void> _switchCamera() async {
    if (_cameras == null || _cameras!.length < 2 || _isCameraInitializing) return;
    _selectedCameraIndex = (_selectedCameraIndex + 1) % _cameras!.length;
    setState(() => _isCameraInitializing = true);
    await _startCameraController(_cameras![_selectedCameraIndex]);
  }

  @override
  void dispose() {
    _cameraController?.dispose();
    super.dispose();
  }

  Future<void> _capturePhoto(AppStrings l10n) async {
    if (_cameraController == null || !_cameraController!.value.isInitialized) return;
    if (_isSubmitting) return;

    if (_currentPosition == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(l10n.get('waitGpsLock')),
          backgroundColor: AppColors.warning,
        ),
      );
      _fetchGpsLocation();
      return;
    }

    try {
      final xFile = await _cameraController!.takePicture();
      if (mounted) {
        setState(() {
          _capturedFile = xFile;
          _capturedTimestamp = DateTime.now();
          _attemptIdempotencyKey = const Uuid().v4();
          _submissionErrorMessage = null;
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('$e'),
            backgroundColor: AppColors.danger,
          ),
        );
      }
    }
  }

  void _retakePhoto() {
    if (_isSubmitting) return;
    setState(() {
      _capturedFile = null;
      _capturedTimestamp = null;
      _attemptIdempotencyKey = null;
      _submissionErrorMessage = null;
    });
    _fetchGpsLocation();
  }

  Future<void> _confirmAndSubmit(AppStrings l10n) async {
    if (_capturedFile == null || _currentPosition == null || _isSubmitting) return;

    setState(() {
      _isSubmitting = true;
      _submissionErrorMessage = null;
    });

    final photoFile = File(_capturedFile!.path);

    try {
      bool success;
      if (widget.isCheckIn) {
        success = await ref.read(attendanceProvider.notifier).checkIn(
          photo: photoFile,
          latitude: _currentPosition!.latitude,
          longitude: _currentPosition!.longitude,
          accuracy: _currentPosition!.accuracy,
          wardName: widget.wardName,
          idempotencyKey: _attemptIdempotencyKey,
        );
      } else {
        success = await ref.read(attendanceProvider.notifier).checkOut(
          photo: photoFile,
          latitude: _currentPosition!.latitude,
          longitude: _currentPosition!.longitude,
          accuracy: _currentPosition!.accuracy,
          idempotencyKey: _attemptIdempotencyKey,
        );
      }

      if (!mounted) return;

      if (success) {
        Navigator.pop(context, true);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              widget.isCheckIn ? l10n.get('checkInSuccess') : l10n.get('checkOutSuccess'),
            ),
            backgroundColor: AppColors.success,
            duration: const Duration(seconds: 4),
          ),
        );
      } else {
        final attState = ref.read(attendanceProvider);
        final msg = l10n.translateApiCode(attState.errorCode, fallback: attState.errorMessage);
        setState(() {
          _isSubmitting = false;
          _submissionErrorMessage = msg;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
          _submissionErrorMessage = e.toString();
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    return Scaffold(
      backgroundColor: _capturedFile == null ? Colors.black : AppColors.canvas,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        title: Text(
          widget.isCheckIn ? l10n.get('liveCheckInTitle') : l10n.get('liveCheckOutTitle'),
        ),
        bottom: const AppBarHairline(),
        actions: [
          if (_capturedFile == null && _cameras != null && _cameras!.length > 1)
            IconButton(
              icon: const Icon(Icons.cameraswitch_outlined),
              tooltip: l10n.get('switchCamera'),
              onPressed: _switchCamera,
            ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              color: AppColors.warningBg,
              child: Row(
                children: [
                  const Icon(Icons.info_outline_rounded, color: AppColors.warning, size: 15),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      l10n.get('draftNoticeCamera'),
                      style: const TextStyle(
                        color: AppColors.warning,
                        fontSize: 11,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: _capturedFile != null
                  ? _buildPhotoPreviewView(l10n)
                  : _buildLiveCameraView(l10n),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildLiveCameraView(AppStrings l10n) {
    if (_cameraErrorMessage != null) {
      final errText = _cameraErrorMessage == 'noCamera'
          ? l10n.get('noCamera')
          : _cameraErrorMessage!;
      return Container(
        color: AppColors.canvas,
        alignment: Alignment.center,
        padding: const EdgeInsets.all(24),
        child: SurfaceCard(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.videocam_off_outlined, color: AppColors.danger, size: 40),
              const SizedBox(height: 12),
              Text(errText, textAlign: TextAlign.center, style: AppTextStyles.body),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: _initializeHardware,
                icon: const Icon(Icons.refresh_rounded),
                label: Text(l10n.get('retryCamera')),
              ),
            ],
          ),
        ),
      );
    }

    if (_isCameraInitializing || _cameraController == null || !_cameraController!.value.isInitialized) {
      return const Center(
        child: CircularProgressIndicator(color: Colors.white),
      );
    }

    final isAccuracyGood = _currentPosition != null &&
        _currentPosition!.accuracy <= AppConfig.minAccuracyThresholdMeters;

    return Stack(
      children: [
        Positioned.fill(
          child: FittedBox(
            fit: BoxFit.cover,
            child: SizedBox(
              width: _cameraController!.value.previewSize?.height ?? 1,
              height: _cameraController!.value.previewSize?.width ?? 1,
              child: CameraPreview(_cameraController!),
            ),
          ),
        ),

        // Compact Translucent Dark GPS Overlay Pill
        Positioned(
          top: 14,
          left: 14,
          right: 14,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            decoration: BoxDecoration(
              color: Colors.black.withOpacity(0.68),
              borderRadius: BorderRadius.circular(AppRadius.md),
              border: Border.all(
                color: _isLoadingGps
                    ? Colors.white24
                    : isAccuracyGood
                        ? const Color(0xFF4ADE80)
                        : const Color(0xFFFBBF24),
              ),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.gps_fixed_rounded,
                  size: 16,
                  color: _isLoadingGps
                      ? Colors.white70
                      : isAccuracyGood
                          ? const Color(0xFF4ADE80)
                          : const Color(0xFFFBBF24),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _isLoadingGps
                      ? Text(
                          l10n.get('acquiringGps'),
                          style: const TextStyle(color: Colors.white, fontSize: 12),
                        )
                      : _gpsErrorMessage != null
                          ? Text(
                              _gpsErrorMessage!,
                              style: const TextStyle(color: Color(0xFFFCA5A5), fontSize: 12),
                            )
                          : Text(
                              '${_currentPosition!.latitude.toStringAsFixed(5)}, ${_currentPosition!.longitude.toStringAsFixed(5)}  •  ±${_currentPosition!.accuracy.toStringAsFixed(1)}m',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                ),
                IconButton(
                  icon: const Icon(Icons.refresh_rounded, color: Colors.white, size: 19),
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                  tooltip: l10n.get('refreshGps'),
                  onPressed: _fetchGpsLocation,
                ),
              ],
            ),
          ),
        ),

        // Bottom Camera Shutter Dock
        Positioned(
          bottom: 0,
          left: 0,
          right: 0,
          child: Container(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 26),
            decoration: BoxDecoration(
              color: Colors.black.withOpacity(0.62),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  widget.wardName,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 14),
                Semantics(
                  button: true,
                  label: l10n.get('tapCapture'),
                  child: GestureDetector(
                    onTap: () => _capturePhoto(l10n),
                    child: Container(
                      width: 72,
                      height: 72,
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 3),
                      ),
                      child: Container(
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: widget.isCheckIn ? Colors.white : AppColors.danger,
                        ),
                        child: Icon(
                          Icons.camera_alt_rounded,
                          color: widget.isCheckIn ? AppColors.primary : Colors.white,
                          size: 28,
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  l10n.get('tapCapture'),
                  style: const TextStyle(
                    color: Colors.white70,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 0.4,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildPhotoPreviewView(AppStrings l10n) {
    final dateFormat = DateFormat('dd MMM yyyy, HH:mm:ss');
    final formattedTime = _capturedTimestamp != null
        ? dateFormat.format(_capturedTimestamp!)
        : '';
    final uploadProgress = ref.watch(attendanceProvider).uploadProgress;
    final percent = uploadProgress != null ? (uploadProgress * 100).clamp(0, 100).toInt() : null;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SurfaceCard(
            padding: EdgeInsets.zero,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ClipRRect(
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(AppRadius.lg)),
                  child: Image.file(
                    File(_capturedFile!.path),
                    height: 320,
                    width: double.infinity,
                    fit: BoxFit.cover,
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.isCheckIn ? l10n.get('liveCheckInTitle') : l10n.get('liveCheckOutTitle'),
                        style: AppTextStyles.cardTitle,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        formattedTime,
                        style: AppTextStyles.caption.copyWith(
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                      if (_currentPosition != null) ...[
                        const SizedBox(height: 2),
                        Text(
                          '${_currentPosition!.latitude.toStringAsFixed(5)}, ${_currentPosition!.longitude.toStringAsFixed(5)} (±${_currentPosition!.accuracy.toStringAsFixed(1)}m)',
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                      const SizedBox(height: 6),
                      StatusBadge.info(widget.wardName),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          NextStepGuidanceCard(
            decision: GuidanceEngine.evaluate(
              GuidanceInput(
                userId: ref.read(authProvider).user?['id']?.toString(),
                userRole: ref.read(authProvider).isSupervisor
                    ? GuidanceRole.supervisor
                    : GuidanceRole.fieldEmployee,
                language: ref.watch(languageProvider),
                screen: GuidanceScreen.camera,
                cameraState: _isSubmitting
                    ? GuidanceCameraState.submitting
                    : GuidanceCameraState.captured,
                isCheckInFlow: widget.isCheckIn,
              ),
            ),
          ),
          const SizedBox(height: 14),

          if (_isSubmitting) ...[
            SurfaceCard(
              color: AppColors.infoBg,
              borderColor: AppColors.infoBorder,
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    percent != null
                        ? '${l10n.get('uploadingPct')} ($percent%)...'
                        : l10n.get('uploading'),
                    style: const TextStyle(
                      color: AppColors.primary,
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(4),
                    child: LinearProgressIndicator(
                      value: uploadProgress,
                      minHeight: 5,
                      backgroundColor: Colors.white,
                      color: AppColors.primary,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
          ],

          if (_submissionErrorMessage != null) ...[
            NoticeBanner.danger(_submissionErrorMessage!),
            const SizedBox(height: 14),
          ],

          Row(
            children: [
              Expanded(
                flex: 2,
                child: SizedBox(
                  height: 50,
                  child: OutlinedButton.icon(
                    onPressed: _isSubmitting ? null : _retakePhoto,
                    icon: const Icon(Icons.refresh_rounded, size: 18),
                    label: Text(l10n.get('retake')),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 3,
                child: SizedBox(
                  height: 50,
                  child: ElevatedButton.icon(
                    onPressed: _isSubmitting ? null : () => _confirmAndSubmit(l10n),
                    icon: _isSubmitting
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                          )
                        : const Icon(Icons.check_rounded, size: 20),
                    label: Text(
                      _isSubmitting
                          ? (percent != null ? '$percent%...' : l10n.get('uploading'))
                          : widget.isCheckIn
                              ? l10n.get('confirmCheckIn')
                              : l10n.get('confirmCheckOut'),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: widget.isCheckIn ? AppColors.success : AppColors.danger,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
