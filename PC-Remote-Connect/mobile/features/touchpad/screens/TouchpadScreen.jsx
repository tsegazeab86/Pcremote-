import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Settings, WifiOff } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  ScreenContainer,
  AppHeader,
  SelectionField,
  IconButton,
  Toast,
} from '../../../components';
import { useTouchpadStore } from '../store/touchpadStore';
import { useTouchpadGestures } from '../hooks/useTouchpadGestures';
import { TouchpadSurface } from '../components/TouchpadSurface';
import { MouseButtons } from '../components/MouseButtons';
import { GestureIndicator } from '../components/GestureIndicator';
import { TouchpadToolbar } from '../components/TouchpadToolbar';
import { TouchpadSettingsModal } from '../components/TouchpadSettingsModal';

export function TouchpadScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();

  const store = useTouchpadStore();
  const gestures = useTouchpadGestures();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const handleReset = () => {
    store.resetDefaults();
    setToastMsg(t('touchpad.gestures.reset'));
  };

  return (
    <ScreenContainer scroll={false}>
      <Toast
        visible={Boolean(toastMsg)}
        message={toastMsg}
        onDismiss={() => setToastMsg('')}
      />

      <AppHeader
        title={t('touchpad.title')}
        subtitle={
          gestures.isConnected && gestures.pcInfo?.deviceName
            ? `${gestures.pcInfo.deviceName} • ${gestures.activeTransport || ''}`
            : t('touchpad.subtitle')
        }
        rightElement={
          <IconButton
            icon={<Settings size={20} color={theme.colors.mainText} />}
            onPress={() => router.push('/more/settings')}
            accessibilityLabel={t('nav.settings')}
          />
        }
      />

      {!gestures.isConnected ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.warningMuted,
            borderWidth: 1,
            borderColor: theme.colors.warning,
          }}
        >
          <WifiOff size={15} color={theme.colors.warning} />
          <Text style={[theme.typography.caption, { color: theme.colors.mainText, flex: 1 }]}>
            {t('touchpad.demoBanner')}
          </Text>
        </View>
      ) : null}

      <SelectionField
        value={store.mode}
        onChange={store.setMode}
        options={[
          { value: 'basic', label: t('touchpad.modeBasic') },
          { value: 'advanced', label: t('touchpad.modeAdvanced') },
        ]}
      />

      <TouchpadSurface
        gesture={gestures.gesture}
        indicatorAnimatedStyle={gestures.indicatorAnimatedStyle}
        surfaceGlowStyle={gestures.surfaceGlowStyle}
        mode={store.mode}
        twoFingerScrollEnabled={store.twoFingerScrollEnabled}
      />

      <GestureIndicator
        lastGestureEvent={gestures.lastGestureEvent}
        lastCommandResult={gestures.lastCommandResult}
        isConnected={gestures.isConnected}
      />

      <MouseButtons
        mode={store.mode}
        onLeftClick={gestures.triggerLeftClick}
        onRightClick={gestures.triggerRightClick}
        onMiddleClick={gestures.triggerMiddleClick}
        onDoubleClick={gestures.triggerDoubleClick}
      />

      <TouchpadToolbar
        pointerSensitivity={store.pointerSensitivity}
        hapticFeedback={store.hapticFeedback}
        onOpenSensitivity={() => setSettingsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleHaptics={() => store.setHapticFeedback(!store.hapticFeedback)}
        onReset={handleReset}
      />

      <TouchpadSettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        store={store}
        onReset={handleReset}
      />
    </ScreenContainer>
  );
}
