import React from 'react';
import { Pressable } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { TextInputField } from './TextInputField';

export function SearchInput({ value, onChangeText, placeholder, style }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <TextInputField
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder || t('common.search')}
      leftIcon={<Search size={18} color={theme.colors.secondaryText} />}
      rightElement={
        value ? (
          <Pressable
            onPress={() => onChangeText('')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <X size={18} color={theme.colors.secondaryText} />
          </Pressable>
        ) : null
      }
      style={style}
    />
  );
}
