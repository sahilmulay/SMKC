/// <reference types="jest" />
import {
  evaluateGuidance,
  resolveGuidanceRole,
  ttsLocaleFor,
  VOICE_MANIFEST,
} from '../src/guidance/guidanceEngine';
/// <reference types="jest" />
import { t, translateBoundaryStatus } from '../src/i18n/translations';

describe('mobile-rn GuidanceEngine & Role Isolation', () => {
  it('resolves strict role isolation for field, supervisor, and non-field accounts', () => {
    expect(resolveGuidanceRole([], false)).toBe('unauthenticated');
    expect(resolveGuidanceRole(['ADMIN'], false)).toBe('nonFieldRole');
    expect(resolveGuidanceRole(['SUPER_ADMIN'], true)).toBe('nonFieldRole');
    expect(resolveGuidanceRole(['DEPARTMENT_OFFICER'], false)).toBe('nonFieldRole');
    expect(resolveGuidanceRole(['SUPERVISOR'], true)).toBe('supervisor');
    expect(resolveGuidanceRole(['FIELD_EMPLOYEE'], true)).toBe('fieldEmployee');
    expect(resolveGuidanceRole(['FIELD_EMPLOYEE'], false)).toBe('nonFieldRole');
  });

  it('produces deterministic next-step instructions across check-in and check-out', () => {
    const login = evaluateGuidance({
      userRole: 'unauthenticated',
      language: 'en',
      screen: 'login',
    });
    expect(login.instructionKey).toBe('login');
    expect(login.audioAssetKey).toBe('login_en');

    const ready = evaluateGuidance({
      userId: 'u1',
      userRole: 'fieldEmployee',
      language: 'en',
      screen: 'dashboard',
      attendanceState: 'NOT_CHECKED_IN',
    });
    expect(ready.instructionKey).toBe('ready_check_in');
    expect(ready.audioAssetKey).toBe('checkin_en');

    const camOpen = evaluateGuidance({
      userId: 'u1',
      userRole: 'fieldEmployee',
      language: 'en',
      screen: 'camera',
      cameraState: 'ready',
      isCheckInFlow: true,
    });
    expect(camOpen.instructionKey).toBe('camera_open');

    const camCaptured = evaluateGuidance({
      userId: 'u1',
      userRole: 'fieldEmployee',
      language: 'en',
      screen: 'camera',
      cameraState: 'captured',
      isCheckInFlow: true,
    });
    expect(camCaptured.instructionKey).toBe('photo_captured');

    const checkedIn = evaluateGuidance({
      userId: 'u1',
      userRole: 'fieldEmployee',
      language: 'en',
      screen: 'dashboard',
      attendanceState: 'PRESENT_TRACKING',
      justCheckedIn: true,
    });
    expect(checkedIn.instructionKey).toBe('check_in_success');
    expect(checkedIn.localizedText.toLowerCase()).not.toContain('penalty');
    expect(checkedIn.localizedText.toLowerCase()).not.toContain('geofenc');

    const checkedOut = evaluateGuidance({
      userId: 'u1',
      userRole: 'fieldEmployee',
      language: 'en',
      screen: 'dashboard',
      attendanceState: 'CHECKED_OUT',
    });
    expect(checkedOut.instructionKey).toBe('checkout_success');
  });

  it('switches Marathi, Kannada, and English text and voice manifest cleanly', () => {
    const mr = evaluateGuidance({
      userId: 'u1',
      userRole: 'fieldEmployee',
      language: 'mr',
      screen: 'dashboard',
      attendanceState: 'NOT_CHECKED_IN',
    });
    const kn = evaluateGuidance({
      userId: 'u1',
      userRole: 'fieldEmployee',
      language: 'kn',
      screen: 'dashboard',
      attendanceState: 'NOT_CHECKED_IN',
    });

    expect(mr.ttsLocaleTag).toBe('mr-IN');
    expect(kn.ttsLocaleTag).toBe('kn-IN');
    expect(ttsLocaleFor('en')).toBe('en-IN');
    expect(mr.audioAssetKey).toBe('checkin_mr');
    expect(kn.audioAssetKey).toBe('checkin_kn');
    expect(mr.localizedText).not.toBe(kn.localizedText);
    expect(VOICE_MANIFEST.mr.active_duty).toBe('startwork_mr');
  });

  it('translates boundary statuses safely without implying penalties', () => {
    expect(translateBoundaryStatus('en', 'BOUNDARY_PENDING_VERIFICATION')).toBe(
      t('en', 'pendingVerification')
    );
    expect(translateBoundaryStatus('mr', 'INSIDE_WARD')).toBe(t('mr', 'insideWard'));
    expect(translateBoundaryStatus('kn', 'UNCERTAIN')).toBe(t('kn', 'uncertainGps'));
  });
});
