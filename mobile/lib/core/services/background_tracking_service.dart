import 'dart:async';
import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_background_service/flutter_background_service.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:geolocator/geolocator.dart';
import '../storage/offline_queue_db.dart';
import '../storage/secure_storage_service.dart';
import '../network/api_client.dart';

class BackgroundTrackingService {
  static const String notificationChannelId = 'smkc_tracking_channel';
  static const int notificationId = 888;

  static Future<void> initializeService() async {
    final service = FlutterBackgroundService();

    const AndroidNotificationChannel channel = AndroidNotificationChannel(
      notificationChannelId,
      'SMKC Field Presence Foreground Tracking',
      description: 'Continuous 5-minute GPS tracking during active municipal shift',
      importance: Importance.low,
    );

    final FlutterLocalNotificationsPlugin flutterLocalNotificationsPlugin =
        FlutterLocalNotificationsPlugin();

    await flutterLocalNotificationsPlugin
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(channel);

    await service.configure(
      androidConfiguration: AndroidConfiguration(
        onStart: onStart,
        autoStart: false,
        isForegroundMode: true,
        notificationChannelId: notificationChannelId,
        initialNotificationTitle: 'SMKC GeoPresence Active',
        initialNotificationContent: 'Municipal field duty tracking in progress...',
        foregroundServiceNotificationId: notificationId,
      ),
      iosConfiguration: IosConfiguration(autoStart: false),
    );
  }

  static Future<void> startTracking(String wardName) async {
    final service = FlutterBackgroundService();
    if (!await service.isRunning()) {
      await service.startService();
    }
    service.invoke('updateNotification', {'wardName': wardName});
  }

  static Future<void> stopTracking() async {
    final service = FlutterBackgroundService();
    if (await service.isRunning()) {
      service.invoke('stopService');
    }
  }

  @pragma('vm:entry-point')
  static void onStart(ServiceInstance service) async {
    DartPluginRegistrant.ensureInitialized();

    final offlineDb = OfflineQueueDb();
    final apiClient = ApiClient();
    final storage = SecureStorageService();

    service.on('stopService').listen((event) {
      service.stopSelf();
    });

    service.on('updateNotification').listen((event) {
      final ward = event?['wardName'] ?? 'Assigned Ward';
      if (service is AndroidServiceInstance) {
        service.setForegroundNotificationInfo(
          title: 'SMKC GeoPresence: Field Duty Active',
          content: 'Continuous monitoring active for $ward. Updates every 5 minutes.',
        );
      }
    });

    // Five-minute periodic location polling timer
    Timer.periodic(const Duration(minutes: 5), (timer) async {
      try {
        final position = await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high,
          timeLimit: const Duration(seconds: 20),
        );

        final nowIso = DateTime.now().toUtc().toIso8601String();

        // 1. Always enqueue locally first (guaranteeing zero data loss)
        await offlineDb.enqueueLocation(
          latitude: position.latitude,
          longitude: position.longitude,
          accuracy: position.accuracy,
          timestamp: nowIso,
          isMock: position.isMocked,
        );

        // 2. Attempt opportunistic batch sync with backend
        final pending = await offlineDb.getPendingLocations(limit: 50);
        if (pending.isNotEmpty) {
          final payload = pending.map((p) => {
            'latitude': p.latitude,
            'longitude': p.longitude,
            'accuracy': p.accuracy,
            'timestamp': p.timestamp,
            'isMock': p.isMock,
          }).toList();

          await apiClient.syncLocationBatch(payload);

          // On successful ingestion, delete synchronized points
          await offlineDb.removeLocations(pending.map((p) => p.id).toList());
        }
      } catch (err) {
        // Network failure or timeout: point remains safely stored in offline SQLite queue
      }
    });
  }
}
