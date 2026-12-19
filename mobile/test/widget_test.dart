import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geopresence_mobile/core/config/app_config.dart';
import 'package:geopresence_mobile/core/i18n/app_localizations.dart';
import 'package:geopresence_mobile/core/network/api_client.dart';
import 'package:geopresence_mobile/core/voice/voice_guidance.dart';
import 'package:geopresence_mobile/features/authentication/providers/auth_provider.dart';
import 'package:geopresence_mobile/main.dart';

void main() {
  testWidgets('GeoPresence initial app load smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: GeoPresenceApp(),
      ),
    );

    expect(find.byType(MaterialApp), findsOneWidget);
  });

  test('AppConfig provides environment defaults, validation, and accuracy thresholds', () {
    expect(AppConfig.devBaseUrl, contains(':5001/api/v1'));
    expect(AppConfig.usbLocalBaseUrl, contains(':5001/api/v1'));
    expect(AppConfig.stagingBaseUrl, startsWith('https://'));
    expect(AppConfig.prodBaseUrl, startsWith('https://'));
    expect(AppConfig.isValidBaseUrl('http://192.0.2.10:5001/api/v1'), isTrue);
    expect(AppConfig.isValidBaseUrl('http://<MAC_WIFI_IP>:5001/api/v1'), isFalse);
    expect(AppConfig.isValidBaseUrl('not-a-url'), isFalse);
    expect(AppConfig.defaultTrackingIntervalSeconds, 300);
    expect(AppConfig.minAccuracyThresholdMeters, 35.0);
  });

  test('ApiClient formats network and server errors and extracts error codes', () {
    final req = RequestOptions(path: '/attendance/check-in');

    final timeoutMsg = ApiClient.formatError(
      DioException(requestOptions: req, type: DioExceptionType.connectionTimeout),
    );
    expect(timeoutMsg.toLowerCase(), contains('timed out'));

    final serverErr = DioException(
      requestOptions: req,
      type: DioExceptionType.badResponse,
      response: Response(
        requestOptions: req,
        statusCode: 403,
        data: {
          'error': {'code': 'FIELD_EMPLOYEE_REQUIRED', 'message': 'Only field employees'}
        },
      ),
    );
    expect(ApiClient.extractErrorCode(serverErr), 'FIELD_EMPLOYEE_REQUIRED');
  });

  test('EN / MR / KN localizations and VoiceManifest mappings behave deterministically', () {
    const en = AppStrings(AppLang.en);
    const mr = AppStrings(AppLang.mr);
    const kn = AppStrings(AppLang.kn);

    expect(en.get('listenBtn'), 'Listen');
    expect(mr.get('listenBtn'), 'ऐका');
    expect(kn.get('listenBtn'), 'ಕೇಳಿ');

    expect(en.translateApiCode('FIELD_EMPLOYEE_REQUIRED'), contains('web management dashboard'));
    expect(mr.translateApiCode('FIELD_EMPLOYEE_REQUIRED'), contains('वेब डॅशबोर्ड'));
    expect(kn.translateApiCode('FIELD_EMPLOYEE_REQUIRED'), contains('ವೆಬ್ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್'));

    // All EN, MR, and KN assets resolve cleanly with exact per-language MP3 paths
    for (final lang in AppLang.values) {
      final suffix = '_${lang.code}.mp3';
      for (final ctx in VoiceContext.values) {
        final spec = VoiceManifest.resolve(lang, ctx);
        expect(spec.audioAssetPath, isNotNull, reason: 'Missing audio for $lang/$ctx');
        expect(spec.audioAssetPath, startsWith('assets/audio/'));
        expect(spec.audioAssetPath, endsWith(suffix));
      }
    }

    // Preserve verified original Marathi filenames for field workflow
    expect(VoiceManifest.resolve(AppLang.mr, VoiceContext.notCheckedIn).audioAssetPath,
        'assets/audio/checkin_mr.mp3');
    expect(VoiceManifest.resolve(AppLang.mr, VoiceContext.activeDuty).audioAssetPath,
        'assets/audio/startwork_mr.mp3');
    expect(VoiceManifest.resolve(AppLang.mr, VoiceContext.shiftCompleted).audioAssetPath,
        'assets/audio/done_mr.mp3');
  });

  test('AuthState enforces strict role isolation between field employees and management roles', () {
    final superadmin = AuthState(
      isAuthenticated: true,
      isLoading: false,
      user: {
        'id': 'user-superadmin',
        'username': 'superadmin',
        'roles': ['SUPER_ADMIN'],
        'employee': null,
      },
    );
    expect(superadmin.isFieldEmployee, isFalse);
    expect(superadmin.isSupervisor, isFalse);
    expect(superadmin.hasEmployeeProfile, isFalse);

    final supervisor = AuthState(
      isAuthenticated: true,
      isLoading: false,
      user: {
        'id': 'user-sup-sangli',
        'username': 'sup_sangli',
        'roles': ['SUPERVISOR'],
        'employee': {'id': 'emp-smkc-sup-0101', 'wardNumber': 14},
      },
    );
    expect(supervisor.isFieldEmployee, isFalse);
    expect(supervisor.isSupervisor, isTrue);
    expect(supervisor.hasEmployeeProfile, isTrue);

    final fieldEmp = AuthState(
      isAuthenticated: true,
      isLoading: false,
      user: {
        'id': 'user-emp-rahul',
        'username': 'emp_rahul',
        'roles': ['FIELD_EMPLOYEE'],
        'employee': {'id': 'emp-smkc-swm-0101', 'wardNumber': 14},
      },
    );
    expect(fieldEmp.isFieldEmployee, isTrue);
    expect(fieldEmp.isSupervisor, isFalse);
    expect(fieldEmp.hasEmployeeProfile, isTrue);
  });
}
