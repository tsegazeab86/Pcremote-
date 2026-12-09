import { useCallback, useMemo, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import { SPRING_PRESETS } from '../../../constants/animations';
import { useMotionAllowed } from '../../../hooks/useAnimations';
import { useConnectionStore } from '../../../store/connectionStore';
import { usePreferencesStore } from '../../../store/usePreferencesStore';
import { triggerHaptic } from '../../../services/haptics';
import { useTouchpadStore } from '../store/touchpadStore';
import { PointerMovementEngine } from '../services/PointerMovement';
import { GESTURE_THRESHOLDS, createGestureSession } from '../services/GestureProcessor';
import { defaultMouseCommandService } from '../services/MouseCommandService';

export function useTouchpadGestures() {
  const motionAllowed = useMotionAllowed();
  const globalHaptics = usePreferencesStore((s) => s.hapticsEnabled);

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const activeTransport = useConnectionStore((s) => s.activeTransport);
  const pcInfo = useConnectionStore((s) => s.pcInfo);

  const mode = useTouchpadStore((s) => s.mode);
  const pointerSensitivity = useTouchpadStore((s) => s.pointerSensitivity);
  const customSensitivity = useTouchpadStore((s) => s.customSensitivity);
  const scrollSensitivity = useTouchpadStore((s) => s.scrollSensitivity);
  const pointerAcceleration = useTouchpadStore((s) => s.pointerAcceleration);
  const touchpadHaptics = useTouchpadStore((s) => s.hapticFeedback);
  const doubleTapEnabled = useTouchpadStore((s) => s.doubleTapEnabled);
  const twoFingerScrollEnabled = useTouchpadStore((s) => s.twoFingerScrollEnabled);
  const twoFingerRightClickEnabled = useTouchpadStore((s) => s.twoFingerRightClickEnabled);

  const hapticsActive = globalHaptics && touchpadHaptics;
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const engineRef = useRef(new PointerMovementEngine());
  const sessionRef = useRef(createGestureSession());

  const [lastGestureEvent, setLastGestureEvent] = useState(null);
  const [lastCommandResult, setLastCommandResult] = useState(null);

  // Reanimated shared values for zero-rerender 60fps surface feedback
  const indicatorX = useSharedValue(0);
  const indicatorY = useSharedValue(0);
  const touchActive = useSharedValue(0);
  const scrollActive = useSharedValue(0);
  const prevOneX = useSharedValue(0);
  const prevOneY = useSharedValue(0);
  const prevTwoX = useSharedValue(0);
  const prevTwoY = useSharedValue(0);

  const emitHaptic = useCallback(
    (type = 'light') => {
      triggerHaptic(type, hapticsActive);
    },
    [hapticsActive]
  );

  const recordOutcome = useCallback((gestureKey, result, extra = {}) => {
    setLastGestureEvent({
      gestureKey,
      timestamp: Date.now(),
      ...extra,
    });
    setLastCommandResult(result);
  }, []);

  const handleMoveDelta = useCallback(
    async (rawDx, rawDy) => {
      if (!sessionRef.current.canDispatchMove()) {
        return;
      }
      const processed = engineRef.current.processMove(rawDx, rawDy, {
        pointerSensitivity,
        customSensitivity,
        pointerAcceleration,
      });
      if (!processed) return;

      const res = await defaultMouseCommandService.sendMove(processed.deltaX, processed.deltaY);
      setLastCommandResult(res);
    },
    [pointerSensitivity, customSensitivity, pointerAcceleration]
  );

  const handleMoveEnd = useCallback(
    (cancelled = false) => {
      engineRef.current.reset();
      if (cancelled) {
        sessionRef.current.cancel();
        recordOutcome('touchpad.gestures.cancelled', { ok: false, delivered: false });
      } else {
        sessionRef.current.end();
        setLastGestureEvent({ gestureKey: 'touchpad.gestures.move', timestamp: Date.now() });
      }
    },
    [recordOutcome]
  );

  const handleScrollDelta = useCallback(
    async (rawDx, rawDy) => {
      if (!twoFingerScrollEnabled) return;
      if (!sessionRef.current.canDispatchMove()) return;
      const processed = engineRef.current.processScroll(rawDx, rawDy, { scrollSensitivity });
      if (!processed) return;
      const res = await defaultMouseCommandService.sendScroll(processed.deltaX, processed.deltaY);
      setLastCommandResult(res);
    },
    [twoFingerScrollEnabled, scrollSensitivity]
  );

  const handleScrollEnd = useCallback(() => {
    engineRef.current.reset();
    sessionRef.current.end();
    setLastGestureEvent({ gestureKey: 'touchpad.gestures.scroll', timestamp: Date.now() });
  }, []);

  const triggerLeftClick = useCallback(async () => {
    emitHaptic('light');
    const res = await defaultMouseCommandService.sendLeftClick();
    recordOutcome('touchpad.gestures.leftClick', res);
  }, [emitHaptic, recordOutcome]);

  const triggerDoubleClick = useCallback(async () => {
    emitHaptic('medium');
    const res = await defaultMouseCommandService.sendDoubleClick();
    recordOutcome('touchpad.gestures.doubleClick', res);
  }, [emitHaptic, recordOutcome]);

  const triggerRightClick = useCallback(async () => {
    emitHaptic('medium');
    const res = await defaultMouseCommandService.sendRightClick();
    recordOutcome('touchpad.gestures.rightClick', res);
  }, [emitHaptic, recordOutcome]);

  const triggerMiddleClick = useCallback(async () => {
    emitHaptic('selection');
    const res = await defaultMouseCommandService.sendMiddleClick();
    recordOutcome('touchpad.gestures.middleClick', res);
  }, [emitHaptic, recordOutcome]);

  const gesture = useMemo(() => {
    const singleTap = Gesture.Tap()
      .numberOfTaps(1)
      .maxPointers(1)
      .maxDistance(GESTURE_THRESHOLDS.MAX_TAP_DISTANCE_PX)
      .onEnd((_e, success) => {
        if (success) {
          runOnJS(triggerLeftClick)();
        }
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxPointers(1)
      .maxDistance(GESTURE_THRESHOLDS.MAX_TAP_DISTANCE_PX + 2)
      .maxDelay(GESTURE_THRESHOLDS.DOUBLE_TAP_MAX_DELAY_MS)
      .onEnd((_e, success) => {
        if (success) {
          runOnJS(triggerDoubleClick)();
        }
      });

    const twoFingerTap = Gesture.Tap()
      .numberOfTaps(1)
      .minPointers(2)
      .maxPointers(2)
      .maxDistance(GESTURE_THRESHOLDS.TWO_FINGER_TAP_MAX_DISTANCE_PX)
      .enabled(twoFingerRightClickEnabled)
      .onEnd((_e, success) => {
        if (success) {
          runOnJS(triggerRightClick)();
        }
      });

    const oneFingerPan = Gesture.Pan()
      .minPointers(1)
      .maxPointers(1)
      .minDistance(GESTURE_THRESHOLDS.MIN_PAN_DISTANCE_PX)
      .onBegin(() => {
        prevOneX.value = 0;
        prevOneY.value = 0;
        touchActive.value = withTiming(1, { duration: 90 });
      })
      .onUpdate((e) => {
        const dx = e.translationX - prevOneX.value;
        const dy = e.translationY - prevOneY.value;
        prevOneX.value = e.translationX;
        prevOneY.value = e.translationY;

        indicatorX.value = Math.max(-110, Math.min(110, e.translationX * 0.4));
        indicatorY.value = Math.max(-85, Math.min(85, e.translationY * 0.4));

        if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
          runOnJS(handleMoveDelta)(dx, dy);
        }
      })
      .onFinalize((_e, success) => {
        indicatorX.value = motionAllowed ? withSpring(0, SPRING_PRESETS.gentle) : 0;
        indicatorY.value = motionAllowed ? withSpring(0, SPRING_PRESETS.gentle) : 0;
        touchActive.value = withTiming(0, { duration: 150 });
        runOnJS(handleMoveEnd)(!success);
      });

    const twoFingerPan = Gesture.Pan()
      .minPointers(2)
      .maxPointers(2)
      .minDistance(GESTURE_THRESHOLDS.MIN_PAN_DISTANCE_PX)
      .enabled(twoFingerScrollEnabled)
      .onBegin(() => {
        prevTwoX.value = 0;
        prevTwoY.value = 0;
        scrollActive.value = withTiming(1, { duration: 90 });
      })
      .onUpdate((e) => {
        const dx = e.translationX - prevTwoX.value;
        const dy = e.translationY - prevTwoY.value;
        prevTwoX.value = e.translationX;
        prevTwoY.value = e.translationY;

        indicatorY.value = Math.max(-70, Math.min(70, e.translationY * 0.35));

        if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
          runOnJS(handleScrollDelta)(dx, dy);
        }
      })
      .onFinalize(() => {
        indicatorY.value = motionAllowed ? withSpring(0, SPRING_PRESETS.gentle) : 0;
        scrollActive.value = withTiming(0, { duration: 150 });
        runOnJS(handleScrollEnd)();
      });

    const tapGroup = doubleTapEnabled
      ? Gesture.Exclusive(doubleTap, singleTap)
      : singleTap;

    return Gesture.Race(twoFingerPan, twoFingerTap, oneFingerPan, tapGroup);
  }, [
    doubleTapEnabled,
    twoFingerScrollEnabled,
    twoFingerRightClickEnabled,
    motionAllowed,
    triggerLeftClick,
    triggerDoubleClick,
    triggerRightClick,
    handleMoveDelta,
    handleMoveEnd,
    handleScrollDelta,
    handleScrollEnd,
    indicatorX,
    indicatorY,
    touchActive,
    scrollActive,
    prevOneX,
    prevOneY,
    prevTwoX,
    prevTwoY,
  ]);

  const indicatorAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: indicatorX.value },
      { translateY: indicatorY.value },
      { scale: 1 + touchActive.value * 0.18 + scrollActive.value * 0.12 },
    ],
    opacity: 0.45 + Math.max(touchActive.value, scrollActive.value) * 0.55,
  }));

  const surfaceGlowStyle = useAnimatedStyle(() => ({
    opacity: 0.1 + Math.max(touchActive.value, scrollActive.value) * 0.25,
  }));

  return {
    mode,
    isConnected,
    connectionStatus,
    activeTransport,
    pcInfo,
    lastGestureEvent,
    lastCommandResult,
    gesture,
    indicatorAnimatedStyle,
    surfaceGlowStyle,
    triggerLeftClick,
    triggerRightClick,
    triggerMiddleClick,
    triggerDoubleClick,
  };
}
