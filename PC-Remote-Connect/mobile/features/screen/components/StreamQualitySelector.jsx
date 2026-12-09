import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SCREEN_ALLOWED_FPS } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { BottomSheet, PrimaryButton, SelectionField } from '../../../components';

export function StreamQualitySelector({
  visible,
  onClose,
  settings,
  effectiveSettings,
  displays = [],
  onUpdateSettings,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const resolutionOptions = [
    { value: 'auto', label: t('screen.qualitySheet.resolutions.auto') },
    { value: 'low', label: t('screen.qualitySheet.resolutions.low') },
    { value: 'medium', label: t('screen.qualitySheet.resolutions.medium') },
    { value: 'high', label: t('screen.qualitySheet.resolutions.high') },
  ];

  const fpsOptions = SCREEN_ALLOWED_FPS.map((fpsValue) => ({
    value: String(fpsValue),
    label: `${fpsValue} FPS`,
  }));

  const qualityOptions = [
    { value: 'low', label: t('screen.qualitySheet.qualities.low') },
    { value: 'balanced', label: t('screen.qualitySheet.qualities.balanced') },
    { value: 'high', label: t('screen.qualitySheet.qualities.high') },
  ];

  const displayOptions = displays.map((d) => ({
    value: String(d.index),
    label: `${d.name || `Display ${d.index + 1}`}${d.isPrimary ? ` (${t('screen.qualitySheet.primaryDisplay')})` : ''}${d.width && d.height ? ` • ${d.width}x${d.height}` : ''}`,
  }));

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('screen.qualitySheet.title')}>
      <ScrollView
        style={{ maxHeight: 460 }}
        contentContainerStyle={{ gap: theme.spacing.lg, paddingBottom: theme.spacing.sm }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
          {t('screen.qualitySheet.subtitle')}
        </Text>

        <SelectionField
          label={t('screen.qualitySheet.resolutionTitle')}
          value={settings.resolution}
          onChange={(resolution) => onUpdateSettings({ resolution })}
          options={resolutionOptions}
        />

        <SelectionField
          label={t('screen.qualitySheet.fpsTitle')}
          value={String(settings.fps)}
          onChange={(fpsStr) => onUpdateSettings({ fps: Number(fpsStr) })}
          options={fpsOptions}
        />

        <SelectionField
          label={t('screen.qualitySheet.qualityTitle')}
          value={settings.quality}
          onChange={(quality) => onUpdateSettings({ quality })}
          options={qualityOptions}
        />

        {displayOptions.length > 0 ? (
          <SelectionField
            label={t('screen.qualitySheet.displayTitle')}
            value={String(settings.displayIndex ?? 0)}
            onChange={(idxStr) => onUpdateSettings({ displayIndex: Number(idxStr) })}
            options={displayOptions}
          />
        ) : null}

        {effectiveSettings?.adaptiveDowngrade ? (
          <View
            style={{
              padding: theme.spacing.md,
              borderRadius: theme.radius.md,
              backgroundColor: theme.colors.warningMuted,
              borderWidth: 1,
              borderColor: theme.colors.warning,
            }}
          >
            <Text style={[theme.typography.caption, { color: theme.colors.warning }]}>
              {`${t('screen.telemetry.autoLabel')}: ${effectiveSettings.effectiveResolution?.toUpperCase()} @ ${effectiveSettings.fps} FPS`}
            </Text>
          </View>
        ) : null}

        <PrimaryButton label={t('screen.qualitySheet.applyDone')} onPress={onClose} fullWidth />
      </ScrollView>
    </BottomSheet>
  );
}
