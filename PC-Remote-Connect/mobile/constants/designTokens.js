import { darkTheme, lightTheme } from '../theme/themes';
import { darkColors, lightColors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { radius } from '../theme/radius';
import { shadows } from '../theme/shadows';
import { gradients } from '../theme/gradients';

export const DESIGN_TOKENS = {
  colors: {
    dark: darkColors,
    light: lightColors,
  },
  spacing,
  typography,
  radius,
  shadows,
  gradients,
  themes: {
    dark: darkTheme,
    light: lightTheme,
  },
};
