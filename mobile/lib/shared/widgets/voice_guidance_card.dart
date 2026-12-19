import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/i18n/app_localizations.dart';
import '../../core/i18n/language_provider.dart';
import '../../core/voice/voice_guidance.dart';

class VoiceGuidanceCard extends ConsumerStatefulWidget {
  final VoiceContext contextType;

  const VoiceGuidanceCard({
    super.key,
    required this.contextType,
  });

  @override
  ConsumerState<VoiceGuidanceCard> createState() => _VoiceGuidanceCardState();
}

class _VoiceGuidanceCardState extends ConsumerState<VoiceGuidanceCard> {
  static const MethodChannel _audioChannel = MethodChannel('in.gov.smkc.geopresence/audio');

  bool _isPlaying = false;
  bool _hasPlayed = false;
  String? _playbackError;

  @override
  void initState() {
    super.initState();
    _audioChannel.setMethodCallHandler((call) async {
      if (!mounted) return;
      if (call.method == 'onCompleted' || call.method == 'onError') {
        setState(() {
          _isPlaying = false;
        });
      }
    });
  }

  @override
  void didUpdateWidget(covariant VoiceGuidanceCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.contextType != widget.contextType) {
      _stopAudio();
      _hasPlayed = false;
    }
  }

  @override
  void dispose() {
    _stopAudio(updateState: false);
    super.dispose();
  }

  Future<void> _stopAudio({bool updateState = true}) async {
    try {
      await _audioChannel.invokeMethod('stopAudio');
    } catch (_) {}
    if (updateState && mounted) {
      setState(() {
        _isPlaying = false;
      });
    }
  }

  Future<void> _togglePlay(VoiceAssetSpec spec) async {
    if (_isPlaying) {
      await _stopAudio();
      return;
    }
    if (spec.audioAssetPath == null) return;

    setState(() {
      _playbackError = null;
      _isPlaying = true;
      _hasPlayed = true;
    });

    try {
      await _audioChannel.invokeMethod('playAsset', {'assetPath': spec.audioAssetPath});
    } catch (e) {
      if (mounted) {
        setState(() {
          _isPlaying = false;
          _playbackError = 'Audio playback unavailable: $e';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);
    final spec = VoiceManifest.resolve(lang, widget.contextType);
    final hasAudio = spec.audioAssetPath != null;

    return Semantics(
      container: true,
      label: '${l10n.get('listenTitle')}. ${spec.text}',
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: const Color(0xFFEFF6FF), // Plain soft blue
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: const Color(0xFFBFDBFE)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: const BoxDecoration(
                    color: Color(0xFFDBEAFE),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    _isPlaying ? Icons.volume_up_rounded : Icons.volume_down_rounded,
                    color: const Color(0xFF1E40AF),
                    size: 24,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        l10n.get('listenTitle'),
                        style: const TextStyle(
                          color: Color(0xFF0F172A),
                          fontSize: 14,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        spec.text,
                        style: const TextStyle(
                          color: Color(0xFF1E293B),
                          fontSize: 12,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
                if (hasAudio) ...[
                  const SizedBox(width: 10),
                  SizedBox(
                    height: 44,
                    child: ElevatedButton.icon(
                      onPressed: () => _togglePlay(spec),
                      icon: Icon(
                        _isPlaying
                            ? Icons.stop_rounded
                            : _hasPlayed
                                ? Icons.replay_rounded
                                : Icons.volume_up_rounded,
                        size: 18,
                      ),
                      label: Text(
                        _isPlaying
                            ? l10n.get('stopBtn')
                            : _hasPlayed
                                ? l10n.get('replayBtn')
                                : l10n.get('listenBtn'),
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _isPlaying ? const Color(0xFFB91C1C) : const Color(0xFF1D4ED8),
                        foregroundColor: Colors.white,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                    ),
                  ),
                ],
              ],
            ),
            if (!hasAudio)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  '${l10n.get('audioUnavailable')} (${spec.expectedAssetName})',
                  style: const TextStyle(
                    color: Color(0xFF92400E),
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            if (_playbackError != null)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  _playbackError!,
                  style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 11),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
