import { AppLang, t } from '../i18n/translations';

export type GuidanceRole = 'unauthenticated' | 'fieldEmployee' | 'supervisor' | 'nonFieldRole';
export type GuidanceScreen = 'login' | 'dashboard' | 'camera' | 'supervisorDashboard' | 'nonFieldRole';
export type GuidanceAttendanceState = 'NOT_CHECKED_IN' | 'PRESENT_TRACKING' | 'CHECKED_OUT';
export type GuidanceCameraState = 'none' | 'ready' | 'captured' | 'submitting';
export type VoicePriority = 'low' | 'normal' | 'high';

export interface GuidanceInput {
  userId?: string | null;
  userRole: GuidanceRole;
  language: AppLang;
  screen: GuidanceScreen;
  attendanceState?: GuidanceAttendanceState;
  cameraState?: GuidanceCameraState;
  isCheckInFlow?: boolean;
  gpsEnabled?: boolean;
  locationPermissionGranted?: boolean;
  cameraPermissionGranted?: boolean;
  isOnline?: boolean;
  justCheckedIn?: boolean;
}

export interface GuidanceDecision {
  instructionKey: string;
  stepTitle: string;
  localizedText: string;
  voicePriority: VoicePriority;
  recommendedNextAction: string;
  shouldAutoSpeakOnce: boolean;
  audioAssetKey: string | null;
  ttsLocaleTag: string;
  stateToken: string;
}

export const VOICE_MANIFEST: Record<AppLang, Partial<Record<string, string>>> = {
  en: {
    login: 'login_en',
    gps_off: 'permissions_en',
    perm_location: 'permissions_en',
    perm_camera: 'permissions_en',
    ready_check_in: 'checkin_en',
    sup_check_in_required: 'checkin_en',
    check_in_success: 'active_duty_en',
    active_duty: 'active_duty_en',
    checkout_camera: 'checkout_en',
    checkout_captured: 'checkout_en',
    checkout_success: 'done_en',
    non_field_role: 'non_field_en',
  },
  mr: {
    login: 'login_mr',
    gps_off: 'permissions_mr',
    perm_location: 'permissions_mr',
    perm_camera: 'permissions_mr',
    ready_check_in: 'checkin_mr',
    sup_check_in_required: 'checkin_mr',
    check_in_success: 'startwork_mr',
    active_duty: 'startwork_mr',
    checkout_camera: 'checkout_mr',
    checkout_captured: 'checkout_mr',
    checkout_success: 'done_mr',
    non_field_role: 'non_field_mr',
  },
  kn: {
    login: 'login_kn',
    gps_off: 'permissions_kn',
    perm_location: 'permissions_kn',
    perm_camera: 'permissions_kn',
    ready_check_in: 'checkin_kn',
    sup_check_in_required: 'checkin_kn',
    check_in_success: 'active_duty_kn',
    active_duty: 'active_duty_kn',
    checkout_camera: 'checkout_kn',
    checkout_captured: 'checkout_kn',
    checkout_success: 'done_kn',
    non_field_role: 'non_field_kn',
  },
};

export function ttsLocaleFor(lang: AppLang): string {
  switch (lang) {
    case 'mr':
      return 'mr-IN';
    case 'kn':
      return 'kn-IN';
    case 'en':
    default:
      return 'en-IN';
  }
}

