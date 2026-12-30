import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { apiClient } from '../api/client';
import { NoticeStrip, SurfaceCard } from '../components/UiPrimitives';
import { Colors, Radius } from '../theme/tokens';

interface Props {
  mode: 'before' | 'after';
  taskId?: string;
  existingTaskTitle?: string;
  onClose: (didSubmit: boolean) => void;
}

const QUICK_TITLES = [
  'Road Sweeping',
  'Drain Cleaning',
  'Garbage Collection',
  'Sanitation & Fogging',
];

export function TaskCameraScreen({ mode, taskId, existingTaskTitle, onClose }: Props) {
  const [camPermission, requestCamPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState(existingTaskTitle || '');
  const [notes, setNotes] = useState('');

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
        setGpsError('Location permission is required to tag work photos.');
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
      setGpsError('Unable to get GPS location. Please enable Location and retry.');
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

  const handleSubmit = async () => {
    if (!photoUri) return;
    if (!coords) {
      setSubmitError('Waiting for GPS coordinates. Tap Retry GPS if needed.');
      return;
    }

    if (mode === 'before' && !taskTitle.trim()) {
      setSubmitError('Please enter or select a work/task title.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    const deviceTimestamp = new Date().toISOString();

    try {
      if (mode === 'before') {
        await apiClient.submitBeforeTaskPhoto({
          photoUri,
          latitude: coords.lat,
          longitude: coords.lng,
          accuracy: coords.acc,
          taskTitle: taskTitle.trim(),
          taskNotes: notes.trim() || undefined,
          deviceTimestamp,
        });
      } else {
        if (!taskId) throw new Error('Missing task ID for After Work photo.');
        await apiClient.submitAfterTaskPhoto({
          taskId,
          photoUri,
          latitude: coords.lat,
          longitude: coords.lng,
          accuracy: coords.acc,
          afterNotes: notes.trim() || undefined,
          deviceTimestamp,
        });
      }
      onClose(true);
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to upload work photo. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBefore = mode === 'before';

  if (!camPermission) {
    return (
      <SafeAreaView style={styles.centerSafe}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </SafeAreaView>
    );
  }

  if (!camPermission.granted) {
    return (
      <SafeAreaView style={styles.centerSafe}>
        <SurfaceCard style={styles.permCard}>
          <Text style={styles.permTitle}>Camera Permission Required</Text>
          <Text style={styles.permDesc}>
            Please allow camera access to capture live Before & After work photos.
          </Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={requestCamPermission}>
            <Text style={styles.primaryBtnText}>Allow Camera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ghostBtn} onPress={() => onClose(false)}>
            <Text style={styles.ghostBtnText}>Cancel</Text>
          </TouchableOpacity>
        </SurfaceCard>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => onClose(false)} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>
          {isBefore ? 'Before Work Photo' : 'After Work Photo'}
        </Text>
        <TouchableOpacity
          onPress={() => setFacing((prev) => (prev === 'back' ? 'front' : 'back'))}
          style={styles.flipBtn}
        >
          <Text style={styles.flipBtnText}>Flip</Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {isBefore ? (
            <SurfaceCard style={styles.formCard}>
              <Text style={styles.fieldLabel}>Work / Task Title *</Text>
              <TextInput
                value={taskTitle}
                onChangeText={setTaskTitle}
                placeholder="e.g., Road Sweeping near Ward Chowk"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
                maxLength={200}
              />
              <View style={styles.chipRow}>
                {QUICK_TITLES.map((item) => {
                  const selected = taskTitle === item;
                  return (
                    <TouchableOpacity
                      key={item}
                      onPress={() => setTaskTitle(item)}
                      style={[styles.chip, selected && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </SurfaceCard>
          ) : (
            <SurfaceCard style={styles.formCard}>
              <Text style={styles.fieldLabel}>Completing Task</Text>
              <Text style={styles.taskTitleStatic}>{existingTaskTitle || 'Field Task'}</Text>
            </SurfaceCard>
          )}

          <View style={styles.cameraWrap}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.camera} resizeMode="cover" />
            ) : (
              <CameraView ref={cameraRef} style={styles.camera} facing={facing} />
            )}
          </View>

          <SurfaceCard style={styles.gpsCard}>
            {isLoadingGps ? (
              <View style={styles.gpsRow}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.gpsText}>Acquiring GPS location...</Text>
              </View>
            ) : gpsError ? (
              <View style={styles.gpsRow}>
                <Text style={[styles.gpsText, { color: Colors.danger, flex: 1 }]}>
                  {gpsError}
                </Text>
                <TouchableOpacity onPress={fetchGps}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : coords ? (
              <Text style={styles.gpsText}>
                GPS Locked: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} (±
                {Math.round(coords.acc)}m)
              </Text>
            ) : null}
          </SurfaceCard>

          <SurfaceCard style={styles.formCard}>
            <Text style={styles.fieldLabel}>
              {isBefore ? 'Before Work Notes (Optional)' : 'After Work Notes (Optional)'}
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder={
                isBefore
                  ? 'Describe condition before starting work...'
                  : 'Describe completed work...'
              }
              placeholderTextColor={Colors.textMuted}
              style={[styles.input, { minHeight: 64, textAlignVertical: 'top' }]}
              multiline
              maxLength={500}
            />
          </SurfaceCard>

          {submitError ? (
            <View style={{ marginTop: 10 }}>
              <NoticeStrip text={submitError} tone="danger" />
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            {!photoUri ? (
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={handleCapture}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  {isBefore ? 'Capture Before Photo' : 'Capture After Photo'}
                </Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.retakeBtn}
                  onPress={() => setPhotoUri(null)}
                  disabled={isSubmitting}
                >
                  <Text style={styles.retakeBtnText}>Retake</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitBtn, isSubmitting && { opacity: 0.6 }]}
                  onPress={handleSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {isBefore ? 'Submit Before Photo' : 'Submit After Photo'}
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.canvas },
  centerSafe: {
    flex: 1,
    backgroundColor: Colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { paddingVertical: 4, paddingRight: 8 },
  backBtnText: { fontSize: 14, fontWeight: '600', color: Colors.primary },
  topTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  flipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceSubtle,
  },
  flipBtnText: { fontSize: 12, fontWeight: '700', color: Colors.textPrimary },
  scroll: { padding: 16, paddingBottom: 32, gap: 12 },
  formCard: { padding: 14 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  taskTitleStatic: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  input: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primaryTint,
    borderColor: Colors.primary,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  chipTextActive: { color: Colors.primary },
  cameraWrap: {
    height: 300,
    borderRadius: Radius.md,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  camera: { flex: 1 },
  gpsCard: { padding: 12 },
  gpsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gpsText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  retryText: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  primaryBtn: {
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  retakeBtn: {
    flex: 1,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retakeBtnText: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  submitBtn: {
    flex: 2,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permCard: { padding: 20, width: '100%', gap: 12 },
  permTitle: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  permDesc: { fontSize: 14, color: Colors.textSecondary, lineHeight: 20 },
  ghostBtn: { alignItems: 'center', paddingVertical: 10 },
  ghostBtnText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
});
