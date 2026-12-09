import React from 'react';
import { Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { MousePointer2 } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { SPRING_PRESETS } from '../../constants/animations';
import { useMotionAllowed } from '../../hooks/useAnimations';

/**
 * Reusable interactive TouchpadSurface preview.
 * Stage 3: provides local visual gesture feedback only (no remote PC cursor transmission).
 */
export function TouchpadSurface({ hintText, onGestureDetected, height = 280 }) {
  const { theme } = useTheme();
  const motionAllowed = useMotionAllowed();
  const pointerX = useSharedValue(0);
  const pointerY = useSharedValue(0);
  const active = useSharedValue(0);

  const notify = (eventLabel) => {
    onGestureDetected?.(eventLabel);
  };

  const panGesture = Gesture.Pan()
    .onBegin(() => {
      active.value = withTiming(1, { duration: 100 });
    })
    .onUpdate((e) => {
      pointerX.value = Math.max(-90, Math.min(90, e.translationX * 0.45));
      pointerY.value = Math.max(-70, Math.min(70, e.translationY * 0.45));
    })
    .onEnd(() => {
      pointerX.value = motionAllowed ? withSpring(0, SPRING_PRESETS.gentle) : 0;
      pointerY.value = motionAllowed ? withSpring(0, SPRING_PRESETS.gentle) : 0;
      active.value = withTiming(0, { duration: 180 });
      runOnJS(notify)('pan');
    });

  const tapGesture = Gesture.Tap().onEnd(() => {
    runOnJS(notify)('tap');
  });

  const composed = Gesture.Race(panGesture, tapGesture);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: pointerX.value },
      { translateY: pointerY.value },
      { scale: 1 + active.value * 0.16 },
    ],
    opacity: 0.45 + active.value * 0.55,
  }));

  return (
    <GestureDetector gesture={composed}>
      <View
        style={[
          theme.shadows.card,
          {
            height,
            borderRadius: theme.radius.xl,
            backgroundColor: theme.colors.surface,
            borderWidth: 1.5,
            borderColor: theme.colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: theme.spacing.lg,
          },
        ]}
      >
        <Animated.View
          style={[
            indicatorStyle,
            {
              width: 56,
              height: 56,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.primaryMuted,
              borderWidth: 1.5,
              borderColor: theme.colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            },
          ]}
        >
          <MousePointer2 size={22} color={theme.colors.primary} />
        </Animated.View>
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
          {hintText}
        </Text>
      </View>
    </GestureDetector>
  );
}
