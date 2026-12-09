import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { IconButton } from '../buttons/IconButton';
import { ConnectionBadge } from '../status/ConnectionBadge';

export function AppHeader({ title, subtitle, showBack = false, rightElement = null, showStatus = true }) {
  const { theme } = useTheme();
  const router = useRouter();

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          {showBack ? (
            <IconButton
              icon={<ArrowLeft size={20} color={theme.colors.mainText} />}
              onPress={() => router.back()}
              accessibilityLabel="Go back"
            />
          ) : null}
          <Text style={[theme.typography.h1, { color: theme.colors.mainText, flex: 1 }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {rightElement || (showStatus ? <ConnectionBadge status="DISCONNECTED" /> : null)}
      </View>

      {subtitle ? (
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
