import React from 'react';
import { Text, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { OutlineButton } from '../buttons/OutlineButton';

export function ErrorState({ title, description, onRetry }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={{
        backgroundColor: theme.colors.errorMuted,
        borderRadius: theme.radius.lg,
        borderWidth: 1,
        borderColor: theme.colors.error,
        padding: theme.spacing.xl,
        alignItems: 'center',
        gap: theme.spacing.sm,
      }}
    >
      <AlertTriangle size={28} color={theme.colors.error} />
      <Text style={[theme.typography.h3, { color: theme.colors.mainText, textAlign: 'center' }]}>
        {title}
      </Text>
      {description ? (
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
          {description}
        </Text>
      ) : null}
      {onRetry ? (
        <OutlineButton label={t('common.retry')} onPress={onRetry} size="sm" />
      ) : null}
    </View>
  );
}
