import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:camera/camera.dart';
import 'package:geolocator/geolocator.dart';
import '../providers/attendance_provider.dart';
import '../../../core/permissions/permission_manager.dart';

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
  Position? _currentPosition;
  bool _isCapturing = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _initCameraAndLocation();
  }

  Future<void> _initCameraAndLocation() async {
    try {
      // 1. Fetch current GPS position
      final pos = await PermissionManager.getCurrentPosition();
      if (pos == null) {
        setState(() {
          _errorMessage = 'GPS Location permission is required for attendance verification.';
        });
        return;
      }

      setState(() {
        _currentPosition = pos;
      });

      // 2. Initialize Hardware Camera (prefer front camera for attendance selfie)
      _cameras = await availableCameras();
      if (_cameras == null || _cameras!.isEmpty) {
        setState(() {
          _errorMessage = 'No hardware camera detected on device.';
        });
        return;
      }

      CameraDescription selectedCam = _cameras!.first;
      for (final cam in _cameras!) {
        if (cam.lensDirection == CameraLensDirection.front) {
          selectedCam = cam;
          break;
        }
      }

      _cameraController = CameraController(
        selectedCam,
        ResolutionPreset.medium,
        enableAudio: false,
      );

      await _cameraController!.initialize();
      if (mounted) setState(() {});
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = 'Failed to initialize camera or GPS: $e';
        });
      }
    }
  }

  @override
  void dispose() {
    _cameraController?.dispose();
    super.dispose();
  }

  Future<void> _takePhotoAndSubmit() async {
    if (_cameraController == null || !_cameraController!.value.isInitialized) return;
    if (_currentPosition == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Acquiring high-accuracy GPS coordinates...')),
      );
      return;
    }

    setState(() {
      _isCapturing = true;
    });

    try {
      final xFile = await _cameraController!.takePicture();
      final photoFile = File(xFile.path);

      bool success;
      if (widget.isCheckIn) {
        success = await ref.read(attendanceProvider.notifier).checkIn(
          photo: photoFile,
          latitude: _currentPosition!.latitude,
          longitude: _currentPosition!.longitude,
          accuracy: _currentPosition!.accuracy,
          wardName: widget.wardName,
        );
      } else {
        success = await ref.read(attendanceProvider.notifier).checkOut(
          photo: photoFile,
          latitude: _currentPosition!.latitude,
          longitude: _currentPosition!.longitude,
          accuracy: _currentPosition!.accuracy,
        );
      }

      if (success && mounted) {
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              widget.isCheckIn
                  ? 'Attendance check-in verified! Continuous GPS monitoring started.'
                  : 'Duty check-out completed! Tracking session concluded.',
            ),
            backgroundColor: Colors.green.shade800,
          ),
        );
      } else if (mounted) {
        final err = ref.read(attendanceProvider).errorMessage;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(err ?? 'Submission failed.'),
            backgroundColor: Colors.red.shade800,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error: $e'), backgroundColor: Colors.red.shade800),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _isCapturing = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        title: Text(
          widget.isCheckIn ? 'Live Check-In Photograph' : 'Live Check-Out Photograph',
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
        ),
      ),
      body: _errorMessage != null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24.0),
                child: Text(
                  _errorMessage!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.redAccent, fontSize: 14),
                ),
              ),
            )
          : _cameraController == null || !_cameraController!.value.isInitialized
              ? const Center(child: CircularProgressIndicator(color: Colors.white))
              : Stack(
                  children: [
                    // Camera Live Preview
                    Center(child: CameraPreview(_cameraController!)),

                    // Top GPS Overlay Banner
                    Positioned(
                      top: 16,
                      left: 16,
                      right: 16,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                        decoration: BoxDecoration(
                          color: Colors.black.withOpacity(0.7),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: Colors.white24),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.gps_fixed, color: Colors.greenAccent, size: 16),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _currentPosition != null
                                    ? 'GPS: ${_currentPosition!.latitude.toStringAsFixed(5)}, ${_currentPosition!.longitude.toStringAsFixed(5)} (±${_currentPosition!.accuracy.toStringAsFixed(1)}m)'
                                    : 'Acquiring GPS fix...',
                                style: const TextStyle(color: Colors.white, fontSize: 11, fontFamily: 'monospace'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),

                    // Bottom Shutter Button Area
                    Positioned(
                      bottom: 30,
                      left: 0,
                      right: 0,
                      child: Column(
                        children: [
                          Text(
                            widget.wardName,
                            style: const TextStyle(color: Colors.white70, fontSize: 12),
                          ),
                          const SizedBox(height: 14),
                          GestureDetector(
                            onTap: _isCapturing ? null : _takePhotoAndSubmit,
                            child: Container(
                              width: 76,
                              height: 76,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: widget.isCheckIn ? Colors.green : Colors.red,
                                border: Border.all(color: Colors.white, width: 4),
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withOpacity(0.4),
                                    blurRadius: 10,
                                  )
                                ],
                              ),
                              child: _isCapturing
                                  ? const CircularProgressIndicator(color: Colors.white, strokeWidth: 3)
                                  : const Icon(Icons.camera_alt, color: Colors.white, size: 34),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
    );
  }
}
