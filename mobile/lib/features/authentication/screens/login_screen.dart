import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/guidance/guidance_engine.dart';
import '../../../core/i18n/app_localizations.dart';
import '../../../core/i18n/language_provider.dart';
import '../../../core/storage/secure_storage_service.dart';
import '../../../shared/widgets/app_update_banner.dart';
import '../../../shared/widgets/next_step_guidance_card.dart';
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
      // Trigger Android OS Autofill save prompt as well as in-app encrypted storage save
      TextInput.finishAutofillContext(shouldSave: true);
    } else if (mounted) {
      final authState = ref.read(authProvider);
      final msg = l10n.translateApiCode(authState.errorCode, fallback: authState.errorMessage);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(msg),
          backgroundColor: const Color(0xFFB91C1C),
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
          backgroundColor: Colors.white,
          title: const Text('Server Settings', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Active Profile: ${AppConfig.environmentLabel}',
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF1D4ED8)),
                ),
                const SizedBox(height: 6),
                const Text(
                  'For Local Wi-Fi testing, connect your phone and Mac to the same Wi-Fi/hotspot and use port 5001.',
                  style: TextStyle(fontSize: 11, color: Color(0xFF475569)),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: controller,
                  keyboardType: TextInputType.url,
                  decoration: InputDecoration(
                    labelText: 'Backend API Base URL',
                    hintText: 'http://<MAC_WIFI_IP>:5001/api/v1',
                    errorText: validationError,
                    border: const OutlineInputBorder(),
                  ),
                  onChanged: (_) {
                    if (validationError != null) {
                      setDialogState(() => validationError = null);
                    }
                  },
                ),
                const SizedBox(height: 10),
                if (AppConfig.isDevelopment)
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      ActionChip(
                        avatar: const Icon(Icons.wifi, size: 15, color: Color(0xFF1D4ED8)),
                        label: const Text('Local Wi-Fi', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                        onPressed: () {
                          final preset = AppConfig.localWifiBaseUrl.isNotEmpty
                              ? AppConfig.localWifiBaseUrl
                              : 'http://<MAC_WIFI_IP>:5001/api/v1';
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
                        label: const Text('USB/Local', style: TextStyle(fontSize: 11)),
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
                    validationError = 'Enter a valid http:// or https:// URL (no placeholders).';
                  });
                  return;
                }
                await AppConfig.setCustomBaseUrl(candidate);
                if (ctx.mounted) Navigator.pop(ctx);
                setState(() {});
              },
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
      backgroundColor: Colors.white,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Language Switcher Row
              Row(
                children: AppLang.values.map((option) {
                  final active = option == lang;
                  return Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 3),
                      child: OutlinedButton(
                        onPressed: () => ref.read(languageProvider.notifier).setLanguage(option),
                        style: OutlinedButton.styleFrom(
                          backgroundColor: active ? const Color(0xFF1D4ED8) : Colors.white,
                          foregroundColor: active ? Colors.white : const Color(0xFF0F172A),
                          side: BorderSide(
                            color: active ? const Color(0xFF1D4ED8) : const Color(0xFFCBD5E1),
                          ),
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                        ),
                        child: Text(
                          option.nativeLabel,
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 24),

              // Simple Municipal Header
              Column(
                children: [
                  Container(
                    width: 60,
                    height: 60,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1D4ED8),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(
                      Icons.location_on_rounded,
                      color: Colors.white,
                      size: 34,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    l10n.get('appTitle'),
                    style: const TextStyle(
                      fontSize: 24,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    l10n.get('municipality'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF334155),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              const AppUpdateBanner(),

              // Rule-based Next-Step Guidance Card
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
              const SizedBox(height: 16),

              // Session Expired / Auth Error Banner
              if (authState.errorMessage != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 16),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.error_outline, color: Color(0xFFB91C1C), size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          l10n.translateApiCode(authState.errorCode, fallback: authState.errorMessage),
                          style: const TextStyle(color: Color(0xFF7F1D1D), fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                ),

              // Plain White Form Container with AutofillGroup
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFCBD5E1)),
                ),
                child: AutofillGroup(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        l10n.get('signInTitle'),
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                      const SizedBox(height: 16),

                      TextField(
                        controller: _usernameController,
                        autofillHints: const [AutofillHints.username],
                        keyboardType: TextInputType.text,
                        autocorrect: false,
                        textInputAction: TextInputAction.next,
                        style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15),
                        decoration: InputDecoration(
                          labelText: l10n.get('username'),
                          labelStyle: const TextStyle(color: Color(0xFF475569), fontSize: 13),
                          prefixIcon: const Icon(Icons.person_outline, color: Color(0xFF475569)),
                          filled: true,
                          fillColor: const Color(0xFFF8FAFC),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(color: Color(0xFF1D4ED8), width: 1.5),
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),

                      TextField(
                        controller: _passwordController,
                        autofillHints: const [AutofillHints.password],
                        keyboardType: TextInputType.visiblePassword,
                        obscureText: _obscurePassword,
                        onSubmitted: (_) => _handleLogin(l10n),
                        style: const TextStyle(color: Color(0xFF0F172A), fontSize: 15),
                        decoration: InputDecoration(
                          labelText: l10n.get('password'),
                          labelStyle: const TextStyle(color: Color(0xFF475569), fontSize: 13),
                          prefixIcon: const Icon(Icons.lock_outline, color: Color(0xFF475569)),
                          suffixIcon: IconButton(
                            tooltip: _obscurePassword ? 'Show password' : 'Hide password',
                            icon: Icon(
                              _obscurePassword ? Icons.visibility_off : Icons.visibility,
                              color: const Color(0xFF475569),
                            ),
                            onPressed: () {
                              setState(() {
                                _obscurePassword = !_obscurePassword;
                              });
                            },
                          ),
                          filled: true,
                          fillColor: const Color(0xFFF8FAFC),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: const BorderSide(color: Color(0xFF1D4ED8), width: 1.5),
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        l10n.get('autoSavedHint'),
                        style: const TextStyle(fontSize: 11, color: Color(0xFF64748B)),
                      ),
                      const SizedBox(height: 16),

                      SizedBox(
                        height: 52,
                        child: ElevatedButton(
                          onPressed: authState.isLoading ? null : () => _handleLogin(l10n),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF1D4ED8),
                            foregroundColor: Colors.white,
                            elevation: 0,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                          child: authState.isLoading
                              ? const SizedBox(
                                  height: 20,
                                  width: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white),
                                )
                              : Text(
                                  l10n.get('signInBtn'),
                                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                                ),
                        ),
                      ),

                      if (_savedCredentials.isNotEmpty) ...[
                        const SizedBox(height: 18),
                        const Divider(height: 1, color: Color(0xFFE2E8F0)),
                        const SizedBox(height: 12),
                        Text(
                          l10n.get('savedAccountsTitle'),
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF334155),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: _savedCredentials.map((cred) {
                            return InputChip(
                              backgroundColor: const Color(0xFFF8FAFC),
                              side: const BorderSide(color: Color(0xFFCBD5E1)),
                              avatar: const Icon(Icons.key_outlined, size: 15, color: Color(0xFF1D4ED8)),
                              label: Text(
                                cred.username,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFF0F172A),
                                ),
                              ),
                              onPressed: () {
                                setState(() {
                                  _usernameController.text = cred.username;
                                  _passwordController.text = cred.password;
                                });
                              },
                              deleteIcon: const Icon(Icons.close, size: 15, color: Color(0xFF64748B)),
                              onDeleted: () async {
                                await ref.read(authProvider.notifier).removeSavedCredential(cred.username);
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
              const SizedBox(height: 12),

              if (kDebugMode && AppConfig.isDevelopment)
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 4,
                  children: [
                    TextButton(
                      onPressed: () {
                        _usernameController.text = 'emp_rahul';
                        _passwordController.text = 'Field@123';
                      },
                      child: Text(
                        l10n.get('demoAutofill'),
                        style: const TextStyle(color: Color(0xFF1D4ED8), fontSize: 12, fontWeight: FontWeight.w600),
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        _usernameController.text = 'sup_sangli';
                        _passwordController.text = 'Supervisor@123';
                      },
                      child: const Text(
                        'Dev Demo: Supervisor (sup_sangli)',
                        style: TextStyle(color: Color(0xFF15803D), fontSize: 12, fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ),

              if (AppConfig.isDevelopment || kDebugMode)
                TextButton.icon(
                  onPressed: _showServerSettingsDialog,
                  icon: const Icon(Icons.dns_outlined, size: 14, color: Color(0xFF475569)),
                  label: Text(
                    '${AppConfig.environmentLabel} • ${AppConfig.baseUrl}',
                    style: const TextStyle(color: Color(0xFF475569), fontSize: 11),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
