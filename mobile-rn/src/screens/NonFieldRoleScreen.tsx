import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { NextStepGuidanceCard } from '../components/NextStepGuidanceCard';
import { evaluateGuidance } from '../guidance/guidanceEngine';
import { t } from '../i18n/translations';

export function NonFieldRoleScreen() {
  const { user, language, logout } = useApp();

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
        <View style={styles.card}>
          <Text style={styles.name}>{user?.fullName || user?.username || ''}</Text>
          <Text style={styles.role}>{user?.roles?.join(', ') || ''}</Text>
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{t(language, 'nonFieldBanner')}</Text>
          </View>
        </View>

        <NextStepGuidanceCard decision={decision} showMuteControl={false} />

        <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>{t(language, 'logoutBtn')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { padding: 16 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  name: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  role: { fontSize: 12, fontWeight: '700', color: '#1D4ED8', marginTop: 4, marginBottom: 12 },
  infoBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 12,
  },
  infoText: { fontSize: 13, color: '#334155', lineHeight: 19 },
  logoutBtn: {
    backgroundColor: '#DC2626',
    borderRadius: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
