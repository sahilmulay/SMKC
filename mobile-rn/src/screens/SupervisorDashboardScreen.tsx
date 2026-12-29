import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { apiClient } from '../api/client';
import { AppHeader } from '../components/AppHeader';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import { evaluateGuidance } from '../guidance/guidanceEngine';
import { useForegroundTracking } from '../hooks/useForegroundTracking';
import { t } from '../i18n/translations';
import { CameraCaptureScreen } from './CameraCaptureScreen';

export function SupervisorDashboardScreen() {
  const { user, language, attendance, refreshAttendance } = useApp();
  const [cameraMode, setCameraMode] = useState<'none' | 'checkin' | 'checkout'>('none');
  const [employees, setEmployees] = useState<Record<string, unknown>[]>([]);
  const [liveStaff, setLiveStaff] = useState<Record<string, unknown>[]>([]);
  const [loadingWard, setLoadingWard] = useState(false);

  const loadWardData = useCallback(async () => {
    setLoadingWard(true);
    try {
      const [emps, live] = await Promise.all([
        apiClient.getWardEmployees(),
        apiClient.getLiveTracking(),
      ]);
      const selfId = user?.employee?.id;
      setEmployees(emps.filter((e) => !selfId || String(e.id) !== selfId));
      setLiveStaff(live.filter((e) => !selfId || String(e.employee_id) !== selfId));
    } catch {
      // handled gracefully
    } finally {
      setLoadingWard(false);
    }
  }, [user?.employee?.id]);

  useEffect(() => {
    if (attendance.status === 'PRESENT_TRACKING') {
      loadWardData();
    }
  }, [attendance.status, loadWardData]);

  const isTracking = attendance.status === 'PRESENT_TRACKING';

  useForegroundTracking(isTracking && cameraMode === 'none', {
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
  const decision = evaluateGuidance({
    userId: user?.id,
    userRole: 'supervisor',
    language,
    screen: 'supervisorDashboard',
    attendanceState: attendance.status,
  });

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader
        subtitle={t(language, 'supConsoleTitle')}
        onRefresh={() => {
          refreshAttendance();
          if (isTracking) loadWardData();
        }}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loadingWard}
            onRefresh={() => {
              refreshAttendance();
              if (isTracking) loadWardData();
            }}
          />
        }
      >
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{t(language, 'draftNoticeShort')}</Text>
        </View>

        <NextStepGuidanceCard decision={decision} />

        {/* Supervisor Identity & Self Attendance */}
        <View style={styles.card}>
          <Text style={styles.name}>{user?.fullName || ''}</Text>
          <Text style={styles.role}>SUPERVISOR</Text>
          <View style={styles.divider} />
          <Text
            style={[
              styles.statusText,
              isTracking ? styles.statusGreen : styles.statusAmber,
            ]}
          >
            ●{' '}
            {isTracking
              ? t(language, 'activeDuty')
              : attendance.status === 'CHECKED_OUT'
              ? t(language, 'shiftCompleted')
              : t(language, 'notCheckedIn')}
          </Text>

          {attendance.status === 'CHECKED_OUT' ? (
            <View style={styles.completedBanner}>
              <Text style={styles.completedBannerTitle}>{t(language, 'shiftCompleted')}</Text>
              <Text style={styles.completedBannerText}>{t(language, 'gCheckoutSuccessText')}</Text>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => setCameraMode(isTracking ? 'checkout' : 'checkin')}
              style={[styles.btn, isTracking ? styles.checkOutBtn : styles.checkInBtn]}
            >
              <Text style={styles.btnText}>
                {isTracking ? t(language, 'checkOutBtn') : t(language, 'checkInBtn')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Strict Check-In Gate: hide all ward staff data unless supervisor is checked in */}
        {!isTracking ? (
          <View style={styles.lockedCard}>
            <Text style={styles.lockedText}>{t(language, 'supCheckInUnlockDesc')}</Text>
          </View>
        ) : (
          <>
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiVal}>{employees.length}</Text>
                <Text style={styles.kpiLabel}>{t(language, 'supAssignedStaff')}</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={[styles.kpiVal, { color: '#15803D' }]}>{liveStaff.length}</Text>
                <Text style={styles.kpiLabel}>{t(language, 'supActiveDuty')}</Text>
              </View>
            </View>

            {employees.map((emp) => (
              <View key={String(emp.id)} style={styles.staffCard}>
                <Text style={styles.staffName}>{String(emp.full_name || '')}</Text>
                <Text style={styles.staffMeta}>
                  {String(emp.employee_code || '')} • {String(emp.designation || '')}
                </Text>
              </View>
            ))}
          </>
        )}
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
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  name: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  role: { fontSize: 12, fontWeight: '700', color: '#1D4ED8', marginTop: 2 },
  divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 10 },
  statusText: { fontSize: 13, fontWeight: '700', marginBottom: 12 },
  statusGreen: { color: '#15803D' },
  statusAmber: { color: '#B45309' },
  btn: {
    borderRadius: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkInBtn: { backgroundColor: '#15803D' },
  checkOutBtn: { backgroundColor: '#B91C1C' },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  completedBanner: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  completedBannerTitle: { fontSize: 14, fontWeight: '800', color: '#1D4ED8', marginBottom: 2 },
  completedBannerText: { fontSize: 12, color: '#1E3A8A', textAlign: 'center', lineHeight: 17 },
  lockedCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  lockedText: { fontSize: 13, color: '#475569', textAlign: 'center', fontWeight: '600' },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  kpiVal: { fontSize: 22, fontWeight: '700', color: '#1D4ED8' },
  kpiLabel: { fontSize: 12, color: '#475569', fontWeight: '600', marginTop: 2 },
  staffCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  staffName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  staffMeta: { fontSize: 12, color: '#475569', marginTop: 2 },
});
