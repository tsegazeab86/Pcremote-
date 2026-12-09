import {
  CONNECTION_STATUS,
  DEFAULT_MACRO_STEP_TIMEOUT_MS,
  MACRO_ERROR_CODES,
  MACRO_EXECUTION_STATES,
  MAX_MACRO_STEP_TIMEOUT_MS,
  MIN_MACRO_STEP_TIMEOUT_MS,
} from '@pc-remote-connect/shared';
import { defaultMacroActionRegistry } from './MacroActionRegistry.js';
import { validateMacroStep, validateMacroWorkflow } from './MacroValidator.js';
import { createMacroId } from './_macroHelpers.js';

function clampTimeout(ms) {
  const numeric = Number(ms);
  if (!Number.isFinite(numeric)) return DEFAULT_MACRO_STEP_TIMEOUT_MS;
  return Math.min(MAX_MACRO_STEP_TIMEOUT_MS, Math.max(MIN_MACRO_STEP_TIMEOUT_MS, numeric));
}

function createAbortablePromise(promise, timeoutMs, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.abortError);
      return;
    }

    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(signal.abortError);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      signal.removeListener(onAbort);
      const err = new Error('Macro step timed out');
      err.macroCode = MACRO_ERROR_CODES.STEP_TIMEOUT;
      err.messageKey = 'macros.errors.stepTimeout';
      reject(err);
    }, timeoutMs);

    signal.addListener(onAbort);

    Promise.resolve(promise).then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeListener(onAbort);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeListener(onAbort);
        reject(error);
      }
    );
  });
}

function createRunSignal() {
  const listeners = new Set();
  const signal = {
    aborted: false,
    paused: false,
    abortError: null,
    pauseWaiters: new Set(),
    addListener(fn) {
      listeners.add(fn);
    },
    removeListener(fn) {
      listeners.delete(fn);
    },
    abort(code, messageKey) {
      if (signal.aborted) return;
      signal.aborted = true;
      signal.paused = false;
      const err = new Error(messageKey || code);
      err.macroCode = code;
      err.messageKey = messageKey;
      signal.abortError = err;
      for (const wake of signal.pauseWaiters) {
        wake();
      }
      signal.pauseWaiters.clear();
      for (const fn of listeners) {
        fn();
      }
    },
    pause() {
      if (!signal.aborted) {
        signal.paused = true;
      }
    },
    resume() {
      if (signal.aborted) return;
      signal.paused = false;
      for (const wake of signal.pauseWaiters) {
        wake();
      }
      signal.pauseWaiters.clear();
    },
    async waitWhilePausedOrDelayed(delayMs) {
      const waitSegment = (ms) =>
        new Promise((resolve) => {
          if (signal.aborted) {
            resolve();
            return;
          }
          const timer = setTimeout(() => {
            signal.removeListener(wake);
            resolve();
          }, ms);
          const wake = () => {
            clearTimeout(timer);
            signal.removeListener(wake);
            resolve();
          };
          signal.addListener(wake);
        });

      const waitUntilResumed = () =>
        new Promise((resolve) => {
          if (!signal.paused || signal.aborted) {
            resolve();
            return;
          }
          const wake = () => {
            signal.pauseWaiters.delete(wake);
            resolve();
          };
          signal.pauseWaiters.add(wake);
        });

      await waitUntilResumed();
      if (signal.aborted) return;
      if (delayMs > 0) {
        await waitSegment(delayMs);
        await waitUntilResumed();
      }
    },
  };
  return signal;
}

