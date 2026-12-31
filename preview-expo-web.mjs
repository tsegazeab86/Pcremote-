import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';

function parsePort(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg.startsWith('--port=')) {
      return arg.slice('--port='.length);
    }
  }
  return process.env.PORT || '3000';
}

function runCommand(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, {
      cwd,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: process.env,
    });
    proc.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
    proc.on('error', reject);
  });
}

function startBootstrapPlaceholder(port) {
  return new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(
        '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="3"><title>PC Remote Connect</title></head>' +
          '<body style="margin:0;display:flex;align-items:center;justify-content:center;height:100vh;background:#0b1020;color:#e2e8f0;font-family:sans-serif">' +
          '<div style="text-align:center"><h2>PC Remote Connect</h2><p>Restoring Expo Web dependencies for Preview... Auto-refreshing shortly.</p></div>' +
          '</body></html>'
      );
    });
    server.listen(Number(port), '0.0.0.0', () => resolve(server));
  });
}

const port = parsePort(process.argv.slice(2));
const projectRoot = path.resolve(process.cwd(), 'PC-Remote-Connect');
const sharedDir = path.join(projectRoot, 'shared');
const mobileDir = path.join(projectRoot, 'mobile');
const expoBin = path.join(mobileDir, 'node_modules', '.bin', 'expo');
const sharedModulesDir = path.join(sharedDir, 'node_modules');

let activeChild = null;
let exiting = false;

function shutdown(signal) {
  exiting = true;
  if (activeChild?.pid) {
    try {
      process.kill(-activeChild.pid, signal);
    } catch {
      try {
        activeChild.kill(signal);
      } catch {
        // Already exited
      }
    }
  } else {
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGTERM'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGHUP', () => shutdown('SIGTERM'));

async function main() {
  const needsShared = !fs.existsSync(sharedModulesDir);
  const needsMobile = !fs.existsSync(expoBin);

  if (needsShared || needsMobile) {
    const placeholder = await startBootstrapPlaceholder(port);
    try {
      if (needsShared) {
        await runCommand('npm', ['ci', '--no-audit', '--no-fund'], sharedDir);
      }
      if (needsMobile) {
        await runCommand('npm', ['ci', '--no-audit', '--no-fund'], mobileDir);
      }
    } finally {
      await new Promise((resolve) => placeholder.close(resolve));
    }
  }

  if (exiting) {
    process.exit(0);
  }

  activeChild = spawn(expoBin, ['start', '--web', '--port', String(port)], {
    cwd: mobileDir,
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: true,
    env: {
      ...process.env,
      BROWSER: 'none',
      EXPO_NO_TELEMETRY: '1',
    },
  });

  activeChild.on('exit', (code, signal) => {
    if (signal) {
      process.exit(0);
    }
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error('[preview-expo-web] Failed to start Expo Web preview:', err);
  process.exit(1);
});
