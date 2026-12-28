import assert from 'node:assert/strict';
import test from 'node:test';
import { ZulipClient } from './dist/zulip-client.js';

for (const { maxRetries, failures, expectedDelays } of [
  { maxRetries: 0, failures: 1, expectedDelays: [] },
  { maxRetries: 3, failures: 4, expectedDelays: [1000, 2000, 4000] },
  { maxRetries: 3, failures: 2, expectedDelays: [1000, 2000] },
]) {
  test(`rate limiting: ${failures} failures with ${maxRetries} retries`, async (t) => {
    const client = new ZulipClient({
      realm: 'https://example.invalid', username: 'test', apiKey: 'test',
      requestTimeoutMs: 30000, maxRetries,
    });
    const delays = [];
    let attempts = 0;
    t.mock.method(globalThis, 'setTimeout', (resolve, ms) => {
      delays.push(ms);
      resolve();
    });
    t.mock.method(globalThis, 'fetch', async () => {
      attempts++;
      if (attempts <= failures) {
        return Response.json({ result: 'error', msg: `limited ${attempts}` }, { status: 429 });
      }
      return Response.json({ result: 'success', user_id: 42 });
    });

    if (failures > maxRetries) {
      await assert.rejects(client.getMyProfile(), {
        code: 'RATE_LIMITED', message: `limited ${maxRetries + 1}`,
      });
      assert.equal(attempts, maxRetries + 1);
    } else {
      assert.equal((await client.getMyProfile()).user_id, 42);
      assert.equal(attempts, failures + 1);
    }
    assert.deepEqual(delays, expectedDelays);
  });
}
