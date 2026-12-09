import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APP_RELEASE_VERSION,
  MIN_SUPPORTED_PROTOCOL_VERSION,
  PROTOCOL_CAPABILITIES,
  PROTOCOL_VERSION,
  isProtocolCompatible,
  parseSemVer,
} from '../shared/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relPath), 'utf8'));
}

function readText(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

const errors = [];

// 1. Check synchronized release versions across all manifests and runtime configs
const rootPkg = readJson('package.json');
const sharedPkg = readJson('shared/package.json');
const agentPkg = readJson('pc-agent/package.json');
const mobilePkg = readJson('mobile/package.json');
const mobileApp = readJson('mobile/app.json');

const versionTargets = [
  ['package.json', rootPkg.version],
  ['shared/package.json', sharedPkg.version],
  ['pc-agent/package.json', agentPkg.version],
  ['mobile/package.json', mobilePkg.version],
  ['mobile/app.json (expo.version)', mobileApp?.expo?.version],
  ['shared/protocols/versioning.js (APP_RELEASE_VERSION)', APP_RELEASE_VERSION],
];

for (const [label, ver] of versionTargets) {
  if (!parseSemVer(ver)) {
    errors.push(`Invalid SemVer at ${label}: "${ver}"`);
  } else if (ver !== APP_RELEASE_VERSION) {
    errors.push(`Version drift at ${label}: expected "${APP_RELEASE_VERSION}", found "${ver}"`);
  }
}

if (!Number.isInteger(mobileApp?.expo?.android?.versionCode) || mobileApp.expo.android.versionCode < 1) {
  errors.push('mobile/app.json must define integer expo.android.versionCode >= 1.');
}

// Verify ServerConfig.js and healthServer.js contain matching fallback agentVersion
const serverConfigSrc = readText('pc-agent/src/server/ServerConfig.js');
if (!serverConfigSrc.includes(`'${APP_RELEASE_VERSION}'`)) {
  errors.push(`pc-agent/src/server/ServerConfig.js default agentVersion is out of sync with ${APP_RELEASE_VERSION}`);
}
const healthServerSrc = readText('pc-agent/src/server/healthServer.js');
if (!healthServerSrc.includes(`'${APP_RELEASE_VERSION}'`)) {
  errors.push(`pc-agent/src/server/healthServer.js fallback agentVersion is out of sync with ${APP_RELEASE_VERSION}`);
}

// 2. Verify protocol SemVer & compatibility rules
if (!parseSemVer(PROTOCOL_VERSION) || !parseSemVer(MIN_SUPPORTED_PROTOCOL_VERSION)) {
  errors.push('PROTOCOL_VERSION and MIN_SUPPORTED_PROTOCOL_VERSION must be valid SemVer strings.');
}
if (PROTOCOL_CAPABILITIES.length < 10) {
  errors.push('PROTOCOL_CAPABILITIES list unexpectedly short.');
}
if (!isProtocolCompatible(PROTOCOL_VERSION, PROTOCOL_VERSION).compatible) {
  errors.push('Self-compatibility check failed for PROTOCOL_VERSION.');
}
if (isProtocolCompatible('2.0.0', PROTOCOL_VERSION).compatible) {
  errors.push('Major version incompatibility rule failed (2.0.0 should not be compatible with 1.x).');
}

// 3. Verify all required documentation files exist and are substantive
const requiredDocs = [
  'README.md',
  'docs/INSTALLATION.md',
  'docs/WINDOWS-AGENT-SETUP.md',
  'docs/ANDROID-SETUP.md',
  'docs/APK-BUILD.md',
  'docs/USER-GUIDE.md',
  'docs/TROUBLESHOOTING.md',
  'docs/RELEASE-NOTES.md',
  'docs/PROTOCOL.md',
  'docs/DESIGN_SYSTEM.md',
  'docs/ANIMATION_EFFECTS.md',
  'docs/MAINTENANCE.md',
  'docs/VERSIONING.md',
  'docs/UPDATE-GUIDE.md',
  'docs/COMPATIBILITY.md',
  'docs/BUG-REPORTING.md',
  'docs/RELEASE-PROCESS.md',
  'docs/MACRO-SYSTEM.md',
  'docs/WORKFLOW-BUILDER.md',
  'docs/AUTOMATION-SECURITY.md',
];

for (const docPath of requiredDocs) {
  const full = path.join(rootDir, docPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required documentation file: ${docPath}`);
  } else {
    const content = fs.readFileSync(full, 'utf8').trim();
    if (content.length < 120) {
      errors.push(`Documentation file is unexpectedly short (<120 chars): ${docPath}`);
    }
  }
}

// 4. Verify no live secrets (.env, keystores, .p12, .pem private keys) exist in repository tree
const FORBIDDEN_SECRET_EXT = new Set(['.jks', '.keystore', '.p12', '.pfx', '.pem', '.key']);
const IGNORED_DIRS = new Set(['node_modules', '.git', '.expo', 'dist', 'web-build', 'data']);

function scanForSecrets(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('dist-')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanForSecrets(full);
    } else {
      const rel = path.relative(rootDir, full).replaceAll('\\', '/');
      if (entry.name === '.env' || entry.name.startsWith('.env.local') || entry.name.startsWith('.env.production')) {
        errors.push(`Uncommitted secret environment file present in tree: ${rel}`);
      }
      if (FORBIDDEN_SECRET_EXT.has(path.extname(entry.name).toLowerCase())) {
        errors.push(`Keystore or private key file present in tree: ${rel}`);
      }
    }
  }
}
scanForSecrets(rootDir);

if (errors.length > 0) {
  console.error(`Maintenance consistency check FAILED (${errors.length} issue(s)):`);
  for (const err of errors) {
    console.error(` - ${err}`);
  }
  process.exit(1);
}

console.log(
  `Maintenance consistency check PASSED: release v${APP_RELEASE_VERSION} (protocol v${PROTOCOL_VERSION}), ${requiredDocs.length} docs, 0 secret leaks.`
);
