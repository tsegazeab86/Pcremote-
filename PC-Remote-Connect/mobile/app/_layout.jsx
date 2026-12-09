import 'react-native-gesture-handler';
import '../global.css';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider } from '../theme/ThemeProvider';
import { LanguageProvider } from '../translations/LanguageProvider';
import { useTheme } from '../hooks/useTheme';
import { AppErrorBoundary } from '../components/feedback/AppErrorBoundary';
import { initializeMobileRuntimeTransports } from '../services/connection/setupRuntimeTransports';
import { useConnectionStore } from '../store/connectionStore';

initializeMobileRuntimeTransports();

function RootNavigator() {
  const { isDark, theme } = useTheme();

  useEffect(() => {
    useConnectionStore.getState().loadTrustedPCs();
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={theme.colors.background} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <LanguageProvider>
            <AppErrorBoundary>
              <RootNavigator />
            </AppErrorBoundary>
          </LanguageProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
