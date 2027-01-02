import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useApp } from '../context/AppContext';
import { apiClient, ApiError } from '../api/client';
import { offlineQueue } from '../storage/offlineQueue';
import { compressPhotoForUpload } from '../utils/photoUtils';
import { evaluateGuidance, resolveGuidanceRole } from '../guidance/guidanceEngine';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import { NoticeStrip, SurfaceCard } from '../components/UiPrimitives';
import { t } from '../i18n/translations';
import { Colors, Radius } from '../theme/tokens';

interface Props {
  isCheckIn: boolean;
  onClose: (didSubmit: boolean) => void;
}

export function CameraCaptureScreen({ isCheckIn, onClose }: Props) {
  const { user, language, refreshAttendance, markJustCheckedIn, refreshPendingSyncCount } = useApp();
  const [camPermission, requestCamPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number; isMock: boolean } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isLoadingGps, setIsLoadingGps] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isSubmitting) return true;
      onClose(false);
      return true;
    });
    return () => sub.remove();
  }, [isSubmitting, onClose]);

  const fetchGps = async () => {
    setIsLoadingGps(true);
    setGpsError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setGpsError(t(language, 'gPermLocText'));
        setIsLoadingGps(false);
        return;
      }
      const lastKnown = await Location.getLastKnownPositionAsync({
        maxAge: 120_000,
      }).catch(() => null);
      if (lastKnown) {
        setCoords({
          lat: lastKnown.coords.latitude,
          lng: lastKnown.coords.longitude,
          acc: lastKnown.coords.accuracy ?? 50,
          isMock: Boolean(lastKnown.mocked),
        });
      }

      const freshFixPromise = Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const timeoutPromise = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), 8000),
      );
      const pos = await Promise.race([freshFixPromise, timeoutPromise]);
      if (pos) {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: pos.coords.accuracy ?? 25,
          isMock: Boolean(pos.mocked),
        });
      } else if (!lastKnown) {
        setGpsError(t(language, 'gGpsOffText'));
      }
    } catch {
      setGpsError(t(language, 'gGpsOffText'));
    } finally {
      setIsLoadingGps(false);
    }
  };

  useEffect(() => {
    fetchGps();
  }, []);

  const handleCapture = async () => {
    if (!cameraRef.current || isCompressing) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      if (photo?.uri) {
        setIsCompressing(true);
        const compressedUri = await compressPhotoForUpload(photo.uri);
        setPhotoUri(compressedUri);
        setSubmitError(null);
      }
    } catch {
      setSubmitError(t(language, 'captureFailed'));
    } finally {
      setIsCompressing(false);
    }
  };

  const handleConfirm = async () => {
    if (!photoUri) return;
    if (!coords) {
      setSubmitError(t(language, 'acquiringGps'));
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    const deviceTimestamp = new Date().toISOString();
    try {
      await apiClient.submitAttendancePhoto({
        isCheckIn,
        photoUri,
        latitude: coords.lat,
        longitude: coords.lng,
        accuracy: coords.acc,
        isMock: coords.isMock,
        deviceTimestamp,
      });
      if (isCheckIn) {
        markJustCheckedIn();
      }
      await refreshAttendance();
      onClose(true);
    } catch (err) {
      const isNetworkFailure =
        err instanceof ApiError &&
        (err.statusCode === 0 ||
          err.statusCode >= 500 ||
          err.code === 'NETWORK_OFFLINE' ||
          err.code === 'NETWORK_TIMEOUT');
      if (isNetworkFailure) {
        await offlineQueue.enqueuePhoto({
          userId: user?.id,
          kind: isCheckIn ? 'attendance_checkin' : 'attendance_checkout',
          photoUri,
          latitude: coords.lat,
          longitude: coords.lng,
          accuracy: coords.acc,
          isMock: coords.isMock,
          deviceTimestamp,
        });
        await refreshPendingSyncCount();
        Alert.alert(t(language, 'queuedPhotoBadge'), t(language, 'attendanceQueuedOffline'));
        onClose(true);
        return;
      }
      setSubmitError(err instanceof Error ? err.message : 'Upload failed.');
      setIsSubmitting(false);
    }
  };

  const role = resolveGuidanceRole(user?.roles, Boolean(user?.employee));
  const decision = evaluateGuidance({
    userId: user?.id,
    userRole: role,
    language,
    screen: 'camera',
    cameraState: isSubmitting ? 'submitting' : photoUri ? 'captured' : 'ready',
    isCheckInFlow: isCheckIn,
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => onClose(false)}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isCheckIn ? t(language, 'cameraTitleCheckIn') : t(language, 'cameraTitleCheckOut')}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* GPS Status */}
        <SurfaceCard style={styles.gpsCard}>
          <View style={styles.gpsRow}>
            <View
              style={[
                styles.gpsDot,
                {
                  backgroundColor: isLoadingGps
                    ? Colors.warning
                    : coords
                    ? Colors.success
                    : Colors.danger,
                },
              ]}
            />
            <Text style={styles.gpsText}>
              {isLoadingGps
                ? t(language, 'acquiringGps')
                : coords
                ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}  •  ±${Math.round(coords.acc)}m`
                : gpsError || t(language, 'gGpsOffText')}
            </Text>
            <TouchableOpacity onPress={fetchGps}>
              <Text style={styles.refreshLink}>{t(language, 'refreshBtn')}</Text>
            </TouchableOpacity>
          </View>
        </SurfaceCard>

        {/* Camera or Captured Photo Preview */}
        {!camPermission?.granted ? (
          <SurfaceCard style={styles.permCard}>
            <Text style={styles.permText}>{t(language, 'gPermCamText')}</Text>
            <TouchableOpacity onPress={requestCamPermission} style={styles.grantBtn}>
              <Text style={styles.btnText}>{t(language, 'grantBtn')}</Text>
            </TouchableOpacity>
          </SurfaceCard>
        ) : photoUri ? (
          <View style={styles.previewWrap}>
            <Image source={{ uri: photoUri }} style={styles.previewImg} />
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView ref={cameraRef} style={styles.camera} facing="front" mirror={true} />
          </View>
        )}

        {coords?.isMock ? (
          <View style={{ marginBottom: 12 }}>
            <NoticeStrip text={t(language, 'mockGpsWarning')} tone="warning" />
          </View>
        ) : null}

        {isCompressing ? (
          <View style={{ marginBottom: 12 }}>
            <NoticeStrip text={t(language, 'compressingPhoto')} tone="info" />
          </View>
        ) : null}

        {submitError ? (
          <View style={{ marginBottom: 12 }}>
            <NoticeStrip text={submitError} tone="danger" />
          </View>
        ) : null}

        {!photoUri ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleCapture}
            disabled={!camPermission?.granted}
            style={[
              styles.captureBtn,
              !isCheckIn && styles.captureCheckOutBtn,
              !camPermission?.granted && styles.disabled,
            ]}
          >
            <Text style={styles.btnText}>{t(language, 'captureBtn')}</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setPhotoUri(null)}
              disabled={isSubmitting}
              style={styles.retakeBtn}
            >
              <Text style={styles.retakeText}>{t(language, 'retakeBtn')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleConfirm}
              disabled={isSubmitting}
              style={[styles.confirmBtn, !isCheckIn && styles.confirmCheckOutBtn]}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.btnText}>
                  {isCheckIn ? t(language, 'confirmCheckIn') : t(language, 'confirmCheckOut')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {role !== 'supervisor' ? (
          <View style={{ marginTop: 14 }}>
            <NextStepGuidanceCard decision={decision} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    paddingRight: 12,
    paddingVertical: 2,
  },
  backText: {
    fontSize: 28,
    fontWeight: '400',
    color: Colors.textPrimary,
    lineHeight: 28,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  body: { padding: 16, paddingBottom: 32 },
  gpsCard: {
    padding: 12,
    marginBottom: 12,
  },
  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gpsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gpsText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  refreshLink: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
    marginLeft: 8,
  },
  permCard: {
    padding: 20,
    alignItems: 'center',
    marginBottom: 14,
  },
  permText: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 12,
    textAlign: 'center',
  },
  grantBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  cameraWrap: {
    height: 360,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  camera: { flex: 1 },
  previewWrap: {
    height: 360,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  previewImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  captureBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureCheckOutBtn: { backgroundColor: Colors.danger },
  disabled: { opacity: 0.5 },
  actionRow: { flexDirection: 'row', gap: 10 },
  retakeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  retakeText: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  confirmBtn: {
    flex: 2,
    backgroundColor: Colors.success,
    borderRadius: Radius.md,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCheckOutBtn: { backgroundColor: Colors.danger },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
