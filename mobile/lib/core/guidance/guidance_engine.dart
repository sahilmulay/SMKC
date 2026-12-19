import '../i18n/app_localizations.dart';
import '../voice/voice_guidance.dart';

enum GuidanceRole {
  unauthenticated,
  fieldEmployee,
  supervisor,
  nonFieldRole,
}

enum GuidanceScreen {
  login,
  dashboard,
  camera,
  taskCamera,
  taskGallery,
  supervisorDashboard,
  nonFieldRole,
}

enum GuidanceAttendanceState {
  notCheckedIn,
  presentTracking,
  checkedOut,
}

enum GuidanceCameraState {
  none,
  initializing,
  ready,
  captured,
  submitting,
}

enum VoicePriority {
  low,
  normal,
  high,
}

class GuidanceInput {
  final String? userId;
  final GuidanceRole userRole;
  final AppLang language;
  final GuidanceScreen screen;
  final GuidanceAttendanceState attendanceState;
  final GuidanceCameraState cameraState;
  final bool isCheckInFlow;
  final bool gpsEnabled;
  final bool gpsReady;
  final double? gpsAccuracyMeters;
  final bool locationPermissionGranted;
  final bool cameraPermissionGranted;
  final bool isOnline;
  final int offlinePendingCount;
  final bool isSyncingOfflineQueue;
  final int justSyncedCount;
  final bool trackingServiceActive;
  final bool justCheckedIn;
  final bool hasInProgressTask;
  final bool hasCompletedTask;

  const GuidanceInput({
    this.userId,
    required this.userRole,
    required this.language,
    required this.screen,
    this.attendanceState = GuidanceAttendanceState.notCheckedIn,
    this.cameraState = GuidanceCameraState.none,
    this.isCheckInFlow = true,
    this.gpsEnabled = true,
    this.gpsReady = false,
    this.gpsAccuracyMeters,
    this.locationPermissionGranted = true,
    this.cameraPermissionGranted = true,
    this.isOnline = true,
    this.offlinePendingCount = 0,
    this.isSyncingOfflineQueue = false,
    this.justSyncedCount = 0,
    this.trackingServiceActive = false,
    this.justCheckedIn = false,
    this.hasInProgressTask = false,
    this.hasCompletedTask = false,
  });
}

class GuidanceDecision {
  final String instructionKey;
  final String stepTitle;
  final String localizedText;
  final VoicePriority voicePriority;
  final String recommendedNextAction;
  final bool shouldAutoSpeakOnce;
  final String? audioAssetPath;
  final String ttsLocaleTag;
  final String stateToken;

  const GuidanceDecision({
    required this.instructionKey,
    required this.stepTitle,
    required this.localizedText,
    required this.voicePriority,
    required this.recommendedNextAction,
    required this.shouldAutoSpeakOnce,
    required this.audioAssetPath,
    required this.ttsLocaleTag,
    required this.stateToken,
  });
}

/// Deterministic, offline-first, rule-based "What to Do Next" guidance engine.
/// Never uses an LLM or cloud AI, and never mentions geofence penalties while
/// boundary datasets remain in DRAFT_POSITION_UNVERIFIED status.
class GuidanceEngine {
  static String ttsLocaleFor(AppLang lang) {
    switch (lang) {
      case AppLang.mr:
        return 'mr-IN';
      case AppLang.kn:
        return 'kn-IN';
      case AppLang.en:
        return 'en-IN';
    }
  }

  /// Explicit manifest mapping (language, instructionKey) -> bundled MP3 asset.
  /// Preserves all existing English, Marathi, and Kannada MP3 recordings.
  static String? resolveBundledAsset(AppLang lang, String instructionKey) {
    VoiceContext? ctx;
    switch (instructionKey) {
      case 'login':
        ctx = VoiceContext.login;
        break;
      case 'gps_off':
      case 'perm_location':
      case 'perm_camera':
        ctx = VoiceContext.permissions;
        break;
      case 'ready_check_in':
      case 'sup_check_in_required':
        ctx = VoiceContext.notCheckedIn;
        break;
      case 'check_in_success':
      case 'active_duty':
        ctx = VoiceContext.activeDuty;
        break;
      case 'offline_duty':
        ctx = VoiceContext.offlineQueue;
        break;
      case 'checkout_camera':
      case 'checkout_captured':
      case 'ready_check_out':
        ctx = VoiceContext.checkout;
        break;
      case 'checkout_success':
      case 'sup_shift_completed':
        ctx = VoiceContext.shiftCompleted;
        break;
      case 'non_field_role':
        ctx = VoiceContext.nonFieldRole;
        break;
      default:
        ctx = null;
    }

    if (ctx == null) return null;
    return VoiceManifest.resolve(lang, ctx).audioAssetPath;
  }

