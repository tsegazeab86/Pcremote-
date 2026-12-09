import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import { Gamepad2, ShieldCheck } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePreferencesStore } from '../../../store/usePreferencesStore';
import { useConnectionStore } from '../../../store/connectionStore';
import { triggerHaptic } from '../../../services/haptics';
import {
  AppHeader,
  ConnectionBadge,
  DangerButton,
  ErrorState,
  GlassCard,
  OutlineButton,
  ScreenContainer,
  SecondaryButton,
  StandardCard,
} from '../../../components';
import { useGamepadStore } from '../store/gamepadStore';

const STICK_RADIUS = 56;
const THUMB_RADIUS = 24;
const MAX_OFFSET = STICK_RADIUS - THUMB_RADIUS;

function GamepadButton({ label, buttonId, disabled, active, onDown, onUp, style, accent }) {
  const { theme } = useTheme();
  const hapticsEnabled = usePreferencesStore((s) => s.hapticsEnabled);

  return (
    <Pressable
      disabled={disabled}
      onPressIn={() => {
        triggerHaptic('selection', hapticsEnabled);
        onDown(buttonId);
      }}
      onPressOut={() => onUp(buttonId)}
      style={[
        {
          minWidth: 48,
          minHeight: 48,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1.5,
          borderColor: active ? (accent || theme.colors.primary) : theme.colors.border,
          backgroundColor: active
            ? (accent || theme.colors.primary)
            : theme.colors.elevated,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text
        style={[
          theme.typography.button,
          { color: active ? '#FFFFFF' : theme.colors.mainText },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function GamepadScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const layoutPreset = useGamepadStore((s) => s.layoutPreset);
  const sensitivity = useGamepadStore((s) => s.sensitivity);
  const pressedButtons = useGamepadStore((s) => s.pressedButtons);

  const setLayoutPreset = useGamepadStore((s) => s.setLayoutPreset);
  const setSensitivity = useGamepadStore((s) => s.setSensitivity);
  const pressButton = useGamepadStore((s) => s.pressButton);
  const releaseButton = useGamepadStore((s) => s.releaseButton);
  const updateStick = useGamepadStore((s) => s.updateStick);
  const releaseAll = useGamepadStore((s) => s.releaseAll);

  // Release every pressed gamepad button & analog key cleanly when disconnected or leaving screen
  useEffect(() => {
    if (!isConnected) {
      releaseAll();
    }
  }, [isConnected, releaseAll]);

  useEffect(() => {
    return () => {
      releaseAll();
    };
  }, [releaseAll]);

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);

  const emitStick = (x, y, force = false) => {
    updateStick(x, y, force);
  };

  const panGesture = Gesture.Pan()
    .enabled(isConnected)
    .onUpdate((e) => {
      const dist = Math.hypot(e.translationX, e.translationY);
      const scale = dist > MAX_OFFSET ? MAX_OFFSET / dist : 1;
      const clampedX = e.translationX * scale;
      const clampedY = e.translationY * scale;
      tx.value = clampedX;
      ty.value = clampedY;
      runOnJS(emitStick)(clampedX / MAX_OFFSET, clampedY / MAX_OFFSET, false);
    })
    .onFinalize(() => {
      tx.value = withSpring(0);
      ty.value = withSpring(0);
      runOnJS(emitStick)(0, 0, true);
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }],
  }));

  const compact = layoutPreset === 'compact';

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('gamepad.title')}
        subtitle={t('gamepad.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('gamepad.compatibilityNotice')}
          </Text>
        </View>
      </GlassCard>

      {!isConnected ? (
        <ErrorState
          title={t('gamepad.notConnectedTitle')}
          description={t('gamepad.notConnectedDesc')}
        />
      ) : null}

      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
            {`${t('gamepad.layoutLabel')}: ${layoutPreset === 'compact' ? t('gamepad.compact') : t('gamepad.standard')}`}
          </Text>
          <OutlineButton
            label={layoutPreset === 'compact' ? t('gamepad.standard') : t('gamepad.compact')}
            size="sm"
            onPress={() => setLayoutPreset(layoutPreset === 'compact' ? 'standard' : 'compact')}
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {`${t('gamepad.sensitivityLabel')}:`}
          </Text>
          {[0.5, 1.0, 1.5, 2.0].map((val) => (
            <SecondaryButton
              key={String(val)}
              label={`${val}x`}
              size="sm"
              onPress={() => setSensitivity(val)}
              style={sensitivity === val ? { borderColor: theme.colors.primary, borderWidth: 1.5 } : undefined}
            />
          ))}
        </View>
      </StandardCard>

      {/* Shoulder Bumpers */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <GamepadButton
          label="LB"
          buttonId="lb"
          disabled={!isConnected}
          active={pressedButtons.includes('lb')}
          onDown={pressButton}
          onUp={releaseButton}
          style={{ flex: 1, borderRadius: theme.radius.md }}
        />
        <GamepadButton
          label="RB"
          buttonId="rb"
          disabled={!isConnected}
          active={pressedButtons.includes('rb')}
          onDown={pressButton}
          onUp={releaseButton}
          style={{ flex: 1, borderRadius: theme.radius.md }}
        />
      </View>

      {/* Main Analog Stick + ABXY Cluster */}
      <StandardCard style={{ gap: compact ? 14 : 20, paddingVertical: compact ? 14 : 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* Left Analog Stick */}
          <View style={{ alignItems: 'center', gap: 6 }}>
            <GestureDetector gesture={panGesture}>
              <View
                style={{
                  width: STICK_RADIUS * 2,
                  height: STICK_RADIUS * 2,
                  borderRadius: STICK_RADIUS,
                  backgroundColor: theme.colors.elevated,
                  borderWidth: 1.5,
                  borderColor: theme.colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Animated.View
                  style={[
                    thumbStyle,
                    {
                      width: THUMB_RADIUS * 2,
                      height: THUMB_RADIUS * 2,
                      borderRadius: THUMB_RADIUS,
                      backgroundColor: isConnected ? theme.colors.primary : theme.colors.secondaryText,
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                  ]}
                >
                  <Gamepad2 size={20} color="#FFFFFF" />
                </Animated.View>
              </View>
            </GestureDetector>
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
              WASD Stick
            </Text>
          </View>

          {/* ABXY Cluster */}
          <View style={{ width: 152, height: 152, position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
            <GamepadButton
              label="Y"
              buttonId="y"
              disabled={!isConnected}
              active={pressedButtons.includes('y')}
              onDown={pressButton}
              onUp={releaseButton}
              accent={theme.colors.warning}
              style={{ position: 'absolute', top: 0 }}
            />
            <GamepadButton
              label="X"
              buttonId="x"
              disabled={!isConnected}
              active={pressedButtons.includes('x')}
              onDown={pressButton}
              onUp={releaseButton}
              accent={theme.colors.primary}
              style={{ position: 'absolute', left: 0 }}
            />
            <GamepadButton
              label="B"
              buttonId="b"
              disabled={!isConnected}
              active={pressedButtons.includes('b')}
              onDown={pressButton}
              onUp={releaseButton}
              accent={theme.colors.error}
              style={{ position: 'absolute', right: 0 }}
            />
            <GamepadButton
              label="A"
              buttonId="a"
              disabled={!isConnected}
              active={pressedButtons.includes('a')}
              onDown={pressButton}
              onUp={releaseButton}
              accent={theme.colors.success}
              style={{ position: 'absolute', bottom: 0 }}
            />
          </View>
        </View>

        {/* D-Pad + Start/Back */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ width: 132, height: 132, position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
            <GamepadButton
              label="▲"
              buttonId="up"
              disabled={!isConnected}
              active={pressedButtons.includes('up')}
              onDown={pressButton}
              onUp={releaseButton}
              style={{ position: 'absolute', top: 0, minWidth: 42, minHeight: 42 }}
            />
            <GamepadButton
              label="◀"
              buttonId="left"
              disabled={!isConnected}
              active={pressedButtons.includes('left')}
              onDown={pressButton}
              onUp={releaseButton}
              style={{ position: 'absolute', left: 0, minWidth: 42, minHeight: 42 }}
            />
            <GamepadButton
              label="▶"
              buttonId="right"
              disabled={!isConnected}
              active={pressedButtons.includes('right')}
              onDown={pressButton}
              onUp={releaseButton}
              style={{ position: 'absolute', right: 0, minWidth: 42, minHeight: 42 }}
            />
            <GamepadButton
              label="▼"
              buttonId="down"
              disabled={!isConnected}
              active={pressedButtons.includes('down')}
              onDown={pressButton}
              onUp={releaseButton}
              style={{ position: 'absolute', bottom: 0, minWidth: 42, minHeight: 42 }}
            />
          </View>

          <View style={{ gap: 10, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GamepadButton
                label="Back"
                buttonId="back"
                disabled={!isConnected}
                active={pressedButtons.includes('back')}
                onDown={pressButton}
                onUp={releaseButton}
                style={{ paddingHorizontal: 14, borderRadius: theme.radius.md }}
              />
              <GamepadButton
                label="Start"
                buttonId="start"
                disabled={!isConnected}
                active={pressedButtons.includes('start')}
                onDown={pressButton}
                onUp={releaseButton}
                style={{ paddingHorizontal: 14, borderRadius: theme.radius.md }}
              />
            </View>
            <DangerButton
              label={t('gamepad.releaseAll')}
              size="sm"
              disabled={!isConnected}
              onPress={releaseAll}
            />
          </View>
        </View>
      </StandardCard>
    </ScreenContainer>
  );
}
