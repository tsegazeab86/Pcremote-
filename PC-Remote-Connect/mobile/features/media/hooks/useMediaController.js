import { useCallback, useEffect } from 'react';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import { useConnectionStore } from '../../../store/connectionStore';
import { usePreferencesStore } from '../../../store/usePreferencesStore';
import { triggerHaptic } from '../../../services/haptics';
import { defaultMediaCommandService } from '../services/MediaCommandService';
import { useMediaStore } from '../store/mediaStore';

export function useMediaController() {
  const connectionStatus = useConnectionStore((state) => state.connectionStatus);
  const activeTransport = useConnectionStore((state) => state.activeTransport);
  const pcInfo = useConnectionStore((state) => state.pcInfo);
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);

  const mediaInfo = useMediaStore((state) => state.mediaInfo);
  const playbackStatus = useMediaStore((state) => state.playbackStatus);
  const volumeLevel = useMediaStore((state) => state.volumeLevel);
  const isMuted = useMediaStore((state) => state.isMuted);
  const pendingCommand = useMediaStore((state) => state.pendingCommand);
  const lastCommandStatus = useMediaStore((state) => state.lastCommandStatus);
  const error = useMediaStore((state) => state.error);

  const applyValidatedMediaInfo = useMediaStore((state) => state.applyValidatedMediaInfo);
  const setPendingCommand = useMediaStore((state) => state.setPendingCommand);
  const setLastCommandStatus = useMediaStore((state) => state.setLastCommandStatus);
  const setError = useMediaStore((state) => state.setError);
  const clearMediaInfo = useMediaStore((state) => state.clearMediaInfo);

  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  // Clear real PC media info immediately when disconnected so stale track info is never displayed.
  useEffect(() => {
    if (!isConnected) {
      clearMediaInfo();
    }
  }, [clearMediaInfo, isConnected]);

  const dispatchMediaAction = useCallback(
    async (actionKey, serviceCall, hapticType = 'medium') => {
      setError(null);
      setPendingCommand(actionKey);
      triggerHaptic(hapticType, hapticsEnabled);

      const res = await serviceCall();
      setPendingCommand(null);

      if (res.mediaInfo) {
        applyValidatedMediaInfo(res.mediaInfo);
      }

      if (!res.ok) {
        setError(res.messageKey || 'media.errors.sendFailed');
        triggerHaptic('warning', hapticsEnabled);
      } else {
        triggerHaptic('success', hapticsEnabled);
      }

      setLastCommandStatus({
        ok: Boolean(res.ok),
        delivered: Boolean(res.delivered),
        actionKey,
        code: res.code || null,
        messageKey: res.messageKey || null,
        timestamp: Date.now(),
      });

      return res;
    },
    [applyValidatedMediaInfo, hapticsEnabled, setError, setLastCommandStatus, setPendingCommand]
  );

  return {
    isConnected,
    activeTransport,
    pcInfo,
    mediaInfo,
    playbackStatus,
    volumeLevel,
    isMuted,
    pendingCommand,
    lastCommandStatus,
    error,
    play: () => dispatchMediaAction('media.actions.play', () => defaultMediaCommandService.play()),
    pause: () => dispatchMediaAction('media.actions.pause', () => defaultMediaCommandService.pause()),
    togglePlayback: () =>
      dispatchMediaAction('media.actions.toggle', () => defaultMediaCommandService.toggle()),
    previousTrack: () =>
      dispatchMediaAction('media.actions.previous', () => defaultMediaCommandService.previous()),
    nextTrack: () =>
      dispatchMediaAction('media.actions.next', () => defaultMediaCommandService.next()),
    stopPlayback: () =>
      dispatchMediaAction('media.actions.stop', () => defaultMediaCommandService.stop()),
    volumeUp: () =>
      dispatchMediaAction('media.actions.volumeUp', () => defaultMediaCommandService.volumeUp(), 'light'),
    volumeDown: () =>
      dispatchMediaAction('media.actions.volumeDown', () => defaultMediaCommandService.volumeDown(), 'light'),
    mute: () =>
      dispatchMediaAction('media.actions.mute', () => defaultMediaCommandService.mute(), 'selection'),
    unmute: () =>
      dispatchMediaAction('media.actions.unmute', () => defaultMediaCommandService.unmute(), 'selection'),
    toggleMute: () =>
      dispatchMediaAction(
        isMuted === true ? 'media.actions.unmute' : 'media.actions.mute',
        () => (isMuted === true ? defaultMediaCommandService.unmute() : defaultMediaCommandService.mute()),
        'selection'
      ),
    refreshStatus: () =>
      dispatchMediaAction('media.actions.refresh', () => defaultMediaCommandService.getStatus(), 'light'),
  };
}