  static GuidanceDecision evaluate(GuidanceInput input) {
    final l10n = AppStrings(input.language);
    final localeTag = ttsLocaleFor(input.language);
    final userScope = input.userId ?? 'anon';

    GuidanceDecision build({
      required String key,
      required String titleKey,
      required String textKey,
      required String actionKey,
      VoicePriority priority = VoicePriority.normal,
      bool autoSpeak = true,
    }) {
      return GuidanceDecision(
        instructionKey: key,
        stepTitle: l10n.get(titleKey),
        localizedText: l10n.get(textKey),
        voicePriority: priority,
        recommendedNextAction: l10n.get(actionKey),
        shouldAutoSpeakOnce: autoSpeak,
        audioAssetPath: resolveBundledAsset(input.language, key),
        ttsLocaleTag: localeTag,
        stateToken: '$userScope:${input.language.code}:${input.screen.name}:$key',
      );
    }

    // 1. Unauthenticated / Login screen
    if (input.userRole == GuidanceRole.unauthenticated ||
        input.screen == GuidanceScreen.login) {
      return build(
        key: 'login',
        titleKey: 'gLoginTitle',
        textKey: 'gLoginText',
        actionKey: 'signInBtn',
        priority: VoicePriority.normal,
        autoSpeak: true,
      );
    }

    // 2. Non-field roles (ADMIN, SUPER_ADMIN, DEPARTMENT_OFFICER)
    if (input.userRole == GuidanceRole.nonFieldRole ||
        input.screen == GuidanceScreen.nonFieldRole) {
      return build(
        key: 'non_field_role',
        titleKey: 'gNonFieldTitle',
        textKey: 'gNonFieldText',
        actionKey: 'logoutBtn',
        priority: VoicePriority.low,
        autoSpeak: false,
      );
    }

    // 3. Attendance Camera Screen (shared by Field Employee & Supervisor)
    if (input.screen == GuidanceScreen.camera) {
      if (input.isCheckInFlow) {
        if (input.cameraState == GuidanceCameraState.captured ||
            input.cameraState == GuidanceCameraState.submitting) {
          return build(
            key: 'photo_captured',
            titleKey: 'gPhotoCapturedTitle',
            textKey: 'gPhotoCapturedText',
            actionKey: 'confirmCheckIn',
            priority: VoicePriority.high,
            autoSpeak: true,
          );
        }
        return build(
          key: 'camera_open',
          titleKey: 'gCameraOpenTitle',
          textKey: 'gCameraOpenText',
          actionKey: 'tapCapture',
          priority: VoicePriority.normal,
          autoSpeak: true,
        );
      } else {
        if (input.cameraState == GuidanceCameraState.captured ||
            input.cameraState == GuidanceCameraState.submitting) {
          return build(
            key: 'checkout_captured',
            titleKey: 'gCheckoutCapturedTitle',
            textKey: 'gCheckoutCapturedText',
            actionKey: 'confirmCheckOut',
            priority: VoicePriority.high,
            autoSpeak: true,
          );
        }
        return build(
          key: 'checkout_camera',
          titleKey: 'gCheckoutCameraTitle',
          textKey: 'gCheckoutCameraText',
          actionKey: 'tapCapture',
          priority: VoicePriority.normal,
          autoSpeak: true,
        );
      }
    }

    // 4. Supervisor Dashboard
    if (input.userRole == GuidanceRole.supervisor ||
        input.screen == GuidanceScreen.supervisorDashboard) {
      if (input.attendanceState == GuidanceAttendanceState.notCheckedIn) {
        if (!input.gpsEnabled) {
          return build(
            key: 'gps_off',
            titleKey: 'gGpsOffTitle',
            textKey: 'gGpsOffText',
            actionKey: 'enableGps',
            priority: VoicePriority.high,
            autoSpeak: true,
          );
        }
        return build(
          key: 'sup_check_in_required',
          titleKey: 'gSupCheckInTitle',
          textKey: 'gSupCheckInText',
          actionKey: 'checkInBtn',
          priority: VoicePriority.high,
          autoSpeak: true,
        );
      }

      if (input.attendanceState == GuidanceAttendanceState.checkedOut) {
        return build(
          key: 'sup_shift_completed',
          titleKey: 'gSupCompletedTitle',
          textKey: 'gSupCompletedText',
          actionKey: 'checkInBtn',
          priority: VoicePriority.normal,
          autoSpeak: true,
        );
      }

      return build(
        key: 'sup_active_duty',
        titleKey: 'gSupActiveTitle',
        textKey: 'gSupActiveText',
        actionKey: 'supStaffTab',
        priority: VoicePriority.normal,
        autoSpeak: true,
      );
    }

    // 5. Field Employee Dashboard
    if (input.attendanceState == GuidanceAttendanceState.notCheckedIn) {
      if (!input.gpsEnabled) {
        return build(
          key: 'gps_off',
          titleKey: 'gGpsOffTitle',
          textKey: 'gGpsOffText',
          actionKey: 'enableGps',
          priority: VoicePriority.high,
          autoSpeak: true,
        );
      }
      if (!input.locationPermissionGranted) {
        return build(
          key: 'perm_location',
          titleKey: 'gPermLocTitle',
          textKey: 'gPermLocText',
          actionKey: 'grant',
          priority: VoicePriority.high,
          autoSpeak: true,
        );
      }
      if (!input.cameraPermissionGranted) {
        return build(
          key: 'perm_camera',
          titleKey: 'gPermCamTitle',
          textKey: 'gPermCamText',
          actionKey: 'grant',
          priority: VoicePriority.high,
          autoSpeak: true,
        );
      }
      return build(
        key: 'ready_check_in',
        titleKey: 'gReadyCheckInTitle',
        textKey: 'gReadyCheckInText',
        actionKey: 'checkInBtn',
        priority: VoicePriority.high,
        autoSpeak: true,
      );
    }

    if (input.attendanceState == GuidanceAttendanceState.presentTracking) {
      if (input.isSyncingOfflineQueue) {
        return build(
          key: 'offline_syncing',
          titleKey: 'gOfflineSyncingTitle',
          textKey: 'gOfflineSyncingText',
          actionKey: 'syncNowBtn',
          priority: VoicePriority.normal,
          autoSpeak: true,
        );
      }
      if (input.justSyncedCount > 0) {
        return build(
          key: 'offline_synced',
          titleKey: 'gOfflineSyncedTitle',
          textKey: 'gOfflineSyncedText',
          actionKey: 'checkOutBtn',
          priority: VoicePriority.normal,
          autoSpeak: true,
        );
      }
      if (!input.isOnline || input.offlinePendingCount > 0) {
        return build(
          key: 'offline_duty',
          titleKey: 'gOfflineDutyTitle',
          textKey: 'gOfflineDutyText',
          actionKey: 'syncNowBtn',
          priority: VoicePriority.high,
          autoSpeak: true,
        );
      }
      if (input.justCheckedIn) {
        return build(
          key: 'check_in_success',
          titleKey: 'gCheckInSuccessTitle',
          textKey: 'gCheckInSuccessText',
          actionKey: 'beforePhotoBtn',
          priority: VoicePriority.high,
          autoSpeak: true,
        );
      }
      if (input.hasInProgressTask) {
        return build(
          key: 'task_after_prompt',
          titleKey: 'gTaskAfterTitle',
          textKey: 'gTaskAfterText',
          actionKey: 'viewAllBtn',
          priority: VoicePriority.normal,
          autoSpeak: true,
        );
      }
      return build(
        key: 'active_duty',
        titleKey: 'gActiveDutyTitle',
        textKey: 'gActiveDutyText',
        actionKey: 'beforePhotoBtn',
        priority: VoicePriority.normal,
        autoSpeak: true,
      );
    }

    // Checked out
    return build(
      key: 'checkout_success',
      titleKey: 'gCheckoutSuccessTitle',
      textKey: 'gCheckoutSuccessText',
      actionKey: 'checkInBtn',
      priority: VoicePriority.normal,
      autoSpeak: true,
    );
  }
}
