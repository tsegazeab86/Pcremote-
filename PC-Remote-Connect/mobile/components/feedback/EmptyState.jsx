import React from 'react';
import { Text, View } from 'react-native';
import { Inbox } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';

export function EmptyState({ icon, title, description, action = null }) {
  const { theme } = useTheme();

  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        padding: theme.spacing.xl,
        alignItems: 'center',
        gap: theme.spacing.sm,
      }}
    >
      <View
        style={{
          width: 50,
          height: 50,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.elevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon || <Inbox size={24} color={theme.colors.secondaryText} />}
      </View>
      <Text style={[theme.typography.h3, { color: theme.colors.mainText, textAlign: 'center' }]}>
        {title}
      </Text>
      {description ? (
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
          {description}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: theme.spacing.xs }}>{action}</View> : null}
    </View>
  );
}