export function resolveGuidanceRole(roles?: string[] | null, hasEmployee?: boolean): GuidanceRole {
  if (!roles || roles.length === 0) return 'unauthenticated';
  if (roles.some((r) => ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER'].includes(r))) {
    return 'nonFieldRole';
  }
  if (roles.includes('SUPERVISOR')) {
    return 'supervisor';
  }
  if (roles.includes('FIELD_EMPLOYEE') && hasEmployee) {
    return 'fieldEmployee';
  }
  return 'nonFieldRole';
}

export function evaluateGuidance(input: GuidanceInput): GuidanceDecision {
  const userScope = input.userId || 'anon';
  const localeTag = ttsLocaleFor(input.language);

  const build = (
    key: string,
    titleKey: string,
    textKey: string,
    actionKey: string,
    priority: VoicePriority = 'normal',
    autoSpeak = true
  ): GuidanceDecision => ({
    instructionKey: key,
    stepTitle: t(input.language, titleKey),
    localizedText: t(input.language, textKey),
    voicePriority: priority,
    recommendedNextAction: t(input.language, actionKey),
    shouldAutoSpeakOnce: autoSpeak,
    audioAssetKey: VOICE_MANIFEST[input.language]?.[key] ?? null,
    ttsLocaleTag: localeTag,
    stateToken: `${userScope}:${input.language}:${input.screen}:${key}`,
  });

  if (input.userRole === 'unauthenticated' || input.screen === 'login') {
    return build('login', 'gLoginTitle', 'gLoginText', 'signInBtn', 'normal', true);
  }

  if (input.userRole === 'nonFieldRole' || input.screen === 'nonFieldRole') {
    return build('non_field_role', 'gNonFieldTitle', 'gNonFieldText', 'logoutBtn', 'low', false);
  }

  if (input.screen === 'camera') {
    const isCheckIn = input.isCheckInFlow !== false;
    if (isCheckIn) {
      if (input.cameraState === 'captured' || input.cameraState === 'submitting') {
        return build('photo_captured', 'gPhotoCapturedTitle', 'gPhotoCapturedText', 'confirmCheckIn', 'high', true);
      }
      return build('camera_open', 'gCameraOpenTitle', 'gCameraOpenText', 'captureBtn', 'normal', true);
    }
    if (input.cameraState === 'captured' || input.cameraState === 'submitting') {
      return build('checkout_captured', 'gCheckoutCapturedTitle', 'gCheckoutCapturedText', 'confirmCheckOut', 'high', true);
    }
    return build('checkout_camera', 'gCheckoutCameraTitle', 'gCheckoutCameraText', 'captureBtn', 'normal', true);
  }

  if (input.userRole === 'supervisor' || input.screen === 'supervisorDashboard') {
    if (input.attendanceState === 'PRESENT_TRACKING') {
      return build('sup_active_duty', 'gSupActiveTitle', 'gSupActiveText', 'supAssignedStaff', 'normal', true);
    }
    if (input.attendanceState === 'CHECKED_OUT') {
      return build('checkout_success', 'gCheckoutSuccessTitle', 'gCheckoutSuccessText', 'checkInBtn', 'normal', true);
    }
    return build('sup_check_in_required', 'gSupCheckInTitle', 'gSupCheckInText', 'checkInBtn', 'high', true);
  }

  // Field employee dashboard
  if (input.attendanceState === 'PRESENT_TRACKING') {
    if (input.justCheckedIn) {
      return build('check_in_success', 'gCheckInSuccessTitle', 'gCheckInSuccessText', 'checkOutBtn', 'high', true);
    }
    return build('active_duty', 'gActiveDutyTitle', 'gActiveDutyText', 'checkOutBtn', 'normal', true);
  }

  if (input.attendanceState === 'CHECKED_OUT') {
    return build('checkout_success', 'gCheckoutSuccessTitle', 'gCheckoutSuccessText', 'checkInBtn', 'normal', true);
  }

  if (input.gpsEnabled === false) {
    return build('gps_off', 'gGpsOffTitle', 'gGpsOffText', 'refreshBtn', 'high', true);
  }
  if (input.locationPermissionGranted === false) {
    return build('perm_location', 'gPermLocTitle', 'gPermLocText', 'grantBtn', 'high', true);
  }
  if (input.cameraPermissionGranted === false) {
    return build('perm_camera', 'gPermCamTitle', 'gPermCamText', 'grantBtn', 'high', true);
  }

  return build('ready_check_in', 'gReadyCheckInTitle', 'gReadyCheckInText', 'checkInBtn', 'high', true);
}
