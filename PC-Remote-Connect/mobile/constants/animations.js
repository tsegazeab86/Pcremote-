import { Easing } from 'react-native-reanimated';

/**
 * Parameterized animation presets grouped by UI effect category.
 * Rather than duplicating 105 separate components, presets combine cleanly via hooks & props.
 */
export const ANIMATION_TIMING = {
  instant: 120,
  fast: 180,
  normal: 260,
  slow: 420,
  pulse: 1400,
  shimmer: 1200,
  spin: 1000,
};

export const SPRING_PRESETS = {
  snappy: { damping: 18, stiffness: 280, mass: 0.9 },
  gentle: { damping: 20, stiffness: 160, mass: 1 },
  bouncy: { damping: 12, stiffness: 220, mass: 0.85 },
};

export const EASING_PRESETS = {
  standard: Easing.bezier(0.2, 0.8, 0.2, 1),
  accelerate: Easing.bezier(0.4, 0, 1, 1),
  decelerate: Easing.bezier(0, 0, 0.2, 1),
  linear: Easing.linear,
};

/**
 * Catalog of animation preset definitions across the 9 design categories.
 * Note: Stage 3 implements core motion presets (Fade, Slide, Scale, Press, Pulse, Shimmer,
 * Rotation, Spring, Smooth Transition) and documents exact coverage in docs/ANIMATION_EFFECTS.md.
 */
export const EFFECT_CATALOG = {
  buttons: ['pressScale', 'pressOpacity', 'springBounce', 'loadingPulse', 'disabledFade', 'fabLift'],
  cards: ['fadeInUp', 'scaleIn', 'elevatedHover', 'glassGlow', 'pressTilt'],
  text: ['fadeReveal', 'slideSubtitle', 'statusTick'],
  backgrounds: ['gradientShift', 'ambientAura'],
  loaders: ['spinnerRotate', 'skeletonShimmer', 'pulseDot'],
  navigation: ['tabIconSpring', 'tabIndicatorSlide', 'headerFade'],
  borders: ['neonFocusBorder', 'statusRingPulse'],
  transitions: ['modalFadeScale', 'sheetSlideUp', 'toastSlideDown'],
  gestures: ['touchRipple', 'dragFeedback', 'switchSlide'],
};
