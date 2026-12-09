import { Platform } from 'react-native';

function createShadow(shadowColor, offsetY, opacity, radiusPx, elevation) {
  if (Platform.OS === 'android') {
    return { elevation };
  }
  return {
    shadowColor,
    shadowOffset: { width: 0, height: offsetY },
    shadowOpacity: opacity,
    shadowRadius: radiusPx,
  };
}

export const shadows = {
  dark: {
    card: createShadow('#000000', 6, 0.35, 14, 4),
    button: createShadow('#2563EB', 4, 0.32, 10, 4),
    floating: createShadow('#2563EB', 8, 0.4, 16, 8),
    modal: createShadow('#000000', 12, 0.55, 24, 12),
  },
  light: {
    card: createShadow('#0F172A', 4, 0.08, 12, 3),
    button: createShadow('#2563EB', 4, 0.2, 8, 3),
    floating: createShadow('#2563EB', 8, 0.28, 14, 6),
    modal: createShadow('#0F172A', 12, 0.2, 24, 10),
  },
};
