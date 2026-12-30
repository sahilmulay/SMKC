import React, { useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useCameraPermissions } from 'expo-camera';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import {
  BottomTabBar,
  InitialsAvatar,
  NoticeStrip,
  SectionHeader,
  SegmentedControl,
  SettingsRow,
  StatusBadge,
  SurfaceCard,
} from '../components/UiPrimitives';
import { evaluateGuidance } from '../guidance/guidanceEngine';
import { AppLang, LANGUAGE_LABELS, t, translateBoundaryStatus } from '../i18n/translations';
import { Colors, Radius } from '../theme/tokens';
import { CameraCaptureScreen } from './CameraCaptureScreen';

type TabKey = 'dashboard' | 'profile';

export function EmployeeDashboardScreen() {
  const {
    user,
    language,
    setLanguage,
    isMuted,
    toggleMute,
    serverUrl,
    attendance,
    isLoadingAttendance,
    attendanceError,
    refreshAttendance,
    justCheckedIn,
    pendingSyncCount,
    isSyncingOffline,
    syncOfflineQueue,
    logout,
  } = useApp();

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [cameraMode, setCameraMode] = useState<'none' | 'checkin' | 'checkout'>('none');
  const [locGranted, setLocGranted] = useState(true);
  const [camPermission, requestCamPermission] = useCameraPermissions();

  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then((res) => setLocGranted(res.status === 'granted'))
      .catch(() => undefined);
  }, []);

  if (cameraMode !== 'none') {
    return (
      <CameraCaptureScreen
        isCheckIn={cameraMode === 'checkin'}
        onClose={() => setCameraMode('none')}
      />
    );
  }

  const emp = user?.employee;
  const fullName = emp?.fullName || user?.fullName || user?.username || 'Employee';
  const wardNumber = emp?.wardNumber ?? '-';
  const wardName = emp?.wardName ?? '';
  const isTracking = attendance.status === 'PRESENT_TRACKING';
  const isCheckedOut = attendance.status === 'CHECKED_OUT';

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
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    } catch {
      return iso;
    }
  };

  const confirmLogout = () => {
    Alert.alert(
      t(language, 'signOutConfirmTitle'),
      t(language, 'signOutConfirmDesc'),
      [
        { text: t(language, 'cancelBtn'), style: 'cancel' },
        { text: t(language, 'logoutBtn'), style: 'destructive', onPress: () => logout() },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader
        title={activeTab === 'dashboard' ? t(language, 'navDashboard') : t(language, 'navProfile')}
        subtitle={
          activeTab === 'dashboard' && wardNumber !== '-'
            ? `${t(language, 'assignedWard')}: ${wardNumber}${wardName ? ` • ${wardName}` : ''}`
            : undefined
        }
        onRefresh={activeTab === 'dashboard' ? refreshAttendance : undefined}
      />

      {activeTab === 'dashboard' ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={isLoadingAttendance}
              onRefresh={refreshAttendance}
              tintColor={Colors.primary}
            />
          }
        >
          {attendanceError ? (
            <View style={{ marginBottom: 12 }}>
              <NoticeStrip text={attendanceError} tone="danger" />
            </View>
          ) : null}

          {/* Actionable permissions alert only if missing */}
          {(!locGranted || (camPermission && !camPermission.granted)) && (
            <SurfaceCard style={styles.permCard}>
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
            </SurfaceCard>
          )}

          {/* Hero Today's Shift Card */}
          <SurfaceCard style={styles.heroCard}>
            <View style={styles.heroTop}>
              <InitialsAvatar name={fullName} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.heroName} numberOfLines={1}>
                  {fullName}
                </Text>
                <Text style={styles.heroSub} numberOfLines={1}>
                  {emp?.designation || t(language, 'assignedWard')}
                  {emp?.employeeCode ? ` • ${emp.employeeCode}` : ''}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.statusRow}>
              <Text style={styles.sectionLabel}>{t(language, 'todayShift')}</Text>
              <StatusBadge
                label={
                  isTracking
                    ? t(language, 'activeDuty')
                    : isCheckedOut
                    ? t(language, 'shiftCompleted')
                    : t(language, 'notCheckedIn')
                }
                tone={isTracking ? 'success' : isCheckedOut ? 'info' : 'warning'}
                showDot
              />
            </View>

            {/* 3-Column Tabular Shift Metrics */}
            <View style={styles.metricsRow}>
              <View style={styles.metricCol}>
                <Text style={styles.metricValue}>
                  {attendance.attendance ? formatTime(attendance.attendance.check_in_time) : '--:--'}
                </Text>
                <Text style={styles.metricLabel}>{t(language, 'checkInTime')}</Text>
              </View>
              <View style={styles.metricSep} />
              <View style={styles.metricCol}>
                <Text style={styles.metricValue}>
                  {attendance.attendance?.check_out_time
                    ? formatTime(attendance.attendance.check_out_time)
                    : '--:--'}
                </Text>
                <Text style={styles.metricLabel}>{t(language, 'checkOutTime')}</Text>
              </View>
              <View style={styles.metricSep} />
              <View style={styles.metricCol}>
                <Text style={styles.metricValue}>
                  {attendance.attendance?.total_duty_minutes != null
                    ? String(attendance.attendance.total_duty_minutes)
                    : '--'}
                </Text>
                <Text style={styles.metricLabel}>{t(language, 'mins')}</Text>
              </View>
            </View>

            {attendance.attendance ? (
              <View style={styles.boundaryPill}>
                <Text style={styles.boundaryText}>
                  {t(language, 'boundaryStatus')}:{' '}
                  {translateBoundaryStatus(language, attendance.attendance.check_in_status)}
                </Text>
              </View>
            ) : null}

            {/* Primary CTA (Hidden cleanly when shift is already completed) */}
            {isCheckedOut ? (
              <View style={styles.completedBanner}>
                <Text style={styles.completedTitle}>{t(language, 'shiftCompletedTitle')}</Text>
                <Text style={styles.completedDesc}>{t(language, 'shiftCompletedDesc')}</Text>
              </View>
            ) : (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setCameraMode(isTracking ? 'checkout' : 'checkin')}
                style={[styles.primaryBtn, isTracking ? styles.checkOutBtn : styles.checkInBtn]}
              >
                <Text style={styles.primaryBtnText}>
                  {isTracking ? t(language, 'checkOutBtn') : t(language, 'checkInBtn')}
                </Text>
              </TouchableOpacity>
            )}
          </SurfaceCard>

          <View style={{ marginTop: 14 }}>
            <NextStepGuidanceCard decision={decision} />
          </View>

          {pendingSyncCount > 0 && (
            <SurfaceCard style={styles.syncCard}>
              <View style={styles.permRow}>
                <Text style={styles.syncText}>
                  {isSyncingOffline
                    ? 'Syncing offline updates...'
                    : `${pendingSyncCount} offline update(s) queued`}
                </Text>
                <TouchableOpacity
                  disabled={isSyncingOffline}
                  onPress={() => syncOfflineQueue()}
                >
                  <Text style={styles.permAction}>
                    {isSyncingOffline ? '...' : 'Sync Now'}
                  </Text>
                </TouchableOpacity>
              </View>
            </SurfaceCard>
          )}

          <View style={{ marginTop: 14 }}>
            <NoticeStrip text={t(language, 'draftNoticeShort')} tone="warning" />
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          {/* Profile Identity Card */}
          <SurfaceCard style={styles.profileHero}>
            <InitialsAvatar name={fullName} size={54} />
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName}>{fullName}</Text>
              <Text style={styles.profileRole}>
                {emp?.designation || 'Field Employee'}
              </Text>
              <View style={styles.badgeWrap}>
                {emp?.employeeCode ? (
                  <StatusBadge label={emp.employeeCode} tone="info" />
                ) : null}
                <StatusBadge label={`${t(language, 'assignedWard')} ${wardNumber}`} tone="neutral" />
              </View>
            </View>
          </SurfaceCard>

          {/* Account Details */}
          <View style={styles.sectionBlock}>
            <SectionHeader title={t(language, 'accountDetailsLabel')} />
            <SurfaceCard style={styles.groupedCard}>
              <SettingsRow
                label={t(language, 'designationLabel')}
                value={emp?.designation || '-'}
              />
              <View style={styles.rowDivider} />
              <SettingsRow
                label={t(language, 'departmentLabel')}
                value={emp?.departmentName || '-'}
              />
              <View style={styles.rowDivider} />
              <SettingsRow
                label={t(language, 'assignedWard')}
                value={`${wardNumber}${wardName ? ` (${wardName})` : ''}`}
              />
            </SurfaceCard>
          </View>

          {/* Preferences */}
          <View style={styles.sectionBlock}>
            <SectionHeader title={t(language, 'preferencesLabel')} />
            <SurfaceCard style={{ padding: 14 }}>
              <Text style={styles.prefTitle}>{t(language, 'languageLabel')}</Text>
              <SegmentedControl<AppLang>
                value={language}
                onChange={setLanguage}
                options={(['en', 'mr', 'kn'] as AppLang[]).map((code) => ({
                  value: code,
                  label: LANGUAGE_LABELS[code],
                }))}
              />
            </SurfaceCard>
            <SurfaceCard style={{ padding: 0, marginTop: 10 }}>
              <SettingsRow
                label={t(language, 'guidanceCardHeader')}
                sublabel={
                  isMuted ? t(language, 'voiceMuteLabel') : t(language, 'voiceUnmuteLabel')
                }
                trailing={
                  <Switch
                    value={!isMuted}
                    onValueChange={() => toggleMute()}
                    trackColor={{ false: Colors.borderStrong, true: Colors.primary }}
                    thumbColor="#FFFFFF"
                  />
                }
              />
            </SurfaceCard>
          </View>

          {/* Device & Permissions */}
          <View style={styles.sectionBlock}>
            <SectionHeader title={t(language, 'devicePermissionsLabel')} />
            <SurfaceCard style={styles.groupedCard}>
              <SettingsRow
                label={t(language, 'locationPermLabel')}
                trailing={
                  locGranted ? (
                    <StatusBadge label={t(language, 'grantedLabel')} tone="success" />
                  ) : (
                    <TouchableOpacity
                      onPress={async () => {
                        const res = await Location.requestForegroundPermissionsAsync();
                        setLocGranted(res.status === 'granted');
                      }}
                    >
                      <Text style={styles.grantLink}>{t(language, 'grantBtn')}</Text>
                    </TouchableOpacity>
                  )
                }
              />
              <View style={styles.rowDivider} />
              <SettingsRow
                label={t(language, 'cameraPermLabel')}
                trailing={
                  camPermission?.granted ? (
                    <StatusBadge label={t(language, 'grantedLabel')} tone="success" />
                  ) : (
                    <TouchableOpacity onPress={requestCamPermission}>
                      <Text style={styles.grantLink}>{t(language, 'grantBtn')}</Text>
                    </TouchableOpacity>
                  )
                }
              />
              <View style={styles.rowDivider} />
              <SettingsRow
                label={t(language, 'serverSettingsBtn')}
                value={serverUrl || '-'}
              />
            </SurfaceCard>
          </View>

          {/* Sign Out */}
          <SurfaceCard style={[styles.groupedCard, { borderColor: Colors.dangerBorder }]}>
            <SettingsRow label={t(language, 'logoutBtn')} danger onPress={confirmLogout} />
          </SurfaceCard>

          <Text style={styles.phaseNote}>{t(language, 'expoGoPhaseNotice')}</Text>
        </ScrollView>
      )}

      <BottomTabBar<TabKey>
        activeKey={activeTab}
        onSelect={setActiveTab}
        items={[
          { key: 'dashboard', label: t(language, 'navDashboard'), icon: 'dashboard' },
          { key: 'profile', label: t(language, 'navProfile'), icon: 'profile' },
        ]}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.canvas },
  scroll: { padding: 16, paddingBottom: 28 },
  permCard: {
    borderColor: Colors.warningBorder,
    backgroundColor: Colors.warningBg,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  permRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  permLabel: { flex: 1, fontSize: 12, color: Colors.warning, fontWeight: '600' },
  permAction: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  heroCard: { padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroName: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  heroSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  divider: { height: 1, backgroundColor: Colors.divider, marginVertical: 14 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  metricCol: { flex: 1, alignItems: 'center' },
  metricSep: { width: 1, height: 32, backgroundColor: Colors.divider },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textMuted,
    marginTop: 2,
  },
  boundaryPill: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radius.sm + 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 12,
  },
  boundaryText: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  completedBanner: {
    marginTop: 14,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    borderRadius: Radius.md,
    padding: 14,
  },
  completedTitle: { fontSize: 14, fontWeight: '700', color: Colors.success },
  completedDesc: { fontSize: 12, color: Colors.success, marginTop: 2, lineHeight: 17 },
  primaryBtn: {
    marginTop: 16,
    borderRadius: Radius.md,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkInBtn: { backgroundColor: Colors.success },
  checkOutBtn: { backgroundColor: Colors.danger },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  profileHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 20,
  },
  profileName: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  profileRole: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  badgeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  sectionBlock: { marginBottom: 20 },
  groupedCard: { padding: 0, overflow: 'hidden' },
  rowDivider: { height: 1, backgroundColor: Colors.divider, marginLeft: 14 },
  prefTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  grantLink: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  syncCard: {
    marginTop: 14,
    padding: 12,
    borderColor: Colors.warningBorder,
    backgroundColor: Colors.warningBg,
  },
  syncText: { flex: 1, fontSize: 12, fontWeight: '600', color: Colors.warning },
  phaseNote: {
    marginTop: 16,
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
});
