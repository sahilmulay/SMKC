import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { GuidanceDecision } from '../guidance/guidanceEngine';
import { voiceService } from '../guidance/voiceService';
import { useApp } from '../context/AppContext';
import { t } from '../i18n/translations';
import { Colors, Radius } from '../theme/tokens';

interface Props {
  decision: GuidanceDecision;
  showMuteControl?: boolean;
}

export function NextStepGuidanceCard({ decision, showMuteControl = true }: Props) {
  const { language, isMuted, toggleMute } = useApp();
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceWarning, setVoiceWarning] = useState<string | null>(null);
  const appStateRef = useRef(AppState.currentState);
  const lastTokenRef = useRef<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      if (nextState !== 'active') {
        voiceService.stop().catch(() => undefined);
        setIsPlaying(false);
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (lastTokenRef.current === decision.stateToken) return;
    lastTokenRef.current = decision.stateToken;
    setVoiceWarning(null);

    if (
      decision.shouldAutoSpeakOnce &&
      !isMuted &&
      appStateRef.current === 'active' &&
      !voiceService.hasSpoken(decision.stateToken)
    ) {
      setIsPlaying(true);
      voiceService
        .playDecision(decision, () => setIsPlaying(false))
        .then((outcome) => {
          if (outcome === 'tts_unavailable' || outcome === 'failed') {
            setIsPlaying(false);
            setVoiceWarning(t(language, 'voiceUnavailableMsg'));
          }
        });
    }
  }, [decision, isMuted, language]);

  const handlePress = async () => {
    if (isPlaying) {
      await voiceService.stop();
      setIsPlaying(false);
      return;
    }
    setVoiceWarning(null);
    setIsPlaying(true);
    const outcome = await voiceService.playDecision(decision, () => setIsPlaying(false));
    if (outcome === 'tts_unavailable' || outcome === 'failed') {
      setIsPlaying(false);
      setVoiceWarning(t(language, 'voiceUnavailableMsg'));
    }
  };

  const hasSpokenBefore = voiceService.hasSpoken(decision.stateToken);

  return (
    <View style={styles.card}>
      <View style={styles.accentBar} />
      <View style={styles.content}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>{t(language, 'guidanceCardHeader')}</Text>
            <Text style={styles.title}>{decision.stepTitle}</Text>
          </View>
          {showMuteControl && (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={toggleMute}
              style={[styles.muteChip, isMuted && styles.muteChipMuted]}
              accessibilityRole="button"
            >
              <Text style={[styles.muteText, isMuted && styles.muteTextMuted]}>
                {isMuted ? t(language, 'voiceMuteLabel') : t(language, 'voiceUnmuteLabel')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.body}>{decision.localizedText}</Text>

        {voiceWarning && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>{voiceWarning}</Text>
          </View>
        )}

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={handlePress}
          style={[styles.listenPill, isPlaying && styles.stopPill]}
          accessibilityRole="button"
        >
          <View style={[styles.playTriangle, isPlaying && styles.stopSquare]} />
          <Text style={[styles.listenText, isPlaying && styles.stopText]}>
            {isPlaying
              ? t(language, 'voiceStopBtn')
              : hasSpokenBefore
              ? t(language, 'voiceReplayBtn')
              : t(language, 'voiceListenBtn')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  accentBar: {
    width: 4,
    backgroundColor: Colors.primary,
  },
  content: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  muteChip: {
    backgroundColor: Colors.primaryTint,
    borderRadius: Radius.sm,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#C2D4E2',
  },
  muteChipMuted: {
    backgroundColor: Colors.surfaceSubtle,
    borderColor: Colors.border,
  },
  muteText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primary,
  },
  muteTextMuted: {
    color: Colors.textMuted,
  },
  body: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
    marginTop: 5,
    marginBottom: 10,
  },
  warningBox: {
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
    borderRadius: Radius.sm,
    padding: 8,
    marginBottom: 10,
  },
  warningText: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.warning,
  },
  listenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: Colors.primaryTint,
    borderWidth: 1,
    borderColor: '#C2D4E2',
    borderRadius: Radius.sm + 2,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 7,
  },
  stopPill: {
    backgroundColor: Colors.dangerBg,
    borderColor: Colors.dangerBorder,
  },
  playTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftColor: Colors.primary,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  stopSquare: {
    width: 8,
    height: 8,
    borderWidth: 0,
    backgroundColor: Colors.danger,
  },
  listenText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  stopText: {
    color: Colors.danger,
  },
});
