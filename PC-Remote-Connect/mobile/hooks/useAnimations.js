import { useEffect } from 'react';
import {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withRepeat,
  withSequence,
  cancelAnimation,
  useReducedMotion,
} from 'react-native-reanimated';
import { ANIMATION_TIMING, SPRING_PRESETS, EASING_PRESETS } from '../constants/animations';
import { usePreferencesStore } from '../store/usePreferencesStore';

/**
 * Global check combining OS reduced-motion accessibility preference and in-app setting.
 */
export function useMotionAllowed() {
  const reducedMotion = useReducedMotion();
  const animationsEnabled = usePreferencesStore((state) => state.animationsEnabled);
  return animationsEnabled && !reducedMotion;
}

/**
 * 1. Fade In / 2. Fade Out / 3. Slide In / 5. Scale In / 11. Smooth Transition entrance hook.
 */
export function useEntranceAnimation({
  delay = 0,
  translateY = 12,
  initialScale = 0.97,
  duration = ANIMATION_TIMING.normal,
} = {}) {
  const motionAllowed = useMotionAllowed();
  const opacity = useSharedValue(motionAllowed ? 0 : 1);
  const offset = useSharedValue(motionAllowed ? translateY : 0);
  const scale = useSharedValue(motionAllowed ? initialScale : 1);

  useEffect(() => {
    if (!motionAllowed) {
      opacity.value = 1;
      offset.value = 0;
      scale.value = 1;
      return;
    }

    const timer = setTimeout(() => {
      opacity.value = withTiming(1, { duration, easing: EASING_PRESETS.decelerate });
      offset.value = withTiming(0, { duration, easing: EASING_PRESETS.decelerate });
      scale.value = withSpring(1, SPRING_PRESETS.gentle);
    }, delay);

    return () => {
      clearTimeout(timer);
      cancelAnimation(opacity);
      cancelAnimation(offset);
      cancelAnimation(scale);
    };
  }, [motionAllowed, delay, duration, opacity, offset, scale]);

  return useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: offset.value }, { scale: scale.value }],
  }));
}

/**
 * 6. Press Feedback & 10. Spring Interaction hook for buttons and interactive cards.
 */
export function usePressAnimation({ pressedScale = 0.97, pressedOpacity = 0.9 } = {}) {
  const motionAllowed = useMotionAllowed();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const onPressIn = () => {
    if (!motionAllowed) return;
    scale.value = withSpring(pressedScale, SPRING_PRESETS.snappy);
    opacity.value = withTiming(pressedOpacity, { duration: ANIMATION_TIMING.instant });
  };

  const onPressOut = () => {
    if (!motionAllowed) return;
    scale.value = withSpring(1, SPRING_PRESETS.snappy);
    opacity.value = withTiming(1, { duration: ANIMATION_TIMING.fast });
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return { animatedStyle, onPressIn, onPressOut };
}

/**
 * 7. Pulse animation hook for active status indicators.
 */
export function usePulseAnimation(active = true) {
  const motionAllowed = useMotionAllowed();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!active || !motionAllowed) {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      scale.value = 1;
      opacity.value = 1;
      return;
    }

    scale.value = withRepeat(
      withSequence(
        withTiming(1.18, { duration: ANIMATION_TIMING.pulse / 2, easing: EASING_PRESETS.standard }),
        withTiming(1, { duration: ANIMATION_TIMING.pulse / 2, easing: EASING_PRESETS.standard })
      ),
      -1,
      false
    );

    opacity.value = withRepeat(
      withSequence(
        withTiming(0.55, { duration: ANIMATION_TIMING.pulse / 2 }),
        withTiming(1, { duration: ANIMATION_TIMING.pulse / 2 })
      ),
      -1,
      false
    );

    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
    };
  }, [active, motionAllowed, scale, opacity]);

  return useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));
}

/**
 * 8. Shimmer opacity wave hook for skeleton loaders.
 */
export function useShimmerAnimation(active = true) {
  const motionAllowed = useMotionAllowed();
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    if (!active || !motionAllowed) {
      cancelAnimation(opacity);
      opacity.value = 0.55;
      return;
    }

    opacity.value = withRepeat(
      withSequence(
        withTiming(0.95, { duration: ANIMATION_TIMING.shimmer / 2 }),
        withTiming(0.4, { duration: ANIMATION_TIMING.shimmer / 2 })
      ),
      -1,
      false
    );

    return () => {
      cancelAnimation(opacity);
    };
  }, [active, motionAllowed, opacity]);

  return useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));
}

/**
 * 9. Continuous rotation hook for loaders.
 */
export function useRotationAnimation(active = true) {
  const motionAllowed = useMotionAllowed();
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (!active || !motionAllowed) {
      cancelAnimation(rotation);
      rotation.value = 0;
      return;
    }

    rotation.value = withRepeat(
      withTiming(360, { duration: ANIMATION_TIMING.spin, easing: EASING_PRESETS.linear }),
      -1,
      false
    );

    return () => {
      cancelAnimation(rotation);
    };
  }, [active, motionAllowed, rotation]);

  return useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
}
