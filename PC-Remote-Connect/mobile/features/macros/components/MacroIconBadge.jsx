import React from 'react';
import { View } from 'react-native';
import {
  BookOpen,
  Briefcase,
  Gamepad2,
  Music,
  Presentation,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';

const ICON_MAP = {
  briefcase: Briefcase,
  presentation: Presentation,
  music: Music,
  book: BookOpen,
  terminal: Terminal,
  sparkles: Sparkles,
  zap: Zap,
  gamepad: Gamepad2,
};

export function MacroIconBadge({ icon = 'zap', color, size = 20, boxSize = 42 }) {
  const { theme } = useTheme();
  const IconComp = ICON_MAP[icon] || Zap;
  const resolvedColor = color || theme.colors.primary;

  return (
    <View
      style={{
        width: boxSize,
        height: boxSize,
        borderRadius: theme.radius.md,
        backgroundColor: `${resolvedColor}22`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <IconComp size={size} color={resolvedColor} />
    </View>
  );
}
