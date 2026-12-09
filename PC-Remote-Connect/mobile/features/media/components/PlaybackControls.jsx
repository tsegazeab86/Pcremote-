import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePressAnimation } from '../../../hooks/useAnimations';
import { GlassCard, SectionHeader, SecondaryButton } from '../../../components';

function TransportCircleButton({ label, icon, onPress, primary = false, size = 58 }) {
  const { theme } = useTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedScale: 0.92 });

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: primary ? theme.colors.primary : theme.colors.surface,
          borderWidth: primary ? 0 : 1.5,
          borderColor: primary ? theme.colors.primary : theme.colors.border,
          ...(primary ? theme.shadows.glow : {}),
        }}
      >
        {icon}
      </Pressable>
    </Animated.View>
  );
}

export function PlaybackControls({
  playbackStatus,
  onPrevious,
  onToggle,
  onNext,
  onPlay,
  onPause,
  onStop,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const showPauseIcon = playbackStatus === 'playing';

  return (
    <GlassCard>
      <View style={{ gap: theme.spacing.lg }}>
        <SectionHeader
          title={t('media.playbackTitle')}
          subtitle={t('media.playbackSubtitle')}
        />

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-evenly',
            paddingVertical: 6,
          }}
        >
          <TransportCircleButton
            label={t('media.actions.previous')}
            icon={<SkipBack size={24} color={theme.colors.mainText} />}
            onPress={onPrevious}
          />

          <TransportCircleButton
            label={t('media.actions.toggle')}
            primary
            size={74}
            icon={
              showPauseIcon ? (
                <Pause size={30} color={theme.colors.onPrimary} />
              ) : (
                <Play size={30} color={theme.colors.onPrimary} style={{ marginLeft: 3 }} />
              )
            }
            onPress={onToggle}
          />

          <TransportCircleButton
            label={t('media.actions.next')}
            icon={<SkipForward size={24} color={theme.colors.mainText} />}
            onPress={onNext}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('media.actions.play')}
              size="sm"
              icon={<Play size={15} color={theme.colors.mainText} />}
              onPress={onPlay}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('media.actions.pause')}
              size="sm"
              icon={<Pause size={15} color={theme.colors.mainText} />}
              onPress={onPause}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('media.actions.stop')}
              size="sm"
              icon={<Square size={15} color={theme.colors.mainText} />}
              onPress={onStop}
            />
          </View>
        </View>
      </View>
    </GlassCard>
  );
}
