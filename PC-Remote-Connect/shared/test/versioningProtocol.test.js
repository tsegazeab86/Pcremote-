import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_RELEASE_VERSION,
  MIN_SUPPORTED_PROTOCOL_VERSION,
  PROTOCOL_CAPABILITIES,
  PROTOCOL_VERSION,
  compareSemVer,
  isProtocolCompatible,
  negotiateCapabilities,
  parseSemVer,
} from '../index.js';

test('parses and compares strict SemVer strings cleanly', () => {
  assert.deepEqual(parseSemVer('1.2.3'), { major: 1, minor: 2, patch: 3, raw: '1.2.3' });
  assert.equal(parseSemVer('1.2'), null);
  assert.equal(parseSemVer('v1.0.0'), null);

  assert.equal(compareSemVer('1.0.0', '1.0.0'), 0);
  assert.equal(compareSemVer('1.2.0', '1.1.9'), 1);
  assert.equal(compareSemVer('1.0.1', '2.0.0'), -1);
  assert.equal(compareSemVer('invalid', '1.0.0'), null);
});

test('checks protocol compatibility rules across MAJOR and MINOR versions', () => {
  assert.equal(APP_RELEASE_VERSION, '1.0.0');
  assert.equal(MIN_SUPPORTED_PROTOCOL_VERSION, '1.0.0');

  const same = isProtocolCompatible(PROTOCOL_VERSION, '1.0.0');
  assert.equal(same.compatible, true);
  assert.equal(same.reason, 'compatible');

  const backwardCompatibleMinor = isProtocolCompatible('1.3.0', '1.0.0');
  assert.equal(backwardCompatibleMinor.compatible, true);

  const remoteTooNew = isProtocolCompatible('2.0.0', '1.0.0');
  assert.equal(remoteTooNew.compatible, false);
  assert.equal(remoteTooNew.reason, 'major_mismatch_upgrade_mobile');

  const remoteTooOld = isProtocolCompatible('0.9.0', '1.0.0');
  assert.equal(remoteTooOld.compatible, false);
  assert.equal(remoteTooOld.reason, 'major_mismatch_upgrade_agent');

  const invalid = isProtocolCompatible('bad-ver', '1.0.0');
  assert.equal(invalid.compatible, false);
  assert.equal(invalid.reason, 'invalid_version');
});

test('negotiates capability subsets safely and preserves legacy fallback', () => {
  const legacyCaps = negotiateCapabilities(undefined);
  assert.deepEqual(legacyCaps, [...PROTOCOL_CAPABILITIES]);

  const intersected = negotiateCapabilities(['touchpad', 'keyboard', 'futureHoloStream']);
  assert.deepEqual(intersected, ['touchpad', 'keyboard']);
});
