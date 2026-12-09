import React from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';

export function ScreenContainer({
  children,
  scroll = true,
  edges = ['top'],
  contentContainerStyle,
  style,
}) {
  const { theme } = useTheme();

  return (
    <SafeAreaView
      edges={edges}
      style={[{ flex: 1, backgroundColor: theme.colors.background }, style]}
    >
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            {
              paddingHorizontal: theme.spacing.screenPadding,
              paddingTop: theme.spacing.md,
              paddingBottom: 108,
              gap: theme.spacing.lg,
            },
            contentContainerStyle,
          ]}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            {
              flex: 1,
              paddingHorizontal: theme.spacing.screenPadding,
              paddingTop: theme.spacing.md,
              paddingBottom: 96,
              gap: theme.spacing.lg,
            },
            contentContainerStyle,
          ]}
        >
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}
