import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/guidance/guidance_engine.dart';
import '../../core/guidance/voice_service.dart';
import '../../core/i18n/app_localizations.dart';
import '../../core/i18n/language_provider.dart';
import '../../core/theme/app_theme.dart';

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
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(width: 4, color: AppColors.primary),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                l10n.get('guidanceCardHeader').toUpperCase(),
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primary,
                                  letterSpacing: 0.5,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                widget.decision.stepTitle,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (widget.showMuteControl)
                          IconButton(
                            onPressed: () => notifier.toggleMute(),
                            tooltip: voiceState.isMuted
                                ? l10n.get('voiceUnmuteLabel')
                                : l10n.get('voiceMuteLabel'),
                            visualDensity: VisualDensity.compact,
                            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                            padding: EdgeInsets.zero,
                            icon: Icon(
                              voiceState.isMuted
                                  ? Icons.volume_off_outlined
                                  : Icons.volume_up_outlined,
                              size: 19,
                              color: voiceState.isMuted
                                  ? AppColors.textMuted
                                  : AppColors.primary,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      widget.decision.localizedText,
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.textSecondary,
                        height: 1.4,
                      ),
                    ),
                    if (voiceState.errorKey != null) ...[
                      const SizedBox(height: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: AppColors.warningBg,
                          borderRadius: BorderRadius.circular(AppRadius.sm),
                          border: Border.all(color: AppColors.warningBorder),
                        ),
                        child: Text(
                          l10n.get(voiceState.errorKey!),
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w500,
                            color: AppColors.warning,
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(height: 10),
                    InkWell(
                      onTap: () {
                        if (isPlayingThis) {
                          notifier.stop();
                        } else {
                          notifier.playDecision(widget.decision, isManual: true);
                        }
                      },
                      borderRadius: BorderRadius.circular(AppRadius.sm + 2),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                        decoration: BoxDecoration(
                          color: isPlayingThis
                              ? AppColors.dangerBg
                              : AppColors.primaryTint,
                          borderRadius: BorderRadius.circular(AppRadius.sm + 2),
                          border: Border.all(
                            color: isPlayingThis
                                ? AppColors.dangerBorder
                                : AppColors.infoBorder,
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              isPlayingThis
                                  ? Icons.stop_rounded
                                  : Icons.play_arrow_rounded,
                              size: 16,
                              color: isPlayingThis
                                  ? AppColors.danger
                                  : AppColors.primary,
                            ),
                            const SizedBox(width: 5),
                            Text(
                              isPlayingThis
                                  ? l10n.get('voiceStopBtn')
                                  : (hasSpokenBefore
                                      ? l10n.get('voiceReplayBtn')
                                      : l10n.get('voiceListenBtn')),
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: isPlayingThis
                                    ? AppColors.danger
                                    : AppColors.primary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
