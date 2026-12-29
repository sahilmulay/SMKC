import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/i18n/app_localizations.dart';
import '../../core/i18n/language_provider.dart';
import '../../core/services/app_update_service.dart';
import '../../core/theme/app_theme.dart';

class AppUpdateBanner extends ConsumerWidget {
  const AppUpdateBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final updateState = ref.watch(appUpdateProvider);
    if (!updateState.hasUpdate) return const SizedBox.shrink();

    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);
    final info = updateState.availableUpdate!;
    final pct = updateState.downloadProgress != null
        ? (updateState.downloadProgress! * 100).round()
        : null;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.infoBg,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.infoBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.system_update_outlined,
                  color: AppColors.primary, size: 20),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${l10n.get('updateAvailableTitle')} (v${info.versionName})',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primary,
                      ),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      l10n.get('updateAvailableDesc'),
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              if (!updateState.isDownloading && !updateState.isVerifying) ...[
                const SizedBox(width: 8),
                ElevatedButton(
                  onPressed: () => ref
                      .read(appUpdateProvider.notifier)
                      .downloadAndInstallUpdate(),
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size(0, 36),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                  child: Text(l10n.get('updateNowBtn')),
                ),
              ],
            ],
          ),
          if (updateState.isDownloading) ...[
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: updateState.downloadProgress,
                minHeight: 5,
                backgroundColor: Colors.white,
                color: AppColors.primary,
              ),
            ),
            const SizedBox(height: 5),
            Text(
              pct != null
                  ? '${l10n.get('downloadingUpdate')} ($pct%)...'
                  : '${l10n.get('downloadingUpdate')}...',
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: AppColors.primary,
              ),
            ),
          ] else if (updateState.isVerifying) ...[
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: const LinearProgressIndicator(
                minHeight: 5,
                backgroundColor: Colors.white,
                color: AppColors.success,
              ),
            ),
            const SizedBox(height: 5),
            Text(
              l10n.get('verifyingUpdate'),
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: AppColors.success,
              ),
            ),
          ] else if (updateState.errorMessage != null) ...[
            const SizedBox(height: 8),
            Text(
              l10n.get(updateState.errorMessage!),
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: AppColors.danger,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
