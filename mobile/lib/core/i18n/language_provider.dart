import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'app_localizations.dart';

class LanguageNotifier extends StateNotifier<AppLang> {
  static const String _prefGlobalLang = 'smkc_lang_global';

  LanguageNotifier() : super(AppLang.mr) {
    _loadInitialLanguage();
  }

  Future<void> _loadInitialLanguage() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_prefGlobalLang);
      if (saved != null) {
        state = AppLangExt.fromCode(saved);
      }
    } catch (_) {}
  }

  /// Loads per-user language preference if saved; otherwise applies role-based defaults
  /// (Marathi for field employees, English for management/web accounts).
  Future<void> applyUserPreference({
    required String userId,
    required bool isFieldEmployee,
  }) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final perUser = prefs.getString('smkc_lang_$userId');
      if (perUser != null) {
        state = AppLangExt.fromCode(perUser);
      } else {
        state = isFieldEmployee ? AppLang.mr : AppLang.en;
      }
      await prefs.setString(_prefGlobalLang, state.code);
    } catch (_) {
      state = isFieldEmployee ? AppLang.mr : AppLang.en;
    }
  }

  Future<void> setLanguage(AppLang lang, {String? userId}) async {
    state = lang;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefGlobalLang, lang.code);
      if (userId != null && userId.isNotEmpty) {
        await prefs.setString('smkc_lang_$userId', lang.code);
      }
    } catch (_) {}
  }
}

final languageProvider = StateNotifierProvider<LanguageNotifier, AppLang>((ref) {
  return LanguageNotifier();
});
