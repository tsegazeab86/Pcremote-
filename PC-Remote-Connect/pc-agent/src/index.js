import readline from 'node:readline';
import { createPCAgent } from './agent.js';
import { createLogger } from './utils/logger.js';

const logger = createLogger('bootstrap');

const agent = createPCAgent();

function attachCliControls() {
  if (!process.stdin.isTTY) return;

  readline.emitKeypressEvents(process.stdin);
  if (typeof process.stdin.setRawMode === 'function') {
    process.stdin.setRawMode(true);
  }

  console.log('\n--- PC Agent Interactive Shortcuts ---');
  console.log('[p] Generate Pairing QR & Code | [a] Approve First Pending | [d] Deny Pending');
  console.log('[s] Stop All Connections       | [t] Start/Stop Wi-Fi      | [b] Start/Stop BLE | [q] Quit\n');

  process.stdin.on('keypress', async (_str, key) => {
    if (!key) return;
    if (key.ctrl && key.name === 'c') {
      await shutdown();
      return;
    }

    switch (key.name) {
      case 'p': {
        const state = await agent.wsServer.pairingManager.startPairing();
        if (state.activePairing) {
          console.log(`\nPairing Code: ${state.activePairing.pairingCode}`);
          console.log(`Expires At:   ${state.activePairing.expiresAt}`);
          console.log(state.activePairing.qrTerminal);
        }
        break;
      }
      case 'a': {
        const pending = agent.wsServer.pairingManager.getPublicState().pendingRequests;
        if (pending.length === 0) {
          console.log('\nNo pending pairing requests to approve.');
        } else {
          const res = agent.wsServer.pairingManager.approvePendingRequest(pending[0].requestId);
          console.log(`\nApproved "${pending[0].deviceName}": ${res.ok}`);
        }
        break;
      }
      case 'd': {
        const pending = agent.wsServer.pairingManager.getPublicState().pendingRequests;
        if (pending.length > 0) {
          agent.wsServer.pairingManager.denyPendingRequest(pending[0].requestId);
          console.log(`\nDenied "${pending[0].deviceName}".`);
        }
        break;
      }
      case 's': {
        const count = agent.wsServer.stopAllConnections('stopped_by_owner_cli');
        console.log(`\nStopped all connections (${count} session(s) closed).`);
        break;
      }
      case 't': {
        const snap = agent.wsServer.getStateSnapshot();
        if (snap.running) {
          await agent.wsServer.stop();
          console.log('\nWebSocket server stopped.');
        } else {
          const info = await agent.wsServer.start();
          console.log(`\nWebSocket server started at ${info.displayHost}:${info.port}`);
        }
        break;
      }
      case 'b': {
        const btSnap = agent.bluetoothServer.getStateSnapshot();
        if (btSnap.running) {
          await agent.bluetoothServer.stop();
          console.log('\nBluetooth BLE server stopped.');
        } else {
          const res = await agent.bluetoothServer.start();
          console.log(`\nBluetooth BLE start -> started=${res.started}, state=${res.adapterState}${res.reason ? ` (${res.reason})` : ''}`);
        }
        break;
      }
      case 'q':
        await shutdown();
        break;
      default:
        break;
    }
  });
}

let stopping = false;

async function shutdown(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  logger.info('Shutting down PC Remote Connect Agent cleanly...');
  try {
    await agent.stop();
  } catch {
    // Ignore secondary cleanup failures
  }
  process.exit(exitCode);
}

async function main() {
  try {
    const { wsInfo, btInfo, adminInfo } = await agent.start();
    logger.info('PC Agent ready for secure Wi-Fi & Bluetooth pairing', {
      endpoint: `${wsInfo.tlsEnabled ? 'wss' : 'ws'}://${wsInfo.displayHost}:${wsInfo.port}`,
      bluetoothState: btInfo.adapterState,
      bluetoothAdvertising: btInfo.advertising,
      bluetoothNote: btInfo.reason || 'BLE GATT ready',
      controlPanelUrl: adminInfo.url,
    });
    attachCliControls();
  } catch (error) {
    logger.error('Failed to start PC Remote Connect Agent', {
      message: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown(0));
}

process.on('uncaughtException', (err) => {
  logger.error('Unhandled PC Agent exception — shutting down sessions safely', {
    message: err instanceof Error ? err.message : String(err),
  });
  shutdown(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled PC Agent promise rejection — shutting down sessions safely', {
    message: reason instanceof Error ? reason.message : String(reason),
  });
  shutdown(1);
});

main();
