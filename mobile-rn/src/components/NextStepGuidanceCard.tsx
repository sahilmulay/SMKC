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
          activeOpacity={0.8}
          onPress={handlePress}
          style={[styles.listenPill, isPlaying && styles.stopPill]}
          accessibilityRole="button"
        >
          {isPlaying ? (
            <View style={styles.stopSquare} />
          ) : (
            <View style={styles.playTriangle} />
          )}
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
    justifyContent: 'center',
    width: '100%',
    minHeight: 48,
    backgroundColor: Colors.primaryTint,
    borderWidth: 1,
    borderColor: '#C2D4E2',
    borderRadius: Radius.md,
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 10,
  },
  stopPill: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },
  playTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderTopWidth: 7,
    borderBottomWidth: 7,
    borderLeftColor: Colors.primary,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  stopSquare: {
    width: 12,
    height: 12,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  listenText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  stopText: {
    color: '#FFFFFF',
  },
});
