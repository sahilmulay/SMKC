import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { t } from '../i18n/translations';
import { Colors, Radius } from '../theme/tokens';

interface Props {
  title?: string;
  subtitle?: string;
  onRefresh?: () => void;
}

export function AppHeader({ title, subtitle, onRefresh }: Props) {
  const { language } = useApp();

  return (
    <View style={styles.container}>
      <Image
        source={require('../../assets/smkc-logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <View style={styles.titleWrap}>
        <Text style={styles.title} numberOfLines={1}>
          {title || t(language, 'appTitle')}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {onRefresh ? (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onRefresh}
          style={styles.refreshBtn}
          accessibilityLabel={t(language, 'refreshBtn')}
        >
          <Text style={styles.refreshText}>{t(language, 'refreshBtn')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  titleWrap: {
    flex: 1,
  },
  logo: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textMuted,
    marginTop: 1,
  },
  refreshBtn: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  refreshText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
});
