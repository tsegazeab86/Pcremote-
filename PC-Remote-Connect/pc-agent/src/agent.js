import { createPCWebSocketServer } from './server/WebSocketServer.js';
import { createAdminControlServer } from './server/AdminControlServer.js';
import { createPCBluetoothServer } from './transports/BluetoothServer.js';

/**
 * Factory creating a coordinated PC Agent (LAN WebSocket + BLE GATT Server + Localhost Admin UI).
 */
export function createPCAgent(options = {}) {
  const wsServer = createPCWebSocketServer(options);
  const bluetoothServer = createPCBluetoothServer({
    agentServer: wsServer,
    adapterOptions: options.bluetoothAdapterOptions,
  });
  wsServer.attachBluetoothServer(bluetoothServer);
  const adminServer = createAdminControlServer(wsServer, bluetoothServer);

  return {
    wsServer,
    bluetoothServer,
    adminServer,
    async start() {
      const wsInfo = await wsServer.start();
      const btInfo = await bluetoothServer.start();
      const adminInfo = await adminServer.start();
      return { wsInfo, btInfo, adminInfo };
    },
    async stop() {
      await bluetoothServer.stop();
      await wsServer.stop();
      await adminServer.stop();
    },
  };
}
