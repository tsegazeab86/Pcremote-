import React from 'react';
import { Modal as RNModal, Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';

export function Modal({ visible, onClose, title, children, footer }) {
  const { theme } = useTheme();

  return (
    <RNModal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: theme.colors.overlay,
          justifyContent: 'center',
          padding: theme.spacing.xl,
        }}
      >
        <Pressable
          onPress={(e) => e.stopPropagation?.()}
          style={[
            theme.shadows.modal,
            {
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius.xl,
              borderWidth: 1,
              borderColor: theme.colors.border,
              padding: theme.spacing.xl,
              gap: theme.spacing.md,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Text style={[theme.typography.h2, { color: theme.colors.mainText, flex: 1 }]}>
              {title}
            </Text>
            {onClose ? (
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close modal"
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

          {footer ? <View style={{ marginTop: theme.spacing.xs }}>{footer}</View> : null}
        </Pressable>
      </Pressable>
    </RNModal>
  );
}
