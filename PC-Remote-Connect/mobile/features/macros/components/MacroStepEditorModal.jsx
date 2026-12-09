import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  ALLOWED_SHORTCUT_IDS,
  MACRO_ACTION_CATEGORIES,
  MACRO_ALLOWED_MEDIA_ACTIONS,
  MACRO_ALLOWED_MOUSE_CLICKS,
  MACRO_ALLOWED_NAV_ROUTES,
  MACRO_ALLOWED_PRESENTATION_ACTIONS,
  MAX_MACRO_DELAY_MS,
  MOUSE_COMMAND_TYPES,
} from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  Modal,
  PrimaryButton,
  SecondaryButton,
  SelectionField,
  TextInputField,
  Toggle,
} from '../../../components';
import { ACTION_CATEGORY_METADATA } from '../services/MacroActionRegistry';
import { validateMacroStep } from '../services/MacroValidator';
import { createMacroId } from '../services/_macroHelpers';

const BUILTIN_APP_OPTIONS = [
  { value: 'explorer', label: 'File Explorer' },
  { value: 'notepad', label: 'Notepad' },
  { value: 'calculator', label: 'Calculator' },
  { value: 'msedge', label: 'Microsoft Edge' },
  { value: 'chrome', label: 'Google Chrome' },
  { value: 'firefox', label: 'Mozilla Firefox' },
  { value: 'mspaint', label: 'Paint' },
  { value: 'taskmgr', label: 'Task Manager' },
];

