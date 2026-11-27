import type { IncomingMessage, ServerResponse } from 'http';

import { BACKEND_BASE_URL, sendJson } from '../_lib.js';
import { readJson } from './_forward.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') return sendJson(res, 405, { error: { code: 'METHOD_NOT_ALLOWED' } });

  const body = await readJson(req);
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!email) return sendJson(res, 400, { error: { code: 'VALIDATION_FAILED', message: 'Email address is required.' } });

  try {
    const upstream = await fetch(`${BACKEND_BASE_URL}/auth/password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        email,
        portal: 'rider',
        ...(typeof body.redirectTo === 'string' ? { redirectTo: body.redirectTo } : {}),
      }),
    });
    const payload = await upstream.json().catch(() => null);
    sendJson(res, upstream.status, payload ?? (upstream.ok ? { data: {} } : { error: { code: 'RESET_FAILED' } }));
  } catch {
    sendJson(res, 502, { error: { code: 'NETWORK_ERROR', message: 'Could not reach the server.' } });
  }
}
