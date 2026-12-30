import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { AppConfig } from '../config/appConfig';
import { AppLang, LANGUAGE_LABELS, t } from '../i18n/translations';
import { evaluateGuidance } from '../guidance/guidanceEngine';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import {
  NoticeStrip,
  SegmentedControl,
  SurfaceCard,
} from '../components/UiPrimitives';
import { Colors, Radius } from '../theme/tokens';

export function LoginScreen() {
  const {
    language,
    setLanguage,
    login,
    isLoadingAuth,
    authError,
    serverUrl,
    updateServerUrl,
    resetServerUrl,
  } = useApp();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [serverInput, setServerInput] = useState(serverUrl);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    setServerInput(serverUrl);
  }, [serverUrl]);

  const handleLogin = async () => {
    setLocalError(null);
    if (!serverUrl) {
      setLocalError(t(language, 'serverNotConfigured'));
      setServerModalOpen(true);
      return;
    }
    if (!username.trim() || !password) {
      setLocalError(t(language, 'enterCredentials'));
      return;
    }
    await login(username, password);
  };

  const handleSaveServer = async () => {
    setServerError(null);
    try {
      await updateServerUrl(serverInput);
      setServerModalOpen(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Invalid URL');
    }
  };

  const decision = evaluateGuidance({
    userRole: 'unauthenticated',
    language,
    screen: 'login',
  });

  const isServerSet = Boolean(serverUrl);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <SegmentedControl<AppLang>
            value={language}
            onChange={setLanguage}
            options={(['en', 'mr', 'kn'] as AppLang[]).map((code) => ({
              value: code,
              label: LANGUAGE_LABELS[code],
            }))}
          />

          {/* Centered Official SMKC Logo & Municipal Header */}
          <View style={styles.brandCenter}>
            <View style={styles.logoFrame}>
              <Image
                source={require('../../assets/smkc-logo.jpg')}
                style={styles.logoImage}
                resizeMode="contain"
                accessibilityLabel="Sangli Miraj Kupwad Municipal Corporation Logo"
              />
            </View>
            <Text style={styles.brandTitle}>{t(language, 'appTitle')}</Text>
            <Text style={styles.brandSub}>{t(language, 'municipality')}</Text>
          </View>

        {!isServerSet && (
          <View style={{ marginBottom: 14 }}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                setServerError(null);
                setServerModalOpen(true);
              }}
            >
              <NoticeStrip text={t(language, 'serverNotConfigured')} tone="warning" />
            </TouchableOpacity>
          </View>
        )}

        {(localError || authError) && (
          <View style={{ marginBottom: 14 }}>
            <NoticeStrip text={localError || authError || ''} tone="danger" />
          </View>
        )}

        {/* Main Sign In Card */}
        <SurfaceCard style={styles.formCard}>
          <Text style={styles.cardTitle}>{t(language, 'signInTitle')}</Text>
          <Text style={styles.cardSub}>{t(language, 'autoSavedHint')}</Text>

          <Text style={styles.label}>{t(language, 'username')}</Text>
          <TextInput
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="emp_rahul"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.label}>{t(language, 'password')}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
          />

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleLogin}
            disabled={isLoadingAuth}
            style={[styles.primaryBtn, isLoadingAuth && styles.btnDisabled]}
          >
            {isLoadingAuth ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>{t(language, 'signInBtn')}</Text>
            )}
          </TouchableOpacity>
        </SurfaceCard>

        <View style={{ marginTop: 14 }}>
          <NextStepGuidanceCard decision={decision} showMuteControl={false} />
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => {
            setServerError(null);
            setServerModalOpen(true);
          }}
          style={styles.serverFooter}
        >
            <Text style={styles.serverFooterText} numberOfLines={1}>
              {t(language, 'serverSettingsBtn')}: {isServerSet ? serverUrl : t(language, 'serverNotConfigured')}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Server Settings Modal */}
      <Modal visible={serverModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t(language, 'serverSettingsTitle')}</Text>
            <Text style={styles.modalHint}>{t(language, 'serverSetupHint')}</Text>

            <Text style={styles.label}>{t(language, 'serverUrlLabel')}</Text>
            <TextInput
              value={serverInput}
              onChangeText={setServerInput}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={AppConfig.placeholderUrl}
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            {serverError && <Text style={styles.errorText}>{serverError}</Text>}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setServerModalOpen(false)}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>{t(language, 'cancelBtn')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  await resetServerUrl();
                  setServerInput('');
                  setServerError(null);
                }}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>{t(language, 'resetServerBtn')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveServer} style={styles.saveBtn}>
                <Text style={styles.primaryBtnText}>{t(language, 'saveServerBtn')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.successBg },
  scroll: { padding: 20, paddingBottom: 120 },
  brandCenter: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
  },
  logoFrame: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 10,
  },
  logoImage: {
    width: 82,
    height: 82,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  brandSub: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 3,
    textAlign: 'center',
  },
  formCard: { padding: 20 },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cardSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 3,
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceSubtle,
    marginBottom: 14,
  },
  primaryBtn: {
    backgroundColor: Colors.success,
    borderRadius: Radius.md,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  serverFooter: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 8,
  },
  serverFooterText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  errorText: { color: Colors.danger, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 6 },
  modalHint: { fontSize: 12, color: Colors.textSecondary, lineHeight: 18, marginBottom: 14 },
  modalActions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 12, fontWeight: '600', color: Colors.textPrimary },
  saveBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
