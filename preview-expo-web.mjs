import fs from 'node:fs';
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

const port = parsePort(process.argv.slice(2));
const mobileDir = path.resolve(process.cwd(), 'PC-Remote-Connect', 'mobile');
const expoBin = path.join(mobileDir, 'node_modules', '.bin', 'expo');

if (!fs.existsSync(expoBin)) {
  console.error(
    `[preview-expo-web] Expo CLI not found at ${expoBin}. Run "npm --prefix PC-Remote-Connect/mobile install" first.`
  );
  process.exit(1);
}

const child = spawn(expoBin, ['start', '--web', '--port', String(port)], {
  cwd: mobileDir,
  stdio: ['ignore', 'inherit', 'inherit'],
  detached: true,
  env: {
    ...process.env,
    BROWSER: 'none',
    EXPO_NO_TELEMETRY: '1',
  },
});

function shutdown(signal) {
  if (child.pid) {
    try {
      process.kill(-child.pid, signal);
    } catch {
      try {
        child.kill(signal);
      } catch {
        // Already exited
      }
    }
  }
}

process.on('SIGINT', () => shutdown('SIGTERM'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGHUP', () => shutdown('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.exit(0);
  }
  process.exit(code ?? 0);
});
