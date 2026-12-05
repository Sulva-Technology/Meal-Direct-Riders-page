import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';

import handler, { extractProxyPath } from './proxy/[...path]';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

test('extractProxyPath strips Vercel catch-all path query while preserving app query params', () => {
  const parsed = extractProxyPath('/api/proxy/rider/assignments?path=rider%2Fassignments&limit=50&cursor=abc');

  assert.deepEqual(parsed, {
    path: ['rider', 'assignments'],
    search: '?limit=50&cursor=abc',
  });
});

test('extractProxyPath can recover the proxied route from the Vercel path query', () => {
  const parsed = extractProxyPath('/api/proxy/[...path]?path=rider%2Forders%2Fconfirm-delivery');

  assert.deepEqual(parsed, {
    path: ['rider', 'orders', 'confirm-delivery'],
    search: '',
  });
});

const realFetch = globalThis.fetch;
const upstreamRequests: Array<{ url: string; headers: Headers }> = [];
const server = createServer(handler);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert(address && typeof address === 'object');
const proxy = `http://127.0.0.1:${address.port}/api/proxy`;
const batchId = '11111111-1111-4111-8111-111111111111';

globalThis.fetch = async (input, init) => {
  upstreamRequests.push({ url: String(input), headers: new Headers(init?.headers) });
  return Response.json({ data: [] });
};

try {
  const campusResponse = await realFetch(`${proxy}/[...path]?path=campuses`, {
    headers: { Cookie: 'md_rider_access=sample' },
  });
  assert.equal(campusResponse.status, 200);
  assert.deepEqual(await campusResponse.json(), { data: [] });
  assert.equal(new URL(upstreamRequests[0].url).pathname.split('/').at(-1), 'campuses');
  assert.equal(upstreamRequests[0].headers.has('Authorization'), false);
  assert.equal(upstreamRequests[0].headers.has('Cookie'), false);
  assert.equal((await realFetch(`${proxy}/campuses`, { method: 'POST' })).status, 403);
  assert.equal((await realFetch(`${proxy}/campuses/other`)).status, 403);

  const chatPath = `${proxy}/batches/${batchId}/chat/messages`;
  assert.equal((await realFetch(chatPath)).status, 401);
  const chatResponse = await realFetch(`${chatPath}?limit=50`, {
    headers: { Cookie: 'md_rider_access=sample' },
  });
  assert.equal(chatResponse.status, 200);
  assert(upstreamRequests[1].url.endsWith(`/batches/${batchId}/chat/messages?limit=50`));
  assert.equal(upstreamRequests[1].headers.get('Authorization'), 'Bearer sample');
  assert.equal((await realFetch(`${proxy}/batches/${batchId}`)).status, 403);
  // The chat status and the location pin are reachable; other verbs and paths are not.
  assert.equal(
    (await realFetch(`${proxy}/batches/${batchId}/chat`, { headers: { Cookie: 'md_rider_access=sample' } })).status,
    200,
  );
  assert.equal(
    (
      await realFetch(`${proxy}/batches/${batchId}/chat/location`, {
        method: 'POST',
        headers: { Cookie: 'md_rider_access=sample', 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: 6.5, longitude: 3.3 }),
      })
    ).status,
    200,
  );
  assert.equal((await realFetch(`${proxy}/batches/${batchId}/chat`, { method: 'DELETE' })).status, 403);
  assert.equal((await realFetch(`${proxy}/batches/${batchId}/chat/location`)).status, 403);
  assert.equal(upstreamRequests.length, 4);
  console.log('ok - campus directory is public and batch chat requires a rider session');
} finally {
  globalThis.fetch = realFetch;
  server.close();
}
