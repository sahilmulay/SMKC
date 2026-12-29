import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useCameraPermissions } from 'expo-camera';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import { evaluateGuidance } from '../guidance/guidanceEngine';
import { useForegroundTracking } from '../hooks/useForegroundTracking';
import { t, translateBoundaryStatus } from '../i18n/translations';
import { CameraCaptureScreen } from './CameraCaptureScreen';

export function EmployeeDashboardScreen() {
  const {
    user,
    language,
    attendance,
    isLoadingAttendance,
    attendanceError,
    refreshAttendance,
    justCheckedIn,
  } = useApp();

  const [cameraMode, setCameraMode] = useState<'none' | 'checkin' | 'checkout'>('none');
  const [locGranted, setLocGranted] = useState(true);
  const [camPermission, requestCamPermission] = useCameraPermissions();

  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then((res) => setLocGranted(res.status === 'granted'))
      .catch(() => undefined);
  }, []);

  const isTracking = attendance.status === 'PRESENT_TRACKING';
  const isCheckedOut = attendance.status === 'CHECKED_OUT';

  const trackingState = useForegroundTracking(isTracking && locGranted && cameraMode === 'none', {
    userId: user?.id,
    notificationTitle: t(language, 'trackingNotificationTitle'),
    notificationBody: t(language, 'trackingNotificationBody'),
  });

  if (cameraMode !== 'none') {
    return (
      <CameraCaptureScreen
        isCheckIn={cameraMode === 'checkin'}
        onClose={() => setCameraMode('none')}
      />
    );
  }

  const emp = user?.employee;

  const decision = evaluateGuidance({
    userId: user?.id,
    userRole: 'fieldEmployee',
    language,
    screen: 'dashboard',
    attendanceState: attendance.status,
    locationPermissionGranted: locGranted,
    cameraPermissionGranted: camPermission?.granted ?? true,
    justCheckedIn,
  });

  const formatTime = (iso?: string | null) => {
    if (!iso) return '--:--';
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader onRefresh={refreshAttendance} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={isLoadingAttendance} onRefresh={refreshAttendance} />
        }
      >
        {/* Draft Boundary Notice */}
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{t(language, 'draftNoticeShort')}</Text>
        </View>

        <NextStepGuidanceCard decision={decision} />

        {attendanceError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{attendanceError}</Text>
          </View>
        )}

        {/* Permission quick grant if missing */}
        {(!locGranted || (camPermission && !camPermission.granted)) && (
          <View style={styles.permBox}>
            {!locGranted && (
              <TouchableOpacity
                onPress={async () => {
                  const res = await Location.requestForegroundPermissionsAsync();
                  setLocGranted(res.status === 'granted');
                }}
                style={styles.permRow}
              >
                <Text style={styles.permLabel}>{t(language, 'gPermLocText')}</Text>
                <Text style={styles.permAction}>{t(language, 'grantBtn')}</Text>
              </TouchableOpacity>
            )}
            {camPermission && !camPermission.granted && (
              <TouchableOpacity onPress={requestCamPermission} style={styles.permRow}>
                <Text style={styles.permLabel}>{t(language, 'gPermCamText')}</Text>
                <Text style={styles.permAction}>{t(language, 'grantBtn')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Employee Identity Card */}
        <View style={styles.card}>
          <View style={styles.empHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.empName}>{emp?.fullName || user?.fullName || ''}</Text>
              <Text style={styles.empSub}>
                {emp?.designation || ''} {emp?.departmentName ? `• ${emp.departmentName}` : ''}
              </Text>
            </View>
            {emp?.employeeCode ? (
              <View style={styles.codeBadge}>
                <Text style={styles.codeText}>{emp.employeeCode}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.divider} />
          <Text style={styles.wardText}>
            {t(language, 'assignedWard')}: {emp?.wardNumber ?? '-'}
            {emp?.wardName ? ` (${emp.wardName})` : ''}
          </Text>
        </View>

        {/* Today's Shift Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, 'todayShift')}</Text>
          <Text
            style={[
              styles.statusText,
              isTracking
                ? styles.statusGreen
                : isCheckedOut
                ? styles.statusBlue
                : styles.statusAmber,
            ]}
          >
            ●{' '}
            {isTracking
              ? t(language, 'activeDuty')
              : isCheckedOut
              ? t(language, 'shiftCompleted')
              : t(language, 'notCheckedIn')}
          </Text>

          {attendance.attendance && (
            <View style={styles.shiftMeta}>
              <Text style={styles.metaLine}>
                {t(language, 'checkInTime')}: {formatTime(attendance.attendance.check_in_time)}
              </Text>
              <Text style={styles.metaLine}>
                {t(language, 'boundaryStatus')}:{' '}
                {translateBoundaryStatus(language, attendance.attendance.check_in_status)}
              </Text>
              {attendance.attendance.check_out_time ? (
                <Text style={styles.metaLine}>
                  {t(language, 'checkOutTime')}:{' '}
                  {formatTime(attendance.attendance.check_out_time)} (
                  {attendance.attendance.total_duty_minutes ?? 0} {t(language, 'mins')})
                </Text>
              ) : null}
            </View>
          )}
        </View>

        {/* Location Sync & Background Tracking Card */}
        {(isTracking || trackingState.pendingCount > 0) && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t(language, 'offlineQueueLabel')}</Text>
            <Text style={styles.metaLine}>
              {trackingState.isBackgroundActive
                ? t(language, 'bgTrackingActive')
                : t(language, 'bgTrackingForegroundOnly')}
            </Text>
            <Text style={styles.metaLine}>
              {trackingState.pendingCount > 0
                ? `${t(language, 'pendingPointsText')} ${trackingState.pendingCount}`
                : t(language, 'allSyncedText')}
            </Text>
            {!trackingState.bgPermissionGranted && (
              <TouchableOpacity
                onPress={trackingState.requestBackgroundPermission}
                style={styles.syncBtn}
              >
                <Text style={styles.syncBtnText}>{t(language, 'grantBgLocationBtn')}</Text>
              </TouchableOpacity>
            )}
            {trackingState.pendingCount > 0 && (
              <TouchableOpacity
                onPress={trackingState.syncNow}
                disabled={trackingState.isSyncing}
                style={styles.syncBtn}
              >
                <Text style={styles.syncBtnText}>{t(language, 'syncNowBtn')}</Text>
              </TouchableOpacity>
            )}
            <Text style={styles.hintText}>{t(language, 'batteryOptHint')}</Text>
          </View>
        )}

        {/* Primary Action Button (hidden once shift is completed) */}
        {isCheckedOut ? (
          <View style={styles.completedBanner}>
            <Text style={styles.completedBannerTitle}>{t(language, 'shiftCompleted')}</Text>
            <Text style={styles.completedBannerText}>{t(language, 'gCheckoutSuccessText')}</Text>
          </View>
        ) : (
          <TouchableOpacity
            onPress={() => setCameraMode(isTracking ? 'checkout' : 'checkin')}
            style={[styles.primaryBtn, isTracking ? styles.checkOutBtn : styles.checkInBtn]}
          >
            <Text style={styles.primaryBtnText}>
              {isTracking ? t(language, 'checkOutBtn') : t(language, 'checkInBtn')}
            </Text>
          </TouchableOpacity>
        )}

        <Text style={styles.phaseNote}>{t(language, 'expoGoPhaseNotice')}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { padding: 16, paddingBottom: 32 },
  noticeBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  noticeText: { fontSize: 12, fontWeight: '600', color: '#92400E' },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { fontSize: 12, fontWeight: '600', color: '#991B1B' },
  permBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  permRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  permLabel: { flex: 1, fontSize: 12, color: '#0F172A', fontWeight: '600' },
  permAction: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  empHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  empName: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  empSub: { fontSize: 12, color: '#475569', marginTop: 2 },
  codeBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  codeText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 10 },
  wardText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginBottom: 6 },
  statusText: { fontSize: 14, fontWeight: '700' },
  statusGreen: { color: '#15803D' },
  statusBlue: { color: '#1D4ED8' },
  statusAmber: { color: '#B45309' },
  shiftMeta: { marginTop: 8, gap: 3 },
  metaLine: { fontSize: 13, color: '#334155' },
  hintText: { fontSize: 12, color: '#6B7280', marginTop: 8, lineHeight: 17 },
  completedBanner: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  completedBannerTitle: { fontSize: 15, fontWeight: '800', color: '#1D4ED8', marginBottom: 4 },
  completedBannerText: { fontSize: 13, color: '#1E3A8A', textAlign: 'center', lineHeight: 18 },
  syncBtn: {
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  syncBtnText: { color: '#1D4ED8', fontSize: 14, fontWeight: '700' },
  primaryBtn: {
    borderRadius: 12,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  checkInBtn: { backgroundColor: '#15803D' },
  checkOutBtn: { backgroundColor: '#B91C1C' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  phaseNote: {
    marginTop: 14,
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
  },
});
