import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { useForegroundTracking } from '../hooks/useForegroundTracking';
import { t } from '../i18n/translations';
import { CameraCaptureScreen } from './CameraCaptureScreen';

export function SupervisorDashboardScreen() {
  const { user, language, attendance, refreshAttendance } = useApp();
  const [cameraMode, setCameraMode] = useState<'none' | 'checkin' | 'checkout'>('none');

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
  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader
        subtitle={t(language, 'supConsoleTitle')}
        onRefresh={refreshAttendance}
      />

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{t(language, 'draftNoticeShort')}</Text>
        </View>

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

        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Web Portal for Ward Details</Text>
          <Text style={styles.infoText}>
            Use the mobile app only to mark your attendance. Log in to the SMKC web portal to view ward employees, attendance selfies, official reports, and citizen complaints.
          </Text>
        </View>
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
    padding: 16,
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
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkInBtn: { backgroundColor: '#15803D' },
  checkOutBtn: { backgroundColor: '#B91C1C' },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
<<<<<<< HEAD
  infoCard: {
=======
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
>>>>>>> origin/main
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 16,
  },
  infoTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginBottom: 4 },
  infoText: { fontSize: 12, color: '#475569', lineHeight: 18 },
});
