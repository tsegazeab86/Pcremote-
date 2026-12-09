import React from 'react';
import { Text, View } from 'react-native';
import { Disc3, Music, RefreshCw } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { GlassCard, SecondaryButton } from '../../../components';

export function MediaInfoCard({
  mediaInfo,
  playbackStatus,
  isConnected,
  isRefreshing,
  onRefresh,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const statusText = playbackStatus
    ? t(`media.metadata.statuses.${playbackStatus}`)
    : t('media.metadata.unavailable');

  return (
    <GlassCard>
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Disc3 size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.h3, { color: theme.colors.mainText, flex: 1 }]}>
              {t('media.nowPlayingTitle')}
            </Text>
          </View>
          <SecondaryButton
            label={t('media.refreshStatus')}
            size="sm"
            loading={isRefreshing}
            icon={<RefreshCw size={14} color={theme.colors.mainText} />}
            onPress={onRefresh}
          />
        </View>

        {mediaInfo && mediaInfo.title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: theme.radius.lg,
                backgroundColor: theme.colors.primaryMuted,
                borderWidth: 1,
                borderColor: theme.colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Music size={24} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={1} style={[theme.typography.h3, { color: theme.colors.mainText }]}>
                {mediaInfo.title}
              </Text>
              <Text numberOfLines={1} style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
                {mediaInfo.artist || t('media.metadata.unknownArtist')}
                {mediaInfo.album ? ` • ${mediaInfo.album}` : ''}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.primary, fontWeight: '600' }]}>
                {t('media.metadata.statusLabel')}: {statusText}
              </Text>
            </View>
          </View>
        ) : (
          <View
            style={{
              padding: 16,
              borderRadius: theme.radius.lg,
              backgroundColor: theme.colors.surface,
              borderWidth: 1,
              borderColor: theme.colors.border,
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Music size={24} color={theme.colors.secondaryText} />
            <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600', textAlign: 'center' }]}>
              {t('media.noMediaAvailable')}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
              {t('media.noMediaHint')}
            </Text>
            {isConnected ? (
              <Text style={[theme.typography.caption, { color: theme.colors.primary }]}>
                {t('media.metadata.statusLabel')}: {statusText}
              </Text>
            ) : null}
          </View>
        )}
      </View>
    </GlassCard>
  );
}
