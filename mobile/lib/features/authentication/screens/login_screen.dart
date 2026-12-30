import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/storage/secure_storage_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../shared/widgets/app_update_banner.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
import '../../../shared/widgets/ui_components.dart';
import '../providers/auth_provider.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _usernameController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  List<SavedCredential> _savedCredentials = const [];

  @override
  void initState() {
    super.initState();
    _loadSavedCredentials();
  }

  Future<void> _loadSavedCredentials() async {
    final saved = await ref.read(authProvider.notifier).getSavedCredentials();
    if (!mounted) return;
    setState(() {
      _savedCredentials = saved;
      if (saved.isNotEmpty &&
          _usernameController.text.isEmpty &&
          _passwordController.text.isEmpty) {
        _usernameController.text = saved.first.username;
        _passwordController.text = saved.first.password;
      }
    });
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _handleLogin(AppStrings l10n) async {
    final username = _usernameController.text.trim();
    final password = _passwordController.text.trim();

    if (username.isEmpty || password.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.get('enterCredentials'))),
      );
      return;
    }

    final success = await ref.read(authProvider.notifier).login(username, password);
    if (success) {
      TextInput.finishAutofillContext(shouldSave: true);
    } else if (mounted) {
      final authState = ref.read(authProvider);
      final msg = l10n.translateApiCode(authState.errorCode, fallback: authState.errorMessage);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(msg),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  void _showServerSettingsDialog() {
    final controller = TextEditingController(text: AppConfig.baseUrl);
    String? validationError;
    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Server Settings', style: AppTextStyles.cardTitle),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                StatusBadge.info('Profile: ${AppConfig.environmentLabel}'),
                const SizedBox(height: 10),
                const Text(
                  'Connect your phone and computer to the same Wi-Fi network and use port 5001.',
                  style: AppTextStyles.caption,
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: controller,
                  keyboardType: TextInputType.url,
                  decoration: InputDecoration(
                    labelText: 'Backend API Base URL',
                    hintText: 'http://<WIFI_IP>:5001/api/v1',
                    errorText: validationError,
                  ),
                  onChanged: (_) {
                    if (validationError != null) {
                      setDialogState(() => validationError = null);
                    }
                  },
                ),
                const SizedBox(height: 12),
                if (AppConfig.isDevelopment)
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      ActionChip(
                        avatar: const Icon(Icons.wifi_rounded, size: 14, color: AppColors.primary),
                        label: const Text('Local Wi-Fi', style: TextStyle(fontSize: 11)),
                        onPressed: () {
                          final preset = AppConfig.localWifiBaseUrl.isNotEmpty
                              ? AppConfig.localWifiBaseUrl
                              : 'http://<WIFI_IP>:5001/api/v1';
                          setDialogState(() {
                            controller.text = preset;
                            validationError = null;
                          });
                        },
                      ),
                      ActionChip(
                        label: const Text('Emulator', style: TextStyle(fontSize: 11)),
                        onPressed: () => setDialogState(() {
                          controller.text = AppConfig.devBaseUrl;
                          validationError = null;
                        }),
                      ),
                      ActionChip(
                        label: const Text('USB / Local', style: TextStyle(fontSize: 11)),
                        onPressed: () => setDialogState(() {
                          controller.text = AppConfig.usbLocalBaseUrl;
                          validationError = null;
                        }),
                      ),
                      ActionChip(
                        label: const Text('Staging', style: TextStyle(fontSize: 11)),
                        onPressed: () => setDialogState(() {
                          controller.text = AppConfig.stagingBaseUrl;
                          validationError = null;
                        }),
                      ),
                    ],
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () async {
                await AppConfig.resetBaseUrlToEnvironmentDefault();
                if (ctx.mounted) Navigator.pop(ctx);
                setState(() {});
              },
              child: const Text('Reset Default'),
            ),
            ElevatedButton(
              onPressed: () async {
                final candidate = controller.text.trim();
                if (!AppConfig.isValidBaseUrl(candidate)) {
                  setDialogState(() {
                    validationError = 'Enter a valid http:// or https:// URL.';
                  });
                  return;
                }
                await AppConfig.setCustomBaseUrl(candidate);
                if (ctx.mounted) Navigator.pop(ctx);
                setState(() {});
              },
              style: ElevatedButton.styleFrom(minimumSize: const Size(80, 40)),
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    return Scaffold(
      backgroundColor: AppColors.successBg,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Language Switcher
                  LanguageSegmentedControl(
                    current: lang,
                    onChanged: (option) =>
                        ref.read(languageProvider.notifier).setLanguage(option),
                  ),
                  const SizedBox(height: 28),

                  // Centered Official SMKC Logo & Municipal Header
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      Container(
                        width: 92,
                        height: 92,
                        padding: const EdgeInsets.all(5),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          shape: BoxShape.circle,
                          border: Border.all(color: AppColors.successBorder),
                        ),
                        child: ClipOval(
                          child: Image.asset(
                            'assets/images/smkc-logo.jpg',
                            fit: BoxFit.contain,
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        l10n.get('appTitle'),
                        textAlign: TextAlign.center,
                        style: AppTextStyles.displayTitle,
                      ),
                      const SizedBox(height: 3),
                      Text(
                        l10n.get('municipality'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 20),

                  const AppUpdateBanner(),

                  if (authState.errorMessage != null) ...[
                    NoticeBanner.danger(
                      l10n.translateApiCode(authState.errorCode, fallback: authState.errorMessage),
                    ),
                    const SizedBox(height: 14),
                  ],

                  // Main Sign-In Surface
                  SurfaceCard(
                    padding: const EdgeInsets.all(20),
                    child: AutofillGroup(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            l10n.get('signInTitle'),
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                              letterSpacing: -0.2,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            l10n.get('autoSavedHint'),
                            style: AppTextStyles.caption,
                          ),
                          const SizedBox(height: 18),

                          TextField(
                            controller: _usernameController,
                            autofillHints: const [AutofillHints.username],
                            keyboardType: TextInputType.text,
                            autocorrect: false,
                            textInputAction: TextInputAction.next,
                            scrollPadding: const EdgeInsets.only(bottom: 140),
                            style: const TextStyle(color: AppColors.textPrimary, fontSize: 15),
                            decoration: InputDecoration(
                              labelText: l10n.get('username'),
                              prefixIcon: const Icon(Icons.badge_outlined, size: 20),
                            ),
                          ),
                          const SizedBox(height: 14),

                          TextField(
                            controller: _passwordController,
                            autofillHints: const [AutofillHints.password],
                            keyboardType: TextInputType.visiblePassword,
                            obscureText: _obscurePassword,
                            onSubmitted: (_) => _handleLogin(l10n),
                            scrollPadding: const EdgeInsets.only(bottom: 140),
                            style: const TextStyle(color: AppColors.textPrimary, fontSize: 15),
                            decoration: InputDecoration(
                              labelText: l10n.get('password'),
                              prefixIcon: const Icon(Icons.lock_outline_rounded, size: 20),
                              suffixIcon: IconButton(
                                tooltip: _obscurePassword ? 'Show password' : 'Hide password',
                                icon: Icon(
                                  _obscurePassword
                                      ? Icons.visibility_off_outlined
                                      : Icons.visibility_outlined,
                                  size: 20,
                                ),
                                onPressed: () =>
                                    setState(() => _obscurePassword = !_obscurePassword),
                              ),
                            ),
                          ),
                          const SizedBox(height: 20),

                          SizedBox(
                            height: 50,
                            child: ElevatedButton(
                              onPressed: authState.isLoading ? null : () => _handleLogin(l10n),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.success,
                                foregroundColor: Colors.white,
                              ),
                              child: authState.isLoading
                                  ? const SizedBox(
                                      height: 20,
                                      width: 20,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : Text(
                                      l10n.get('signInBtn'),
                                      style: const TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                            ),
                          ),

                          if (_savedCredentials.isNotEmpty) ...[
                            const SizedBox(height: 18),
                            const Divider(),
                            const SizedBox(height: 14),
                            Text(
                              l10n.get('savedAccountsTitle'),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textSecondary,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              runSpacing: 6,
                              children: _savedCredentials.map((cred) {
                                return InputChip(
                                  backgroundColor: AppColors.surfaceSubtle,
                                  side: const BorderSide(color: AppColors.border),
                                  avatar: const Icon(
                                    Icons.person_outline_rounded,
                                    size: 16,
                                    color: AppColors.primary,
                                  ),
                                  label: Text(
                                    cred.username,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  onPressed: () {
                                    setState(() {
                                      _usernameController.text = cred.username;
                                      _passwordController.text = cred.password;
                                    });
                                  },
                                  deleteIcon: const Icon(
                                    Icons.close_rounded,
                                    size: 15,
                                    color: AppColors.textMuted,
                                  ),
                                  onDeleted: () async {
                                    await ref
                                        .read(authProvider.notifier)
                                        .removeSavedCredential(cred.username);
                                    await _loadSavedCredentials();
                                  },
                                );
                              }).toList(),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),

                  // Voice Guidance strip kept below the fold for accessibility without crowding the form
                  NextStepGuidanceCard(
                    decision: GuidanceEngine.evaluate(
                      GuidanceInput(
                        userRole: GuidanceRole.unauthenticated,
                        language: lang,
                        screen: GuidanceScreen.login,
                      ),
                    ),
                    showMuteControl: false,
                  ),

                  if (kDebugMode && AppConfig.isDevelopment) ...[
                    const SizedBox(height: 16),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 8,
                      runSpacing: 4,
                      children: [
                        OutlinedButton(
                          onPressed: () {
                            _usernameController.text = 'emp_rahul';
                            _passwordController.text = 'Field@123';
                          },
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 36),
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          ),
                          child: Text(
                            l10n.get('demoAutofill'),
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                          ),
                        ),
                        OutlinedButton(
                          onPressed: () {
                            _usernameController.text = 'sup_sangli';
                            _passwordController.text = 'Supervisor@123';
                          },
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 36),
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          ),
                          child: const Text(
                            'Supervisor Demo (sup_sangli)',
                            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                          ),
                        ),
                      ],
                    ),
                  ],

                  if (AppConfig.isDevelopment || kDebugMode) ...[
                    const SizedBox(height: 10),
                    Center(
                      child: TextButton.icon(
                        onPressed: _showServerSettingsDialog,
                        icon: const Icon(Icons.tune_rounded, size: 14, color: AppColors.textMuted),
                        label: Text(
                          '${AppConfig.environmentLabel} • ${AppConfig.baseUrl}',
                          style: const TextStyle(color: AppColors.textMuted, fontSize: 11),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
