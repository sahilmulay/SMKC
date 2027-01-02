import React, { useCallback, useEffect, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { apiClient } from '../api/client';
import { secureStorage } from '../storage/secureStorage';
import { AppHeader } from '../components/AppHeader';
import { useForegroundTracking } from '../hooks/useForegroundTracking';
import { t } from '../i18n/translations';
import { CameraCaptureScreen } from './CameraCaptureScreen';

export function SupervisorDashboardScreen() {
  const { user, language, attendance, refreshAttendance } = useApp();
  const [cameraMode, setCameraMode] = useState<'none' | 'checkin' | 'checkout'>('none');
  const [employees, setEmployees] = useState<Record<string, unknown>[]>([]);
  const [liveStaff, setLiveStaff] = useState<Record<string, unknown>[]>([]);
  const [complaints, setComplaints] = useState<Record<string, unknown>[]>([]);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [loadingWard, setLoadingWard] = useState(false);

  const isTracking = attendance.status === 'PRESENT_TRACKING';

  useForegroundTracking(isTracking && cameraMode === 'none', {
    userId: user?.id,
    notificationTitle: t(language, 'trackingNotificationTitle'),
    notificationBody: t(language, 'trackingNotificationBody'),
  });

  const loadWardData = useCallback(async () => {
    setLoadingWard(true);
    try {
      const [emps, live, comps, tok] = await Promise.all([
        apiClient.getWardEmployees(),
        apiClient.getLiveTracking(),
        apiClient.getComplaints().catch(() => []),
        secureStorage.getAccessToken(),
      ]);
      const selfId = user?.employee?.id;
      setEmployees(emps.filter((e) => !selfId || String(e.id) !== selfId));
      setLiveStaff(live.filter((e) => !selfId || String(e.employee_id) !== selfId));
      setComplaints(comps);
      setAuthToken(tok);
    } catch {
      // handled gracefully
    } finally {
      setLoadingWard(false);
    }
  }, [user?.employee?.id]);

  useEffect(() => {
    loadWardData();
  }, [loadWardData]);

  if (cameraMode !== 'none') {
    return (
      <CameraCaptureScreen
        isCheckIn={cameraMode === 'checkin'}
        onClose={() => setCameraMode('none')}
      />
    );
  }

  const liveByEmpId = new Map<string, Record<string, unknown>>();
  for (const item of liveStaff) {
    liveByEmpId.set(String(item.employee_id), item);
  }

  const formatTime = (iso?: unknown) => {
    if (!iso || typeof iso !== 'string') return '--:--';
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader
        subtitle={t(language, 'supConsoleTitle')}
        onRefresh={() => {
          refreshAttendance();
          loadWardData();
        }}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loadingWard}
            onRefresh={() => {
              refreshAttendance();
              loadWardData();
            }}
          />
        }
      >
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

        {/* Live Employee Location Movements */}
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

        <Text style={styles.sectionTitle}>Ward Employee Movements &amp; Live Location</Text>

        {employees.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No ward employees assigned yet.</Text>
          </View>
        ) : (
          employees.map((emp) => {
            const empId = String(emp.id);
            const live = liveByEmpId.get(empId);
            const lat = live?.latitude != null ? Number(live.latitude).toFixed(5) : null;
            const lng = live?.longitude != null ? Number(live.longitude).toFixed(5) : null;
            const isStationary = Boolean(live?.stationary_flag);
            return (
              <View key={empId} style={styles.staffCard}>
                <View style={styles.staffHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.staffName}>{String(emp.full_name || '')}</Text>
                    <Text style={styles.staffMeta}>
                      {String(emp.employee_code || '')} • {String(emp.designation || '')}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      live ? styles.badgeActive : styles.badgeOffline,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        live ? styles.badgeTextActive : styles.badgeTextOffline,
                      ]}
                    >
                      {live ? 'ON DUTY' : 'OFF DUTY'}
                    </Text>
                  </View>
                </View>

                {live ? (
                  <View style={styles.locBox}>
                    <Text style={styles.locLine}>
                      GPS: {lat && lng ? `${lat}, ${lng}` : 'Waiting for GPS'}
                      {live.accuracy != null ? ` (±${Math.round(Number(live.accuracy))}m)` : ''}
                    </Text>
                    <Text style={styles.locLine}>
                      Last Update: {formatTime(live.last_updated)} • Status: {String(live.geofence_status || 'PENDING')}
                    </Text>
                    {isStationary && (
                      <Text style={styles.stationaryText}>
                        ⚠ Stationary at same location for {Number(live.stationary_minutes || 0)} mins
                      </Text>
                    )}
                  </View>
                ) : (
                  <Text style={styles.noLocText}>No active movement recorded today.</Text>
                )}
              </View>
            );
          })
        )}

        {/* Ward Citizen Complaints & Uploaded Photos */}
        <Text style={[styles.sectionTitle, { marginTop: 12 }]}>
          Ward Citizen Complaints ({complaints.length})
        </Text>

        {complaints.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No citizen complaints in your ward.</Text>
          </View>
        ) : (
          complaints.map((c) => {
            const photoPath = typeof c.photo_path === 'string' && c.photo_path ? c.photo_path : null;
            return (
              <View key={String(c.id)} style={styles.staffCard}>
                <View style={styles.staffHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.staffName}>
                      {String(c.citizen_name || 'Citizen')}
                      {c.ticket_number ? ` (${String(c.ticket_number)})` : ''}
                    </Text>
                    <Text style={styles.staffMeta}>
                      {String(c.category || '').replace(/_/g, ' ')}
                      {c.citizen_phone ? ` • ${String(c.citizen_phone)}` : ''}
                    </Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={[styles.badgeText, styles.badgeTextOffline]}>
                      {String(c.status || 'OPEN').replace(/_/g, ' ')}
                    </Text>
                  </View>
                </View>

                {Boolean(c.citizen_address) && (
                  <Text style={styles.addressText}>
                    Address: {String(c.citizen_address)}
                  </Text>
                )}
                <Text style={styles.descText}>{String(c.description || '')}</Text>

                {photoPath && authToken && (
                  <Image
                    source={{
                      uri: apiClient.complaintPhotoUrl(photoPath),
                      headers: { Authorization: `Bearer ${authToken}` },
                    }}
                    style={styles.complaintImg}
                    resizeMode="cover"
                  />
                )}
              </View>
            );
          })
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
  completedBanner: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    padding: 12,
  },
  completedBannerTitle: { fontSize: 13, fontWeight: '700', color: '#1E3A8A' },
  completedBannerText: { fontSize: 12, color: '#1D4ED8', marginTop: 2 },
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
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  emptyCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#64748B' },
  staffCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  staffHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  staffName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  staffMeta: { fontSize: 11, color: '#475569', marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeActive: { backgroundColor: '#DCFCE7' },
  badgeOffline: { backgroundColor: '#F1F5F9' },
  badgeText: { fontSize: 10, fontWeight: '700' },
  badgeTextActive: { color: '#166534' },
  badgeTextOffline: { color: '#475569' },
  locBox: {
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 2,
  },
  locLine: { fontSize: 11, color: '#334155', fontWeight: '600' },
  stationaryText: { fontSize: 11, color: '#B91C1C', fontWeight: '700', marginTop: 2 },
  noLocText: { fontSize: 11, color: '#64748B', marginTop: 6 },
  addressText: { fontSize: 11, color: '#334155', fontWeight: '600', marginTop: 6 },
  descText: { fontSize: 12, color: '#0F172A', marginTop: 4 },
  complaintImg: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    marginTop: 8,
    backgroundColor: '#E2E8F0',
  },
});
