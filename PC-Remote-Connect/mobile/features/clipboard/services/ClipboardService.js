import {
  CLIPBOARD_COMMAND_TYPES,
  MAX_CLIPBOARD_TEXT_LENGTH,
  PROTOCOL_VERSION,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

function loadExpoClipboard() {
  try {
    // eslint-disable-next-line global-require
    return require('expo-clipboard');
  } catch {
    return null;
  }
}

export function createClipboardService(
  connectionManager = defaultConnectionManager,
  options = {}
) {
  const getClipboardModule = () => options.clipboard || loadExpoClipboard();

  async function readLocalClipboard() {
    const mod = getClipboardModule();
    if (!mod?.getStringAsync) return '';
    try {
      const text = await mod.getStringAsync();
      return typeof text === 'string' ? text.slice(0, MAX_CLIPBOARD_TEXT_LENGTH) : '';
    } catch {
      return '';
    }
  }

  async function writeLocalClipboard(text) {
    const mod = getClipboardModule();
    if (!mod?.setStringAsync) return;
    await mod.setStringAsync(String(text ?? '').slice(0, MAX_CLIPBOARD_TEXT_LENGTH));
  }

  async function sendPhoneToPC(overrideText) {
    const rawText = typeof overrideText === 'string' ? overrideText : await readLocalClipboard();
    const res = await connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: CLIPBOARD_COMMAND_TYPES.SET,
      payload: { text: rawText },
    });
    if (!res.ok) return res;
    return {
      ok: true,
      text: rawText,
      syncedAt: res.clipboardData?.syncedAt || new Date().toISOString(),
    };
  }

  async function pullPCToPhone() {
    const res = await connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: CLIPBOARD_COMMAND_TYPES.GET,
      payload: {},
    });
    if (!res.ok) return res;
    const remoteText = res.clipboardData?.text ?? '';
    await writeLocalClipboard(remoteText);
    return {
      ok: true,
      text: remoteText,
      truncated: Boolean(res.clipboardData?.truncated),
      syncedAt: res.clipboardData?.syncedAt || new Date().toISOString(),
    };
  }

  return {
    readLocalClipboard,
    writeLocalClipboard,
    sendPhoneToPC,
    pullPCToPhone,
  };
}

export const defaultClipboardService = createClipboardService();
