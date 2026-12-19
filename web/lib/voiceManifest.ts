import { AppLang } from './i18n';

export type VoiceContextKey =
  | 'login'
  | 'web_dashboard'
  | 'live_tracking'
  | 'wards'
  | 'geofence_events'
  | 'reports'
  | 'unauthorized';

export interface VoiceManifestEntry {
  audioAssetPath: string | null;
  expectedFileName: string;
  guidanceText: string;
}

/**
 * Explicit Voice Guidance Audio Manifest: language -> screen/context -> audio file + written guidance.
 * Every English, Marathi, and Kannada MP3 recording stored under public/audio/ is explicitly wired.
 */
export const WEB_VOICE_MANIFEST: Record<AppLang, Record<VoiceContextKey, VoiceManifestEntry>> = {
  en: {
    login: {
      audioAssetPath: '/audio/login_en.mp3',
      expectedFileName: 'login_en.mp3',
      guidanceText: 'Enter your official SMKC username and password, then press Sign In to Portal.',
    },
    web_dashboard: {
      audioAssetPath: '/audio/web_dashboard_en.mp3',
      expectedFileName: 'web_dashboard_en.mp3',
      guidanceText: 'Review today’s attendance counts, active field staff, and open Live GIS Tracking or Official Reports from the left menu.',
    },
    live_tracking: {
      audioAssetPath: '/audio/live_tracking_en.mp3',
      expectedFileName: 'live_tracking_en.mp3',
      guidanceText: 'Filter by ward or department and click any active employee marker to inspect GPS accuracy and movement trail.',
    },
    wards: {
      audioAssetPath: '/audio/wards_en.mp3',
      expectedFileName: 'wards_en.mp3',
      guidanceText: 'View all 20 SMKC draft ward polygons and inspect read-only boundary coordinates. Editing is locked until survey sign-off.',
    },
    geofence_events: {
      audioAssetPath: '/audio/geofence_events_en.mp3',
      expectedFileName: 'geofence_events_en.mp3',
      guidanceText: 'Filter pending geofence transition events and record supervisor authorization notes.',
    },
    reports: {
      audioAssetPath: '/audio/reports_en.mp3',
      expectedFileName: 'reports_en.mp3',
      guidanceText: 'Select date range, ward, or department filters, apply preview, and download official PDF or Excel reports.',
    },
    unauthorized: {
      audioAssetPath: '/audio/non_field_en.mp3',
      expectedFileName: 'non_field_en.mp3',
      guidanceText: 'This field account must use the GeoPresence Android mobile app. Sign out to use a management account on the web.',
    },
  },
  mr: {
    login: {
      audioAssetPath: '/audio/login_mr.mp3',
      expectedFileName: 'login_mr.mp3',
      guidanceText: 'तुमचे अधिकृत SMKC युजरनेम आणि पासवर्ड टाका आणि लॉगिन बटणावर दाबा.',
    },
    web_dashboard: {
      audioAssetPath: '/audio/web_dashboard_mr.mp3',
      expectedFileName: 'web_dashboard_mr.mp3',
      guidanceText: 'आजची उपस्थिती संख्या आणि सक्रिय कर्मचारी पहा. थेट नकाशा किंवा अहवालांसाठी डाव्या बाजूचा मेनू वापरा.',
    },
    live_tracking: {
      audioAssetPath: '/audio/live_tracking_mr.mp3',
      expectedFileName: 'live_tracking_mr.mp3',
      guidanceText: 'प्रभाग किंवा विभाग निवडा आणि कर्मचाऱ्याचा मार्ग पाहण्यासाठी नकाशावरील मार्करवर क्लिक करा.',
    },
    wards: {
      audioAssetPath: '/audio/wards_mr.mp3',
      expectedFileName: 'wards_mr.mp3',
      guidanceText: 'सर्व २० प्रभाग मसुदा सीमा आणि निर्देशांक पहा. अधिकृत सर्वेक्षण मंजूर होईपर्यंत सीमा बदल बंद आहेत.',
    },
    geofence_events: {
      audioAssetPath: '/audio/geofence_events_mr.mp3',
      expectedFileName: 'geofence_events_mr.mp3',
      guidanceText: 'प्रलंबित जिओफेन्स नोंदी निवडा आणि पर्यवेक्षकाची मंजुरी नोंदवा.',
    },
    reports: {
      audioAssetPath: '/audio/reports_mr.mp3',
      expectedFileName: 'reports_mr.mp3',
      guidanceText: 'तारीख, प्रभाग आणि विभाग निवडून अधिकृत PDF किंवा Excel अहवाल डाउनलोड करा.',
    },
    unauthorized: {
      audioAssetPath: '/audio/non_field_mr.mp3',
      expectedFileName: 'non_field_mr.mp3',
      guidanceText: 'क्षेत्रीय कर्मचारी खात्यासाठी मोबाईल अ‍ॅप वापरा. वेब व्यवस्थापनासाठी अ‍ॅडमिन खात्याने लॉगिन करा.',
    },
  },
  kn: {
    login: {
      audioAssetPath: '/audio/login_kn.mp3',
      expectedFileName: 'login_kn.mp3',
      guidanceText: 'ನಿಮ್ಮ ಅಧಿಕೃತ SMKC ಬಳಕೆದಾರ ಹೆಸರು ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ ಪೋರ್ಟಲ್‌ಗೆ ಲಾಗಿನ್ ಒತ್ತಿರಿ.',
    },
    web_dashboard: {
      audioAssetPath: '/audio/web_dashboard_kn.mp3',
      expectedFileName: 'web_dashboard_kn.mp3',
      guidanceText: 'ಇಂದಿನ ಹಾಜರಾತಿ ಸಂಖ್ಯೆ ಮತ್ತು ಸಕ್ರಿಯ ಸಿಬ್ಬಂದಿಯನ್ನು ನೋಡಿ. ನೇರ ನಕ್ಷೆ ಅಥವಾ ವರದಿಗಳಿಗೆ ಎಡ ಮೆನು ಬಳಸಿ.',
    },
    live_tracking: {
      audioAssetPath: '/audio/live_tracking_kn.mp3',
      expectedFileName: 'live_tracking_kn.mp3',
      guidanceText: 'ವಾರ್ಡ್ ಅಥವಾ ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ ಮತ್ತು ಮಾರ್ಗವನ್ನು ನೋಡಲು ನಕ್ಷೆಯ ಗುರುತಿನ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.',
    },
    wards: {
      audioAssetPath: '/audio/wards_kn.mp3',
      expectedFileName: 'wards_kn.mp3',
      guidanceText: 'ಎಲ್ಲಾ 20 ಕರಡು ವಾರ್ಡ್ ಗಡಿಗಳನ್ನು ನೋಡಿ. ಅಧಿಕೃತ ಸಮೀಕ್ಷೆಯವರೆಗೆ ಗಡಿ ಬದಲಾವಣೆ ಲಾಕ್ ಆಗಿದೆ.',
    },
    geofence_events: {
      audioAssetPath: '/audio/geofence_events_kn.mp3',
      expectedFileName: 'geofence_events_kn.mp3',
      guidanceText: 'ಬಾಕಿ ಇರುವ ಜಿಯೋಫೆನ್ಸ್ ಘಟನೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಮೇಲ್ವಿಚಾರಕರ ಟಿಪ್ಪಣಿ ದಾಖಲಿಸಿ.',
    },
    reports: {
      audioAssetPath: '/audio/reports_kn.mp3',
      expectedFileName: 'reports_kn.mp3',
      guidanceText: 'ದಿನಾಂಕ, ವಾರ್ಡ್ ಅಥವಾ ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ ಅಧಿಕೃತ PDF ಅಥವಾ Excel ವರದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.',
    },
    unauthorized: {
      audioAssetPath: '/audio/non_field_kn.mp3',
      expectedFileName: 'non_field_kn.mp3',
      guidanceText: 'ಕ್ಷೇತ್ರ ಸಿಬ್ಬಂದಿ ಖಾತೆಗಾಗಿ Android ಮೊಬೈಲ್ ಆ್ಯಪ್ ಬಳಸಿ. ವೆಬ್ ನಿರ್ವಹಣೆಗೆ ಆಡಳಿತ ಖಾತೆಯಿಂದ ಲಾಗಿನ್ ಆಗಿ.',
    },
  },
};
