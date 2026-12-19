import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Language Switcher */}
        <View style={styles.langRow}>
          {(['en', 'mr', 'kn'] as AppLang[]).map((code) => {
            const active = language === code;
            return (
              <TouchableOpacity
                key={code}
                onPress={() => setLanguage(code)}
                style={[styles.langBtn, active && styles.langBtnActive]}
              >
                <Text style={[styles.langText, active && styles.langTextActive]}>
                  {LANGUAGE_LABELS[code]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Brand Header */}
        <View style={styles.brandBox}>
          <Text style={styles.brandTitle}>{t(language, 'appTitle')}</Text>
          <Text style={styles.brandSub}>{t(language, 'municipality')}</Text>
        </View>

        {/* Visible Active Server URL / First-Launch Setup Trigger */}
        <TouchableOpacity
          onPress={() => {
            setServerError(null);
            setServerModalOpen(true);
          }}
          style={[styles.serverBox, !isServerSet && styles.serverBoxUnconfigured]}
        >
          <Text style={[styles.serverLabel, !isServerSet && styles.serverLabelWarn]}>
            {t(language, 'serverSettingsBtn')}
          </Text>
          <Text style={[styles.serverVal, !isServerSet && styles.serverValWarn]}>
            {isServerSet ? serverUrl : t(language, 'serverNotConfigured')}
          </Text>
        </TouchableOpacity>

        <NextStepGuidanceCard decision={decision} showMuteControl={false} />

        {(localError || authError) && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{localError || authError}</Text>
          </View>
        )}

        {/* Sign In Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t(language, 'signInTitle')}</Text>

          <Text style={styles.label}>{t(language, 'username')}</Text>
          <TextInput
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="emp_5"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />

          <Text style={styles.label}>{t(language, 'password')}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />

          <TouchableOpacity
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
        </View>
      </ScrollView>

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
              placeholderTextColor="#94A3B8"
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
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { padding: 16, paddingBottom: 32 },
  langRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  langBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  langBtnActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  langText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  langTextActive: { color: '#FFFFFF' },
  brandBox: { alignItems: 'center', marginBottom: 14 },
  brandTitle: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  brandSub: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 4 },
  serverBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    backgroundColor: '#F8FAFC',
  },
  serverBoxUnconfigured: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  serverLabel: { fontSize: 11, fontWeight: '700', color: '#475569' },
  serverLabelWarn: { color: '#92400E' },
  serverVal: { fontSize: 12, fontWeight: '600', color: '#0F172A', marginTop: 2 },
  serverValWarn: { color: '#B45309' },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { color: '#991B1B', fontSize: 12, fontWeight: '600' },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 6 },
  modalHint: { fontSize: 12, color: '#475569', lineHeight: 18, marginBottom: 12 },
  modalActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  saveBtn: {
    flex: 1,
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
