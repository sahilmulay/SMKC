import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { apiClient } from '../api/client';
import { evaluateGuidance, resolveGuidanceRole } from '../guidance/guidanceEngine';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import { t } from '../i18n/translations';

interface Props {
  isCheckIn: boolean;
  onClose: (didSubmit: boolean) => void;
}

export function CameraCaptureScreen({ isCheckIn, onClose }: Props) {
  const { user, language, refreshAttendance, markJustCheckedIn } = useApp();
  const [camPermission, requestCamPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isLoadingGps, setIsLoadingGps] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        acc: pos.coords.accuracy ?? 25,
      });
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
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      if (photo?.uri) {
        setPhotoUri(photo.uri);
        setSubmitError(null);
      }
    } catch {
      setSubmitError('Camera capture failed. Please retry.');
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
    try {
      await apiClient.submitAttendancePhoto({
        isCheckIn,
        photoUri,
        latitude: coords.lat,
        longitude: coords.lng,
        accuracy: coords.acc,
      });
      if (isCheckIn) {
        markJustCheckedIn();
      }
      await refreshAttendance();
      onClose(true);
    } catch (err) {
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
        <TouchableOpacity onPress={() => onClose(false)} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isCheckIn ? t(language, 'cameraTitleCheckIn') : t(language, 'cameraTitleCheckOut')}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <NextStepGuidanceCard decision={decision} />

        {/* GPS Status */}
        <View style={styles.gpsBox}>
          <Text style={styles.gpsText}>
            {isLoadingGps
              ? t(language, 'acquiringGps')
              : coords
              ? `GPS: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} (±${Math.round(coords.acc)}m)`
              : gpsError || t(language, 'gGpsOffText')}
          </Text>
          <TouchableOpacity onPress={fetchGps}>
            <Text style={styles.refreshLink}>{t(language, 'refreshBtn')}</Text>
          </TouchableOpacity>
        </View>

        {/* Camera or Captured Photo Preview */}
        {!camPermission?.granted ? (
          <View style={styles.permBox}>
            <Text style={styles.permText}>{t(language, 'gPermCamText')}</Text>
            <TouchableOpacity onPress={requestCamPermission} style={styles.grantBtn}>
              <Text style={styles.btnText}>{t(language, 'grantBtn')}</Text>
            </TouchableOpacity>
          </View>
        ) : photoUri ? (
          <View style={styles.previewWrap}>
            <Image source={{ uri: photoUri }} style={styles.previewImg} />
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView ref={cameraRef} style={styles.camera} facing="front" />
          </View>
        )}

        {submitError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{submitError}</Text>
          </View>
        )}

        {!photoUri ? (
          <TouchableOpacity
            onPress={handleCapture}
            disabled={!camPermission?.granted}
            style={[styles.captureBtn, !camPermission?.granted && styles.disabled]}
          >
            <Text style={styles.btnText}>{t(language, 'captureBtn')}</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.actionRow}>
            <TouchableOpacity
              onPress={() => setPhotoUri(null)}
              disabled={isSubmitting}
              style={styles.retakeBtn}
            >
              <Text style={styles.retakeText}>{t(language, 'retakeBtn')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: { paddingRight: 12 },
  backText: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  body: { padding: 16, paddingBottom: 32 },
  gpsBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  gpsText: { fontSize: 12, fontWeight: '600', color: '#0F172A', flex: 1 },
  refreshLink: { fontSize: 12, fontWeight: '700', color: '#1D4ED8', marginLeft: 8 },
  permBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    marginBottom: 12,
  },
  permText: { fontSize: 13, color: '#334155', marginBottom: 12, textAlign: 'center' },
  grantBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  cameraWrap: {
    height: 340,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000000',
    marginBottom: 14,
  },
  camera: { flex: 1 },
  previewWrap: {
    height: 340,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 14,
  },
  previewImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { fontSize: 12, fontWeight: '600', color: '#991B1B' },
  captureBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
  actionRow: { flexDirection: 'row', gap: 10 },
  retakeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  retakeText: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  confirmBtn: {
    flex: 2,
    backgroundColor: '#15803D',
    borderRadius: 10,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCheckOutBtn: { backgroundColor: '#B91C1C' },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
