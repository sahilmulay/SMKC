import 'dart:async';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../config/app_config.dart';
import '../network/api_client.dart';
import '../storage/offline_queue_db.dart';

class BackgroundTrackingService {
  static const String notificationChannelId = 'smkc_tracking_channel';
  static const int notificationId = 888;
  static const String prefTrackingActive = 'smkc_tracking_active';
  static const String prefTrackingWard = 'smkc_tracking_ward';
  static const String prefLastSyncTime = 'smkc_last_sync_time';
  static const String prefLastSyncStatus = 'smkc_last_sync_status';
  static const String prefLastCaptureStatus = 'smkc_last_capture_status';
  static const MethodChannel _nativeChannel = MethodChannel('in.gov.smkc.geopresence/native');

  static Future<void> initializeService() async {
    const AndroidNotificationChannel channel = AndroidNotificationChannel(
      notificationChannelId,
      'SMKC Field Presence Tracking',
      description: 'Continuous & 5-minute GPS location updates during active municipal shift',
      importance: Importance.low,
    );

    final FlutterLocalNotificationsPlugin flutterLocalNotificationsPlugin =
        FlutterLocalNotificationsPlugin();

    await flutterLocalNotificationsPlugin
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(channel);
  }

  static Future<void> startTracking(String wardName) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(prefTrackingActive, true);
    await prefs.setString(prefTrackingWard, wardName);

    try {
      await _nativeChannel.invokeMethod('startTrackingService', {'wardName': wardName});
    } catch (_) {}
  }

  /// Complete checkout/logout teardown:
  /// 1. Mark prefTrackingActive = false immediately.
  /// 2. Stop native SmkcTrackingService (removes LocationListener, releases wake lock, removes notification #888).
  /// 3. Cancel notification 888 directly via plugin as extra guarantee.
  static Future<void> stopTracking() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(prefTrackingActive, false);
      await prefs.remove(prefTrackingWard);
      await prefs.remove(prefLastCaptureStatus);
    } catch (_) {}

    try {
      await _nativeChannel.invokeMethod('stopTrackingServiceNow');
    } catch (_) {}

    try {
      final flutterLocalNotificationsPlugin = FlutterLocalNotificationsPlugin();
      await flutterLocalNotificationsPlugin.cancel(notificationId);
    } catch (_) {}
  }

  static Future<void> clearNativeQueue() async {
    try {
      await _nativeChannel.invokeMethod('clearCapturedPoints');
    } catch (_) {}
  }

  /// Atomically moves GPS breadcrumbs captured by native SmkcTrackingService into durable SQLite OfflineQueueDb.
  static Future<int> drainNativeCapturedPoints({OfflineQueueDb? offlineDb}) async {
    final db = offlineDb ?? OfflineQueueDb();
    try {
      final rawList = await _nativeChannel.invokeMethod<List<dynamic>>('peekCapturedPoints');
      if (rawList == null || rawList.isEmpty) return 0;

      final ackIds = <String>[];
      for (final item in rawList) {
        if (item is! Map) continue;
        final id = item['id']?.toString() ?? '';
        final lat = (item['latitude'] as num?)?.toDouble();
        final lng = (item['longitude'] as num?)?.toDouble();
        final acc = (item['accuracy'] as num?)?.toDouble() ?? 25.0;
        final ts = item['timestamp']?.toString() ?? '';
        final isMock = item['isMock'] == true;
        if (id.isEmpty || lat == null || lng == null || ts.isEmpty) continue;

        await db.enqueueLocation(
          id: id,
          latitude: lat,
          longitude: lng,
          accuracy: acc,
          timestamp: ts,
          isMock: isMock,
        );
        ackIds.add(id);
      }

      if (ackIds.isNotEmpty) {
        await _nativeChannel.invokeMethod('ackCapturedPoints', {'ids': ackIds});
      }
      return ackIds.length;
    } catch (_) {
      return 0;
    }
  }

  static Future<({String? captureStatus, String? lastCaptureAt, int nativePendingCount, bool isActive})>
      getNativeDiagnostics() async {
    try {
      final map = await _nativeChannel.invokeMethod<Map<dynamic, dynamic>>('getTrackingDiagnostics');
      if (map == null) {
        return (captureStatus: null, lastCaptureAt: null, nativePendingCount: 0, isActive: false);
      }
      return (
        captureStatus: map['lastCaptureStatus']?.toString(),
        lastCaptureAt: map['lastCaptureAt']?.toString(),
        nativePendingCount: (map['nativePendingCount'] as num?)?.toInt() ?? 0,
        isActive: map['isActive'] == true,
      );
    } catch (_) {
      return (captureStatus: null, lastCaptureAt: null, nativePendingCount: 0, isActive: false);
    }
  }

  /// Synchronizes pending offline points cleanly with idempotent IDs and retry recording.
  static Future<({bool success, int syncedCount, int pendingCount, String statusMessage})> syncPendingQueueNow({
    OfflineQueueDb? offlineDb,
    ApiClient? apiClient,
  }) async {
    final db = offlineDb ?? OfflineQueueDb();
    final client = apiClient ?? ApiClient();
    await AppConfig.loadSavedBaseUrl();
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();

    // Always pull native-captured GPS points into SQLite before uploading
    await drainNativeCapturedPoints(offlineDb: db);

    // Refuse upload if shift has already ended
    final isDutyActive = prefs.getBool(prefTrackingActive) ?? false;
    final pending = await db.getPendingLocations(limit: AppConfig.offlineQueueMaxBatchSize);
    if (pending.isEmpty) {
      return (
        success: true,
        syncedCount: 0,
        pendingCount: 0,
        statusMessage: 'SYNCED',
      );
    }

    if (!isDutyActive) {
      return (
        success: false,
        syncedCount: 0,
        pendingCount: pending.length,
        statusMessage: 'SHIFT_STOPPED',
      );
    }

    try {
      final payload = pending
          .map((p) => {
                'id': p.id,
                'latitude': p.latitude,
                'longitude': p.longitude,
                'accuracy': p.accuracy,
                'timestamp': p.timestamp,
                'isMock': p.isMock,
              })
          .toList();

      await client.syncLocationBatch(payload);
      await db.removeLocations(pending.map((p) => p.id).toList());
      final remaining = await db.getPendingCount();

      final nowStr = DateTime.now().toIso8601String();
      await prefs.setString(prefLastSyncTime, nowStr);
      await prefs.setString(prefLastSyncStatus, 'SYNCED');

      return (
        success: true,
        syncedCount: pending.length,
        pendingCount: remaining,
        statusMessage: 'SYNCED',
      );
    } catch (err) {
      final errMsg = ApiClient.formatError(err);
      await db.incrementRetryCount(pending.map((p) => p.id).toList(), errMsg);
      await prefs.setString(prefLastSyncStatus, 'RETRY_PENDING: $errMsg');
      final remaining = await db.getPendingCount();
      return (
        success: false,
        syncedCount: 0,
        pendingCount: remaining,
        statusMessage: errMsg,
      );
    }
  }
}
