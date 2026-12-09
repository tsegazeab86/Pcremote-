import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { colorScheme as nwColorScheme } from 'nativewind';
import { darkTheme, lightTheme } from './themes';
import { usePreferencesStore } from '../store/usePreferencesStore';

const ThemeContext = createContext({
  theme: darkTheme,
  themePreference: 'dark',
  resolvedMode: 'dark',
  isDark: true,
  setThemePreference: () => {},
});

export function ThemeProvider({ children }) {
  const systemColorScheme = useColorScheme();
  const themePreference = usePreferencesStore((state) => state.themePreference);
  const setThemePreference = usePreferencesStore((state) => state.setThemePreference);

  const resolvedMode = useMemo(() => {
    if (themePreference === 'system') {
      const detected = systemColorScheme || Appearance.getColorScheme();
      return detected === 'light' ? 'light' : 'dark';
    }
    return themePreference === 'light' ? 'light' : 'dark';
  }, [themePreference, systemColorScheme]);

  const theme = resolvedMode === 'light' ? lightTheme : darkTheme;

  useEffect(() => {
    try {
      nwColorScheme.set(resolvedMode);
    } catch {
      // Safe fallback when NativeWind colorScheme is unavailable in headless environments
    }
    SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {});
  }, [resolvedMode, theme.colors.background]);

  const value = useMemo(
    () => ({
      theme,
      themePreference,
      resolvedMode,
      isDark: resolvedMode === 'dark',
      setThemePreference,
    }),
    [theme, themePreference, resolvedMode, setThemePreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext() {
  return useContext(ThemeContext);
}
