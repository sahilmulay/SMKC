import AsyncStorage from '@react-native-async-storage/async-storage';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import { Alert, Linking, Platform } from 'react-native';
import { AppLang, t } from '../i18n/translations';

const MANAGE_UNUSED_PROMPT_KEY = 'smkc_manage_unused_prompted_v1';

export interface PermissionAuditResult {
  servicesEnabled: boolean;
  foregroundGranted: boolean;
  backgroundGranted: boolean;
  cameraGranted: boolean;
}

export async function isBackgroundLocationGranted(): Promise<boolean> {
  try {
    const res = await Location.getBackgroundPermissionsAsync();
    return res.status === 'granted';
  } catch {
    return false;
  }
}

export async function promptEnableDeviceLocation(): Promise<boolean> {
  try {
    const enabled = await Location.hasServicesEnabledAsync();
    if (enabled) return true;

    if (Platform.OS === 'android') {
      try {
        await Location.enableNetworkProviderAsync();
      } catch {
        // User declined or provider prompt unavailable
      }
      const afterPrompt = await Location.hasServicesEnabledAsync();
      if (afterPrompt) return true;
    }

    Alert.alert(
      'Location (GPS) Is Turned Off',
      'Please turn ON Location from your notification bar or Settings so SMKC GeoPresence can record attendance and duty tracking.',
      [
        { text: 'Not Now', style: 'cancel' },
        {
          text: 'Location Settings',
          onPress: () => {
            if (Platform.OS === 'android') {
              void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() =>
                Linking.openSettings()
              );
            } else {
              void Linking.openSettings();
            }
          },
        },
      ]
    );
    return false;
  } catch {
    return false;
  }
}

export async function auditAndPromptPermissions(): Promise<PermissionAuditResult> {
  const [servicesEnabled, fg, bg, cam] = await Promise.all([
    Location.hasServicesEnabledAsync().catch(() => true),
    Location.getForegroundPermissionsAsync().catch(() => ({ status: 'undetermined' })),
    Platform.OS === 'android'
      ? Location.getBackgroundPermissionsAsync().catch(() => ({ status: 'undetermined' }))
      : Promise.resolve({ status: 'granted' }),
    Camera.getCameraPermissionsAsync().catch(() => ({ status: 'undetermined' })),
  ]);

  const result: PermissionAuditResult = {
    servicesEnabled,
    foregroundGranted: fg.status === 'granted',
    backgroundGranted: bg.status === 'granted',
    cameraGranted: cam.status === 'granted',
  };

  if (!result.servicesEnabled) {
    await promptEnableDeviceLocation();
    return result;
  }

  if (!result.foregroundGranted) {
    const req = await Location.requestForegroundPermissionsAsync().catch(() => null);
    result.foregroundGranted = req?.status === 'granted';
    if (!result.foregroundGranted) {
      Alert.alert(
        'Location Permission Required',
        'SMKC GeoPresence needs Location permission to verify attendance and duty tracking.',
        [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Open App Info', onPress: () => void Linking.openSettings() },
        ]
      );
      return result;
    }
  }

  if (!result.cameraGranted) {
    const reqCam = await Camera.requestCameraPermissionsAsync().catch(() => null);
    result.cameraGranted = reqCam?.status === 'granted';
    if (!result.cameraGranted) {
      Alert.alert(
        'Camera Permission Required',
        'SMKC GeoPresence needs Camera permission for check-in and check-out photos.',
        [
          { text: 'Not Now', style: 'cancel' },
          { text: 'Open App Info', onPress: () => void Linking.openSettings() },
        ]
      );
      return result;
    }
  }

  if (Platform.OS === 'android' && !result.backgroundGranted) {
    await promptAllowAllTheTimeLocation();
  }

  return result;
}

export async function promptAllowAllTheTimeLocation(
  onStatusChange?: (granted: boolean) => void
): Promise<boolean> {
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') {
      onStatusChange?.(false);
      Alert.alert(
        'Location Permission Required',
        'Please allow location access first, then set it to "Allow all the time" in App Settings.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open App Info', onPress: () => void Linking.openSettings() },
        ]
      );
      return false;
    }

    const currentBg = await Location.getBackgroundPermissionsAsync();
    if (currentBg.status === 'granted') {
      onStatusChange?.(true);
      return true;
    }

    return await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Change Location to "Allow all the time"',
        'SMKC GeoPresence needs Location set to "Allow all the time" so 30-second duty tracking continues when your screen is off or the app is in the background.',
        [
          {
            text: 'Not Now',
            style: 'cancel',
            onPress: () => {
              onStatusChange?.(false);
              resolve(false);
            },
          },
          {
            text: 'Allow All The Time',
            onPress: () => {
              void (async () => {
                try {
                  const res = await Location.requestBackgroundPermissionsAsync();
                  const granted = res.status === 'granted';
                  onStatusChange?.(granted);
                  if (!granted) {
                    Alert.alert(
                      'Select "Allow all the time"',
                      'On the next screen, tap Permissions → Location → Allow all the time.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Open App Info', onPress: () => void Linking.openSettings() },
                      ]
                    );
                  }
                  resolve(granted);
                } catch {
                  onStatusChange?.(false);
                  void Linking.openSettings();
                  resolve(false);
                }
              })();
            },
          },
        ]
      );
    });
  } catch {
    onStatusChange?.(false);
    return false;
  }
}

export async function promptDisableManageIfUnused(options?: { force?: boolean }): Promise<void> {
  if (Platform.OS !== 'android') return;

  if (!options?.force) {
    try {
      const alreadyPrompted = await AsyncStorage.getItem(MANAGE_UNUSED_PROMPT_KEY);
      if (alreadyPrompted === '1') return;
    } catch {
      // continue to prompt if storage read fails
    }
  }

  const markPrompted = async () => {
    try {
      await AsyncStorage.setItem(MANAGE_UNUSED_PROMPT_KEY, '1');
    } catch {
      // ignore
    }
  };

  Alert.alert(
    'Turn Off "Manage app if unused"',
    'To prevent Android from pausing tracking or removing permissions:\n\n1. Tap "Open App Info" below\n2. Turn OFF "Manage app if unused"\n3. Tap Permissions → Location → select "Allow all the time"',
    [
      {
        text: 'Later',
        style: 'cancel',
        onPress: () => {
          void markPrompted();
        },
      },
      {
        text: 'Open App Info',
        onPress: () => {
          void markPrompted();
          void Linking.openSettings();
        },
      },
    ]
  );
}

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
