import test from 'node:test';
import assert from 'node:assert/strict';
import { createHealthServer } from '../src/server/healthServer.js';
import { validateHealthResponse } from '@pc-remote-connect/shared';

test('PC Agent health server responds on localhost and rejects unknown routes', async () => {
  const server = createHealthServer({ host: '127.0.0.1', port: 0 });
  const { host, port } = await server.start();

  try {
    const healthRes = await fetch(`http://${host}:${port}/health`);
    assert.equal(healthRes.status, 200);
    const body = await healthRes.json();
    const parsed = validateHealthResponse(body);
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.controlEnabled, false);

    const notFoundRes = await fetch(`http://${host}:${port}/control`);
    assert.equal(notFoundRes.status, 404);
  } finally {
    await server.stop();
  }
});
