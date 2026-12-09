import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTION_STATUS,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MAX_KEYBOARD_TEXT_LENGTH,
  MEDIA_COMMAND_TYPES,
  TRANSPORT_TYPES,
} from '@pc-remote-connect/shared';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import { createKeyboardCommandService } from '../features/keyboard/services/KeyboardCommandService.js';
import { createMediaCommandService } from '../features/media/services/MediaCommandService.js';
import { useKeyboardStore, KEYBOARD_MODES } from '../features/keyboard/store/keyboardStore.js';
import { useMediaStore } from '../features/media/store/mediaStore.js';

function createConnectedTestManager(sendImpl) {
  return {
    getConnectionInfo: () => ({
      connectionStatus: CONNECTION_STATUS.CONNECTED,
      activeTransport: TRANSPORT_TYPES.WIFI,
    }),
    getRegistry: () => ({
      get: () => ({
        send: sendImpl,
      }),
    }),
  };
}

test('KeyboardCommandService validates payloads and blocks commands while disconnected', async () => {
  const manager = createConnectionManager();
  const service = createKeyboardCommandService(manager);

  const emptyText = await service.sendText('');
  assert.equal(emptyText.ok, false);
  assert.equal(emptyText.delivered, false);
  assert.equal(emptyText.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);

  const tooLong = await service.sendText('x'.repeat(MAX_KEYBOARD_TEXT_LENGTH + 1));
  assert.equal(tooLong.ok, false);
  assert.equal(tooLong.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);

  const unknownKey = await service.sendKey('invalid_shell_key', []);
  assert.equal(unknownKey.ok, false);
  assert.equal(unknownKey.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);

  const unknownShortcut = await service.sendShortcut('ctrl+alt+hack');
  assert.equal(unknownShortcut.ok, false);
  assert.equal(unknownShortcut.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);

  const blocked = await service.sendText('Hello');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.delivered, false);
  assert.equal(blocked.code, ERROR_CODES.TRANSPORT_UNAVAILABLE);
  assert.equal(blocked.messageKey, 'keyboard.errors.connectionRequired');
});

test('KeyboardCommandService prevents duplicate concurrent sends and allows releaseAll', async () => {
  let resolvePendingSend;
  const sentCommands = [];
  const connectedManager = createConnectedTestManager((cmd) => {
    sentCommands.push(cmd);
    if (cmd.type === KEYBOARD_COMMAND_TYPES.TEXT) {
      return new Promise((resolve) => {
        resolvePendingSend = resolve;
      });
    }
    return Promise.resolve({ ok: true });
  });

  const service = createKeyboardCommandService(connectedManager);
  const firstPromise = service.sendText('Hello PC');
  const duplicateResult = await service.sendShortcut('ctrl+c');
  assert.equal(duplicateResult.ok, false);
  assert.equal(duplicateResult.code, ERROR_CODES.RATE_LIMITED);

  const releaseResult = await service.releaseAll();
  assert.equal(releaseResult.ok, true);
  assert.equal(releaseResult.delivered, true);

  resolvePendingSend({ ok: true });
  const firstResult = await firstPromise;
  assert.equal(firstResult.ok, true);
  assert.equal(firstResult.delivered, true);
  assert.equal(sentCommands.length, 2);
});

test('MediaCommandService validates commands, blocks when disconnected, and validates media metadata', async () => {
  const disconnectedService = createMediaCommandService(createConnectionManager());

  const invalid = await disconnectedService.sendCommand('media.runScript', {});
  assert.equal(invalid.ok, false);
  assert.equal(invalid.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);

  const blocked = await disconnectedService.toggle();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.delivered, false);
  assert.equal(blocked.code, ERROR_CODES.TRANSPORT_UNAVAILABLE);
  assert.equal(blocked.messageKey, 'media.errors.connectionRequired');

  const connectedService = createMediaCommandService(
    createConnectedTestManager(async (cmd) => {
      assert.equal(cmd.type, MEDIA_COMMAND_TYPES.GET_STATUS);
      return {
        ok: true,
        mediaInfo: {
          title: 'Focus Mix',
          artist: 'Studio',
          playbackStatus: 'playing',
          isMuted: false,
          volumeLevel: 42,
        },
      };
    })
  );

  const statusRes = await connectedService.getStatus();
  assert.equal(statusRes.ok, true);
  assert.equal(statusRes.delivered, true);
  assert.equal(statusRes.mediaInfo.title, 'Focus Mix');
  assert.equal(statusRes.mediaInfo.volumeLevel, 42);
});

test('keyboardStore preserves draft text across mode changes and toggles modifiers', () => {
  const store = useKeyboardStore;
  store.getState().resetKeyboardState();

  store.getState().setDraftText('Preserved note');
  store.getState().setMode(KEYBOARD_MODES.SPECIAL);
  store.getState().toggleModifier('ctrl');
  store.getState().toggleModifier('shift');
  store.getState().setMode(KEYBOARD_MODES.SHORTCUTS);
  store.getState().setMode(KEYBOARD_MODES.TEXT);

  assert.equal(store.getState().draftText, 'Preserved note');
  assert.deepEqual(store.getState().selectedModifiers, ['ctrl', 'shift']);

  store.getState().toggleModifier('ctrl');
  assert.deepEqual(store.getState().selectedModifiers, ['shift']);

  store.getState().clearModifiers();
  assert.deepEqual(store.getState().selectedModifiers, []);
});

test('mediaStore defaults to null and validates media metadata updates', () => {
  const store = useMediaStore;
  store.getState().resetMediaState();

  assert.equal(store.getState().mediaInfo, null);
  assert.equal(store.getState().playbackStatus, null);
  assert.equal(store.getState().volumeLevel, null);
  assert.equal(store.getState().isMuted, null);

  const badUpdate = store.getState().applyValidatedMediaInfo({ volumeLevel: 250 });
  assert.equal(badUpdate.ok, false);
  assert.equal(store.getState().mediaInfo, null);

  const goodUpdate = store.getState().applyValidatedMediaInfo({
    title: 'Podcast Episode',
    playbackStatus: 'paused',
    isMuted: true,
    volumeLevel: 0,
  });
  assert.equal(goodUpdate.ok, true);
  assert.equal(store.getState().mediaInfo.title, 'Podcast Episode');
  assert.equal(store.getState().playbackStatus, 'paused');
  assert.equal(store.getState().isMuted, true);
  assert.equal(store.getState().volumeLevel, 0);
});
