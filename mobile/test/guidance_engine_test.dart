import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:geopresence_mobile/core/guidance/guidance_engine.dart';
import 'package:geopresence_mobile/core/guidance/voice_service.dart';
import 'package:geopresence_mobile/core/i18n/app_localizations.dart';

class FakeVoiceBackend implements VoiceAudioBackend {
  final List<String> playedAssets = [];
  final List<({String text, String locale})> spokenTts = [];
  final Set<String> availableLocales;
  bool shouldAssetFail;
  int stopCount = 0;

  FakeVoiceBackend({
    this.availableLocales = const {'en-IN', 'mr-IN', 'kn-IN'},
    this.shouldAssetFail = false,
  });

  @override
  Future<bool> playAsset(String assetPath) async {
    if (shouldAssetFail) return false;
    playedAssets.add(assetPath);
    return true;
  }

  @override
  Future<bool> isTtsAvailable(String localeTag) async {
    return availableLocales.contains(localeTag);
  }

  @override
  Future<bool> speakTts(String text, String localeTag) async {
    if (!availableLocales.contains(localeTag)) return false;
    spokenTts.add((text: text, locale: localeTag));
    return true;
  }

  @override
  Future<void> stop() async {
    stopCount++;
  }

  @override
  void setCompletionListener(void Function() onCompleteOrError) {}
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('GuidanceEngine deterministic state decisions', () {
    test('covers all main field-worker states without mentioning geofence penalties', () {
      final cases = <({GuidanceInput input, String expectedKey})>[
        (
          input: const GuidanceInput(
            userRole: GuidanceRole.unauthenticated,
            language: AppLang.en,
            screen: GuidanceScreen.login,
          ),
          expectedKey: 'login',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            gpsEnabled: false,
          ),
          expectedKey: 'gps_off',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            gpsEnabled: true,
            locationPermissionGranted: false,
          ),
          expectedKey: 'perm_location',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            gpsEnabled: true,
            locationPermissionGranted: true,
            cameraPermissionGranted: false,
          ),
          expectedKey: 'perm_camera',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
          ),
          expectedKey: 'ready_check_in',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.camera,
            isCheckInFlow: true,
            cameraState: GuidanceCameraState.ready,
          ),
          expectedKey: 'camera_open',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.camera,
            isCheckInFlow: true,
            cameraState: GuidanceCameraState.captured,
          ),
          expectedKey: 'photo_captured',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            attendanceState: GuidanceAttendanceState.presentTracking,
            justCheckedIn: true,
          ),
          expectedKey: 'check_in_success',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            attendanceState: GuidanceAttendanceState.presentTracking,
          ),
          expectedKey: 'active_duty',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            attendanceState: GuidanceAttendanceState.presentTracking,
            hasInProgressTask: true,
          ),
          expectedKey: 'task_after_prompt',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            attendanceState: GuidanceAttendanceState.presentTracking,
            isOnline: false,
          ),
          expectedKey: 'offline_duty',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            attendanceState: GuidanceAttendanceState.presentTracking,
            isSyncingOfflineQueue: true,
          ),
          expectedKey: 'offline_syncing',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            attendanceState: GuidanceAttendanceState.presentTracking,
            justSyncedCount: 3,
          ),
          expectedKey: 'offline_synced',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.camera,
            isCheckInFlow: false,
            cameraState: GuidanceCameraState.ready,
          ),
          expectedKey: 'checkout_camera',
        ),
        (
          input: const GuidanceInput(
            userId: 'u1',
            userRole: GuidanceRole.fieldEmployee,
            language: AppLang.en,
            screen: GuidanceScreen.dashboard,
            attendanceState: GuidanceAttendanceState.checkedOut,
          ),
          expectedKey: 'checkout_success',
        ),
      ];

      for (final c in cases) {
        final d = GuidanceEngine.evaluate(c.input);
        expect(d.instructionKey, c.expectedKey);
        expect(d.localizedText.toLowerCase().contains('penalty'), isFalse);
        expect(d.localizedText.toLowerCase().contains('under geofenc'), isFalse);
      }
    });

    test('enforces strict role isolation between field, supervisor, and non-field roles', () {
      final nonField = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'admin-1',
          userRole: GuidanceRole.nonFieldRole,
          language: AppLang.en,
          screen: GuidanceScreen.nonFieldRole,
          attendanceState: GuidanceAttendanceState.presentTracking,
          hasInProgressTask: true,
        ),
      );
      expect(nonField.instructionKey, 'non_field_role');
      expect(nonField.shouldAutoSpeakOnce, isFalse);

      final supPre = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'sup-1',
          userRole: GuidanceRole.supervisor,
          language: AppLang.en,
          screen: GuidanceScreen.supervisorDashboard,
          attendanceState: GuidanceAttendanceState.notCheckedIn,
        ),
      );
      expect(supPre.instructionKey, 'sup_check_in_required');

      final supActive = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'sup-1',
          userRole: GuidanceRole.supervisor,
          language: AppLang.en,
          screen: GuidanceScreen.supervisorDashboard,
          attendanceState: GuidanceAttendanceState.presentTracking,
        ),
      );
      expect(supActive.instructionKey, 'sup_active_duty');

      final supDone = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'sup-1',
          userRole: GuidanceRole.supervisor,
          language: AppLang.en,
          screen: GuidanceScreen.supervisorDashboard,
          attendanceState: GuidanceAttendanceState.checkedOut,
        ),
      );
      expect(supDone.instructionKey, 'sup_shift_completed');
    });

    test('switches localized text cleanly across English, Marathi, and Kannada', () {
      final en = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'u1',
          userRole: GuidanceRole.fieldEmployee,
          language: AppLang.en,
          screen: GuidanceScreen.dashboard,
        ),
      );
      final mr = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'u1',
          userRole: GuidanceRole.fieldEmployee,
          language: AppLang.mr,
          screen: GuidanceScreen.dashboard,
        ),
      );
      final kn = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'u1',
          userRole: GuidanceRole.fieldEmployee,
          language: AppLang.kn,
          screen: GuidanceScreen.dashboard,
        ),
      );

      expect(en.ttsLocaleTag, 'en-IN');
      expect(mr.ttsLocaleTag, 'mr-IN');
      expect(kn.ttsLocaleTag, 'kn-IN');
      expect(en.localizedText, isNot(mr.localizedText));
      expect(mr.localizedText, isNot(kn.localizedText));
      expect(mr.audioAssetPath, 'assets/audio/checkin_mr.mp3');
    });
  });

  group('VoiceServiceNotifier auto-speak, mute, and TTS fallback', () {
    test('auto-speaks only once per stateToken and ignores background/foreground', () async {
      final backend = FakeVoiceBackend();
      final notifier = VoiceServiceNotifier(backend: backend);

      final decision = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'emp_1',
          userRole: GuidanceRole.fieldEmployee,
          language: AppLang.mr,
          screen: GuidanceScreen.dashboard,
        ),
      );

      final first = await notifier.maybeAutoSpeak(decision);
      expect(first, VoicePlaybackOutcome.playedAsset);
      expect(backend.playedAssets.length, 1);

      // Duplicate evaluation / rebuild / background-foreground return does not replay
      notifier.setAppForeground(false);
      notifier.setAppForeground(true);
      final second = await notifier.maybeAutoSpeak(decision);
      expect(second, isNull);
      expect(backend.playedAssets.length, 1);
    });

    test('persists mute preference per account', () async {
      final backend = FakeVoiceBackend();
      final notifier = VoiceServiceNotifier(backend: backend);

      await notifier.syncAccount('emp_5');
      expect(notifier.state.isMuted, isFalse);

      await notifier.toggleMute();
      expect(notifier.state.isMuted, isTrue);

      // Different account defaults to unmuted
      await notifier.syncAccount('emp_6');
      expect(notifier.state.isMuted, isFalse);

      // Switching back to emp_5 restores persisted muted state
      await notifier.syncAccount('emp_5');
      expect(notifier.state.isMuted, isTrue);
    });

    test('never silently speaks English when Marathi TTS is unavailable', () async {
      final backend = FakeVoiceBackend(availableLocales: {'en-IN'});
      final notifier = VoiceServiceNotifier(backend: backend);

      // camera_open has no bundled MP3, so it uses TTS
      final decision = GuidanceEngine.evaluate(
        const GuidanceInput(
          userId: 'emp_5',
          userRole: GuidanceRole.fieldEmployee,
          language: AppLang.mr,
          screen: GuidanceScreen.camera,
          cameraState: GuidanceCameraState.ready,
        ),
      );

      final outcome = await notifier.playDecision(decision, isManual: true);
      expect(outcome, VoicePlaybackOutcome.ttsUnavailable);
      expect(backend.spokenTts, isEmpty);
      expect(notifier.state.isPlaying, isFalse);
      expect(notifier.state.errorKey, 'voiceUnavailableMsg');
    });
  });
}
