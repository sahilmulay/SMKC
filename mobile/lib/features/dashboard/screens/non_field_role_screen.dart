import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
import '../../../shared/widgets/ui_components.dart';
import '../../authentication/providers/auth_provider.dart';

class NonFieldRoleScreen extends ConsumerWidget {
  const NonFieldRoleScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authProvider);
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    final user = authState.user;
    final userId = user?['id']?.toString();
    final fullName = user?['fullName']?.toString() ?? user?['username']?.toString() ?? '';
    final roles = authState.roles.join(', ');

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Text(l10n.get('appTitle')),
        bottom: const AppBarHairline(),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  LanguageSegmentedControl(
                    current: lang,
                    onChanged: (option) =>
                        ref.read(languageProvider.notifier).setLanguage(option, userId: userId),
                  ),
                  const SizedBox(height: 20),

                  SurfaceCard(
                    padding: const EdgeInsets.all(22),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                color: AppColors.warningBg,
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(color: AppColors.warningBorder),
                              ),
                              child: const Icon(
                                Icons.laptop_chromebook_rounded,
                                color: AppColors.warning,
                                size: 22,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                l10n.get('nonFieldTitle'),
                                style: const TextStyle(
                                  fontSize: 17,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Text(
                          l10n.get('nonFieldMessage'),
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          l10n.get('nonFieldDetail'),
                          style: AppTextStyles.caption.copyWith(fontSize: 13),
                        ),
                        const SizedBox(height: 18),
                        const Divider(),
                        const SizedBox(height: 14),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              l10n.get('signedInAs'),
                              style: AppTextStyles.caption,
                            ),
                            Text(
                              fullName,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              l10n.get('roleLabel'),
                              style: AppTextStyles.caption,
                            ),
                            StatusBadge.info(roles),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  NextStepGuidanceCard(
                    decision: GuidanceEngine.evaluate(
                      GuidanceInput(
                        userId: userId,
                        userRole: GuidanceRole.nonFieldRole,
                        language: lang,
                        screen: GuidanceScreen.nonFieldRole,
                      ),
                    ),
                    showMuteControl: false,
                  ),
                  const SizedBox(height: 20),

                  SizedBox(
                    height: 48,
                    child: OutlinedButton.icon(
                      onPressed: () => ref.read(authProvider.notifier).logout(),
                      icon: const Icon(Icons.logout_rounded, size: 18, color: AppColors.danger),
                      label: Text(
                        l10n.get('signOut'),
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.danger,
                        ),
                      ),
                      style: OutlinedButton.styleFrom(
                        side: const BorderSide(color: AppColors.dangerBorder),
                        backgroundColor: AppColors.dangerBg,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
