import React from 'react';
import { Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { MousePointer2, ArrowUpDown } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';

export function TouchpadSurface({
  gesture,
  indicatorAnimatedStyle,
  surfaceGlowStyle,
  mode,
  twoFingerScrollEnabled,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('touchpad.title')}
        style={[
          theme.shadows.card,
          {
            flex: 1,
            minHeight: 240,
            borderRadius: theme.radius.xl,
            borderWidth: 1.5,
            borderColor: theme.colors.glassBorder,
            overflow: 'hidden',
          },
        ]}
      >
        <LinearGradient
          colors={theme.gradients.heroCard.colors}
          start={theme.gradients.heroCard.start}
          end={theme.gradients.heroCard.end}
          style={{ flex: 1, padding: theme.spacing.lg, justifyContent: 'space-between' }}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              surfaceGlowStyle,
              {
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: theme.colors.primary,
              },
            ]}
          />

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: theme.radius.pill,
                backgroundColor: theme.colors.elevated,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Text style={[theme.typography.statusLabel, { color: theme.colors.primary }]}>
                {mode === 'advanced' ? t('touchpad.modeAdvanced') : t('touchpad.modeBasic')}
              </Text>
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: theme.radius.pill,
                backgroundColor: theme.colors.elevated,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <ArrowUpDown
                size={12}
                color={twoFingerScrollEnabled ? theme.colors.success : theme.colors.secondaryText}
              />
              <Text
                style={[
                  theme.typography.caption,
                  {
                    fontSize: 11,
                    color: twoFingerScrollEnabled ? theme.colors.mainText : theme.colors.secondaryText,
                  },
                ]}
              >
                {twoFingerScrollEnabled ? t('touchpad.scrollActive') : t('touchpad.scrollDisabled')}
              </Text>
            </View>
          </View>

          <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
            <Animated.View
              pointerEvents="none"
              style={[
                indicatorAnimatedStyle,
                {
                  width: 66,
                  height: 66,
                  borderRadius: theme.radius.pill,
                  backgroundColor: theme.colors.primaryMuted,
                  borderWidth: 1.5,
                  borderColor: theme.colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                },
              ]}
            >
              <MousePointer2 size={24} color={theme.colors.primary} />
            </Animated.View>
          </View>

          <Text
            style={[
              theme.typography.caption,
              { color: theme.colors.secondaryText, textAlign: 'center' },
            ]}
          >
            {mode === 'advanced' ? t('touchpad.surfaceHintAdvanced') : t('touchpad.surfaceHintBasic')}
          </Text>
        </LinearGradient>
      </View>
    </GestureDetector>
  );
}
