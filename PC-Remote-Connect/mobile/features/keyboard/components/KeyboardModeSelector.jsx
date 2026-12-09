import React from 'react';
import { useTranslation } from '../../../hooks/useTranslation';
import { SelectionField } from '../../../components';
import { KEYBOARD_MODES } from '../store/keyboardStore';

export function KeyboardModeSelector({ mode, onChange }) {
  const { t } = useTranslation();

  return (
    <SelectionField
      value={mode}
      onChange={onChange}
      options={[
        { value: KEYBOARD_MODES.TEXT, label: t('keyboard.modes.text') },
        { value: KEYBOARD_MODES.SPECIAL, label: t('keyboard.modes.special') },
        { value: KEYBOARD_MODES.SHORTCUTS, label: t('keyboard.modes.shortcuts') },
      ]}
    />
  );
}
