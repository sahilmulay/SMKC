import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import './src/services/backgroundTracking';
import { AppProvider, useApp } from './src/context/AppContext';
import { resolveGuidanceRole } from './src/guidance/guidanceEngine';
import { Colors } from './src/theme/tokens';
import { LoginScreen } from './src/screens/LoginScreen';
import { EmployeeDashboardScreen } from './src/screens/EmployeeDashboardScreen';
import { SupervisorDashboardScreen } from './src/screens/SupervisorDashboardScreen';
import { NonFieldRoleScreen } from './src/screens/NonFieldRoleScreen';

function RootNavigator() {
  const { isBootstrapping, user } = useApp();

  if (isBootstrapping) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const role = resolveGuidanceRole(user.roles, Boolean(user.employee));
  if (role === 'supervisor') {
    return <SupervisorDashboardScreen />;
  }
  if (role === 'fieldEmployee') {
    return <EmployeeDashboardScreen />;
  }
  return <NonFieldRoleScreen />;
}

export default function App() {
  useEffect(() => {
    if (__DEV__) return;
    (async () => {
      try {
        const res = await Updates.checkForUpdateAsync();
        if (res.isAvailable) {
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        }
      } catch {
        // Offline or running inside Expo Go; ignore safely
      }
    })();
  }, []);

  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: Colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
