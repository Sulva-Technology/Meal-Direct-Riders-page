import type { IncomingMessage, ServerResponse } from 'http';

import { BACKEND_BASE_URL, RECOVERY_COOKIE, clearSessionCookies, parseCookies, sendJson, setRecoveryCookie } from '../_lib.js';
import { readJson } from './_forward.js';
import { MIN_PASSWORD_LENGTH } from '../../src/lib/authValidation.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'DELETE') {
    setRecoveryCookie(res, '', 0);
    return sendJson(res, 200, { data: { success: true } });
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: { code: 'METHOD_NOT_ALLOWED' } });
  }

  const accessToken = parseCookies(req.headers.cookie)[RECOVERY_COOKIE];
  if (!accessToken) {
    return sendJson(res, 401, {
      error: { code: 'RECOVERY_EXPIRED', message: 'This password reset link has expired. Request a new one from sign-in.' },
    });
  }
  if (req.method === 'GET') return sendJson(res, 200, { data: { recovery: true } });

  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return sendJson(res, 415, { error: { code: 'UNSUPPORTED_MEDIA_TYPE' } });
  }
  const { password } = await readJson(req);
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return sendJson(res, 400, {
      error: { code: 'VALIDATION_FAILED', message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` },
    });
  }

  try {
    const upstream = await fetch(`${BACKEND_BASE_URL}/auth/update-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ accessToken, password }),
    });
    if (!upstream.ok) {
      const payload = await upstream.json().catch(() => null);
      if (upstream.status === 401) setRecoveryCookie(res, '', 0);
      return sendJson(res, upstream.status, payload ?? {
        error: { code: 'RESET_FAILED', message: 'Could not update your password. Try again.' },
      });
    }

    clearSessionCookies(res);
    setRecoveryCookie(res, '', 0);
    return sendJson(res, 200, { data: { success: true } });
  } catch {
    return sendJson(res, 502, { error: { code: 'NETWORK_ERROR', message: 'Could not reach the server. Try again.' } });
  }
}
