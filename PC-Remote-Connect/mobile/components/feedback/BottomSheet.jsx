import React from 'react';
import { Modal as RNModal, Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';

export function BottomSheet({ visible, onClose, title, children }) {
  const { theme } = useTheme();

  return (
    <RNModal
      visible={Boolean(visible)}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: theme.colors.overlay,
          justifyContent: 'flex-end',
        }}
      >
        <Pressable
          onPress={(e) => e.stopPropagation?.()}
          style={[
            theme.shadows.modal,
            {
              backgroundColor: theme.colors.surface,
              borderTopLeftRadius: theme.radius.xl,
              borderTopRightRadius: theme.radius.xl,
              borderTopWidth: 1,
              borderColor: theme.colors.border,
              paddingHorizontal: theme.spacing.xl,
              paddingTop: theme.spacing.md,
              paddingBottom: theme.spacing.xxxl,
              gap: theme.spacing.md,
            },
          ]}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 44,
              height: 4,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.border,
            }}
          />

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[theme.typography.h2, { color: theme.colors.mainText, flex: 1 }]}>
              {title}
            </Text>
            {onClose ? (
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close bottom sheet"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: theme.radius.pill,
                  backgroundColor: theme.colors.elevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={18} color={theme.colors.mainText} />
              </Pressable>
            ) : null}
          </View>

          <View>{children}</View>
        </Pressable>
      </Pressable>
    </RNModal>
  );
}
