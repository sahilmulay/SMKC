import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { useApp } from '../context/AppContext';
import {
  auditAndPromptPermissions,
  promptAllowAllTheTimeLocation,
  promptBackgroundLocationSettings,
  promptBatteryOptimizationSettings,
  promptDisableManageIfUnused,
  promptEnableDeviceLocation,
} from '../utils/androidPermissions';
import { apiClient, CitizenComplaint, ComplaintStatus, TaskWorkLog } from '../api/client';
import { AppHeader } from '../components/AppHeader';
import { AuthTaskPhoto } from '../components/AuthTaskPhoto';
import { LiveGisMap, LiveStaffMarker, TrailPoint } from '../components/LiveGisMap';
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
import { AppLang, LANGUAGE_LABELS, t } from '../i18n/translations';
import { Colors, Radius } from '../theme/tokens';
import { CameraCaptureScreen } from './CameraCaptureScreen';

type SupTab = 'dashboard' | 'map' | 'tasks' | 'team' | 'profile';
type TeamFilter = 'onDuty' | 'all';
type MapRoleFilter = 'all' | 'supervisor' | 'employee';
type TaskStatusFilter = 'ALL' | 'IN_PROGRESS' | 'COMPLETED';

export function SupervisorDashboardScreen() {
  const {
    user,
    language,
    setLanguage,
    serverUrl,
    attendance,
    refreshAttendance,
    bgTrackingReason,
    logout,
  } = useApp();

  const [activeTab, setActiveTab] = useState<SupTab>('dashboard');
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('onDuty');
  const [mapRoleFilter, setMapRoleFilter] = useState<MapRoleFilter>('all');
  const [cameraMode, setCameraMode] = useState<'none' | 'checkin' | 'checkout'>('none');
  const [employees, setEmployees] = useState<Record<string, unknown>[]>([]);
  const [liveStaff, setLiveStaff] = useState<Record<string, unknown>[]>([]);
  const [liveMapStaff, setLiveMapStaff] = useState<Record<string, unknown>[]>([]);
  const [geoJson, setGeoJson] = useState<Record<string, unknown> | null>(null);
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [selectedTrail, setSelectedTrail] = useState<TrailPoint[]>([]);
  const [loadingWard, setLoadingWard] = useState(false);
  const [wardTasks, setWardTasks] = useState<TaskWorkLog[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskFilter, setTaskFilter] = useState<TaskStatusFilter>('ALL');
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [loadingComplaints, setLoadingComplaints] = useState(false);
  const [complaintFilter, setComplaintFilter] = useState<'ALL' | ComplaintStatus>('ALL');
  const [updatingComplaintId, setUpdatingComplaintId] = useState<string | null>(null);
  const [bgLocGranted, setBgLocGranted] = useState(Platform.OS !== 'android');
  const [gpsServicesOn, setGpsServicesOn] = useState(true);
  const [expandedComplaints, setExpandedComplaints] = useState<Record<string, boolean>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    fileName: string;
    uri?: string;
    title: string;
    subtitle: string;
  } | null>(null);

  const loadWardTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const tasks = await apiClient.getWardTasks();
      setWardTasks(Array.isArray(tasks) ? tasks : []);
    } catch {
      // handled gracefully
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  const loadWardComplaints = useCallback(async () => {
    setLoadingComplaints(true);
    try {
      const list = await apiClient.getComplaints();
      setComplaints(Array.isArray(list) ? list : []);
    } catch {
      // handled gracefully
    } finally {
      setLoadingComplaints(false);
    }
  }, []);

  const loadWardData = useCallback(async () => {
    setLoadingWard(true);
    try {
      const [emps, live, wardsGeo] = await Promise.all([
        apiClient.getWardEmployees(),
        apiClient.getLiveTracking(),
        geoJson ? Promise.resolve(geoJson) : apiClient.getWardGeoJson().catch(() => null),
      ]);
      const selfId = user?.employee?.id;
      setEmployees(emps.filter((e) => !selfId || String(e.id) !== selfId));
      setLiveStaff(live.filter((e) => !selfId || String(e.employee_id) !== selfId));
      setLiveMapStaff(live);
      if (wardsGeo && !geoJson) setGeoJson(wardsGeo);
    } catch {
      // handled gracefully
    } finally {
      setLoadingWard(false);
    }
  }, [user?.employee?.id, geoJson]);

  const selectStaffForMap = useCallback(async (employeeId: string) => {
    setSelectedEmpId(employeeId);
    setActiveTab('map');
    try {
      const trail = await apiClient.getEmployeeTrail(employeeId);
      setSelectedTrail(trail);
    } catch {
      setSelectedTrail([]);
    }
  }, []);

  useEffect(() => {
    let lastAuditAt = 0;
    const runAudit = () => {
      const now = Date.now();
      if (now - lastAuditAt < 3000) return;
      lastAuditAt = now;
      void auditAndPromptPermissions().then((res) => {
        setGpsServicesOn(res.servicesEnabled);
        setBgLocGranted(res.backgroundGranted);
      });
    };
    runAudit();
    void promptDisableManageIfUnused();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') runAudit();
    });
    void loadWardTasks();
    void loadWardComplaints();
    return () => sub.remove();
  }, [loadWardTasks, loadWardComplaints]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (cameraMode !== 'none') return false;
      if (lightboxPhoto) {
        setLightboxPhoto(null);
        return true;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeTab, cameraMode, lightboxPhoto]);

  useEffect(() => {
    if (attendance.status === 'PRESENT_TRACKING') {
      loadWardData();
    }
  }, [attendance.status, loadWardData]);

  useEffect(() => {
    if (attendance.status !== 'PRESENT_TRACKING' || activeTab !== 'map') return;
    const timer = setInterval(() => {
      void loadWardData();
      if (selectedEmpId) {
        apiClient
          .getEmployeeTrail(selectedEmpId)
          .then(setSelectedTrail)
          .catch(() => undefined);
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [attendance.status, activeTab, loadWardData, selectedEmpId]);

  const emp = user?.employee;
  const fullName = emp?.fullName || user?.fullName || user?.username || 'Supervisor';
  const wardNumber = emp?.wardNumber ?? '-';
  const wardName = emp?.wardName ?? '';
  const isTracking = attendance.status === 'PRESENT_TRACKING';
  const isCheckedOut = attendance.status === 'CHECKED_OUT';

  const isSupMarker = (m: { role_name?: string; employee_code?: string; designation?: string }) =>
    m.role_name === 'SUPERVISOR' ||
    String(m.employee_code || '').includes('-SUP-') ||
    /supervisor/i.test(m.designation || '');

  const allMapMarkers: LiveStaffMarker[] = liveMapStaff
    .filter((item) => {
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
        return false;
      }
      if (wardNumber !== '-' && String(item.ward_number ?? '') !== String(wardNumber)) {
        return false;
      }
      return true;
    })
    .map((item) => ({
      employee_id: String(item.employee_id || ''),
      employee_code: item.employee_code ? String(item.employee_code) : undefined,
      employee_name: String(item.employee_name || 'Employee'),
      designation: item.designation ? String(item.designation) : undefined,
      role_name: item.role_name ? String(item.role_name) : undefined,
      ward_number: item.ward_number as number | string | undefined,
      latitude: Number(item.latitude),
      longitude: Number(item.longitude),
      accuracy: Number.isFinite(Number(item.accuracy)) ? Number(item.accuracy) : undefined,
      last_updated: item.last_updated ? String(item.last_updated) : undefined,
    }));

  const mapMarkers = allMapMarkers.filter((m) => {
    const isSup = isSupMarker(m);
    if (mapRoleFilter === 'supervisor') return isSup;
    if (mapRoleFilter === 'employee') return !isSup;
    return true;
  });
  const selectedMarker = allMapMarkers.find((m) => m.employee_id === selectedEmpId) || null;

  useEffect(() => {
    if (attendance.status !== 'PRESENT_TRACKING' || activeTab !== 'map') return;
    if (!selectedEmpId && allMapMarkers.length > 0) {
      const preferred = allMapMarkers.find((m) => !isSupMarker(m)) || allMapMarkers[0];
      if (preferred?.employee_id) {
        void selectStaffForMap(preferred.employee_id);
      }
    }
  }, [attendance.status, activeTab, selectedEmpId, allMapMarkers, selectStaffForMap]);

  if (cameraMode !== 'none') {
    const wasCheckIn = cameraMode === 'checkin';
    return (
      <CameraCaptureScreen
        isCheckIn={wasCheckIn}
        onClose={(didSubmit) => {
          setCameraMode('none');
          if (didSubmit && wasCheckIn && Platform.OS === 'android' && !bgLocGranted) {
            void promptAllowAllTheTimeLocation(setBgLocGranted);
          }
        }}
      />
    );
  }

  const handleRefresh = () => {
    refreshAttendance();
    void loadWardTasks();
    void loadWardComplaints();
    if (isTracking) loadWardData();
  };

  const handleUpdateComplaintStatus = async (
    complaintId: string,
    nextStatus: 'IN_PROGRESS' | 'RESOLVED'
  ) => {
    setUpdatingComplaintId(complaintId);
    try {
      const updated = await apiClient.updateComplaintStatus(complaintId, { status: nextStatus });
      setComplaints((prev) => prev.map((c) => (c.id === complaintId ? updated : c)));
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof Error ? err.message : 'Unable to update complaint status.'
      );
    } finally {
      setUpdatingComplaintId(null);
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

  const headerTitle =
    activeTab === 'dashboard'
      ? t(language, 'navDashboard')
      : activeTab === 'map'
      ? t(language, 'navLiveMap')
      : activeTab === 'tasks'
      ? t(language, 'wardWorkPhotosTitle')
      : activeTab === 'team'
      ? t(language, 'navTeam')
      : t(language, 'navProfile');

  const filteredWardTasks = wardTasks.filter((task) =>
    taskFilter === 'ALL' ? true : task.status === taskFilter
  );

  const wardComplaints = complaints.filter(
    (c) => wardNumber === '-' || c.ward_number == null || String(c.ward_number) === String(wardNumber)
  );
  const filteredComplaints = wardComplaints.filter((c) =>
    complaintFilter === 'ALL' ? true : c.status === complaintFilter
  );

  const formatShortDateTime = (iso?: string | null) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      const dateStr = d.toLocaleDateString([], { day: '2-digit', month: 'short' });
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      return `${dateStr}, ${timeStr}`;
    } catch {
      return iso;
    }
  };

  const formatShortTime = (iso?: string | null) => {
    if (!iso) return '--:--';
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    } catch {
      return iso;
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader
        title={headerTitle}
        subtitle={activeTab !== 'profile' ? t(language, 'supConsoleTitle') : undefined}
        onRefresh={
          activeTab !== 'profile'
            ? () => {
                void handleRefresh();
                void loadWardTasks();
              }
            : undefined
        }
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

          {!gpsServicesOn ? (
            <SurfaceCard
              style={[styles.lockedCard, { borderColor: Colors.dangerBorder, backgroundColor: Colors.dangerBg }]}
              onPress={() => void promptEnableDeviceLocation().then((on) => setGpsServicesOn(on))}
            >
              <Text style={[styles.lockedText, { color: Colors.danger, fontWeight: '700' }]}>
                Device Location (GPS) is OFF. Tap here to turn Location ON.
              </Text>
            </SurfaceCard>
          ) : null}

          {Platform.OS === 'android' && !bgLocGranted ? (
            <SurfaceCard
              style={[styles.lockedCard, { borderColor: Colors.warningBorder, backgroundColor: Colors.warningBg }]}
              onPress={() => void promptAllowAllTheTimeLocation(setBgLocGranted)}
            >
              <Text style={[styles.lockedText, { color: Colors.warning, fontWeight: '700' }]}>
                Tap to set Location to "Allow all the time" for 30s background tracking
              </Text>
            </SurfaceCard>
          ) : null}

          {!isTracking ? (
            <SurfaceCard style={styles.lockedCard}>
              <Text style={styles.lockedText}>{t(language, 'supCheckInUnlockDesc')}</Text>
            </SurfaceCard>
          ) : null}

          {isTracking && Platform.OS === 'android' && bgTrackingReason === 'BACKGROUND_PERMISSION_REQUIRED' ? (
            <SurfaceCard style={styles.bgPromptCard}>
              <Text style={styles.bgPromptTitle}>{t(language, 'bgPermDialogTitle')}</Text>
              <Text style={styles.bgPromptDesc}>{t(language, 'bgTrackingForegroundOnly')}</Text>
              <View style={styles.bgPromptActions}>
                <TouchableOpacity
                  style={styles.bgPromptPrimary}
                  onPress={async () => {
                    try {
                      const res = await Location.requestBackgroundPermissionsAsync();
                      if (res.status !== 'granted') {
                        promptBackgroundLocationSettings(language);
                      } else {
                        await refreshAttendance();
                      }
                    } catch {
                      promptBackgroundLocationSettings(language);
                    }
                  }}
                >
                  <Text style={styles.bgPromptPrimaryText}>{t(language, 'grantBgLocationBtn')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.bgPromptSecondary}
                  onPress={() => promptBatteryOptimizationSettings(language)}
                >
                  <Text style={styles.bgPromptSecondaryText}>{t(language, 'batterySettingsBtn')}</Text>
                </TouchableOpacity>
              </View>
            </SurfaceCard>
          ) : null}

          <View style={{ marginTop: 14 }}>
            <SectionHeader title={t(language, 'wardWorkPhotosTitle')} />
            <SurfaceCard style={styles.taskSummaryCard} onPress={() => setActiveTab('tasks')}>
              <View style={styles.taskSummaryRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.taskSummaryTitle}>{t(language, 'workVerificationTitle')}</Text>
                  <Text style={styles.taskSummarySub}>
                    {wardTasks.length} {t(language, 'totalLabel')} • {wardTasks.filter((tItem) => tItem.status === 'COMPLETED').length} {t(language, 'completedLabel')} •{' '}
                    {wardTasks.filter((tItem) => tItem.status === 'IN_PROGRESS').length} {t(language, 'pendingLabel')}
                  </Text>
                </View>
                <Text style={styles.taskSummaryAction}>{t(language, 'verifyAction')}</Text>
              </View>
            </SurfaceCard>
          </View>

          {isTracking ? (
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
          ) : null}

          <View style={{ marginTop: 14 }}>
            <SectionHeader title="Citizen Complaints & Reviews" />
            <View style={{ marginBottom: 10 }}>
              <SegmentedControl<'ALL' | ComplaintStatus>
                value={complaintFilter}
                onChange={setComplaintFilter}
                options={[
                  { value: 'ALL', label: `All (${wardComplaints.length})` },
                  {
                    value: 'OPEN',
                    label: `Open (${wardComplaints.filter((c) => c.status === 'OPEN').length})`,
                  },
                  {
                    value: 'IN_PROGRESS',
                    label: `In Progress (${wardComplaints.filter((c) => c.status === 'IN_PROGRESS').length})`,
                  },
                  {
                    value: 'RESOLVED',
                    label: `Done (${wardComplaints.filter((c) => c.status === 'RESOLVED').length})`,
                  },
                ]}
              />
            </View>

            {loadingComplaints && wardComplaints.length === 0 ? (
              <SurfaceCard style={styles.complaintEmptyCard}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.complaintEmptyText}>Loading ward complaints...</Text>
              </SurfaceCard>
            ) : filteredComplaints.length === 0 ? (
              <SurfaceCard style={styles.complaintEmptyCard}>
                <Text style={styles.complaintEmptyText}>
                  No citizen complaints or reviews for Ward {wardNumber}.
                </Text>
              </SurfaceCard>
            ) : (
              filteredComplaints.map((c) => {
                const isUpdating = updatingComplaintId === c.id;
                const badgeTone =
                  c.status === 'RESOLVED' ? 'success' : c.status === 'IN_PROGRESS' ? 'info' : 'warning';
                const badgeLabel =
                  c.status === 'RESOLVED'
                    ? 'Completed'
                    : c.status === 'IN_PROGRESS'
                    ? 'In Progress'
                    : 'Open';

                return (
                  <SurfaceCard key={c.id} style={styles.complaintCard}>
                    <View style={styles.complaintTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.complaintTicket}>
                          {c.ticket_code || 'SMKC-TICKET'} • {c.category.replace(/_/g, ' ')}
                        </Text>
                        <Text style={styles.complaintCitizen}>
                          {c.citizen_name}
                          {c.rating ? ` • ★ ${c.rating}/5` : ''}
                        </Text>
                        <Text style={styles.complaintTime}>
                          Ward {c.ward_number ?? wardNumber} • {formatShortDateTime(c.created_at)}
                        </Text>
                      </View>
                      <StatusBadge label={badgeLabel} tone={badgeTone} />
                    </View>

                    <Text
                      style={styles.complaintDesc}
                      numberOfLines={expandedComplaints[c.id] ? undefined : 2}
                    >
                      {c.description}
                    </Text>
                    {(c.description || '').length > 90 ||
                    (c.description || '').split('\n').length > 2 ? (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={styles.readMoreBtn}
                        onPress={() =>
                          setExpandedComplaints((prev) => ({
                            ...prev,
                            [c.id]: !prev[c.id],
                          }))
                        }
                      >
                        <Text style={styles.readMoreText}>
                          {t(language, expandedComplaints[c.id] ? 'showLessBtn' : 'readMoreBtn')}
                        </Text>
                      </TouchableOpacity>
                    ) : null}

                    {c.photo_path ? (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        style={styles.complaintPhotoWrap}
                        onPress={() =>
                          setLightboxPhoto({
                            fileName: c.photo_path!,
                            uri: apiClient.getComplaintPhotoUrl(c.photo_path!),
                            title: `${c.ticket_code || 'Complaint'} • ${c.citizen_name}`,
                            subtitle: `Ward ${c.ward_number ?? wardNumber} • ${formatShortDateTime(c.created_at)}`,
                          })
                        }
                      >
                        <AuthTaskPhoto
                          fileName={c.photo_path}
                          uri={apiClient.getComplaintPhotoUrl(c.photo_path)}
                          style={styles.complaintPhotoImg}
                        />
                        <Text style={styles.complaintPhotoCap}>Tap to view citizen photo</Text>
                      </TouchableOpacity>
                    ) : null}

                    {c.status !== 'RESOLVED' ? (
                      <View style={styles.complaintActions}>
                        {c.status === 'OPEN' ? (
                          <TouchableOpacity
                            activeOpacity={0.85}
                            disabled={isUpdating}
                            onPress={() => handleUpdateComplaintStatus(c.id, 'IN_PROGRESS')}
                            style={[styles.complaintBtn, styles.complaintBtnProgress]}
                          >
                            {isUpdating ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <Text style={styles.complaintBtnText}>Mark In Progress</Text>
                            )}
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                          activeOpacity={0.85}
                          disabled={isUpdating}
                          onPress={() => handleUpdateComplaintStatus(c.id, 'RESOLVED')}
                          style={[styles.complaintBtn, styles.complaintBtnDone]}
                        >
                          {isUpdating ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.complaintBtnText}>Mark Completed</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </SurfaceCard>
                );
              })
            )}
          </View>

          <View style={{ marginTop: 14 }}>
            <NoticeStrip text={t(language, 'draftNoticeShort')} tone="warning" />
          </View>
        </ScrollView>
      )}

      {activeTab === 'map' && (
        <View style={styles.mapTabContainer}>
          {!isTracking ? (
            <View style={styles.scroll}>
              <SurfaceCard style={styles.lockedCard}>
                <Text style={styles.lockedText}>{t(language, 'supCheckInUnlockDesc')}</Text>
              </SurfaceCard>
            </View>
          ) : (
            <>
              <View style={styles.mapHeaderBar}>
                <Text style={styles.mapHint}>{t(language, 'mapAutoRefresh')}</Text>
                <StatusBadge
                  label={`${mapMarkers.length} ${t(language, 'onDutyTab')}`}
                  tone={mapMarkers.length > 0 ? 'success' : 'neutral'}
                  showDot={mapMarkers.length > 0}
                />
              </View>

              <View style={styles.segmentHeader}>
                <SegmentedControl<MapRoleFilter>
                  value={mapRoleFilter}
                  onChange={setMapRoleFilter}
                  options={[
                    { value: 'all', label: `All (${allMapMarkers.length})` },
                    {
                      value: 'supervisor',
                      label: `Sup (S) (${allMapMarkers.filter(isSupMarker).length})`,
                    },
                    {
                      value: 'employee',
                      label: `Emp (E) (${allMapMarkers.filter((m) => !isSupMarker(m)).length})`,
                    },
                  ]}
                />
              </View>

              {mapMarkers.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.mapChipScroll}
                  contentContainerStyle={styles.mapChipContent}
                >
                  {mapMarkers.map((m) => {
                    const selected = selectedEmpId === m.employee_id;
                    const roleLetter = isSupMarker(m) ? 'S' : 'E';
                    return (
                      <TouchableOpacity
                        key={m.employee_id}
                        activeOpacity={0.8}
                        onPress={() => void selectStaffForMap(m.employee_id)}
                        style={[styles.mapChip, selected && styles.mapChipActive]}
                      >
                        <Text
                          style={[styles.mapChipText, selected && styles.mapChipTextActive]}
                        >
                          {roleLetter}: {m.employee_name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {selectedMarker && (
                <View style={styles.gpsLinkBar}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() =>
                      void Linking.openURL(
                        `https://www.google.com/maps/search/?api=1&query=${selectedMarker.latitude},${selectedMarker.longitude}`
                      )
                    }
                    style={{ flex: 1 }}
                  >
                    <Text style={styles.gpsLinkText} numberOfLines={1}>
                      GPS: {selectedMarker.latitude.toFixed(5)}, {selectedMarker.longitude.toFixed(5)} ↗
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => void selectStaffForMap(selectedMarker.employee_id)}
                  >
                    <Text style={styles.trailCountText}>
                      Trail: {selectedTrail.length} pt{selectedTrail.length === 1 ? '' : 's'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.mapWrapper}>
                <LiveGisMap
                  staff={mapMarkers}
                  selectedEmployeeId={selectedEmpId}
                  trail={selectedTrail}
                  geoJson={geoJson}
                  assignedWardNumber={wardNumber}
                  onSelectEmployee={(id) => void selectStaffForMap(id)}
                />
              </View>

              <View style={{ paddingHorizontal: 12, paddingBottom: 10 }}>
                <NoticeStrip text={t(language, 'draftNoticeShort')} tone="warning" />
              </View>
            </>
          )}
        </View>
      )}

      {activeTab === 'tasks' && (
        <View style={{ flex: 1 }}>
          <View style={styles.segmentHeader}>
            <SegmentedControl<TaskStatusFilter>
              value={taskFilter}
              onChange={setTaskFilter}
              options={[
                { value: 'ALL', label: `${t(language, 'filterAll')} (${wardTasks.length})` },
                {
                  value: 'IN_PROGRESS',
                  label: `${t(language, 'filterPending')} (${wardTasks.filter((x) => x.status === 'IN_PROGRESS').length})`,
                },
                {
                  value: 'COMPLETED',
                  label: `${t(language, 'filterCompleted')} (${wardTasks.filter((x) => x.status === 'COMPLETED').length})`,
                },
              ]}
            />
          </View>
          <ScrollView
            contentContainerStyle={styles.scroll}
            refreshControl={
              <RefreshControl
                refreshing={loadingTasks}
                onRefresh={loadWardTasks}
                tintColor={Colors.primary}
              />
            }
          >
            {filteredWardTasks.length === 0 ? (
              <SurfaceCard style={{ padding: 20, alignItems: 'center' }}>
                <Text style={styles.lockedText}>
                  {t(language, 'noWardPhotos')}
                </Text>
              </SurfaceCard>
            ) : (
              filteredWardTasks.map((task) => {
                const isDone = task.status === 'COMPLETED' && !!task.after_photo_path;
                return (
                  <SurfaceCard key={task.id} style={styles.wardTaskCard}>
                    <View style={styles.wardTaskTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.wardTaskTitle}>{task.task_title}</Text>
                        <Text style={styles.wardTaskMeta}>
                          {task.employee_name || 'Field Staff'}
                          {task.employee_code ? ` (${task.employee_code})` : ''}
                          {task.ward_number ? ` • ${t(language, 'assignedWard')} ${task.ward_number}` : ''}
                        </Text>
                      </View>
                      <StatusBadge
                        label={isDone ? t(language, 'taskCompletedBadge') : t(language, 'inProgressBadge')}
                        tone={isDone ? 'success' : 'warning'}
                      />
                    </View>

                    {task.task_notes ? (
                      <Text style={styles.wardTaskNote}>{t(language, 'beforeNoteLabel')}: {task.task_notes}</Text>
                    ) : null}
                    {task.after_notes ? (
                      <Text style={styles.wardTaskNote}>{t(language, 'afterNoteLabel')}: {task.after_notes}</Text>
                    ) : null}

                    <View style={styles.wardPhotoRow}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        style={styles.wardPhotoCol}
                        onPress={() =>
                          setLightboxPhoto({
                            fileName: task.before_photo_path,
                            title: `${t(language, 'beforeTag')}: ${task.task_title}`,
                            subtitle: `${task.employee_name || 'Staff'} • ${formatShortTime(
                              task.before_captured_at
                            )} • ${Number(task.before_lat).toFixed(4)}, ${Number(
                              task.before_lng
                            ).toFixed(4)}`,
                          })
                        }
                      >
                        <AuthTaskPhoto fileName={task.before_photo_path} style={styles.wardPhotoImg} />
                        <Text style={styles.wardPhotoCap}>
                          {t(language, 'beforeTag')} • {formatShortTime(task.before_captured_at)}
                        </Text>
                      </TouchableOpacity>

                      {task.after_photo_path ? (
                        <TouchableOpacity
                          activeOpacity={0.85}
                          style={styles.wardPhotoCol}
                          onPress={() =>
                            setLightboxPhoto({
                              fileName: task.after_photo_path!,
                              title: `${t(language, 'afterTag')}: ${task.task_title}`,
                              subtitle: `${task.employee_name || 'Staff'} • ${formatShortTime(
                                task.after_captured_at
                              )} • ${Number(task.after_lat ?? 0).toFixed(4)}, ${Number(
                                task.after_lng ?? 0
                              ).toFixed(4)}`,
                            })
                          }
                        >
                          <AuthTaskPhoto fileName={task.after_photo_path} style={styles.wardPhotoImg} />
                          <Text style={styles.wardPhotoCap}>
                            {t(language, 'afterTag')} • {formatShortTime(task.after_captured_at)}
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={[styles.wardPhotoCol, styles.wardPhotoPending]}>
                          <Text style={styles.wardPhotoPendingText}>{t(language, 'afterPendingLabel')}</Text>
                        </View>
                      )}
                    </View>
                  </SurfaceCard>
                );
              })
            )}
          </ScrollView>
        </View>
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
                  const empId = String(item.employee_id || '');
                  const name = String(item.employee_name || 'Employee');
                  const code = String(item.employee_code || '');
                  const wNum = String(item.ward_number ?? '-');
                  return (
                    <SurfaceCard
                      key={`${code}-${idx}`}
                      style={styles.staffCard}
                      onPress={() => {
                        if (empId) void selectStaffForMap(empId);
                      }}
                    >
                      <View style={styles.staffRow}>
                        <InitialsAvatar name={name} size={40} tone="success" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.staffName}>{name}</Text>
                          <Text style={styles.staffMeta}>
                            {code} • {t(language, 'assignedWard')} {wNum}
                          </Text>
                        </View>
                        <StatusBadge label={t(language, 'navLiveMap')} tone="info" />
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
              {Platform.OS === 'android' ? (
                <>
                  <View style={styles.rowDivider} />
                  <SettingsRow
                    label={t(language, 'grantBgLocationBtn')}
                    onPress={() => promptBackgroundLocationSettings(language)}
                  />
                  <View style={styles.rowDivider} />
                  <SettingsRow
                    label={t(language, 'batterySettingsBtn')}
                    sublabel={t(language, 'batteryOptHint')}
                    onPress={() => promptBatteryOptimizationSettings(language)}
                  />
                </>
              ) : null}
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
          </View>

          {Platform.OS === 'android' && (
            <View style={styles.sectionBlock}>
              <SectionHeader title={t(language, 'devicePermissionsLabel')} />
              <SurfaceCard style={styles.groupedCard}>
                <SettingsRow
                  label='Location: "Allow all the time"'
                  trailing={
                    bgLocGranted ? (
                      <StatusBadge label={t(language, 'grantedLabel')} tone="success" />
                    ) : (
                      <TouchableOpacity
                        onPress={() => void promptAllowAllTheTimeLocation(setBgLocGranted)}
                      >
                        <Text style={{ color: Colors.primary, fontWeight: '700', fontSize: 13 }}>
                          Set Now
                        </Text>
                      </TouchableOpacity>
                    )
                  }
                />
                <View style={styles.rowDivider} />
                <SettingsRow
                  label='Turn Off "Manage app if unused"'
                  onPress={() => void promptDisableManageIfUnused({ force: true })}
                  trailing={
                    <Text style={{ color: Colors.primary, fontWeight: '700', fontSize: 13 }}>
                      Open App Info
                    </Text>
                  }
                />
              </SurfaceCard>
            </View>
          )}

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
          { key: 'map', label: t(language, 'navLiveMap'), icon: 'map' },
          { key: 'tasks', label: t(language, 'navPhotos'), icon: 'photos' },
          { key: 'team', label: t(language, 'navTeam'), icon: 'team' },
          { key: 'profile', label: t(language, 'navProfile'), icon: 'profile' },
        ]}
      />

      <Modal
        visible={!!lightboxPhoto}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxPhoto(null)}
      >
        <View style={styles.lightboxBackdrop}>
          <View style={styles.lightboxCard}>
            <View style={styles.lightboxHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.lightboxTitle} numberOfLines={1}>
                  {lightboxPhoto?.title}
                </Text>
                <Text style={styles.lightboxSub}>{lightboxPhoto?.subtitle}</Text>
              </View>
              <TouchableOpacity onPress={() => setLightboxPhoto(null)} style={styles.lightboxClose}>
                <Text style={styles.lightboxCloseText}>{t(language, 'closeBtn')}</Text>
              </TouchableOpacity>
            </View>
            {lightboxPhoto ? (
              <AuthTaskPhoto
                fileName={lightboxPhoto.fileName}
                uri={lightboxPhoto.uri}
                style={styles.lightboxImg}
              />
            ) : null}
          </View>
        </View>
      </Modal>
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
  mapTabContainer: { flex: 1 },
  mapHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  mapHint: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' },
  mapChipScroll: { maxHeight: 48, backgroundColor: Colors.surface },
  mapChipContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, alignItems: 'center' },
  mapChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  mapChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  mapChipText: { fontSize: 12, fontWeight: '600', color: Colors.textPrimary },
  mapChipTextActive: { color: '#FFFFFF' },
  mapWrapper: { flex: 1, padding: 12 },
  gpsLinkBar: {
    backgroundColor: '#EFF6FF',
    borderBottomWidth: 1,
    borderBottomColor: '#BFDBFE',
    paddingHorizontal: 14,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  gpsLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
    textDecorationLine: 'underline',
  },
  trailCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  taskSummaryCard: { padding: 14 },
  taskSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  taskSummaryTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  taskSummarySub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  taskSummaryAction: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  wardTaskCard: { padding: 14, marginBottom: 12 },
  wardTaskTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  wardTaskTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  wardTaskMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  wardTaskNote: { fontSize: 12, color: Colors.textSecondary, marginBottom: 4 },
  wardPhotoRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  wardPhotoCol: {
    flex: 1,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSubtle,
  },
  wardPhotoImg: { width: '100%', height: 120 },
  wardPhotoCap: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    padding: 6,
    textAlign: 'center',
  },
  wardPhotoPending: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 144,
    padding: 10,
  },
  wardPhotoPendingText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    textAlign: 'center',
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    justifyContent: 'center',
    padding: 16,
  },
  lightboxCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  lightboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 8,
  },
  lightboxTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  lightboxSub: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  lightboxClose: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceSubtle,
  },
  lightboxCloseText: { fontSize: 12, fontWeight: '700', color: Colors.textPrimary },
  lightboxImg: { width: '100%', height: 380, backgroundColor: '#0F172A' },
  bgPromptCard: {
    marginTop: 14,
    padding: 14,
    backgroundColor: Colors.warningBg,
    borderColor: Colors.warningBorder,
  },
  bgPromptTitle: { fontSize: 13, fontWeight: '700', color: Colors.warning },
  bgPromptDesc: { fontSize: 12, color: Colors.textSecondary, marginTop: 4, lineHeight: 17 },
  bgPromptActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  bgPromptPrimary: {
    flex: 1,
    backgroundColor: Colors.primary,
    borderRadius: Radius.sm,
    paddingVertical: 9,
    alignItems: 'center',
  },
  bgPromptPrimaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  bgPromptSecondary: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    alignItems: 'center',
  },
  bgPromptSecondaryText: { color: Colors.textPrimary, fontSize: 12, fontWeight: '700' },
  complaintEmptyCard: {
    padding: 16,
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceSubtle,
  },
  complaintEmptyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  complaintCard: {
    padding: 14,
    marginBottom: 10,
  },
  complaintTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  complaintTicket: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.accent,
    letterSpacing: 0.3,
  },
  complaintCitizen: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  complaintTime: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  complaintDesc: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
    marginTop: 8,
  },
  complaintActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  complaintBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  complaintBtnProgress: {
    backgroundColor: Colors.accent,
  },
  complaintBtnDone: {
    backgroundColor: Colors.success,
  },
  complaintBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  readMoreBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 2,
  },
  readMoreText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  complaintPhotoWrap: {
    marginTop: 10,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSubtle,
  },
  complaintPhotoImg: {
    width: '100%',
    height: 150,
  },
  complaintPhotoCap: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    paddingVertical: 6,
    textAlign: 'center',
  },
});
