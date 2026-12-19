import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../features/authentication/providers/auth_provider.dart';
import 'guidance_engine.dart';

enum VoicePlaybackOutcome {
  playedAsset,
  playedTts,
  ttsUnavailable,
  failed,
}

abstract class VoiceAudioBackend {
  Future<bool> playAsset(String assetPath);
  Future<bool> isTtsAvailable(String localeTag);
  Future<bool> speakTts(String text, String localeTag);
  Future<void> stop();
  void setCompletionListener(void Function() onCompleteOrError);
}

class MethodChannelVoiceBackend implements VoiceAudioBackend {
  static const MethodChannel _channel = MethodChannel('in.gov.smkc.geopresence/audio');

  @override
  void setCompletionListener(void Function() onCompleteOrError) {
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'onCompleted' || call.method == 'onError') {
        onCompleteOrError();
      }
    });
  }

  @override
  Future<bool> playAsset(String assetPath) async {
    try {
      await _channel.invokeMethod('playAsset', {'assetPath': assetPath});
      return true;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> isTtsAvailable(String localeTag) async {
    try {
      final res = await _channel.invokeMethod<bool>(
        'isTtsLanguageAvailable',
        {'localeTag': localeTag},
      );
      return res == true;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> speakTts(String text, String localeTag) async {
    try {
      final res = await _channel.invokeMethod<bool>(
        'speakTts',
        {'text': text, 'localeTag': localeTag},
      );
      return res == true;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<void> stop() async {
    try {
      await _channel.invokeMethod('stopAudio');
    } catch (_) {}
  }
}

class VoiceServiceState {
  final bool isPlaying;
  final bool isMuted;
  final String? activeStateToken;
  final String? errorKey;
  final bool appInForeground;

  const VoiceServiceState({
    this.isPlaying = false,
    this.isMuted = false,
    this.activeStateToken,
    this.errorKey,
    this.appInForeground = true,
  });

  VoiceServiceState copyWith({
    bool? isPlaying,
    bool? isMuted,
    String? activeStateToken,
    String? errorKey,
    bool clearError = false,
    bool? appInForeground,
  }) {
    return VoiceServiceState(
      isPlaying: isPlaying ?? this.isPlaying,
      isMuted: isMuted ?? this.isMuted,
      activeStateToken: activeStateToken ?? this.activeStateToken,
      errorKey: clearError ? null : (errorKey ?? this.errorKey),
      appInForeground: appInForeground ?? this.appInForeground,
    );
  }
}

class VoiceServiceNotifier extends StateNotifier<VoiceServiceState> {
  final VoiceAudioBackend _backend;
  final Set<String> _spokenTokens = <String>{};
  String _userScope = 'anon';

  VoiceServiceNotifier({VoiceAudioBackend? backend})
      : _backend = backend ?? MethodChannelVoiceBackend(),
        super(const VoiceServiceState()) {
    _backend.setCompletionListener(() {
      if (mounted) {
        state = state.copyWith(isPlaying: false);
      }
    });
  }

  String _mutePrefKey(String scope) => 'smkc_voice_muted_$scope';

  Future<void> syncAccount(String? userId) async {
    final nextScope = (userId == null || userId.isEmpty) ? 'anon' : userId;
    if (nextScope != _userScope) {
      _userScope = nextScope;
      _spokenTokens.clear();
      await stop();
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      final muted = prefs.getBool(_mutePrefKey(_userScope)) ?? false;
      if (mounted) {
        state = state.copyWith(isMuted: muted, clearError: true);
      }
    } catch (_) {}
  }

  Future<void> clearSession() async {
    _spokenTokens.clear();
    _userScope = 'anon';
    await stop();
    if (mounted) {
      state = const VoiceServiceState();
    }
  }

  void setAppForeground(bool inForeground) {
    if (!inForeground && state.isPlaying) {
      stop();
    }
    state = state.copyWith(appInForeground: inForeground);
  }

  Future<void> toggleMute() async {
    final nextMuted = !state.isMuted;
    if (nextMuted) {
      await stop();
    }
    state = state.copyWith(isMuted: nextMuted, clearError: true);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_mutePrefKey(_userScope), nextMuted);
    } catch (_) {}
  }

  bool hasAlreadyAutoSpoken(String stateToken) => _spokenTokens.contains(stateToken);

  /// Auto-speaks ONLY once per meaningful stateToken when unmuted and in foreground.
  Future<VoicePlaybackOutcome?> maybeAutoSpeak(GuidanceDecision decision) async {
    if (!decision.shouldAutoSpeakOnce) return null;
    if (state.isMuted || !state.appInForeground) return null;
    if (_spokenTokens.contains(decision.stateToken)) return null;

    _spokenTokens.add(decision.stateToken);
    return playDecision(decision, isManual: false);
  }

  Future<VoicePlaybackOutcome> playDecision(
    GuidanceDecision decision, {
    bool isManual = true,
  }) async {
    if (isManual) {
      _spokenTokens.add(decision.stateToken);
    }

    state = state.copyWith(
      isPlaying: true,
      activeStateToken: decision.stateToken,
      clearError: true,
    );

    // 1. Prefer bundled recording when present (e.g. Marathi/English/Kannada recorded prompts)
    if (decision.audioAssetPath != null) {
      final ok = await _backend.playAsset(decision.audioAssetPath!);
      if (ok) {
        return VoicePlaybackOutcome.playedAsset;
      }
    }

    // 2. Fall back to strict on-device TTS for the exact selected locale (never English for MR/KN!)
    final ttsReady = await _backend.isTtsAvailable(decision.ttsLocaleTag);
    if (!ttsReady) {
      if (mounted) {
        state = state.copyWith(
          isPlaying: false,
          errorKey: 'voiceUnavailableMsg',
        );
      }
      return VoicePlaybackOutcome.ttsUnavailable;
    }

    final spoke = await _backend.speakTts(decision.localizedText, decision.ttsLocaleTag);
    if (!spoke) {
      if (mounted) {
        state = state.copyWith(
          isPlaying: false,
          errorKey: 'voicePlaybackFailed',
        );
      }
      return VoicePlaybackOutcome.failed;
    }

    return VoicePlaybackOutcome.playedTts;
  }

  Future<void> stop() async {
    await _backend.stop();
    if (mounted) {
      state = state.copyWith(isPlaying: false);
    }
  }
}

final voiceServiceProvider =
    StateNotifierProvider<VoiceServiceNotifier, VoiceServiceState>((ref) {
  final notifier = VoiceServiceNotifier();
  final authState = ref.watch(authProvider);
  final userId = authState.user?['id']?.toString();
  if (!authState.isAuthenticated) {
    notifier.clearSession();
  } else {
    notifier.syncAccount(userId);
  }
  return notifier;
});
