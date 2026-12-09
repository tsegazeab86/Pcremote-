import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useEntranceAnimation } from '../../hooks/useAnimations';

export function Toast({
  visible,
  message,
  type = 'info',
  duration = 2600,
  onDismiss,
}) {
  const { theme } = useTheme();
  const entranceStyle = useEntranceAnimation({ translateY: -14, initialScale: 0.96, duration: 200 });

  useEffect(() => {
    if (!visible || !onDismiss || duration <= 0) return;
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [visible, onDismiss, duration]);

  if (!visible || !message) return null;

  const iconMap = {
    success: <CheckCircle2 size={18} color={theme.colors.success} />,
    error: <AlertCircle size={18} color={theme.colors.error} />,
    warning: <AlertCircle size={18} color={theme.colors.warning} />,
    info: <Info size={18} color={theme.colors.primary} />,
  };

  return (
    <Animated.View
      style={[
        entranceStyle,
        theme.shadows.floating,
        {
          position: 'absolute',
          top: 56,
          left: 16,
          right: 16,
          zIndex: 100,
          backgroundColor: theme.colors.elevated,
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: theme.colors.border,
          paddingHorizontal: 14,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        },
      ]}
    >
      {iconMap[type] || iconMap.info}
      <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, flex: 1 }]}>
        {message}
      </Text>
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss">
          <X size={16} color={theme.colors.secondaryText} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
