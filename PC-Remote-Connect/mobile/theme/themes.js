import { darkColors, lightColors } from './colors';
import { spacing } from './spacing';
import { typography } from './typography';
import { radius } from './radius';
import { shadows } from './shadows';
import { gradients } from './gradients';

export const darkTheme = {
  mode: 'dark',
  isDark: true,
  colors: darkColors,
  spacing,
  typography,
  radius,
  shadows: shadows.dark,
  gradients: {
    ...gradients,
    heroCard: gradients.darkHero,
  },
};

export const lightTheme = {
  mode: 'light',
  isDark: false,
  colors: lightColors,
  spacing,
  typography,
  radius,
  shadows: shadows.light,
  gradients: {
    ...gradients,
    heroCard: gradients.lightHero,
  },
};

export const themes = {
  dark: darkTheme,
  light: lightTheme,
};
