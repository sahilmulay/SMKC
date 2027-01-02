import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Alert, Linking, Platform } from 'react-native';

const MANAGE_UNUSED_PROMPT_KEY = 'smkc_manage_unused_prompted_v1';

export async function isBackgroundLocationGranted(): Promise<boolean> {
  try {
    const res = await Location.getBackgroundPermissionsAsync();
    return res.status === 'granted';
  } catch {
    return false;
  }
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
