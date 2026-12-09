import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { ScreenContainer } from './ScreenContainer';
import { AppHeader } from '../navigation/AppHeader';
import { GlassCard } from '../cards/GlassCard';
import { EmptyState } from '../feedback/EmptyState';
import { SkeletonLoader } from '../feedback/SkeletonLoader';

export function ModulePreviewTemplate({ sectionKey, icon }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <ScreenContainer>
      <AppHeader
        title={t(`more.sections.${sectionKey}.title`)}
        subtitle={t(`more.sections.${sectionKey}.desc`)}
        showBack
      />

      <EmptyState
        icon={icon}
        title={t('subscreens.stageNoticeTitle')}
        description={t('subscreens.stageNoticeBody')}
      />

      <GlassCard>
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {t('common.notImplemented')}
          </Text>
          <SkeletonLoader height={14} width="82%" />
          <SkeletonLoader height={14} width="64%" />
        </View>
      </GlassCard>
    </ScreenContainer>
  );
}
