import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/services/background_tracking_service.dart';
import 'features/authentication/providers/auth_provider.dart';
import 'features/authentication/screens/login_screen.dart';
import 'features/dashboard/screens/dashboard_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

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

    return MaterialApp(
      title: 'SMKC GeoPresence',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0284C7),
          primary: const Color(0xFF0F3F6E),
        ),
        useMaterial3: true,
        fontFamily: 'Roboto',
      ),
      home: authState.isLoading
          ? const Scaffold(
              backgroundColor: Color(0xFF0F172A),
              body: Center(
                child: CircularProgressIndicator(color: Color(0xFF38BDF8)),
              ),
            )
          : authState.isAuthenticated
              ? const DashboardScreen()
              : const LoginScreen(),
    );
  }
}
