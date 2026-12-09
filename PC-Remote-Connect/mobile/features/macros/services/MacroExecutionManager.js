import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';
import { createMacroEngine } from './MacroEngine.js';
import { defaultMacroActionRegistry } from './MacroActionRegistry.js';

export function createMacroExecutionManager({
  connectionManager = defaultConnectionManager,
  actionRegistry = defaultMacroActionRegistry,
  getActivePcInfo,
  onNavigate,
} = {}) {
  const engine = createMacroEngine({
    actionRegistry,
    connectionManager,
    getActivePcInfo,
    onNavigate,
  });

  const unsubscribe = connectionManager?.subscribe?.((ev) => {
    if (
      ev?.type === 'REVOKED' ||
      ev?.type === 'DISCONNECTED' ||
      ev?.type === 'RECONNECT_FAILED'
    ) {
      engine.abortOnRevocation();
    }
  });

  function dispose() {
    if (typeof unsubscribe === 'function') {
      unsubscribe();
    }
  }

  return {
    executeMacro: (macro, options) => engine.executeMacro(macro, options),
    testSingleAction: (step, options) => engine.testSingleAction(step, options),
    pause: () => engine.pause(),
    resume: () => engine.resume(),
    stop: () => engine.stop(),
    abortOnRevocation: () => engine.abortOnRevocation(),
    isRunning: () => engine.isRunning(),
    dispose,
  };
}
