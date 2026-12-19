import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { GuidanceDecision } from '../guidance/guidanceEngine';
import { voiceService } from '../guidance/voiceService';
import { useApp } from '../context/AppContext';
import { t } from '../i18n/translations';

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
      <View style={styles.headerRow}>
        <View style={styles.headerTextWrap}>
          <Text style={styles.kicker}>{t(language, 'guidanceCardHeader')}</Text>
          <Text style={styles.title}>{decision.stepTitle}</Text>
        </View>
        {showMuteControl && (
          <TouchableOpacity
            onPress={toggleMute}
            style={[styles.muteBtn, isMuted ? styles.muteBtnMuted : styles.muteBtnActive]}
            accessibilityRole="button"
          >
            <Text style={[styles.muteText, isMuted ? styles.muteTextMuted : styles.muteTextActive]}>
              {isMuted ? `🔇 ${t(language, 'voiceMuteLabel')}` : `🔊 ${t(language, 'voiceUnmuteLabel')}`}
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
        onPress={handlePress}
        style={[styles.listenBtn, isPlaying && styles.stopBtn]}
        accessibilityRole="button"
      >
        <Text style={styles.listenBtnText}>
          {isPlaying
            ? `■  ${t(language, 'voiceStopBtn')}`
            : `🔊  ${hasSpokenBefore ? t(language, 'voiceReplayBtn') : t(language, 'voiceListenBtn')}`}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    padding: 14,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTextWrap: {
    flex: 1,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  muteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  muteBtnActive: {
    backgroundColor: '#EFF6FF',
  },
  muteBtnMuted: {
    backgroundColor: '#F1F5F9',
  },
  muteText: {
    fontSize: 11,
    fontWeight: '700',
  },
  muteTextActive: {
    color: '#1D4ED8',
  },
  muteTextMuted: {
    color: '#64748B',
  },
  body: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 20,
    marginTop: 10,
    marginBottom: 12,
  },
  warningBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 8,
    padding: 8,
    marginBottom: 10,
  },
  warningText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#92400E',
  },
  listenBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtn: {
    backgroundColor: '#B91C1C',
  },
  listenBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
