# Animation Effects Inventory (Stage 3)

All animations use `react-native-reanimated` (`~3.17.4`), respect OS `useReducedMotion()` and the in-app `animationsEnabled` toggle, and clean up `cancelAnimation` / timers on unmount.

## Core Hooks Implemented (`mobile/hooks/useAnimations.js`)

1. `useEntranceAnimation` — Fade In, Slide In, Scale In, Smooth Transition
2. `usePressAnimation` — Press Feedback (scale + opacity) & Spring Interaction
3. `usePulseAnimation` — Continuous status indicator pulse
4. `useShimmerAnimation` — Skeleton loader shimmer wave
5. `useRotationAnimation` — Continuous loader ring rotation
6. `CustomSwitch` — Animated track color interpolation + spring thumb slide
7. `TouchpadSurface` — Gesture-driven pointer spring & scale feedback

## Progress Toward the 105-Effect Target

Rather than creating 105 duplicated component files, effects are parameterized in `mobile/constants/animations.js` (`EFFECT_CATALOG`).

| Category                        | Target | Implemented in Stage 3 | Status |
| ------------------------------- | -----: | ---------------------: | ------ |
| Button effects                  |     20 |                      6 | Core press/spring/disabled/loading presets active |
| Card effects                    |     15 |                      5 | Entrance fade/slide/scale, glass/gradient presets active |
| Text effects                    |     10 |                      3 | Fade reveal, subtitle slide, status label active |
| Background effects              |     10 |                      2 | Hero & action linear gradients active |
| Loader effects                  |     10 |                      3 | SVG ring rotation, shimmer skeleton, pulse dot active |
| Navigation effects              |     10 |                      3 | Fade stack transition, active tab highlight, header layout |
| Border and shadow effects       |     10 |                      2 | Focus border state, status pulse ring active |
| Transition effects              |     10 |                      3 | Modal fade, BottomSheet slide, Toast slide-down active |
| Gesture and interaction effects |     10 |                      3 | Touchpad pan/tap indicator, switch spring, haptics sync |
| **Total**                       | **105**|                 **30** | Remaining 75 specialized presets deferred to feature stages |
