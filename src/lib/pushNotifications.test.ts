import assert from 'node:assert/strict';
import { buildDeviceTokenBody, describePushError, getPushReadiness, shouldResyncPush } from './pushNotifications';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

test('getPushReadiness reports missing browser capabilities first', () => {
  const readiness = getPushReadiness({
    hasServiceWorker: false,
    hasPushManager: true,
    hasNotification: true,
    permission: 'default',
    publicKey: 'abc',
  });

  assert.equal(readiness.ready, false);
  assert.equal(readiness.reason, 'unsupported');
});

test('getPushReadiness reports denied permission before missing key', () => {
  const readiness = getPushReadiness({
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    permission: 'denied',
    publicKey: '',
  });

  assert.equal(readiness.ready, false);
  assert.equal(readiness.reason, 'denied');
});

test('getPushReadiness reports missing vapid key when otherwise supported', () => {
  const readiness = getPushReadiness({
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    permission: 'granted',
    publicKey: '   ',
  });

  assert.equal(readiness.ready, false);
  assert.equal(readiness.reason, 'missing_public_key');
});

test('getPushReadiness is ready when supported, permitted, and configured', () => {
  const readiness = getPushReadiness({
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    permission: 'granted',
    publicKey: 'vapid-key',
  });

  assert.equal(readiness.ready, true);
  assert.equal(readiness.reason, 'ready');
});

test('buildDeviceTokenBody wraps the token with the web platform tag', () => {
  assert.deepEqual(buildDeviceTokenBody('abc123'), { token: 'abc123', platform: 'web' });
});

test('shouldResyncPush only re-registers when pref is on, supported, and already granted', () => {
  const g = globalThis as unknown as { Notification?: { permission: string } };
  const prev = g.Notification;
  const ready = { ready: true, reason: 'ready' as const };
  try {
    g.Notification = { permission: 'granted' };
    assert.equal(shouldResyncPush(true, ready), true);
    assert.equal(shouldResyncPush(false, ready), false);
    assert.equal(shouldResyncPush(true, { ready: false, reason: 'unsupported' }), false);
    g.Notification = { permission: 'default' }; // must never prompt on its own
    assert.equal(shouldResyncPush(true, ready), false);
  } finally {
    g.Notification = prev;
  }
});

test('iPhone browser tab is told to install the app, not that push is unsupported', () => {
  const readiness = getPushReadiness({
    hasServiceWorker: true,
    hasPushManager: false,
    hasNotification: false,
    permission: 'default',
    publicKey: 'abc',
    needsInstall: true,
  });
  assert.equal(readiness.reason, 'needs_install');
  assert.match(readiness.message ?? '', /Add to Home Screen/);
});

test('installed iPhone app with push support is ready', () => {
  const readiness = getPushReadiness({
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotification: true,
    permission: 'default',
    publicKey: 'abc',
    needsInstall: false,
  });
  assert.equal(readiness.ready, true);
});

test('describePushError maps Firebase codes to rider-readable text', () => {
  assert.match(describePushError({ code: 'messaging/token-subscribe-failed' }), /push service/);
  assert.match(describePushError({ code: 'messaging/permission-blocked' }), /blocked/);
  assert.match(describePushError({ code: 'messaging/failed-service-worker-registration' }), /background worker/);
  assert.equal(describePushError(new Error('plain')), 'plain');
  assert.match(describePushError(null), /Could not turn on push/);
});
