import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/i18n/app_localizations.dart';
import '../../core/i18n/language_provider.dart';
import '../../core/services/app_update_service.dart';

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
        color: const Color(0xFFEFF6FF),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFF93C5FD), width: 1.2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.system_update_rounded,
                  color: Color(0xFF1D4ED8), size: 22),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${l10n.get('updateAvailableTitle')} (v${info.versionName} • #${info.versionCode})',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF1E3A8A),
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      l10n.get('updateAvailableDesc'),
                      style: const TextStyle(
                        fontSize: 12,
                        color: Color(0xFF1E40AF),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (updateState.isDownloading) ...[
            const SizedBox(height: 10),
            LinearProgressIndicator(
              value: updateState.downloadProgress,
              backgroundColor: const Color(0xFFDBEAFE),
              color: const Color(0xFF1D4ED8),
            ),
            const SizedBox(height: 4),
            Text(
              pct != null
                  ? '${l10n.get('downloadingUpdate')} ($pct%)...'
                  : '${l10n.get('downloadingUpdate')}...',
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: Color(0xFF1E40AF),
              ),
            ),
          ] else if (updateState.isVerifying) ...[
            const SizedBox(height: 10),
            const LinearProgressIndicator(
              backgroundColor: Color(0xFFDBEAFE),
              color: Color(0xFF15803D),
            ),
            const SizedBox(height: 4),
            Text(
              l10n.get('verifyingUpdate'),
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: Color(0xFF166534),
              ),
            ),
          ] else ...[
            if (updateState.errorMessage != null) ...[
              const SizedBox(height: 8),
              Text(
                l10n.get(updateState.errorMessage!),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFFB91C1C),
                ),
              ),
            ],
            const SizedBox(height: 10),
            SizedBox(
              height: 40,
              child: ElevatedButton.icon(
                onPressed: () => ref
                    .read(appUpdateProvider.notifier)
                    .downloadAndInstallUpdate(),
                icon: const Icon(Icons.download_rounded, size: 18),
                label: Text(
                  l10n.get('updateNowBtn'),
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF1D4ED8),
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
