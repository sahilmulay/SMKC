import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import '../config/app_config.dart';

class AppUpdateInfo {
  final String versionName;
  final int versionCode;
  final String sha256;
  final String downloadPath;
  final int sizeBytes;

  const AppUpdateInfo({
    required this.versionName,
    required this.versionCode,
    required this.sha256,
    required this.downloadPath,
    required this.sizeBytes,
  });
}

class AppUpdateState {
  final bool isChecking;
  final bool isDownloading;
  final bool isVerifying;
  final double? downloadProgress;
  final int installedVersionCode;
  final AppUpdateInfo? availableUpdate;
  final String? errorMessage;

  const AppUpdateState({
    this.isChecking = false,
    this.isDownloading = false,
    this.isVerifying = false,
    this.downloadProgress,
    this.installedVersionCode = 1,
    this.availableUpdate,
    this.errorMessage,
  });

  bool get hasUpdate =>
      availableUpdate != null &&
      availableUpdate!.versionCode > installedVersionCode;

  AppUpdateState copyWith({
    bool? isChecking,
    bool? isDownloading,
    bool? isVerifying,
    double? downloadProgress,
    int? installedVersionCode,
    AppUpdateInfo? availableUpdate,
    bool clearUpdate = false,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AppUpdateState(
      isChecking: isChecking ?? this.isChecking,
      isDownloading: isDownloading ?? this.isDownloading,
      isVerifying: isVerifying ?? this.isVerifying,
      downloadProgress: downloadProgress,
      installedVersionCode: installedVersionCode ?? this.installedVersionCode,
      availableUpdate: clearUpdate ? null : (availableUpdate ?? this.availableUpdate),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class AppUpdateNotifier extends StateNotifier<AppUpdateState> {
  static const MethodChannel _nativeChannel =
      MethodChannel('in.gov.smkc.geopresence/native');

  AppUpdateNotifier() : super(const AppUpdateState()) {
    checkForUpdate();
  }

  /// Strips `/api/v1` from `AppConfig.baseUrl` to obtain the server origin.
  String _serverOrigin() {
    var base = AppConfig.baseUrl.trim();
    if (base.endsWith('/')) base = base.substring(0, base.length - 1);
    if (base.endsWith('/api/v1')) {
      base = base.substring(0, base.length - '/api/v1'.length);
    }
    return base;
  }

  Future<void> checkForUpdate() async {
    if (!Platform.isAndroid || state.isDownloading) return;

    state = state.copyWith(isChecking: true, clearError: true);
    try {
      await AppConfig.loadSavedBaseUrl();
      final installedCode =
          await _nativeChannel.invokeMethod<int>('getAppVersionCode') ?? 1;

      final origin = _serverOrigin();
      final dio = Dio(BaseOptions(
        connectTimeout: const Duration(seconds: 6),
        receiveTimeout: const Duration(seconds: 8),
      ));
      final res = await dio.get('$origin/download/latest.json');
      final data = res.data?['data'] as Map?;
      if (data == null) {
        if (mounted) {
          state = state.copyWith(
            isChecking: false,
            installedVersionCode: installedCode,
            clearUpdate: true,
          );
        }
        return;
      }

      final info = AppUpdateInfo(
        versionName: data['versionName']?.toString() ?? '1.0.0',
        versionCode: (data['versionCode'] as num?)?.toInt() ?? 1,
        sha256: data['sha256']?.toString() ?? '',
        downloadPath:
            data['downloadPath']?.toString() ?? '/download/smkc-geopresence-debug.apk',
        sizeBytes: (data['sizeBytes'] as num?)?.toInt() ?? 0,
      );

      if (mounted) {
        state = state.copyWith(
          isChecking: false,
          installedVersionCode: installedCode,
          availableUpdate: info.versionCode > installedCode ? info : null,
          clearUpdate: info.versionCode <= installedCode,
        );
      }
    } catch (_) {
      // Silently ignore offline / unreachable update checks
      if (mounted) {
        state = state.copyWith(isChecking: false);
      }
    }
  }

  Future<void> downloadAndInstallUpdate() async {
    final update = state.availableUpdate;
    if (update == null || state.isDownloading) return;

    state = state.copyWith(
      isDownloading: true,
      isVerifying: false,
      downloadProgress: 0.0,
      clearError: true,
    );

    try {
      final origin = _serverOrigin();
      final downloadUrl = '$origin${update.downloadPath}';
      final tempDir = await getTemporaryDirectory();
      final targetPath = '${tempDir.path}/smkc_update_b${update.versionCode}.apk';

      final file = File(targetPath);
      if (await file.exists()) {
        await file.delete();
      }

      final dio = Dio(BaseOptions(
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(minutes: 3),
      ));

      await dio.download(
        downloadUrl,
        targetPath,
        onReceiveProgress: (received, total) {
          if (!mounted) return;
          final effectiveTotal = total > 0 ? total : update.sizeBytes;
          if (effectiveTotal > 0) {
            state = state.copyWith(
              downloadProgress: (received / effectiveTotal).clamp(0.0, 1.0),
            );
          }
        },
      );

      if (!mounted) return;
      state = state.copyWith(isDownloading: false, isVerifying: true);

      // Verify SHA-256 integrity before launching installer
      if (update.sha256.isNotEmpty) {
        final actualHash = await _nativeChannel.invokeMethod<String>(
          'computeFileSha256',
          {'filePath': targetPath},
        );
        if (actualHash == null ||
            actualHash.toLowerCase() != update.sha256.toLowerCase()) {
          throw Exception('Checksum mismatch');
        }
      }

      await _nativeChannel.invokeMethod('installApk', {'filePath': targetPath});
      if (mounted) {
        state = state.copyWith(isVerifying: false, downloadProgress: null);
      }
    } catch (_) {
      if (mounted) {
        state = state.copyWith(
          isDownloading: false,
          isVerifying: false,
          downloadProgress: null,
          errorMessage: 'updateFailedMsg',
        );
      }
    }
  }
}

final appUpdateProvider =
    StateNotifierProvider<AppUpdateNotifier, AppUpdateState>((ref) {
  return AppUpdateNotifier();
});
