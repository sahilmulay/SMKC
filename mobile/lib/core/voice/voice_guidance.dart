import '../i18n/app_localizations.dart';

enum VoiceContext {
  login,
  permissions,
  notCheckedIn,
  activeDuty,
  offlineQueue,
  checkout,
  shiftCompleted,
  nonFieldRole,
}

class VoiceAssetSpec {
  final String? audioAssetPath;
  final String expectedAssetName;
  final String text;

  const VoiceAssetSpec({
    required this.audioAssetPath,
    required this.expectedAssetName,
    required this.text,
  });
}

/// Explicit Voice Guidance Audio Manifest: language -> screen/context -> bundled asset file.
/// Every bundled English, Marathi, and Kannada MP3 recording in assets/audio/ is mapped strictly
/// to its own language and screen context without cross-language substitution.
class VoiceManifest {
  static const Map<AppLang, Map<VoiceContext, VoiceAssetSpec>> manifest = {
    AppLang.en: {
      VoiceContext.login: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/login_en.mp3',
        expectedAssetName: 'assets/audio/login_en.mp3',
        text: 'Enter your employee username and password, then tap Sign In.',
      ),
      VoiceContext.permissions: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/permissions_en.mp3',
        expectedAssetName: 'assets/audio/permissions_en.mp3',
        text: 'Allow camera, Always location, notifications, and disable battery limits so 5-minute duty tracking works reliably.',
      ),
      VoiceContext.notCheckedIn: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/checkin_en.mp3',
        expectedAssetName: 'assets/audio/checkin_en.mp3',
        text: 'Tap Check In with Photo, take a clear live photo outdoors, verify GPS, and confirm.',
      ),
      VoiceContext.activeDuty: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/active_duty_en.mp3',
        expectedAssetName: 'assets/audio/active_duty_en.mp3',
        text: 'Your shift is active and GPS updates are collected every 5 minutes. Keep GPS enabled until checkout.',
      ),
      VoiceContext.offlineQueue: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/offline_en.mp3',
        expectedAssetName: 'assets/audio/offline_en.mp3',
        text: 'You are offline. Your 5-minute GPS locations are safely saved on your phone and will sync when internet returns.',
      ),
      VoiceContext.checkout: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/checkout_en.mp3',
        expectedAssetName: 'assets/audio/checkout_en.mp3',
        text: 'Tap Confirm Check-Out after taking your live photo to end your duty and stop tracking.',
      ),
      VoiceContext.shiftCompleted: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/done_en.mp3',
        expectedAssetName: 'assets/audio/done_en.mp3',
        text: 'Today’s duty is complete and location tracking has stopped.',
      ),
      VoiceContext.nonFieldRole: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/non_field_en.mp3',
        expectedAssetName: 'assets/audio/non_field_en.mp3',
        text: 'This account is for the web management dashboard. Open GeoPresence on a browser to view reports and maps.',
      ),
    },
    AppLang.mr: {
      VoiceContext.login: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/login_mr.mp3',
        expectedAssetName: 'assets/audio/login_mr.mp3',
        text: 'तुमचा कर्मचारी आयडी आणि पासवर्ड टाका आणि लॉगिन बटणावर दाबा.',
      ),
      VoiceContext.permissions: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/permissions_mr.mp3',
        expectedAssetName: 'assets/audio/permissions_mr.mp3',
        text: 'ड्युटी ट्रॅकिंग व्यवस्थित चालण्यासाठी कॅमेरा, नेहमी लोकेशन, नोटिफिकेशन आणि बॅटरी परवानगी सुरू ठेवा.',
      ),
      VoiceContext.notCheckedIn: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/checkin_mr.mp3',
        expectedAssetName: 'assets/audio/checkin_mr.mp3',
        text: "उपस्थिती नोंदवण्यासाठी 'चेक इन' बटणावर दाबा.",
      ),
      VoiceContext.activeDuty: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/startwork_mr.mp3',
        expectedAssetName: 'assets/audio/startwork_mr.mp3',
        text: 'तुमची ड्युटी सुरू आहे. तुमची कामे पूर्ण करून चेक-आउट होईपर्यंत फोनचे GPS चालू ठेवा.',
      ),
      VoiceContext.offlineQueue: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/offline_mr.mp3',
        expectedAssetName: 'assets/audio/offline_mr.mp3',
        text: 'इंटरनेट बंद असल्यास काळजी करू नका. तुमचे लोकेशन फोनवर सुरक्षित जतन होत आहे आणि नेटवर्क आल्यावर पाठवले जाईल.',
      ),
      VoiceContext.checkout: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/checkout_mr.mp3',
        expectedAssetName: 'assets/audio/checkout_mr.mp3',
        text: 'ड्युटी संपवण्यासाठी थेट फोटो काढा आणि चेक-आउट पक्के करा बटणावर दाबा.',
      ),
      VoiceContext.shiftCompleted: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/done_mr.mp3',
        expectedAssetName: 'assets/audio/done_mr.mp3',
        text: 'आजसाठी सर्व कामे पूर्ण झाली आहेत.',
      ),
      VoiceContext.nonFieldRole: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/non_field_mr.mp3',
        expectedAssetName: 'assets/audio/non_field_mr.mp3',
        text: 'हे खाते वेब व्यवस्थापन डॅशबोर्डसाठी आहे. नकाशे आणि अहवाल पाहण्यासाठी संगणकावर पोर्टल उघडा.',
      ),
    },
    AppLang.kn: {
      VoiceContext.login: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/login_kn.mp3',
        expectedAssetName: 'assets/audio/login_kn.mp3',
        text: 'ನಿಮ್ಮ ಉದ್ಯೋಗಿ ಐಡಿ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ ಲಾಗಿನ್ ಒತ್ತಿರಿ.',
      ),
      VoiceContext.permissions: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/permissions_kn.mp3',
        expectedAssetName: 'assets/audio/permissions_kn.mp3',
        text: '5 ನಿಮಿಷದ ಟ್ರ್ಯಾಕಿಂಗ್ ಸರಿಯಾಗಿ ನಡೆಯಲು ಕ್ಯಾಮೆರಾ, ಯಾವಾಗಲೂ ಸ್ಥಳ, ನೋಟಿಫಿಕೇಶನ್ ಮತ್ತು ಬ್ಯಾಟರಿ ಅನುಮತಿಗಳನ್ನು ನೀಡಿ.',
      ),
      VoiceContext.notCheckedIn: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/checkin_kn.mp3',
        expectedAssetName: 'assets/audio/checkin_kn.mp3',
        text: 'ಹಾಜರಾತಿ ದಾಖಲಿಸಲು ಫೋಟೋದೊಂದಿಗೆ ಚೆಕ್-ಇನ್ ಬಟನ್ ಒತ್ತಿರಿ.',
      ),
      VoiceContext.activeDuty: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/active_duty_kn.mp3',
        expectedAssetName: 'assets/audio/active_duty_kn.mp3',
        text: 'ನಿಮ್ಮ ಕರ್ತವ್ಯ ಸಕ್ರಿಯವಾಗಿದೆ ಮತ್ತು ಪ್ರತಿ 5 ನಿಮಿಷಕ್ಕೆ GPS ದಾಖಲಾಗುತ್ತದೆ. ಚೆಕ್-ಔಟ್ ಆಗುವವರೆಗೆ GPS ಆನ್ ಇರಿಸಿ.',
      ),
      VoiceContext.offlineQueue: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/offline_kn.mp3',
        expectedAssetName: 'assets/audio/offline_kn.mp3',
        text: 'ನೀವು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ. GPS ಸ್ಥಳಗಳನ್ನು ಫೋನ್‌ನಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿಸಲಾಗಿದೆ ಮತ್ತು ನೆಟ್‌ವರ್ಕ್ ಬಂದಾಗ ಸಿಂಕ್ ಆಗುತ್ತದೆ.',
      ),
      VoiceContext.checkout: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/checkout_kn.mp3',
        expectedAssetName: 'assets/audio/checkout_kn.mp3',
        text: 'ನಿಮ್ಮ ಕರ್ತವ್ಯ ಮುಗಿಸಲು ಮತ್ತು ಟ್ರ್ಯಾಕಿಂಗ್ ನಿಲ್ಲಿಸಲು ನೇರ ಫೋಟೋ ತೆಗೆದು ಚೆಕ್-ಔಟ್ ದೃಢೀಕರಿಸಿ.',
      ),
      VoiceContext.shiftCompleted: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/done_kn.mp3',
        expectedAssetName: 'assets/audio/done_kn.mp3',
        text: 'ಇಂದಿನ ಕರ್ತವ್ಯ ಪೂರ್ಣಗೊಂಡಿದೆ ಮತ್ತು ಸ್ಥಳ ಟ್ರ್ಯಾಕಿಂಗ್ ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
      ),
      VoiceContext.nonFieldRole: VoiceAssetSpec(
        audioAssetPath: 'assets/audio/non_field_kn.mp3',
        expectedAssetName: 'assets/audio/non_field_kn.mp3',
        text: 'ಈ ಖಾತೆ ವೆಬ್ ನಿರ್ವಹಣಾ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗಾಗಿ ಇದೆ. ವರದಿಗಳು ಮತ್ತು ನಕ್ಷೆಗಳಿಗಾಗಿ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ವೆಬ್ ಪೋರ್ಟಲ್ ಬಳಸಿ.',
      ),
    },
  };

  static VoiceAssetSpec resolve(AppLang lang, VoiceContext context) {
    return manifest[lang]?[context] ?? manifest[AppLang.en]![context]!;
  }
}
