import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// Resolve @babel/parser from mobile/node_modules so both ES6+ .js and .jsx files are syntax-checked cleanly
let babelParser = null;
try {
  const parserPath = require.resolve('@babel/parser', {
    paths: [
      path.join(rootDir, 'mobile/node_modules'),
      path.join(rootDir, 'mobile/node_modules/@babel/core/node_modules'),
      rootDir,
    ],
  });
  babelParser = require(parserPath);
} catch {
  babelParser = null;
}

if (!babelParser) {
  console.error('Syntax check FAILED: @babel/parser could not be resolved from mobile/node_modules.');
  process.exit(1);
}

const TARGET_DIRS = ['shared', 'pc-agent', 'mobile', 'scripts'];
const IGNORED_DIRS = new Set(['node_modules', '.git', '.expo', 'dist', 'web-build']);
const CHECK_EXTENSIONS = new Set(['.js', '.jsx', '.mjs']);

const files = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('dist-')) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (CHECK_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      files.push(fullPath);
    }
  }
}

for (const sub of TARGET_DIRS) {
  walk(path.join(rootDir, sub));
}

const failures = [];
for (const filePath of files) {
  const source = fs.readFileSync(filePath, 'utf8');
  const relPath = path.relative(rootDir, filePath).replaceAll('\\', '/');
  const allowJsx = path.extname(filePath).toLowerCase() === '.jsx' || relPath.startsWith('mobile/');
  try {
    babelParser.parse(source, {
      sourceType: 'unambiguous',
      plugins: allowJsx ? ['jsx'] : [],
      allowReturnOutsideFunction: false,
    });
  } catch (err) {
    failures.push({
      file: relPath,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

if (failures.length > 0) {
  console.error(`Syntax check FAILED (${failures.length} error(s)):`);
  for (const failure of failures) {
    console.error(` - ${failure.file}: ${failure.message}`);
  }
  process.exit(1);
}

console.log(`Syntax check PASSED: ${files.length} JS/JSX files verified cleanly.`);
