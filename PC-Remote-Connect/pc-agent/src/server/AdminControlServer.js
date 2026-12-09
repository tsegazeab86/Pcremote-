import crypto from 'node:crypto';
import express from 'express';
import {
  DEFAULT_HEALTH_HOST,
  constantTimeEqualStrings,
} from '@pc-remote-connect/shared';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('admin-ui');

function buildAdminHtml(csrfToken) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PC Remote Connect — Windows Agent Control</title>
  <style>
    :root {
      --bg: #0B1020;
      --surface: #131B33;
      --card: #192442;
      --border: #2B3A63;
      --text: #F4F7FF;
      --muted: #9BA7C4;
      --primary: #38BDF8;
      --success: #22C55E;
      --warning: #F59E0B;
      --danger: #EF4444;
    }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; background: var(--bg); color: var(--text); padding: 24px; }
    .container { max-width: 1120px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; background: var(--surface); border: 1px solid var(--border); padding: 18px 22px; border-radius: 16px; }
    h1 { margin: 0; font-size: 20px; }
    .sub { color: var(--muted); font-size: 13px; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 18px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 18px; display: flex; flex-direction: column; gap: 12px; }
    .card h2 { margin: 0; font-size: 16px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 13px; }
    .row:last-child { border-bottom: none; }
    .badge { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .badge.ok { background: rgba(34,197,94,0.16); color: var(--success); }
    .badge.stop { background: rgba(239,68,68,0.16); color: var(--danger); }
    .badge.warn { background: rgba(245,158,11,0.16); color: var(--warning); }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    button { cursor: pointer; border: none; border-radius: 10px; padding: 10px 14px; font-weight: 600; font-size: 13px; }
    .btn-primary { background: var(--primary); color: #051320; }
    .btn-secondary { background: var(--card); color: var(--text); border: 1px solid var(--border); }
    .btn-success { background: var(--success); color: #052010; }
    .btn-danger { background: var(--danger); color: #fff; }
    .qr-box { display: flex; flex-direction: column; align-items: center; gap: 10px; background: var(--card); padding: 16px; border-radius: 14px; border: 1px solid var(--border); }
    .qr-box img { width: 200px; height: 200px; border-radius: 10px; background: #fff; padding: 6px; }
    .code-pill { font-family: monospace; font-size: 22px; letter-spacing: 3px; font-weight: 800; color: var(--primary); }
    .item { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; font-size: 13px; }
    .empty { color: var(--muted); font-size: 13px; }
    .events { max-height: 260px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>PC Remote Connect — Windows Agent</h1>
        <div class="sub">Localhost-only control panel (127.0.0.1). Pair and supervise Android controllers safely.</div>
      </div>
      <div class="actions">
        <span id="statusBadge" class="badge">Loading...</span>
        <span id="screenHeaderBadge" class="badge">Screen: Idle</span>
        <button id="stopScreenBtn" class="btn-danger" style="display:none">Stop Screen Sharing</button>
        <button id="toggleAgentBtn" class="btn-secondary">Start / Stop</button>
        <button id="stopAllBtn" class="btn-danger">Stop All Connections</button>
      </div>
    </header>

    <section class="card" id="screenBannerCard" style="border-color: var(--border);">
      <div class="row" style="border-bottom:none; padding:0;">
        <div>
          <h2>Screen Preview Privacy Monitor</h2>
          <div class="sub" id="screenBannerDetail">Screen sharing is currently inactive. Close sensitive windows before starting a preview on Android.</div>
        </div>
        <button id="stopScreenCardBtn" class="btn-danger" disabled>Stop Sharing</button>
      </div>
    </section>

    <div class="grid">
      <section class="card">
        <h2>Server Identity & Endpoint</h2>
        <div class="row"><span>PC Name</span><strong id="pcName">-</strong></div>
        <div class="row"><span>LAN Endpoint</span><strong id="endpoint">-</strong></div>
        <div class="row"><span>Bluetooth (BLE GATT)</span><strong id="bluetoothState">Checking...</strong></div>
        <div class="row"><span>Windows Input Driver</span><strong id="inputDriver">-</strong></div>
        <div class="row"><span>File Transfer Sandbox</span><strong id="transferDir">-</strong></div>
        <div class="row"><span>Active Sessions</span><strong id="sessionCount">0</strong></div>
        <div class="actions">
          <button id="toggleBluetoothBtn" class="btn-secondary">Start Bluetooth</button>
        </div>
      </section>

      <section class="card">
        <h2>QR Code & Single-Use Pairing</h2>
        <div class="actions">
          <button id="startPairingBtn" class="btn-primary">Generate Pairing QR</button>
          <button id="cancelPairingBtn" class="btn-secondary">Cancel Pairing</button>
        </div>
        <div id="pairingArea"></div>
      </section>
    </div>

    <div class="grid">
      <section class="card">
        <h2>Pending Pairing Requests</h2>
        <div id="pendingList"></div>
      </section>

      <section class="card">
        <h2>Active Sessions</h2>
        <div id="sessionsList"></div>
      </section>

      <section class="card">
        <h2>Trusted Devices</h2>
        <div id="trustedList"></div>
      </section>
    </div>

    <section class="card">
      <h2>Recent Security Events</h2>
      <div id="eventsList" class="events"></div>
    </section>
  </div>

  <script>
    const CSRF_TOKEN = ${JSON.stringify(csrfToken)};

    async function apiCall(path, body) {
      const res = await fetch(path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-CSRF': CSRF_TOKEN,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return res.json();
    }

    function clearEl(el) {
      while (el.firstChild) el.removeChild(el.firstChild);
    }

    function addEmpty(el, text) {
      const div = document.createElement('div');
      div.className = 'empty';
      div.textContent = text;
      el.appendChild(div);
    }

    function renderState(state) {
      const badge = document.getElementById('statusBadge');
      badge.textContent = state.running ? 'RUNNING' : 'STOPPED';
      badge.className = 'badge ' + (state.running ? 'ok' : 'stop');

      const toggleBtn = document.getElementById('toggleAgentBtn');
      toggleBtn.textContent = state.running ? 'Stop Agent' : 'Start Agent';
      toggleBtn.dataset.running = String(state.running);

      document.getElementById('pcName').textContent = state.pcName || '-';
      document.getElementById('endpoint').textContent =
        (state.tlsEnabled ? 'wss://' : 'ws://') + state.displayHost + ':' + state.port;
      const bt = state.bluetooth;
      const btEl = document.getElementById('bluetoothState');
      const btBtn = document.getElementById('toggleBluetoothBtn');
      if (bt) {
        btEl.textContent = bt.running && bt.advertising
          ? 'Advertising (' + bt.adapterState + ')'
          : (bt.reason || bt.adapterState || 'Stopped');
        btBtn.textContent = bt.running ? 'Stop Bluetooth' : 'Start Bluetooth';
        btBtn.dataset.running = String(Boolean(bt.running));
      } else {
        btEl.textContent = 'Unavailable';
      }
      document.getElementById('inputDriver').textContent = state.windowsInputSupported
        ? 'Win32 SendInput Active'
        : 'Unavailable (Non-Windows Host)';
      document.getElementById('transferDir').textContent = state.transfers?.transferDir || '-';
      document.getElementById('sessionCount').textContent = String((state.activeSessions || []).length);

      const scr = state.screen;
      const scrBadge = document.getElementById('screenHeaderBadge');
      const stopScrHeader = document.getElementById('stopScreenBtn');
      const stopScrCard = document.getElementById('stopScreenCardBtn');
      const scrCard = document.getElementById('screenBannerCard');
      const scrDetail = document.getElementById('screenBannerDetail');
      if (scr && scr.active) {
        scrBadge.textContent = 'SCREEN SHARING LIVE';
        scrBadge.className = 'badge warn';
        stopScrHeader.style.display = 'inline-block';
        stopScrCard.disabled = false;
        scrCard.style.borderColor = 'var(--warning)';
        const dims = scr.actualWidth && scr.actualHeight ? scr.actualWidth + 'x' + scr.actualHeight : 'Initializing';
        scrDetail.textContent =
          'Streaming display ' + (scr.activeDisplayIndex + 1) + ' (' + dims + ' @ ' + (scr.measuredFps || 0) +
          ' FPS) to ' + (scr.activeDeviceName || 'Android') + '. Unrecorded local Wi-Fi stream.';
      } else {
        scrBadge.textContent = 'Screen: Idle';
        scrBadge.className = 'badge';
        stopScrHeader.style.display = 'none';
        stopScrCard.disabled = true;
        scrCard.style.borderColor = 'var(--border)';
        scrDetail.textContent = scr && !scr.supported
          ? (scr.unavailableReason || 'Desktop capture unavailable on this host.')
          : 'Screen sharing is inactive. Close sensitive windows before starting a preview on Android.';
      }

      const pairingArea = document.getElementById('pairingArea');
      clearEl(pairingArea);
      if (state.pairing && state.pairing.activePairing) {
        const p = state.pairing.activePairing;
        const box = document.createElement('div');
        box.className = 'qr-box';

        const img = document.createElement('img');
        img.src = p.qrDataUrl;
        img.alt = 'Pairing QR Code';
        box.appendChild(img);

        const code = document.createElement('div');
        code.className = 'code-pill';
        code.textContent = p.pairingCode;
        box.appendChild(code);

        const exp = document.createElement('div');
        exp.className = 'sub';
        exp.textContent = 'Expires at: ' + new Date(p.expiresAt).toLocaleTimeString();
        box.appendChild(exp);

        pairingArea.appendChild(box);
      } else {
        addEmpty(pairingArea, 'No active pairing code. Click "Generate Pairing QR" to pair an Android phone.');
      }

      const pendingList = document.getElementById('pendingList');
      clearEl(pendingList);
      const pending = (state.pairing && state.pairing.pendingRequests) || [];
      if (pending.length === 0) {
        addEmpty(pendingList, 'No pending pairing requests.');
      } else {
        pending.forEach((req) => {
          const item = document.createElement('div');
          item.className = 'item';

          const title = document.createElement('strong');
          title.textContent = req.deviceName + ' (' + req.remoteIp + ')';
          item.appendChild(title);

          const meta = document.createElement('span');
          meta.className = 'sub';
          meta.textContent = 'Device ID: ' + req.deviceId;
          item.appendChild(meta);

          const actions = document.createElement('div');
          actions.className = 'actions';

          const approveBtn = document.createElement('button');
          approveBtn.className = 'btn-success';
          approveBtn.textContent = 'Approve';
          approveBtn.onclick = async () => {
            await apiCall('/api/pairing/approve', { requestId: req.requestId });
            await refresh();
          };

          const denyBtn = document.createElement('button');
          denyBtn.className = 'btn-danger';
          denyBtn.textContent = 'Deny';
          denyBtn.onclick = async () => {
            await apiCall('/api/pairing/deny', { requestId: req.requestId });
            await refresh();
          };

          actions.appendChild(approveBtn);
          actions.appendChild(denyBtn);
          item.appendChild(actions);
          pendingList.appendChild(item);
        });
      }

      const sessionsList = document.getElementById('sessionsList');
      clearEl(sessionsList);
      const sessions = state.activeSessions || [];
      if (sessions.length === 0) {
        addEmpty(sessionsList, 'No active remote sessions.');
      } else {
        sessions.forEach((sess) => {
          const item = document.createElement('div');
          item.className = 'item';

          const title = document.createElement('strong');
          title.textContent = sess.deviceName + ' (' + sess.remoteIp + ')';
          item.appendChild(title);

          const meta = document.createElement('span');
          meta.className = 'sub';
          meta.textContent = 'Last active: ' + new Date(sess.lastActivityAt).toLocaleTimeString();
          item.appendChild(meta);

          const disconnectBtn = document.createElement('button');
          disconnectBtn.className = 'btn-danger';
          disconnectBtn.textContent = 'Disconnect Session';
          disconnectBtn.onclick = async () => {
            await apiCall('/api/sessions/disconnect', { sessionId: sess.sessionId });
            await refresh();
          };
          item.appendChild(disconnectBtn);
          sessionsList.appendChild(item);
        });
      }

      const trustedList = document.getElementById('trustedList');
      clearEl(trustedList);
      const trusted = state.trustedDevices || [];
      if (trusted.length === 0) {
        addEmpty(trustedList, 'No trusted devices paired yet.');
      } else {
        trusted.forEach((dev) => {
          const item = document.createElement('div');
          item.className = 'item';

          const title = document.createElement('strong');
          title.textContent = dev.deviceName;
          item.appendChild(title);

          const meta = document.createElement('span');
          meta.className = 'sub';
          meta.textContent = 'ID: ' + dev.deviceId;
          item.appendChild(meta);

          const revokeBtn = document.createElement('button');
          revokeBtn.className = 'btn-danger';
          revokeBtn.textContent = 'Revoke Trust';
          revokeBtn.onclick = async () => {
            await apiCall('/api/devices/revoke', { deviceId: dev.deviceId });
            await refresh();
          };
          item.appendChild(revokeBtn);
          trustedList.appendChild(item);
        });
      }

      const eventsList = document.getElementById('eventsList');
      clearEl(eventsList);
      const events = state.securityEvents || [];
      if (events.length === 0) {
        addEmpty(eventsList, 'No recent security events.');
      } else {
        events.forEach((ev) => {
          const row = document.createElement('div');
          row.className = 'row';
          const left = document.createElement('span');
          left.textContent = '[' + ev.type + '] ' + ev.message;
          const right = document.createElement('span');
          right.className = 'sub';
          right.textContent = new Date(ev.timestamp).toLocaleTimeString();
          row.appendChild(left);
          row.appendChild(right);
          eventsList.appendChild(row);
        });
      }
    }

    async function refresh() {
      try {
        const data = await apiCall('/api/state');
        renderState(data);
      } catch {}
    }

    document.getElementById('toggleAgentBtn').onclick = async () => {
      const running = document.getElementById('toggleAgentBtn').dataset.running === 'true';
      await apiCall(running ? '/api/agent/stop' : '/api/agent/start', {});
      await refresh();
    };
    document.getElementById('stopAllBtn').onclick = async () => {
      await apiCall('/api/agent/stop-all', {});
      await refresh();
    };
    document.getElementById('startPairingBtn').onclick = async () => {
      await apiCall('/api/pairing/start', {});
      await refresh();
    };
    document.getElementById('cancelPairingBtn').onclick = async () => {
      await apiCall('/api/pairing/cancel', {});
      await refresh();
    };
    document.getElementById('toggleBluetoothBtn').onclick = async () => {
      const running = document.getElementById('toggleBluetoothBtn').dataset.running === 'true';
      await apiCall(running ? '/api/bluetooth/stop' : '/api/bluetooth/start', {});
      await refresh();
    };
    const stopScreenFn = async () => {
      await apiCall('/api/screen/stop', { reason: 'stopped_by_owner' });
      await refresh();
    };
    document.getElementById('stopScreenBtn').onclick = stopScreenFn;
    document.getElementById('stopScreenCardBtn').onclick = stopScreenFn;

    refresh();
    setInterval(refresh, 2000);
  </script>
</body>
</html>`;
}

/**
 * Localhost-only (127.0.0.1) Admin UI & control API for Windows PC owners.
 * Protected against cross-site localhost requests via Host verification + per-process CSRF header.
 */
export function createAdminControlServer(agentServer, bluetoothServer = null) {
  const adminHost = DEFAULT_HEALTH_HOST;
  const adminPort = agentServer.config.adminPort;
  const csrfToken = crypto.randomBytes(24).toString('hex');

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Strictly reject cross-origin or non-localhost Host headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const hostHeader = String(req.headers.host || '');
    const isLocalHost =
      hostHeader.startsWith('127.0.0.1:') ||
      hostHeader.startsWith('localhost:') ||
      hostHeader === '127.0.0.1' ||
      hostHeader === 'localhost';
    if (!isLocalHost) {
      return res.status(403).json({ ok: false, message: 'Localhost access only.' });
    }
    const origin = req.headers.origin;
    if (origin) {
      const isLocalOrigin =
        origin.startsWith('http://127.0.0.1:') ||
        origin.startsWith('http://localhost:') ||
        origin === 'http://127.0.0.1' ||
        origin === 'http://localhost';
      if (!isLocalOrigin) {
        return res.status(403).json({ ok: false, message: 'Cross-origin localhost requests denied.' });
      }
    }
    if (req.method === 'POST') {
      const headerToken = String(req.headers['x-admin-csrf'] || '');
      if (!constantTimeEqualStrings(csrfToken, headerToken)) {
        return res.status(403).json({ ok: false, message: 'Invalid CSRF header.' });
      }
    }
    return next();
  });

  app.get('/', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    );
    return res.status(200).send(buildAdminHtml(csrfToken));
  });

  app.get('/api/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(agentServer.getStateSnapshot());
  });

  app.post('/api/agent/start', async (_req, res) => {
    try {
      await agentServer.start();
      return res.status(200).json({ ok: true, state: agentServer.getStateSnapshot() });
    } catch (err) {
      return res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'Start failed' });
    }
  });

  app.post('/api/agent/stop', async (_req, res) => {
    try {
      await agentServer.stop();
      return res.status(200).json({ ok: true, state: agentServer.getStateSnapshot() });
    } catch (err) {
      return res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'Stop failed' });
    }
  });

  app.post('/api/agent/stop-all', (_req, res) => {
    const disconnectedCount = agentServer.stopAllConnections('stopped_by_owner');
    return res.status(200).json({ ok: true, disconnectedCount });
  });

  app.post('/api/screen/stop', async (_req, res) => {
    try {
      const stopped =
        typeof agentServer.stopScreenSharingByOwner === 'function'
          ? await agentServer.stopScreenSharingByOwner('stopped_by_owner')
          : false;
      return res.status(200).json({ ok: true, stopped, screen: agentServer.getStateSnapshot().screen });
    } catch (err) {
      return res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'Screen stop failed' });
    }
  });

  app.post('/api/bluetooth/start', async (_req, res) => {
    try {
      if (!bluetoothServer) {
        return res.status(404).json({ ok: false, message: 'Bluetooth subsystem not attached.' });
      }
      const result = await bluetoothServer.start();
      return res.status(200).json({ ok: Boolean(result.started), bluetooth: result });
    } catch (err) {
      return res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'Bluetooth start failed' });
    }
  });

  app.post('/api/bluetooth/stop', async (_req, res) => {
    try {
      if (bluetoothServer) {
        await bluetoothServer.stop();
      }
      return res.status(200).json({ ok: true, bluetooth: bluetoothServer?.getStateSnapshot?.() || null });
    } catch (err) {
      return res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'Bluetooth stop failed' });
    }
  });

  app.post('/api/pairing/start', async (_req, res) => {
    try {
      const state = await agentServer.pairingManager.startPairing();
      return res.status(200).json({ ok: true, pairing: state });
    } catch (err) {
      return res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'Pairing failed' });
    }
  });

  app.post('/api/pairing/cancel', (_req, res) => {
    agentServer.pairingManager.cancelPairing();
    return res.status(200).json({ ok: true });
  });

  app.post('/api/pairing/approve', (req, res) => {
    const requestId = req.body?.requestId;
    if (typeof requestId !== 'string') {
      return res.status(400).json({ ok: false, message: 'requestId required' });
    }
    const result = agentServer.pairingManager.approvePendingRequest(requestId);
    return res.status(result.ok ? 200 : 404).json(result);
  });

  app.post('/api/pairing/deny', (req, res) => {
    const requestId = req.body?.requestId;
    if (typeof requestId !== 'string') {
      return res.status(400).json({ ok: false, message: 'requestId required' });
    }
    const result = agentServer.pairingManager.denyPendingRequest(requestId);
    return res.status(result.ok ? 200 : 404).json(result);
  });

  app.post('/api/sessions/disconnect', (req, res) => {
    const sessionId = req.body?.sessionId;
    if (typeof sessionId !== 'string') {
      return res.status(400).json({ ok: false, message: 'sessionId required' });
    }
    const stopped = agentServer.sessionManager.revokeSession(sessionId, 'disconnected_by_owner');
    return res.status(stopped ? 200 : 404).json({ ok: stopped });
  });

  app.post('/api/devices/revoke', (req, res) => {
    const deviceId = req.body?.deviceId;
    if (typeof deviceId !== 'string') {
      return res.status(400).json({ ok: false, message: 'deviceId required' });
    }
    agentServer.sessionManager.revokeDeviceSessions(deviceId, 'device_revoked');
    const revoked = agentServer.deviceRegistry.revokeDevice(deviceId);
    return res.status(revoked ? 200 : 404).json({ ok: revoked });
  });

  let server = null;
  let boundPort = adminPort;

  return {
    app,
    start() {
      return new Promise((resolve, reject) => {
        server = app.listen(adminPort, adminHost, () => {
          const addr = server.address();
          boundPort = typeof addr === 'object' && addr ? addr.port : adminPort;
          logger.info(`PC Agent Control UI listening at http://${adminHost}:${boundPort}`);
          resolve({ host: adminHost, port: boundPort, url: `http://${adminHost}:${boundPort}` });
        });
        server.on('error', reject);
      });
    },
    stop() {
      return new Promise((resolve, reject) => {
        if (!server) {
          resolve();
          return;
        }
        server.closeIdleConnections?.();
        server.close((err) => {
          server = null;
          if (err) reject(err);
          else resolve();
        });
      });
    },
  };
}
