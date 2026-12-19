import 'dart:io';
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
import '../../../shared/widgets/next_step_guidance_card.dart';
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

  // Captured Photo Preview State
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
          backgroundColor: const Color(0xFFB45309),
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
            backgroundColor: const Color(0xFFB91C1C),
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
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              widget.isCheckIn ? l10n.get('checkInSuccess') : l10n.get('checkOutSuccess'),
            ),
            backgroundColor: const Color(0xFF15803D),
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
          widget.isCheckIn ? l10n.get('liveCheckInTitle') : l10n.get('liveCheckOutTitle'),
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
        ),
        actions: [
          if (_capturedFile == null && _cameras != null && _cameras!.length > 1)
            IconButton(
              icon: const Icon(Icons.flip_camera_ios, color: Color(0xFF0F172A)),
              tooltip: l10n.get('switchCamera'),
              onPressed: _switchCamera,
            ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Compact Draft Boundary Banner
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              color: const Color(0xFFFFFBEB),
              child: Row(
                children: [
                  const Icon(Icons.info_outline, color: Color(0xFFB45309), size: 16),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      l10n.get('draftNoticeCamera'),
                      style: const TextStyle(
                        color: Color(0xFF78350F),
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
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
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.videocam_off, color: Color(0xFFB91C1C), size: 48),
              const SizedBox(height: 12),
              Text(
                errText,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Color(0xFF0F172A), fontSize: 14),
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: _initializeHardware,
                icon: const Icon(Icons.refresh),
                label: Text(l10n.get('retryCamera')),
              ),
            ],
          ),
        ),
      );
    }

    if (_isCameraInitializing || _cameraController == null || !_cameraController!.value.isInitialized) {
      return const Center(
        child: CircularProgressIndicator(color: Color(0xFF1D4ED8)),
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

        // Simple High-Contrast GPS Status Pill
        Positioned(
          top: 12,
          left: 12,
          right: 12,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: Colors.white.withOpacity(0.94),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: _isLoadingGps
                    ? const Color(0xFFCBD5E1)
                    : isAccuracyGood
                        ? const Color(0xFF15803D)
                        : const Color(0xFFB45309),
                width: 1.5,
              ),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.gps_fixed,
                  size: 18,
                  color: _isLoadingGps
                      ? const Color(0xFF475569)
                      : isAccuracyGood
                          ? const Color(0xFF15803D)
                          : const Color(0xFFB45309),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _isLoadingGps
                      ? Text(
                          l10n.get('acquiringGps'),
                          style: const TextStyle(color: Color(0xFF0F172A), fontSize: 12, fontWeight: FontWeight.w600),
                        )
                      : _gpsErrorMessage != null
                          ? Text(
                              _gpsErrorMessage!,
                              style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12, fontWeight: FontWeight.w600),
                            )
                          : Text(
                              '${_currentPosition!.latitude.toStringAsFixed(5)}, ${_currentPosition!.longitude.toStringAsFixed(5)} • ±${_currentPosition!.accuracy.toStringAsFixed(1)}m (${isAccuracyGood ? l10n.get('goodAccuracy') : l10n.get('lowAccuracy')})',
                              style: const TextStyle(
                                color: Color(0xFF0F172A),
                                fontSize: 12,
                                fontFamily: 'monospace',
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                ),
                IconButton(
                  icon: const Icon(Icons.refresh, color: Color(0xFF1D4ED8), size: 20),
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(),
                  tooltip: l10n.get('refreshGps'),
                  onPressed: _fetchGpsLocation,
                ),
              ],
            ),
          ),
        ),

        // Bottom Capture Button
        Positioned(
          bottom: 24,
          left: 16,
          right: 16,
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(
                  color: Colors.white.withOpacity(0.92),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  widget.wardName,
                  style: const TextStyle(
                    color: Color(0xFF0F172A),
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Semantics(
                button: true,
                label: l10n.get('tapCapture'),
                child: GestureDetector(
                  onTap: () => _capturePhoto(l10n),
                  child: Container(
                    width: 72,
                    height: 72,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: widget.isCheckIn ? const Color(0xFF1D4ED8) : const Color(0xFFB91C1C),
                      border: Border.all(color: Colors.white, width: 4),
                    ),
                    child: const Icon(Icons.camera_alt, color: Colors.white, size: 32),
                  ),
                ),
              ),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                decoration: BoxDecoration(
                  color: Colors.white.withOpacity(0.92),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  l10n.get('tapCapture'),
                  style: const TextStyle(
                    color: Color(0xFF0F172A),
                    fontSize: 11,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ],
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
      padding: const EdgeInsets.all(16.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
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
          const SizedBox(height: 12),

          // Preview Image Container with Crisp Geo-stamp Caption
          Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFCBD5E1)),
              color: Colors.white,
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Image.file(
                  File(_capturedFile!.path),
                  height: 300,
                  width: double.infinity,
                  fit: BoxFit.cover,
                ),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  color: const Color(0xFFF8FAFC),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.isCheckIn ? l10n.get('liveCheckInTitle') : l10n.get('liveCheckOutTitle'),
                        style: const TextStyle(color: Color(0xFF0F172A), fontSize: 13, fontWeight: FontWeight.bold),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        formattedTime,
                        style: const TextStyle(color: Color(0xFF475569), fontSize: 12),
                      ),
                      if (_currentPosition != null)
                        Text(
                          'GPS: ${_currentPosition!.latitude.toStringAsFixed(5)}, ${_currentPosition!.longitude.toStringAsFixed(5)} (±${_currentPosition!.accuracy.toStringAsFixed(1)}m)',
                          style: const TextStyle(
                            color: Color(0xFF0F172A),
                            fontSize: 12,
                            fontFamily: 'monospace',
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      Text(
                        widget.wardName,
                        style: const TextStyle(color: Color(0xFF1D4ED8), fontSize: 12, fontWeight: FontWeight.bold),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          if (_isSubmitting)
            Container(
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFEFF6FF),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: const Color(0xFFBFDBFE)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    percent != null
                        ? '${l10n.get('uploadingPct')} ($percent%)...'
                        : l10n.get('uploading'),
                    style: const TextStyle(
                      color: Color(0xFF0F172A),
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  LinearProgressIndicator(
                    value: uploadProgress,
                    backgroundColor: const Color(0xFFDBEAFE),
                    color: const Color(0xFF1D4ED8),
                  ),
                ],
              ),
            ),

          if (_submissionErrorMessage != null)
            Container(
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF2F2),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: const Color(0xFFFCA5A5)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.error_outline, color: Color(0xFFB91C1C), size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _submissionErrorMessage!,
                      style: const TextStyle(color: Color(0xFF7F1D1D), fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),

          Row(
            children: [
              Expanded(
                flex: 2,
                child: SizedBox(
                  height: 52,
                  child: OutlinedButton.icon(
                    onPressed: _isSubmitting ? null : _retakePhoto,
                    icon: const Icon(Icons.refresh),
                    label: Text(
                      l10n.get('retake'),
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xFF0F172A),
                      side: const BorderSide(color: Color(0xFFCBD5E1)),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 3,
                child: SizedBox(
                  height: 52,
                  child: ElevatedButton.icon(
                    onPressed: _isSubmitting ? null : () => _confirmAndSubmit(l10n),
                    icon: _isSubmitting
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                          )
                        : const Icon(Icons.cloud_upload_rounded),
                    label: Text(
                      _isSubmitting
                          ? (percent != null ? '$percent%...' : l10n.get('uploading'))
                          : widget.isCheckIn
                              ? l10n.get('confirmCheckIn')
                              : l10n.get('confirmCheckOut'),
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: widget.isCheckIn ? const Color(0xFF15803D) : const Color(0xFFB91C1C),
                      foregroundColor: Colors.white,
                      elevation: 0,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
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
