import React, { useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Modal,
  Platform,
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
import {
  auditAndPromptPermissions,
  promptAllowAllTheTimeLocation,
  promptBackgroundLocationSettings,
  promptBatteryOptimizationSettings,
  promptDisableManageIfUnused,
  promptEnableDeviceLocation,
} from '../utils/androidPermissions';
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
import { apiClient, TaskWorkLog } from '../api/client';
import { AuthTaskPhoto } from '../components/AuthTaskPhoto';
import { CameraCaptureScreen } from './CameraCaptureScreen';
import { TaskCameraScreen } from './TaskCameraScreen';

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
    pendingPhotoCount,
    isSyncingOffline,
    bgTrackingReason,
    syncOfflineQueue,
    logout,
  } = useApp();

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [cameraMode, setCameraMode] = useState<'none' | 'checkin' | 'checkout'>('none');
  const [taskCamera, setTaskCamera] = useState<{
    mode: 'before' | 'after';
    taskId?: string;
    taskTitle?: string;
  } | null>(null);
  const [myTasks, setMyTasks] = useState<TaskWorkLog[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [, setDayTick] = useState(0);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    fileName: string;
    title: string;
    subtitle: string;
  } | null>(null);
  const [locGranted, setLocGranted] = useState(true);
  const [bgLocGranted, setBgLocGranted] = useState(Platform.OS !== 'android');
  const [gpsServicesOn, setGpsServicesOn] = useState(true);
  const [camPermission, requestCamPermission] = useCameraPermissions();

  const loadMyTasks = React.useCallback(async () => {
    setLoadingTasks(true);
    try {
      const list = await apiClient.getMyTasks();
      setMyTasks(Array.isArray(list) ? list : []);
    } catch {
      // handled gracefully
    } finally {
      setLoadingTasks(false);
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
        setLocGranted(res.foregroundGranted);
        setBgLocGranted(res.backgroundGranted);
      });
    };
    runAudit();
    void promptDisableManageIfUnused();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') runAudit();
    });
    void loadMyTasks();
    return () => sub.remove();
  }, [loadMyTasks]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (cameraMode !== 'none' || taskCamera) return false;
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
  }, [activeTab, cameraMode, lightboxPhoto, taskCamera]);

  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const msUntilMidnight = Math.max(1000, nextMidnight - now.getTime() + 500);
    const timer = setTimeout(() => {
      setDayTick((v) => v + 1);
    }, msUntilMidnight);
    return () => clearTimeout(timer);
  }, []);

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

  if (taskCamera) {
    return (
      <TaskCameraScreen
        mode={taskCamera.mode}
        taskId={taskCamera.taskId}
        existingTaskTitle={taskCamera.taskTitle}
        onClose={(didSubmit) => {
          setTaskCamera(null);
          if (didSubmit) {
            void loadMyTasks();
          }
        }}
      />
    );
  }

  const emp = user?.employee;
  const fullName = emp?.fullName || user?.fullName || user?.username || 'Employee';
  const wardNumber = emp?.wardNumber ?? '-';
  const wardName = emp?.wardName ?? '';
  const isTracking = attendance.status === 'PRESENT_TRACKING';
  const isCheckedOut = attendance.status === 'CHECKED_OUT';

  const nowDate = new Date();
  const startOfTodayMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();
  const endOfTodayMs = startOfTodayMs + 24 * 60 * 60 * 1000;
  const todayTasks = myTasks.filter((task) => {
    const ts = new Date(task.before_captured_at).getTime();
    return Number.isFinite(ts) && ts >= startOfTodayMs && ts < endOfTodayMs;
  });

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
        onRefresh={
          activeTab === 'dashboard'
            ? () => {
                void refreshAttendance();
                void loadMyTasks();
              }
            : undefined
        }
      />

      {activeTab === 'dashboard' ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={isLoadingAttendance || loadingTasks}
              onRefresh={() => {
                void refreshAttendance();
                void loadMyTasks();
              }}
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
          {(!gpsServicesOn ||
            !locGranted ||
            (Platform.OS === 'android' && !bgLocGranted) ||
            (camPermission && !camPermission.granted)) && (
            <SurfaceCard style={styles.permCard}>
              {!gpsServicesOn && (
                <TouchableOpacity
                  onPress={() =>
                    void promptEnableDeviceLocation().then((on) => setGpsServicesOn(on))
                  }
                  style={styles.permRow}
                >
                  <Text style={styles.permLabel}>
                    Device Location (GPS) is turned off in notification bar
                  </Text>
                  <Text style={styles.permAction}>Turn On</Text>
                </TouchableOpacity>
              )}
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
              {Platform.OS === 'android' && !bgLocGranted && (
                <TouchableOpacity
                  onPress={() => void promptAllowAllTheTimeLocation(setBgLocGranted)}
                  style={styles.permRow}
                >
                  <Text style={styles.permLabel}>
                    Set Location to "Allow all the time" for 30s background duty tracking
                  </Text>
                  <Text style={styles.permAction}>Allow</Text>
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

          {/* Android Background Location & Battery Guidance */}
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
            <NextStepGuidanceCard decision={decision} />
          </View>

          {/* Before & After Work Photos Section */}
          <View style={{ marginTop: 18 }}>
            <SectionHeader title={t(language, 'workPhotosTitle')} />
            <SurfaceCard style={styles.workCard}>
              <View style={styles.workHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.workSubtitle}>
                    {t(language, 'workPhotosDesc')}
                  </Text>
                </View>
              </View>

              {isTracking ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setTaskCamera({ mode: 'before' })}
                  style={styles.workPrimaryBtn}
                >
                  <Text style={styles.workPrimaryBtnText}>{t(language, 'uploadBeforeBtn')}</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.workLockedBox}>
                  <Text style={styles.workLockedText}>
                    {isCheckedOut
                      ? t(language, 'workPhotosClosedShift')
                      : t(language, 'workPhotosNeedCheckIn')}
                  </Text>
                </View>
              )}

              {todayTasks.length === 0 ? (
                <Text style={styles.workEmptyText}>
                  {t(language, 'workPhotosEmpty')}
                </Text>
              ) : (
                <View style={styles.taskList}>
                  {todayTasks.slice(0, 10).map((task) => {
                    const isCompleted = task.status === 'COMPLETED' && !!task.after_photo_path;
                    return (
                      <View key={task.id} style={styles.taskItem}>
                        <View style={styles.taskItemHeader}>
                          <Text style={styles.taskItemTitle} numberOfLines={1}>
                            {task.task_title}
                          </Text>
                          <StatusBadge
                            label={isCompleted ? t(language, 'taskCompletedBadge') : t(language, 'taskPendingBadge')}
                            tone={isCompleted ? 'success' : 'warning'}
                          />
                        </View>

                        <View style={styles.taskPhotoGrid}>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            style={styles.taskPhotoBox}
                            onPress={() =>
                              setLightboxPhoto({
                                fileName: task.before_photo_path,
                                title: `${t(language, 'beforeTag')}: ${task.task_title}`,
                                subtitle: formatTime(task.before_captured_at),
                              })
                            }
                          >
                            <AuthTaskPhoto fileName={task.before_photo_path} style={styles.taskThumb} />
                            <Text style={styles.taskPhotoTag}>
                              {t(language, 'beforeTag')} • {formatTime(task.before_captured_at)}
                            </Text>
                          </TouchableOpacity>

                          {task.after_photo_path ? (
                            <TouchableOpacity
                              activeOpacity={0.85}
                              style={styles.taskPhotoBox}
                              onPress={() =>
                                setLightboxPhoto({
                                  fileName: task.after_photo_path!,
                                  title: `${t(language, 'afterTag')}: ${task.task_title}`,
                                  subtitle: formatTime(task.after_captured_at),
                                })
                              }
                            >
                              <AuthTaskPhoto fileName={task.after_photo_path} style={styles.taskThumb} />
                              <Text style={styles.taskPhotoTag}>
                                {t(language, 'afterTag')} • {formatTime(task.after_captured_at)}
                              </Text>
                            </TouchableOpacity>
                          ) : (
                            <View style={[styles.taskPhotoBox, styles.taskPhotoPending]}>
                              <Text style={styles.taskPendingLabel}>{t(language, 'afterPendingLabel')}</Text>
                              {isTracking ? (
                                <TouchableOpacity
                                  style={styles.afterBtn}
                                  onPress={() =>
                                    setTaskCamera({
                                      mode: 'after',
                                      taskId: task.id,
                                      taskTitle: task.task_title,
                                    })
                                  }
                                >
                                  <Text style={styles.afterBtnText}>{t(language, 'addAfterPhotoBtn')}</Text>
                                </TouchableOpacity>
                              ) : null}
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </SurfaceCard>
          </View>

          {pendingSyncCount > 0 && (
            <SurfaceCard style={styles.syncCard}>
              <View style={styles.permRow}>
                <Text style={styles.syncText}>
                  {isSyncingOffline
                    ? t(language, 'syncingUpdates')
                    : `${pendingSyncCount} ${t(language, 'offlineUpdatesQueued')}${
                        pendingPhotoCount > 0 ? ` (${t(language, 'queuedPhotosLabel')}: ${pendingPhotoCount})` : ''
                      }`}
                </Text>
                <TouchableOpacity
                  disabled={isSyncingOffline}
                  onPress={() => syncOfflineQueue()}
                >
                  <Text style={styles.permAction}>
                    {isSyncingOffline ? '...' : t(language, 'syncNowBtn')}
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
              {Platform.OS === 'android' && (
                <>
                  <View style={styles.rowDivider} />
                  <SettingsRow
                    label='Location: "Allow all the time"'
                    trailing={
                      bgLocGranted ? (
                        <StatusBadge label={t(language, 'grantedLabel')} tone="success" />
                      ) : (
                        <TouchableOpacity
                          onPress={() => void promptAllowAllTheTimeLocation(setBgLocGranted)}
                        >
                          <Text style={styles.grantLink}>Set Now</Text>
                        </TouchableOpacity>
                      )
                    }
                  />
                  <View style={styles.rowDivider} />
                  <SettingsRow
                    label='Turn Off "Manage app if unused"'
                    onPress={() => void promptDisableManageIfUnused({ force: true })}
                    trailing={<Text style={styles.grantLink}>Open App Info</Text>}
                  />
                  <View style={styles.rowDivider} />
                  <SettingsRow
                    label={t(language, 'batterySettingsBtn')}
                    sublabel={t(language, 'batteryOptHint')}
                    onPress={() => promptBatteryOptimizationSettings(language)}
                  />
                </>
              )}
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
              <AuthTaskPhoto fileName={lightboxPhoto.fileName} style={styles.lightboxImg} />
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
  workCard: { padding: 14 },
  workHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  workSubtitle: { fontSize: 12, color: Colors.textSecondary, lineHeight: 17 },
  workPrimaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workPrimaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  workLockedBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radius.sm,
    padding: 10,
  },
  workLockedText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' },
  workEmptyText: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 12,
  },
  taskList: { marginTop: 12, gap: 10 },
  taskItem: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    padding: 10,
    backgroundColor: Colors.surfaceSubtle,
  },
  taskItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  taskItemTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  taskPhotoGrid: { flexDirection: 'row', gap: 8 },
  taskPhotoBox: {
    flex: 1,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  taskThumb: { width: '100%', height: 100 },
  taskPhotoTag: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    padding: 5,
    textAlign: 'center',
  },
  taskPhotoPending: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    minHeight: 122,
    gap: 8,
  },
  taskPendingLabel: { fontSize: 11, color: Colors.textMuted, fontWeight: '600', textAlign: 'center' },
  afterBtn: {
    backgroundColor: Colors.success,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  afterBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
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
});
