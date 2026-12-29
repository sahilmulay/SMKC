import React, { useCallback, useEffect, useState } from 'react';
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
import { useApp } from '../context/AppContext';
import { apiClient } from '../api/client';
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
import { AppLang, LANGUAGE_LABELS, t } from '../i18n/translations';
import { Colors, Radius } from '../theme/tokens';
import { CameraCaptureScreen } from './CameraCaptureScreen';

type SupTab = 'dashboard' | 'team' | 'profile';
type TeamFilter = 'onDuty' | 'all';

export function SupervisorDashboardScreen() {
  const {
    user,
    language,
    setLanguage,
    isMuted,
    toggleMute,
    serverUrl,
    attendance,
    refreshAttendance,
    logout,
  } = useApp();

  const [activeTab, setActiveTab] = useState<SupTab>('dashboard');
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('onDuty');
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

  if (cameraMode !== 'none') {
    return (
      <CameraCaptureScreen
        isCheckIn={cameraMode === 'checkin'}
        onClose={() => setCameraMode('none')}
      />
    );
  }

  const emp = user?.employee;
  const fullName = emp?.fullName || user?.fullName || user?.username || 'Supervisor';
  const wardNumber = emp?.wardNumber ?? '-';
  const wardName = emp?.wardName ?? '';
  const isTracking = attendance.status === 'PRESENT_TRACKING';
  const isCheckedOut = attendance.status === 'CHECKED_OUT';

  const decision = evaluateGuidance({
    userId: user?.id,
    userRole: 'supervisor',
    language,
    screen: 'supervisorDashboard',
    attendanceState: attendance.status,
  });

  const handleRefresh = () => {
    refreshAttendance();
    if (isTracking) loadWardData();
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

  const headerTitle =
    activeTab === 'dashboard'
      ? t(language, 'navDashboard')
      : activeTab === 'team'
      ? t(language, 'navTeam')
      : t(language, 'navProfile');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader
        title={headerTitle}
        subtitle={activeTab !== 'profile' ? t(language, 'supConsoleTitle') : undefined}
        onRefresh={activeTab !== 'profile' ? handleRefresh : undefined}
      />

      {activeTab === 'dashboard' && (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={loadingWard}
              onRefresh={handleRefresh}
              tintColor={Colors.primary}
            />
          }
        >
          {/* Supervisor Attendance Hero Card */}
          <SurfaceCard style={styles.heroCard}>
            <View style={styles.heroTop}>
              <InitialsAvatar name={fullName} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.heroName}>{fullName}</Text>
                <View style={{ marginTop: 4 }}>
                  <StatusBadge label="SUPERVISOR" tone="info" />
                </View>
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

          {!isTracking ? (
            <SurfaceCard style={styles.lockedCard}>
              <Text style={styles.lockedText}>{t(language, 'supCheckInUnlockDesc')}</Text>
            </SurfaceCard>
          ) : (
            <View style={{ marginTop: 14 }}>
              <SectionHeader title={t(language, 'navTeam')} />
              <View style={styles.kpiRow}>
                <SurfaceCard
                  style={styles.kpiCard}
                  onPress={() => {
                    setTeamFilter('onDuty');
                    setActiveTab('team');
                  }}
                >
                  <Text style={[styles.kpiVal, { color: Colors.success }]}>{liveStaff.length}</Text>
                  <Text style={styles.kpiLabel}>{t(language, 'supActiveDuty')}</Text>
                </SurfaceCard>
                <SurfaceCard
                  style={styles.kpiCard}
                  onPress={() => {
                    setTeamFilter('all');
                    setActiveTab('team');
                  }}
                >
                  <Text style={styles.kpiVal}>{employees.length}</Text>
                  <Text style={styles.kpiLabel}>{t(language, 'supAssignedStaff')}</Text>
                </SurfaceCard>
              </View>
            </View>
          )}

          <View style={{ marginTop: 14 }}>
            <NoticeStrip text={t(language, 'draftNoticeShort')} tone="warning" />
          </View>
        </ScrollView>
      )}

      {activeTab === 'team' && (
        <View style={{ flex: 1 }}>
          <View style={styles.segmentHeader}>
            <SegmentedControl<TeamFilter>
              value={teamFilter}
              onChange={setTeamFilter}
              options={[
                { value: 'onDuty', label: `${t(language, 'onDutyTab')} (${liveStaff.length})` },
                { value: 'all', label: `${t(language, 'allStaffTab')} (${employees.length})` },
              ]}
            />
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            refreshControl={
              <RefreshControl
                refreshing={loadingWard}
                onRefresh={handleRefresh}
                tintColor={Colors.primary}
              />
            }
          >
            {!isTracking ? (
              <SurfaceCard style={styles.lockedCard}>
                <Text style={styles.lockedText}>{t(language, 'supCheckInUnlockDesc')}</Text>
              </SurfaceCard>
            ) : teamFilter === 'onDuty' ? (
              liveStaff.length === 0 ? (
                <SurfaceCard style={styles.lockedCard}>
                  <Text style={styles.lockedText}>{t(language, 'noActiveStaff')}</Text>
                </SurfaceCard>
              ) : (
                liveStaff.map((item, idx) => {
                  const name = String(item.employee_name || 'Employee');
                  const code = String(item.employee_code || '');
                  const wNum = String(item.ward_number ?? '-');
                  return (
                    <SurfaceCard key={`${code}-${idx}`} style={styles.staffCard}>
                      <View style={styles.staffRow}>
                        <InitialsAvatar name={name} size={40} tone="success" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.staffName}>{name}</Text>
                          <Text style={styles.staffMeta}>
                            {code} • {t(language, 'assignedWard')} {wNum}
                          </Text>
                        </View>
                        <StatusBadge label={t(language, 'onDutyTab')} tone="success" showDot />
                      </View>
                    </SurfaceCard>
                  );
                })
              )
            ) : employees.length === 0 ? (
              <SurfaceCard style={styles.lockedCard}>
                <Text style={styles.lockedText}>{t(language, 'noStaffFound')}</Text>
              </SurfaceCard>
            ) : (
              employees.map((empItem) => {
                const id = String(empItem.id || '');
                const name = String(empItem.full_name || 'Employee');
                const code = String(empItem.employee_code || '');
                const designation = String(empItem.designation || '');
                const isLive = liveStaff.some((l) => String(l.employee_id) === id);

                return (
                  <SurfaceCard key={id} style={styles.staffCard}>
                    <View style={styles.staffRow}>
                      <InitialsAvatar
                        name={name}
                        size={40}
                        tone={isLive ? 'success' : 'info'}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.staffName}>{name}</Text>
                        <Text style={styles.staffMeta}>
                          {code} • {designation}
                        </Text>
                      </View>
                      {isLive ? (
                        <StatusBadge label={t(language, 'onDutyTab')} tone="success" showDot />
                      ) : null}
                    </View>
                  </SurfaceCard>
                );
              })
            )}
          </ScrollView>
        </View>
      )}

      {activeTab === 'profile' && (
        <ScrollView contentContainerStyle={styles.scroll}>
          <SurfaceCard style={styles.profileHero}>
            <InitialsAvatar name={fullName} size={54} />
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName}>{fullName}</Text>
              <View style={styles.badgeWrap}>
                <StatusBadge label="SUPERVISOR" tone="info" />
                {emp?.employeeCode ? (
                  <StatusBadge label={emp.employeeCode} tone="neutral" />
                ) : null}
                {wardNumber !== '-' ? (
                  <StatusBadge label={`${t(language, 'assignedWard')} ${wardNumber}`} tone="neutral" />
                ) : null}
              </View>
            </View>
          </SurfaceCard>

          <View style={styles.sectionBlock}>
            <SectionHeader title={t(language, 'accountDetailsLabel')} />
            <SurfaceCard style={styles.groupedCard}>
              <SettingsRow
                label={t(language, 'assignedWard')}
                value={`${wardNumber}${wardName ? ` (${wardName})` : ''}`}
              />
              <View style={styles.rowDivider} />
              <SettingsRow
                label={t(language, 'serverSettingsBtn')}
                value={serverUrl || '-'}
              />
            </SurfaceCard>
          </View>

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

          <SurfaceCard style={[styles.groupedCard, { borderColor: Colors.dangerBorder }]}>
            <SettingsRow label={t(language, 'logoutBtn')} danger onPress={confirmLogout} />
          </SurfaceCard>
        </ScrollView>
      )}

      <BottomTabBar<SupTab>
        activeKey={activeTab}
        onSelect={setActiveTab}
        items={[
          { key: 'dashboard', label: t(language, 'navDashboard'), icon: 'dashboard' },
          { key: 'team', label: t(language, 'navTeam'), icon: 'team' },
          { key: 'profile', label: t(language, 'navProfile'), icon: 'profile' },
        ]}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.canvas },
  scroll: { padding: 16, paddingBottom: 28 },
  heroCard: { padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroName: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  divider: { height: 1, backgroundColor: Colors.divider, marginVertical: 14 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  completedBanner: {
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    borderRadius: Radius.md,
    padding: 14,
  },
  completedTitle: { fontSize: 14, fontWeight: '700', color: Colors.success },
  completedDesc: { fontSize: 12, color: Colors.success, marginTop: 2, lineHeight: 17 },
  primaryBtn: {
    borderRadius: Radius.md,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkInBtn: { backgroundColor: Colors.success },
  checkOutBtn: { backgroundColor: Colors.danger },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  lockedCard: {
    marginTop: 14,
    padding: 20,
    alignItems: 'center',
    backgroundColor: Colors.surfaceSubtle,
  },
  lockedText: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    fontWeight: '500',
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, padding: 14 },
  kpiVal: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  kpiLabel: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500', marginTop: 4 },
  segmentHeader: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  staffCard: { padding: 14, marginBottom: 10 },
  staffRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  staffName: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  staffMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  profileHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 20,
  },
  profileName: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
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
});