export function createMacroEngine({
  actionRegistry = defaultMacroActionRegistry,
  connectionManager,
  getActivePcInfo,
  onNavigate,
} = {}) {
  let activeRun = null;

  function verifyConnectionAndTarget(macro, enabledSteps) {
    const needsConnection = enabledSteps.some((step) => actionRegistry.isRemoteAction(step));
    const connInfo = connectionManager?.getConnectionInfo?.() || {
      connectionStatus: CONNECTION_STATUS.DISCONNECTED,
    };
    const isConnected = connInfo.connectionStatus === CONNECTION_STATUS.CONNECTED;

    if (needsConnection && !isConnected) {
      return {
        ok: false,
        code: MACRO_ERROR_CODES.NOT_CONNECTED,
        messageKey: 'macros.errors.notConnected',
      };
    }

    const activePc = getActivePcInfo?.() || null;
    if (macro.targetPcDeviceId && macro.targetPcDeviceId !== 'any') {
      if (!isConnected) {
        return {
          ok: false,
          code: MACRO_ERROR_CODES.NOT_CONNECTED,
          messageKey: 'macros.errors.notConnected',
        };
      }
      if (!activePc?.deviceId || activePc.deviceId !== macro.targetPcDeviceId) {
        return {
          ok: false,
          code: MACRO_ERROR_CODES.WRONG_TARGET_PC,
          messageKey: 'macros.errors.wrongTargetPc',
        };
      }
    }

    return { ok: true, activePc };
  }

  async function executeMacro(macro, options = {}) {
    if (activeRun) {
      return {
        ok: false,
        status: MACRO_EXECUTION_STATES.FAILED,
        code: MACRO_ERROR_CODES.STEP_FAILED,
        messageKey: 'macros.errors.alreadyRunning',
      };
    }

    const validation = validateMacroWorkflow(macro, { requireEnabledStep: true });
    if (!validation.ok) {
      return {
        ok: false,
        status: MACRO_EXECUTION_STATES.FAILED,
        code: validation.code,
        messageKey: validation.messageKey,
      };
    }

    const validMacro = validation.macro;
    const enabledSteps = validMacro.actions.filter((step) => step.enabled !== false);
    const guard = verifyConnectionAndTarget(validMacro, enabledSteps);
    if (!guard.ok) {
      return {
        ok: false,
        status: MACRO_EXECUTION_STATES.FAILED,
        code: guard.code,
        messageKey: guard.messageKey,
      };
    }

    const signal = createRunSignal();
    const startedAtMs = Date.now();
    const startedAt = new Date(startedAtMs).toISOString();
    const stepTimeoutMs = clampTimeout(options.stepTimeoutMs);
    const emitProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};

    let completedSteps = 0;
    const totalSteps = enabledSteps.length;

    activeRun = {
      runId: createMacroId('run'),
      macroId: validMacro.id,
      signal,
      emitProgress,
      completedSteps,
      totalSteps,
      currentStepLabel: '',
    };

    const makeTerminalResult = (status, code = null, messageKey = null) => {
      const finishedAtMs = Date.now();
      const finishedAt = new Date(finishedAtMs).toISOString();
      const durationMs = Math.max(0, finishedAtMs - startedAtMs);
      const ok = status === MACRO_EXECUTION_STATES.COMPLETED;
      const snapshot = {
        ok,
        status,
        errorCode: code,
        errorMessageKey: messageKey,
        completedSteps,
        totalSteps,
        durationMs,
        historyEntry: {
          id: createMacroId('hist'),
          macroId: validMacro.id,
          macroName: validMacro.name,
          targetPcDeviceId:
            guard.activePc?.deviceId || validMacro.targetPcDeviceId || 'any',
          targetPcName:
            guard.activePc?.deviceName || validMacro.targetPcName || null,
          status,
          completedSteps,
          totalSteps,
          errorCode: code,
          errorMessageKey: messageKey,
          durationMs,
          startedAt,
          finishedAt,
        },
      };
      emitProgress({
        status,
        macroId: validMacro.id,
        macroName: validMacro.name,
        completedSteps,
        totalSteps,
        currentStepIndex: completedSteps,
        currentStepLabel: '',
        errorCode: code,
        errorMessageKey: messageKey,
      });
      return snapshot;
    };

    emitProgress({
      status: MACRO_EXECUTION_STATES.RUNNING,
      macroId: validMacro.id,
      macroName: validMacro.name,
      completedSteps: 0,
      totalSteps,
      currentStepIndex: 0,
      currentStepLabel: enabledSteps[0]?.label || enabledSteps[0]?.category || '',
      errorCode: null,
      errorMessageKey: null,
    });

    try {
      for (let i = 0; i < totalSteps; i += 1) {
        await signal.waitWhilePausedOrDelayed(0);
        if (signal.aborted) {
          const code = signal.abortError?.macroCode || MACRO_ERROR_CODES.CANCELLED;
          const status =
            code === MACRO_ERROR_CODES.SESSION_REVOKED
              ? MACRO_EXECUTION_STATES.REVOKED
              : MACRO_EXECUTION_STATES.CANCELLED;
          return makeTerminalResult(status, code, signal.abortError?.messageKey);
        }

        const step = enabledSteps[i];
        const stepLabel = step.label || step.category;
        activeRun.currentStepLabel = stepLabel;

        emitProgress({
          status: signal.paused ? MACRO_EXECUTION_STATES.PAUSED : MACRO_EXECUTION_STATES.RUNNING,
          macroId: validMacro.id,
          macroName: validMacro.name,
          completedSteps,
          totalSteps,
          currentStepIndex: i,
          currentStepLabel: stepLabel,
          errorCode: null,
          errorMessageKey: null,
        });

        let stepResult;
        try {
          stepResult = await createAbortablePromise(
            actionRegistry.executeStep({
              action: step,
              connectionManager,
              onNavigate: options.onNavigate || onNavigate,
            }),
            stepTimeoutMs,
            signal
          );
        } catch (err) {
          const errCode = err?.macroCode || MACRO_ERROR_CODES.STEP_FAILED;
          if (errCode === MACRO_ERROR_CODES.SESSION_REVOKED) {
            return makeTerminalResult(
              MACRO_EXECUTION_STATES.REVOKED,
              errCode,
              err?.messageKey || 'macros.errors.sessionRevoked'
            );
          }
          if (errCode === MACRO_ERROR_CODES.CANCELLED) {
            return makeTerminalResult(
              MACRO_EXECUTION_STATES.CANCELLED,
              errCode,
              err?.messageKey || 'macros.errors.cancelled'
            );
          }
          return makeTerminalResult(
            MACRO_EXECUTION_STATES.FAILED,
            errCode,
            err?.messageKey || 'macros.errors.stepFailed'
          );
        }

        if (!stepResult?.ok) {
          return makeTerminalResult(
            MACRO_EXECUTION_STATES.FAILED,
            stepResult?.code || MACRO_ERROR_CODES.STEP_FAILED,
            stepResult?.messageKey || 'macros.errors.stepFailed'
          );
        }

        completedSteps += 1;
        activeRun.completedSteps = completedSteps;

        const isLast = i === totalSteps - 1;
        if (!isLast) {
          await signal.waitWhilePausedOrDelayed(step.delayMs || 0);
          if (signal.aborted) {
            const code = signal.abortError?.macroCode || MACRO_ERROR_CODES.CANCELLED;
            const status =
              code === MACRO_ERROR_CODES.SESSION_REVOKED
                ? MACRO_EXECUTION_STATES.REVOKED
                : MACRO_EXECUTION_STATES.CANCELLED;
            return makeTerminalResult(status, code, signal.abortError?.messageKey);
          }
        }
      }

      return makeTerminalResult(MACRO_EXECUTION_STATES.COMPLETED, null, null);
    } finally {
      activeRun = null;
    }
  }

  async function testSingleAction(step, options = {}) {
    const check = validateMacroStep(step);
    if (!check.ok) {
      return check;
    }
    const fakeMacro = {
      id: 'single-step-test',
      name: check.step.label || 'Test Step',
      icon: 'zap',
      isPreset: false,
      targetPcDeviceId: options.targetPcDeviceId || 'any',
      enabled: true,
      confirmBeforeRun: false,
      actions: [{ ...check.step, delayMs: 0, enabled: true }],
    };
    return executeMacro(fakeMacro, {
      stepTimeoutMs: options.stepTimeoutMs,
      onNavigate: options.onNavigate,
    });
  }

  function pause() {
    if (!activeRun || activeRun.signal.aborted) return false;
    activeRun.signal.pause();
    activeRun.emitProgress({
      status: MACRO_EXECUTION_STATES.PAUSED,
      macroId: activeRun.macroId,
      completedSteps: activeRun.completedSteps,
      totalSteps: activeRun.totalSteps,
      currentStepLabel: activeRun.currentStepLabel,
    });
    return true;
  }

  function resume() {
    if (!activeRun || activeRun.signal.aborted) return false;
    activeRun.signal.resume();
    activeRun.emitProgress({
      status: MACRO_EXECUTION_STATES.RUNNING,
      macroId: activeRun.macroId,
      completedSteps: activeRun.completedSteps,
      totalSteps: activeRun.totalSteps,
      currentStepLabel: activeRun.currentStepLabel,
    });
    return true;
  }

  function stop() {
    if (!activeRun) return false;
    activeRun.signal.abort(MACRO_ERROR_CODES.CANCELLED, 'macros.errors.cancelled');
    return true;
  }

  function abortOnRevocation() {
    if (!activeRun) return false;
    activeRun.signal.abort(
      MACRO_ERROR_CODES.SESSION_REVOKED,
      'macros.errors.sessionRevoked'
    );
    return true;
  }

  function isRunning() {
    return Boolean(activeRun);
  }

  return {
    executeMacro,
    testSingleAction,
    pause,
    resume,
    stop,
    abortOnRevocation,
    isRunning,
  };
}
