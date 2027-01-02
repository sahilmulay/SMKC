import { Alert, Linking, Platform } from 'react-native';
import { AppLang, t } from '../i18n/translations';

/**
 * Guides Android 11+ users to grant "Allow all the time" location access
 * when background permission cannot be granted via an in-app popup alone.
 */
export function promptBackgroundLocationSettings(language: AppLang): void {
  Alert.alert(
    t(language, 'bgPermDialogTitle'),
    t(language, 'bgPermDialogDesc'),
    [
      { text: t(language, 'dismissBtn'), style: 'cancel' },
      {
        text: t(language, 'openSettingsBtn'),
        onPress: () => {
          void Linking.openSettings().catch(() => undefined);
        },
      },
    ]
  );
}

/**
 * Opens Android Battery Optimization settings (falling back to App Info)
 * so OEM battery managers (Xiaomi, Samsung, Oppo, Vivo, Realme) don't kill
 * the duty location tracking service.
 */
export function promptBatteryOptimizationSettings(language: AppLang): void {
  Alert.alert(
    t(language, 'batterySettingsTitle'),
    t(language, 'batterySettingsDesc'),
    [
      { text: t(language, 'dismissBtn'), style: 'cancel' },
      {
        text: t(language, 'batterySettingsBtn'),
        onPress: () => {
          if (Platform.OS === 'android') {
            void Linking.sendIntent(
              'android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS'
            ).catch(() => {
              void Linking.openSettings().catch(() => undefined);
            });
          } else {
            void Linking.openSettings().catch(() => undefined);
          }
        },
      },
    ]
  );
}
