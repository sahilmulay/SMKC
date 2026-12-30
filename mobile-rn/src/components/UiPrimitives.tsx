import React from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radius } from '../theme/tokens';

export function SurfaceCard({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={onPress}
        style={[styles.card, style]}
      >
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export function StatusBadge({
  label,
  tone = 'neutral',
  showDot = false,
}: {
  label: string;
  tone?: BadgeTone;
  showDot?: boolean;
}) {
  const palette: Record<BadgeTone, { bg: string; border: string; text: string }> = {
    success: { bg: Colors.successBg, border: Colors.successBorder, text: Colors.success },
    warning: { bg: Colors.warningBg, border: Colors.warningBorder, text: Colors.warning },
    danger: { bg: Colors.dangerBg, border: Colors.dangerBorder, text: Colors.danger },
    info: { bg: Colors.primaryTint, border: '#C2D4E2', text: Colors.primary },
    neutral: { bg: Colors.surfaceSubtle, border: Colors.border, text: Colors.textSecondary },
  };
  const p = palette[tone];

  return (
    <View style={[styles.badge, { backgroundColor: p.bg, borderColor: p.border }]}>
      {showDot && <View style={[styles.badgeDot, { backgroundColor: p.text }]} />}
      <Text style={[styles.badgeText, { color: p.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (val: T) => void;
}) {
  return (
    <View style={styles.segmentWrap}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <TouchableOpacity
            key={opt.value}
            activeOpacity={0.8}
            onPress={() => onChange(opt.value)}
            style={[styles.segmentItem, active && styles.segmentItemActive]}
          >
            <Text
              style={[styles.segmentText, active && styles.segmentTextActive]}
              numberOfLines={1}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function InitialsAvatar({
  name,
  size = 44,
  tone = 'info',
}: {
  name: string;
  size?: number;
  tone?: 'info' | 'success';
}) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length === 0
      ? '?'
      : parts.length === 1
      ? parts[0].slice(0, 1).toUpperCase()
      : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();

  const isSuccess = tone === 'success';

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: isSuccess ? Colors.successBg : Colors.primaryTint,
        borderWidth: 1,
        borderColor: isSuccess ? Colors.successBorder : '#C2D4E2',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontSize: Math.round(size * 0.36),
          fontWeight: '700',
          color: isSuccess ? Colors.success : Colors.primary,
          letterSpacing: 0.3,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

export function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title.toUpperCase()}</Text>;
}

export function SettingsRow({
  label,
  value,
  sublabel,
  onPress,
  trailing,
  danger = false,
}: {
  label: string;
  value?: string;
  sublabel?: string;
  onPress?: () => void;
  trailing?: React.ReactNode;
  danger?: boolean;
}) {
  const inner = (
    <View style={styles.settingsRow}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.settingsLabel, danger && { color: Colors.danger }]}>
          {label}
        </Text>
        {sublabel ? <Text style={styles.settingsSub}>{sublabel}</Text> : null}
      </View>
      {value ? (
        <Text style={styles.settingsValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing ?? (onPress ? <Text style={styles.chevron}>›</Text> : null)}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
        {inner}
      </TouchableOpacity>
    );
  }
  return inner;
}

export function NoticeStrip({
  text,
  tone = 'warning',
}: {
  text: string;
  tone?: 'warning' | 'danger' | 'info';
}) {
  const palette = {
    warning: { bg: Colors.warningBg, border: Colors.warningBorder, text: Colors.warning },
    danger: { bg: Colors.dangerBg, border: Colors.dangerBorder, text: Colors.danger },
    info: { bg: Colors.primaryTint, border: '#C2D4E2', text: Colors.primary },
  }[tone];

  return (
    <View
      style={[
        styles.noticeStrip,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View style={[styles.noticeBar, { backgroundColor: palette.text }]} />
      <Text style={[styles.noticeText, { color: palette.text }]}>{text}</Text>
    </View>
  );
}

/** Minimal crisp geometric icons using pure RN Views (no external icon package needed). */
export function NavIcon({
  kind,
  active,
}: {
  kind: 'dashboard' | 'map' | 'photos' | 'team' | 'profile';
  active: boolean;
}) {
  const color = active ? Colors.primary : Colors.textMuted;

  if (kind === 'photos') {
    return (
      <View
        style={{
          width: 22,
          height: 17,
          borderRadius: 4,
          borderWidth: 1.8,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 2,
        }}
      >
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            borderWidth: 1.6,
            borderColor: color,
            backgroundColor: active ? color : 'transparent',
          }}
        />
      </View>
    );
  }

  if (kind === 'dashboard') {
    return (
      <View style={{ width: 20, height: 20, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={[styles.gridBox, { borderColor: color, backgroundColor: active ? color : 'transparent' }]} />
          <View style={[styles.gridBox, { borderColor: color }]} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={[styles.gridBox, { borderColor: color }]} />
          <View style={[styles.gridBox, { borderColor: color, backgroundColor: active ? color : 'transparent' }]} />
        </View>
      </View>
    );
  }

  if (kind === 'map') {
    return (
      <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            borderWidth: 2,
            borderColor: color,
            backgroundColor: active ? color : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: 4,
              height: 4,
              borderRadius: 2,
              backgroundColor: active ? '#FFFFFF' : color,
            }}
          />
        </View>
      </View>
    );
  }

  if (kind === 'team') {
    return (
      <View style={{ width: 22, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            borderWidth: 1.8,
            borderColor: color,
            marginBottom: 2,
          }}
        />
        <View
          style={{
            width: 16,
            height: 7,
            borderTopLeftRadius: 7,
            borderTopRightRadius: 7,
            borderWidth: 1.8,
            borderBottomWidth: 0,
            borderColor: color,
          }}
        />
      </View>
    );
  }

  // profile
  return (
    <View
      style={{
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 1.8,
        borderColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: color,
          marginBottom: 1.5,
        }}
      />
      <View
        style={{
          width: 10,
          height: 4,
          borderTopLeftRadius: 5,
          borderTopRightRadius: 5,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export interface BottomTabItem<T extends string> {
  key: T;
  label: string;
  icon: 'dashboard' | 'map' | 'photos' | 'team' | 'profile';
}

export function BottomTabBar<T extends string>({
  items,
  activeKey,
  onSelect,
}: {
  items: BottomTabItem<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.tabBar,
        { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <TouchableOpacity
            key={item.key}
            activeOpacity={0.75}
            onPress={() => onSelect(item.key)}
            style={styles.tabItem}
          >
            <View style={[styles.tabPill, active && styles.tabPillActive]}>
              <NavIcon kind={item.icon} active={active} />
            </View>
            <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
    gap: 6,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#E9ECEF',
    borderRadius: Radius.md,
    padding: 3,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: Radius.md - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentItemActive: {
    backgroundColor: Colors.surface,
    borderWidth: 0.8,
    borderColor: Colors.border,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 0.6,
    marginBottom: 8,
    marginLeft: 2,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 10,
  },
  settingsLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  settingsSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  settingsValue: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
    maxWidth: 150,
  },
  chevron: {
    fontSize: 20,
    color: Colors.textMuted,
    fontWeight: '500',
    lineHeight: 22,
  },
  noticeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  noticeBar: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  gridBox: {
    width: 8.5,
    height: 8.5,
    borderRadius: 2,
    borderWidth: 1.7,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  tabPillActive: {
    backgroundColor: Colors.primaryTint,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textMuted,
    marginTop: 3,
  },
  tabLabelActive: {
    fontWeight: '700',
    color: Colors.primary,
  },
});
