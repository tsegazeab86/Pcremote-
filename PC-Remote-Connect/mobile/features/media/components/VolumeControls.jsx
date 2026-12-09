import React from 'react';
import { Text, View } from 'react-native';
import { Volume1, Volume2, VolumeX } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  GlassCard,
  SectionHeader,
  SecondaryButton,
  OutlineButton,
} from '../../../components';

export function VolumeControls({
  volumeLevel,
  isMuted,
  onVolumeDown,
  onVolumeUp,
  onMute,
  onUnmute,
  onToggleMute,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const hasLiveVolume = typeof volumeLevel === 'number';
  const hasMuteState = typeof isMuted === 'boolean';

  return (
    <GlassCard>
      <View style={{ gap: theme.spacing.md }}>
        <SectionHeader
          title={t('media.volumeTitle')}
          subtitle={t('media.volumeSubtitle')}
        />

        <View
          style={{
            padding: 12,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surface,
            borderWidth: 1,
            borderColor: theme.colors.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          {hasLiveVolume || hasMuteState ? (
            <>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
                {t('media.metadata.volumeLabel')}:{' '}
                {hasLiveVolume ? `${Math.round(volumeLevel)}%` : t('media.metadata.unavailable')}
              </Text>
              <Text
                style={[
                  theme.typography.caption,
                  {
                    color: isMuted ? theme.colors.warning : theme.colors.success,
                    fontWeight: '700',
                  },
                ]}
              >
                {hasMuteState
                  ? isMuted
                    ? t('media.metadata.muted')
                    : t('media.metadata.unmuted')
                  : t('media.metadata.unavailable')}
              </Text>
            </>
          ) : (
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
              {t('media.volumeReadbackUnavailable')}
            </Text>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('media.actions.volumeDown')}
              icon={<Volume1 size={18} color={theme.colors.mainText} />}
              onPress={onVolumeDown}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('media.actions.volumeUp')}
              icon={<Volume2 size={18} color={theme.colors.mainText} />}
              onPress={onVolumeUp}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <View style={{ flex: 1 }}>
            <OutlineButton
              label={t('media.actions.mute')}
              size="sm"
              icon={<VolumeX size={16} color={theme.colors.primary} />}
              onPress={onMute}
            />
          </View>
          <View style={{ flex: 1 }}>
            <OutlineButton
              label={t('media.actions.unmute')}
              size="sm"
              icon={<Volume2 size={16} color={theme.colors.primary} />}
              onPress={onUnmute}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('media.actions.toggleMute')}
              size="sm"
              onPress={onToggleMute}
            />
          </View>
        </View>
      </View>
    </GlassCard>
  );
}
