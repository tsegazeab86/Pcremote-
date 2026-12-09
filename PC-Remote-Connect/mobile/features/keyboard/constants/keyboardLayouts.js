export const MODIFIER_KEYS = [
  { id: 'ctrl', labelKey: 'keyboard.modifiers.ctrl', shortLabel: 'Ctrl' },
  { id: 'alt', labelKey: 'keyboard.modifiers.alt', shortLabel: 'Alt' },
  { id: 'shift', labelKey: 'keyboard.modifiers.shift', shortLabel: 'Shift' },
  { id: 'win', labelKey: 'keyboard.modifiers.win', shortLabel: 'Win' },
];

export const SPECIAL_KEYS = [
  { id: 'enter', labelKey: 'keyboard.keys.enter', category: 'action' },
  { id: 'escape', labelKey: 'keyboard.keys.escape', category: 'action' },
  { id: 'backspace', labelKey: 'keyboard.keys.backspace', category: 'edit' },
  { id: 'tab', labelKey: 'keyboard.keys.tab', category: 'action' },
  { id: 'space', labelKey: 'keyboard.keys.space', category: 'edit' },
  { id: 'delete', labelKey: 'keyboard.keys.delete', category: 'edit' },
  { id: 'home', labelKey: 'keyboard.keys.home', category: 'navigation' },
  { id: 'end', labelKey: 'keyboard.keys.end', category: 'navigation' },
  { id: 'pageUp', labelKey: 'keyboard.keys.pageUp', category: 'navigation' },
  { id: 'pageDown', labelKey: 'keyboard.keys.pageDown', category: 'navigation' },
  { id: 'arrowUp', labelKey: 'keyboard.keys.arrowUp', category: 'arrow' },
  { id: 'arrowDown', labelKey: 'keyboard.keys.arrowDown', category: 'arrow' },
  { id: 'arrowLeft', labelKey: 'keyboard.keys.arrowLeft', category: 'arrow' },
  { id: 'arrowRight', labelKey: 'keyboard.keys.arrowRight', category: 'arrow' },
];

export const FUNCTION_KEYS = Array.from({ length: 12 }, (_, idx) => {
  const num = idx + 1;
  return {
    id: `f${num}`,
    label: `F${num}`,
  };
});

export const WINDOWS_SHORTCUTS = [
  {
    id: 'ctrl+c',
    combo: 'Ctrl + C',
    titleKey: 'keyboard.shortcuts.copy.title',
    descKey: 'keyboard.shortcuts.copy.desc',
    requiresConfirmation: false,
  },
  {
    id: 'ctrl+v',
    combo: 'Ctrl + V',
    titleKey: 'keyboard.shortcuts.paste.title',
    descKey: 'keyboard.shortcuts.paste.desc',
    requiresConfirmation: false,
  },
  {
    id: 'ctrl+x',
    combo: 'Ctrl + X',
    titleKey: 'keyboard.shortcuts.cut.title',
    descKey: 'keyboard.shortcuts.cut.desc',
    requiresConfirmation: false,
  },
  {
    id: 'ctrl+a',
    combo: 'Ctrl + A',
    titleKey: 'keyboard.shortcuts.selectAll.title',
    descKey: 'keyboard.shortcuts.selectAll.desc',
    requiresConfirmation: false,
  },
  {
    id: 'ctrl+z',
    combo: 'Ctrl + Z',
    titleKey: 'keyboard.shortcuts.undo.title',
    descKey: 'keyboard.shortcuts.undo.desc',
    requiresConfirmation: false,
  },
  {
    id: 'ctrl+s',
    combo: 'Ctrl + S',
    titleKey: 'keyboard.shortcuts.save.title',
    descKey: 'keyboard.shortcuts.save.desc',
    requiresConfirmation: false,
  },
  {
    id: 'ctrl+f',
    combo: 'Ctrl + F',
    titleKey: 'keyboard.shortcuts.find.title',
    descKey: 'keyboard.shortcuts.find.desc',
    requiresConfirmation: false,
  },
  {
    id: 'alt+tab',
    combo: 'Alt + Tab',
    titleKey: 'keyboard.shortcuts.switchWindow.title',
    descKey: 'keyboard.shortcuts.switchWindow.desc',
    requiresConfirmation: false,
  },
  {
    id: 'alt+f4',
    combo: 'Alt + F4',
    titleKey: 'keyboard.shortcuts.closeWindow.title',
    descKey: 'keyboard.shortcuts.closeWindow.desc',
    requiresConfirmation: true,
    destructive: true,
  },
  {
    id: 'win+d',
    combo: 'Win + D',
    titleKey: 'keyboard.shortcuts.showDesktop.title',
    descKey: 'keyboard.shortcuts.showDesktop.desc',
    requiresConfirmation: false,
  },
  {
    id: 'win+e',
    combo: 'Win + E',
    titleKey: 'keyboard.shortcuts.fileExplorer.title',
    descKey: 'keyboard.shortcuts.fileExplorer.desc',
    requiresConfirmation: false,
  },
];
