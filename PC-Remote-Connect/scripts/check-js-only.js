import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const FORBIDDEN_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts']);
const FORBIDDEN_FILES = new Set(['tsconfig.json', 'tsconfig.base.json']);
const IGNORED_DIRS = new Set(['node_modules', '.git', '.expo', 'dist', 'web-build']);

const violations = [];

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (FORBIDDEN_EXTENSIONS.has(ext) || FORBIDDEN_FILES.has(entry.name)) {
        violations.push(path.relative(rootDir, fullPath));
      }
    }
  }
}

walk(rootDir);

if (violations.length > 0) {
  console.error('JavaScript-only check FAILED. Found forbidden TypeScript files:');
  for (const file of violations) {
    console.error(` - ${file}`);
  }
  process.exit(1);
}

console.log('JavaScript-only check PASSED: 0 .ts/.tsx/tsconfig.json files in PC-Remote-Connect.');
