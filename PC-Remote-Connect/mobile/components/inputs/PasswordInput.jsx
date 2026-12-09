import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { TextInputField } from './TextInputField';

export function PasswordInput({ label, value, onChangeText, placeholder, error, style }) {
  const { theme } = useTheme();
  const [hidden, setHidden] = useState(true);

  return (
    <TextInputField
      label={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      error={error}
      secureTextEntry={hidden}
      autoCapitalize="none"
      leftIcon={<Lock size={18} color={theme.colors.secondaryText} />}
      rightElement={
        <Pressable
          onPress={() => setHidden((prev) => !prev)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show secret' : 'Hide secret'}
        >
          {hidden ? (
            <Eye size={18} color={theme.colors.secondaryText} />
          ) : (
            <EyeOff size={18} color={theme.colors.primary} />
          )}
        </Pressable>
      }
      style={style}
    />
  );
}
