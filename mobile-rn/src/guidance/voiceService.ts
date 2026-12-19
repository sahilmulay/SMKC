import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { GuidanceDecision } from './guidanceEngine';

const AUDIO_MODULES: Record<string, number> = {
  login_en: require('../../assets/audio/login_en.mp3'),
  login_mr: require('../../assets/audio/login_mr.mp3'),
  login_kn: require('../../assets/audio/login_kn.mp3'),
  permissions_en: require('../../assets/audio/permissions_en.mp3'),
  permissions_mr: require('../../assets/audio/permissions_mr.mp3'),
  permissions_kn: require('../../assets/audio/permissions_kn.mp3'),
  checkin_en: require('../../assets/audio/checkin_en.mp3'),
  checkin_mr: require('../../assets/audio/checkin_mr.mp3'),
  checkin_kn: require('../../assets/audio/checkin_kn.mp3'),
  active_duty_en: require('../../assets/audio/active_duty_en.mp3'),
  startwork_mr: require('../../assets/audio/startwork_mr.mp3'),
  active_duty_kn: require('../../assets/audio/active_duty_kn.mp3'),
  checkout_en: require('../../assets/audio/checkout_en.mp3'),
  checkout_mr: require('../../assets/audio/checkout_mr.mp3'),
  checkout_kn: require('../../assets/audio/checkout_kn.mp3'),
  done_en: require('../../assets/audio/done_en.mp3'),
  done_mr: require('../../assets/audio/done_mr.mp3'),
  done_kn: require('../../assets/audio/done_kn.mp3'),
  non_field_en: require('../../assets/audio/non_field_en.mp3'),
  non_field_mr: require('../../assets/audio/non_field_mr.mp3'),
  non_field_kn: require('../../assets/audio/non_field_kn.mp3'),
};

export type VoiceOutcome = 'played_asset' | 'played_tts' | 'tts_unavailable' | 'failed';

class VoicePlayerService {
  private player: AudioPlayer | null = null;
  private spokenTokens = new Set<string>();

  hasSpoken(token: string): boolean {
    return this.spokenTokens.has(token);
  }

  markSpoken(token: string): void {
    this.spokenTokens.add(token);
  }

  clearSpoken(): void {
    this.spokenTokens.clear();
  }

  async stop(): Promise<void> {
    try {
      await Speech.stop();
    } catch {
      // ignore
    }
    if (this.player) {
      try {
        this.player.pause();
        this.player.remove();
      } catch {
        // ignore
      }
      this.player = null;
    }
  }

  async isTtsLocaleSupported(localeTag: string): Promise<boolean> {
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const targetPrefix = localeTag.split('-')[0].toLowerCase();
      return voices.some((v) => v.language.toLowerCase().startsWith(targetPrefix));
    } catch {
      return false;
    }
  }

  async playDecision(
    decision: GuidanceDecision,
    onDone: () => void
  ): Promise<VoiceOutcome> {
    await this.stop();
    this.spokenTokens.add(decision.stateToken);

    // 1. Prefer bundled MP3 recording when available
    if (decision.audioAssetKey && AUDIO_MODULES[decision.audioAssetKey]) {
      try {
        const player = createAudioPlayer(AUDIO_MODULES[decision.audioAssetKey]);
        this.player = player;
        const sub = player.addListener('playbackStatusUpdate', (status) => {
          if (status.didJustFinish) {
            sub.remove();
            onDone();
          }
        });
        player.play();
        return 'played_asset';
      } catch {
        // Fall through to strict locale-checked TTS
      }
    }

    // 2. Strict locale-checked TTS (never silently speak English when MR/KN selected)
    const available = await this.isTtsLocaleSupported(decision.ttsLocaleTag);
    if (!available) {
      onDone();
      return 'tts_unavailable';
    }

    try {
      Speech.speak(decision.localizedText, {
        language: decision.ttsLocaleTag,
        rate: 0.95,
        onDone,
        onStopped: onDone,
        onError: onDone,
      });
      return 'played_tts';
    } catch {
      onDone();
      return 'failed';
    }
  }
}

export const voiceService = new VoicePlayerService();
