import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Laptop, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { usePressAnimation } from '../../hooks/useAnimations';
import { ConnectionBadge } from '../status/ConnectionBadge';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function DeviceCard({
  deviceName,
  subtitle,
  status = 'DISCONNECTED',
  trusted = false,
  onPress,
  style,
}) {
  const { theme } = useTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedScale: 0.98 });

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPress ? onPressIn : undefined}
      onPressOut={onPress ? onPressOut : undefined}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'none'}
      style={[
        animatedStyle,
        theme.shadows.card,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: trusted ? theme.colors.primary : theme.colors.border,
          padding: theme.spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.elevated,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Laptop size={20} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[theme.typography.h3, { color: theme.colors.mainText }]} numberOfLines={1}>
            {deviceName}
          </Text>
          {subtitle ? (
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ConnectionBadge status={status} />
        {onPress ? <ChevronRight size={18} color={theme.colors.secondaryText} /> : null}
      </View>
    </AnimatedPressable>
  );
}
