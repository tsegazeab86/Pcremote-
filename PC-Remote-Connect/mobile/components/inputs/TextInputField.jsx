import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

export function TextInputField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  helperText,
  leftIcon = null,
  rightElement = null,
  multiline = false,
  secureTextEntry = false,
  editable = true,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  style,
}) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? theme.colors.error
    : focused
    ? theme.colors.primary
    : theme.colors.border;

  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Text style={[theme.typography.caption, { color: theme.colors.mainText }]}>{label}</Text>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: multiline ? 'flex-start' : 'center',
          minHeight: multiline ? 92 : theme.spacing.touchTargetMin,
          paddingHorizontal: 14,
          paddingVertical: multiline ? 10 : 0,
          borderRadius: theme.radius.md,
          borderWidth: 1.5,
          borderColor,
          backgroundColor: theme.colors.surface,
          gap: 10,
          opacity: editable ? 1 : 0.6,
        }}
      >
        {leftIcon}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.secondaryText}
          secureTextEntry={secureTextEntry}
          multiline={multiline}
          editable={editable}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            theme.typography.body,
            {
              flex: 1,
              color: theme.colors.mainText,
              paddingVertical: 10,
              textAlignVertical: multiline ? 'top' : 'center',
            },
          ]}
        />
        {rightElement}
      </View>

      {error ? (
        <Text style={[theme.typography.caption, { color: theme.colors.error }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}
