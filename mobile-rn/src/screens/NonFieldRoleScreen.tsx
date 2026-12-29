import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import {
  InitialsAvatar,
  SegmentedControl,
  StatusBadge,
  SurfaceCard,
} from '../components/UiPrimitives';
import { evaluateGuidance } from '../guidance/guidanceEngine';
import { AppLang, LANGUAGE_LABELS, t } from '../i18n/translations';
import { Colors, Radius } from '../theme/tokens';

export function NonFieldRoleScreen() {
  const { user, language, setLanguage, logout } = useApp();
  const fullName = user?.fullName || user?.username || 'User';

  const decision = evaluateGuidance({
    userId: user?.id,
    userRole: 'nonFieldRole',
    language,
    screen: 'nonFieldRole',
  });

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.scroll}>
        <SegmentedControl<AppLang>
          value={language}
          onChange={setLanguage}
          options={(['en', 'mr', 'kn'] as AppLang[]).map((code) => ({
            value: code,
            label: LANGUAGE_LABELS[code],
          }))}
        />

        <SurfaceCard style={styles.card}>
          <View style={styles.topRow}>
            <InitialsAvatar name={fullName} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{fullName}</Text>
              <View style={{ marginTop: 4 }}>
                <StatusBadge label={user?.roles?.join(', ') || ''} tone="info" />
              </View>
            </View>
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{t(language, 'nonFieldBanner')}</Text>
          </View>
        </SurfaceCard>

        <View style={{ marginTop: 14 }}>
          <NextStepGuidanceCard decision={decision} showMuteControl={false} />
        </View>

        <TouchableOpacity activeOpacity={0.8} onPress={logout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>{t(language, 'logoutBtn')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.canvas },
  scroll: { padding: 16, paddingBottom: 32 },
  card: { marginTop: 16, padding: 18 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  name: { fontSize: 17, fontWeight: '700', color: Colors.textPrimary },
  infoBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
  },
  infoText: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  logoutBtn: {
    marginTop: 18,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    borderRadius: Radius.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: { color: Colors.danger, fontSize: 14, fontWeight: '700' },
});
