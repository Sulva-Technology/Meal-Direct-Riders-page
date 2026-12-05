import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import callback from '../../api/auth/callback';
import recovery from '../../api/auth/recovery';

const server = createServer((req, res) => {
  void (req.url === '/callback' ? callback(req, res) : recovery(req, res)).catch((error) => {
    res.destroy(error);
  });
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert(address && typeof address === 'object');
const origin = `http://127.0.0.1:${address.port}`;
const realFetch = globalThis.fetch;
let upstreamStatus = 200;
let updates = 0;

globalThis.fetch = async (input, init) => {
  assert(String(input).endsWith('/auth/update-password'));
  assert.deepEqual(JSON.parse(String(init?.body)), { accessToken: 'recovery-token', password: 'new-password' });
  updates += 1;
  return Response.json({}, { status: upstreamStatus });
};

function post(path: string, body: unknown, cookie?: string) {
  return realFetch(origin + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

try {
  const signup = await post('/callback', { accessToken: 'signup-token', refreshToken: 'refresh-token' });
  assert.deepEqual(await signup.json(), { data: { authed: true } });
  assert(signup.headers.getSetCookie().some((cookie) => cookie.startsWith('md_rider_access=')));
  assert(!signup.headers.getSetCookie().some((cookie) => cookie.startsWith('md_rider_recovery=')));

  const handoff = await post('/callback', { type: 'recovery', accessToken: 'recovery-token', expiresIn: 3600 });
  assert.deepEqual(await handoff.json(), { data: { recovery: true } });
  const [recoveryCookie] = handoff.headers.getSetCookie();
  assert(recoveryCookie.startsWith('md_rider_recovery=recovery-token;'));
  assert(recoveryCookie.includes('Path=/api/auth/recovery; HttpOnly; SameSite=Strict; Max-Age=900'));
  assert.equal(handoff.headers.getSetCookie().length, 1);
  const cookie = recoveryCookie.split(';')[0];
  const session = await realFetch(origin + '/recovery', { headers: { Cookie: cookie } });
  assert.deepEqual(await session.json(), { data: { recovery: true } });
  assert.equal(session.headers.get('Cache-Control'), 'no-store');
  assert.equal((await post('/recovery', { password: 'new-password' }, 'md_rider_access=login-token')).status, 401);
  assert.equal((await post('/recovery', { password: 'short' }, cookie)).status, 400);
  assert.equal((await post('/recovery', null, cookie)).status, 400);
  assert.equal(updates, 0);

  upstreamStatus = 503;
  const retry = await post('/recovery', { password: 'new-password' }, cookie);
  assert.equal(retry.status, 503);
  assert.equal(retry.headers.getSetCookie().length, 0);

  upstreamStatus = 200;
  const success = await post('/recovery', { password: 'new-password' }, cookie);
  assert.deepEqual(await success.json(), { data: { success: true } });
  assert.equal(success.headers.getSetCookie().length, 3);
  assert(success.headers.getSetCookie().every((value) => value.includes('Max-Age=0')));

  upstreamStatus = 401;
  const expired = await post('/recovery', { password: 'new-password' }, cookie);
  assert.equal(expired.status, 401);
  assert(expired.headers.getSetCookie()[0].includes('Max-Age=0'));
  assert.equal(updates, 3);
  console.log('ok - password recovery is isolated from login and clears its cookie when complete or expired');
} finally {
  globalThis.fetch = realFetch;
  server.close();
}
