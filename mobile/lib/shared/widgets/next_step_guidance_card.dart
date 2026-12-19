import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/guidance/guidance_engine.dart';
import '../../core/guidance/voice_service.dart';
import '../../core/i18n/app_localizations.dart';
import '../../core/i18n/language_provider.dart';

class NextStepGuidanceCard extends ConsumerStatefulWidget {
  final GuidanceDecision decision;
  final bool showMuteControl;

  const NextStepGuidanceCard({
    super.key,
    required this.decision,
    this.showMuteControl = true,
  });

  @override
  ConsumerState<NextStepGuidanceCard> createState() =>
      _NextStepGuidanceCardState();
}

class _NextStepGuidanceCardState extends ConsumerState<NextStepGuidanceCard>
    with WidgetsBindingObserver {
  String? _lastEvaluatedToken;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _scheduleAutoSpeakIfNewToken();
  }

  @override
  void didUpdateWidget(covariant NextStepGuidanceCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.decision.stateToken != widget.decision.stateToken) {
      _scheduleAutoSpeakIfNewToken();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final notifier = ref.read(voiceServiceProvider.notifier);
    if (state == AppLifecycleState.resumed) {
      notifier.setAppForeground(true);
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.hidden) {
      notifier.setAppForeground(false);
    }
  }

  void _scheduleAutoSpeakIfNewToken() {
    final token = widget.decision.stateToken;
    if (_lastEvaluatedToken == token) return;
    _lastEvaluatedToken = token;

    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(voiceServiceProvider.notifier).maybeAutoSpeak(widget.decision);
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);
    final voiceState = ref.watch(voiceServiceProvider);
    final notifier = ref.read(voiceServiceProvider.notifier);

    final isPlayingThis = voiceState.isPlaying &&
        voiceState.activeStateToken == widget.decision.stateToken;
    final hasSpokenBefore = notifier.hasAlreadyAutoSpoken(widget.decision.stateToken);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFF93C5FD), width: 1.2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header: Step Title + Mute/Unmute Toggle
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(
                  Icons.assistant_direction_rounded,
                  size: 18,
                  color: Color(0xFF1D4ED8),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      l10n.get('guidanceCardHeader'),
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF1D4ED8),
                      ),
                    ),
                    Text(
                      widget.decision.stepTitle,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                  ],
                ),
              ),
              if (widget.showMuteControl)
                TextButton.icon(
                  onPressed: () => notifier.toggleMute(),
                  icon: Icon(
                    voiceState.isMuted
                        ? Icons.volume_off_rounded
                        : Icons.volume_up_rounded,
                    size: 16,
                    color: voiceState.isMuted
                        ? const Color(0xFF64748B)
                        : const Color(0xFF1D4ED8),
                  ),
                  label: Text(
                    voiceState.isMuted
                        ? l10n.get('voiceMuteLabel')
                        : l10n.get('voiceUnmuteLabel'),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: voiceState.isMuted
                          ? const Color(0xFF64748B)
                          : const Color(0xFF1D4ED8),
                    ),
                  ),
                  style: TextButton.styleFrom(
                    backgroundColor: voiceState.isMuted
                        ? const Color(0xFFF1F5F9)
                        : const Color(0xFFEFF6FF),
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 10),

          // Readable Localized Instruction Text
          Text(
            widget.decision.localizedText,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: Color(0xFF0F172A),
              height: 1.4,
            ),
          ),

          if (voiceState.errorKey != null) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(6),
                border: Border.all(color: const Color(0xFFFCD34D)),
              ),
              child: Text(
                l10n.get(voiceState.errorKey!),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF92400E),
                ),
              ),
            ),
          ],
          const SizedBox(height: 12),

          // Large Accessible Listen / Stop Button
          SizedBox(
            height: 44,
            child: ElevatedButton.icon(
              onPressed: () {
                if (isPlayingThis) {
                  notifier.stop();
                } else {
                  notifier.playDecision(widget.decision, isManual: true);
                }
              },
              icon: Icon(
                isPlayingThis ? Icons.stop_circle_rounded : Icons.volume_up_rounded,
                size: 20,
              ),
              label: Text(
                isPlayingThis
                    ? l10n.get('voiceStopBtn')
                    : (hasSpokenBefore
                        ? l10n.get('voiceReplayBtn')
                        : l10n.get('voiceListenBtn')),
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: isPlayingThis
                    ? const Color(0xFFB91C1C)
                    : const Color(0xFF1D4ED8),
                foregroundColor: Colors.white,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
