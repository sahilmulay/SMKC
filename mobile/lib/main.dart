import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/config/app_config.dart';
import 'core/i18n/app_localizations.dart';
import 'core/i18n/language_provider.dart';
import 'core/services/background_tracking_service.dart';
import 'core/theme/app_theme.dart';
import 'features/authentication/providers/auth_provider.dart';
import 'features/authentication/screens/login_screen.dart';
import 'features/dashboard/screens/dashboard_screen.dart';
import 'features/dashboard/screens/non_field_role_screen.dart';
import 'features/dashboard/screens/supervisor_dashboard_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Load persisted API base URL before initializing networking or background service
  await AppConfig.loadSavedBaseUrl();

  // Initialize Android Foreground Background Tracking Service
  await BackgroundTrackingService.initializeService();

  runApp(
    const ProviderScope(
      child: GeoPresenceApp(),
    ),
  );
}

class GeoPresenceApp extends ConsumerWidget {
  const GeoPresenceApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authProvider);
    final lang = ref.watch(languageProvider);
    final l10n = AppStrings(lang);

    Widget home;
    if (authState.isLoading) {
      home = Scaffold(
        backgroundColor: AppColors.canvas,
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: const Icon(
                  Icons.location_on_outlined,
                  color: Colors.white,
                  size: 30,
                ),
              ),
              const SizedBox(height: 20),
              const SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(
                  strokeWidth: 2.4,
                  color: AppColors.primary,
                ),
              ),
              const SizedBox(height: 14),
              Text(
                l10n.get('restoringSession'),
                style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w500),
              ),
            ],
          ),
        ),
      );
    } else if (!authState.isAuthenticated) {
      home = const LoginScreen();
    } else if (authState.isFieldEmployee) {
      home = DashboardScreen(key: ValueKey(authState.user?['id'] ?? 'field'));
    } else if (authState.isSupervisor) {
      home = SupervisorDashboardScreen(key: ValueKey(authState.user?['id'] ?? 'supervisor'));
    } else {
      home = const NonFieldRoleScreen();
    }

    return MaterialApp(
      title: 'SMKC GeoPresence',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      home: home,
    );
  }
}