export function MacroStepEditorModal({
  visible,
  initialStep,
  defaultDelayMs = 250,
  onSave,
  onCancel,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const [category, setCategory] = useState(MACRO_ACTION_CATEGORIES.MOUSE_CLICK);
  const [label, setLabel] = useState('');
  const [delayText, setDelayText] = useState('250');
  const [enabled, setEnabled] = useState(true);
  const [params, setParams] = useState({});
  const [errorKey, setErrorKey] = useState(null);

  useEffect(() => {
    if (!visible) return;
    setErrorKey(null);
    if (initialStep) {
      setCategory(initialStep.category);
      setLabel(initialStep.label || '');
      setDelayText(String(initialStep.delayMs ?? defaultDelayMs));
      setEnabled(initialStep.enabled !== false);
      setParams({ ...(initialStep.params || {}) });
    } else {
      const def = ACTION_CATEGORY_METADATA[0].createDefaultAction(createMacroId('step'));
      setCategory(def.category);
      setLabel('');
      setDelayText(String(defaultDelayMs));
      setEnabled(true);
      setParams({ ...def.params });
    }
  }, [visible, initialStep, defaultDelayMs]);

  const handleCategoryChange = (nextCategory) => {
    setErrorKey(null);
    setCategory(nextCategory);
    const meta = ACTION_CATEGORY_METADATA.find((c) => c.category === nextCategory);
    if (meta) {
      const def = meta.createDefaultAction('tmp');
      setParams({ ...def.params });
    }
  };

  const categoryOptions = useMemo(
    () =>
      ACTION_CATEGORY_METADATA.map((item) => ({
        value: item.category,
        label: t(item.titleKey),
      })),
    [t]
  );

  const handleConfirmSave = () => {
    const numericDelay = Math.min(
      MAX_MACRO_DELAY_MS,
      Math.max(0, Math.round(Number(delayText) || 0))
    );

    const candidate = {
      id: initialStep?.id || createMacroId('step'),
      category,
      label: label.trim() || t(`macros.categories.${category}`),
      delayMs: numericDelay,
      enabled,
      params,
    };

    const validation = validateMacroStep(candidate);
    if (!validation.ok) {
      setErrorKey(validation.messageKey || 'macros.errors.unsupportedAction');
      return;
    }

    onSave(validation.step);
  };

  const scrollDirection = Number(params.deltaY ?? -120) >= 0 ? 'up' : 'down';

  return (
    <Modal
      visible={visible}
      onClose={onCancel}
      title={initialStep ? t('macros.builder.editStepTitle') : t('macros.builder.addStepTitle')}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SecondaryButton style={{ flex: 1 }} size="sm" label={t('common.cancel')} onPress={onCancel} />
          <PrimaryButton style={{ flex: 1 }} size="sm" label={t('common.save')} onPress={handleConfirmSave} />
        </View>
      }
    >
      <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 12 }}>
        <SelectionField
          label={t('macros.builder.categoryLabel')}
          value={category}
          onChange={handleCategoryChange}
          options={categoryOptions}
        />

        {category === MACRO_ACTION_CATEGORIES.MOUSE_CLICK ? (
          <SelectionField
            label={t('macros.builder.actionLabel')}
            value={params.command || MACRO_ALLOWED_MOUSE_CLICKS[0]}
            onChange={(val) => setParams({ command: val })}
            options={MACRO_ALLOWED_MOUSE_CLICKS.map((c) => ({
              value: c,
              label: c.replace('mouse.', ''),
            }))}
          />
        ) : null}

        {category === MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT ? (
          <SelectionField
            label={t('macros.builder.shortcutLabel')}
            value={params.shortcutId || ALLOWED_SHORTCUT_IDS[0]}
            onChange={(val) => setParams({ shortcutId: val })}
            options={ALLOWED_SHORTCUT_IDS.map((id) => ({ value: id, label: id.toUpperCase() }))}
          />
        ) : null}

        {category === MACRO_ACTION_CATEGORIES.TEXT_INPUT ? (
          <TextInputField
            label={t('macros.builder.textInputLabel')}
            value={params.text || ''}
            onChangeText={(txt) => setParams({ text: txt })}
            placeholder={t('macros.builder.textInputPlaceholder')}
            multiline
          />
        ) : null}

        {category === MACRO_ACTION_CATEGORIES.MEDIA_CONTROL ? (
          <SelectionField
            label={t('macros.builder.actionLabel')}
            value={params.command || MACRO_ALLOWED_MEDIA_ACTIONS[2]}
            onChange={(val) => setParams({ command: val })}
            options={MACRO_ALLOWED_MEDIA_ACTIONS.map((c) => ({
              value: c,
              label: c.replace('media.', ''),
            }))}
          />
        ) : null}

        {category === MACRO_ACTION_CATEGORIES.SCROLL ? (
          <SelectionField
            label={t('macros.builder.scrollDirectionLabel')}
            value={scrollDirection}
            onChange={(dir) =>
              setParams({
                command: MOUSE_COMMAND_TYPES.SCROLL,
                deltaX: 0,
                deltaY: dir === 'up' ? 140 : -140,
              })
            }
            options={[
              { value: 'up', label: t('browser.scrollUp') },
              { value: 'down', label: t('browser.scrollDown') },
            ]}
          />
        ) : null}

        {category === MACRO_ACTION_CATEGORIES.LAUNCH_APP ? (
          <View style={{ gap: 10 }}>
            <SelectionField
              label={t('macros.builder.appIdPresetLabel')}
              value={params.appId || 'explorer'}
              onChange={(val) => {
                const match = BUILTIN_APP_OPTIONS.find((o) => o.value === val);
                setParams({ appId: val, appName: match?.label || val });
              }}
              options={BUILTIN_APP_OPTIONS}
            />
            <TextInputField
              label={t('macros.builder.customAppIdLabel')}
              value={params.appId || ''}
              onChangeText={(txt) => setParams({ ...params, appId: txt.trim() })}
              placeholder="e.g. notepad"
              helperText={t('macros.builder.appIdHint')}
              autoCapitalize="none"
            />
          </View>
        ) : null}

        {category === MACRO_ACTION_CATEGORIES.PRESENTATION_NAV ? (
          <SelectionField
            label={t('macros.builder.actionLabel')}
            value={params.command || MACRO_ALLOWED_PRESENTATION_ACTIONS[1]}
            onChange={(val) => setParams({ command: val })}
            options={MACRO_ALLOWED_PRESENTATION_ACTIONS.map((c) => ({
              value: c,
              label: c.replace('presentation.', ''),
            }))}
          />
        ) : null}

        {category === MACRO_ACTION_CATEGORIES.APP_NAVIGATE ? (
          <SelectionField
            label={t('macros.builder.routeLabel')}
            value={params.route || MACRO_ALLOWED_NAV_ROUTES[1]}
            onChange={(val) => setParams({ route: val })}
            options={MACRO_ALLOWED_NAV_ROUTES.map((r) => ({
              value: r,
              label: r.replace('/(tabs)/', 'tab/').replace('/(tabs)', 'Home').replace('/more/', ''),
            }))}
          />
        ) : null}

        <TextInputField
          label={t('macros.builder.stepNameLabel')}
          value={label}
          onChangeText={setLabel}
          placeholder={t(`macros.categories.${category}`)}
        />

        <TextInputField
          label={t('macros.builder.stepDelayLabel')}
          value={delayText}
          onChangeText={setDelayText}
          keyboardType="numeric"
          placeholder="250"
          helperText={t('macros.builder.stepDelayHint')}
        />

        <Toggle
          title={t('macros.builder.stepEnabledLabel')}
          value={enabled}
          onValueChange={setEnabled}
        />

        {errorKey ? (
          <Text style={[theme.typography.caption, { color: theme.colors.error }]}>
            {t(errorKey)}
          </Text>
        ) : null}
      </ScrollView>
    </Modal>
  );
}
