import type { IncomingMessage, ServerResponse } from 'http';

import {
  ACCESS_COOKIE,
  BACKEND_BASE_URL,
  REFRESH_COOKIE,
  parseCookies,
  readBody,
  refreshTokens,
  sendJson,
  setSessionCookies
} from '../_lib.js';

/**
 * Authenticated proxy to the Meal Direct backend.
 *
 *   SPA -> /api/proxy/<path> -> <BACKEND_BASE_URL>/<path>
 *
 * Injects the bearer from the httpOnly access cookie, refreshes on 401 and
 * retries once (rotating cookies), and forwards Idempotency-Key on mutations.
 */
// Keep this list aligned with authenticated endpoint families in src/lib/endpoints.ts.
// /batches (rider chat) and /campuses (onboarding list) are deliberately NOT roots here:
// they are exposed only through the exact-route rules in isBatchChat() and the GET /campuses
// branch in handler(). Allowing the whole root would proxy any method/subpath with the
// rider's bearer token.
const ALLOWED_ROOTS = new Set(['rider', 'me', 'notifications', 'auth']);
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function splitPath(value: string): string[] {
  return value.split('/').filter((s) => s.length > 0);
}

export function extractProxyPath(url: string): { path: string[]; search: string } {
  const [rawPath, search = ''] = url.split('?');
  const after = rawPath.replace(/^\/api\/proxy\/?/, '');
  const segments = splitPath(after);
  const params = new URLSearchParams(search);
  const pathParamSegments = params.getAll('path').flatMap(splitPath);
  const isVercelCatchAll = segments.length === 0 || segments.join('/') === '[...path]';
  const path = isVercelCatchAll && pathParamSegments.length > 0 ? pathParamSegments : segments;

  if (pathParamSegments.length > 0 && (isVercelCatchAll || pathParamSegments.join('/') === path.join('/'))) {
    params.delete('path');
  }

  const forwardedSearch = params.toString();
  return { path, search: forwardedSearch ? `?${forwardedSearch}` : '' };
}

const UUID_RE = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

// /batches/:id/chat                 GET   (is the chat open, and until when)
// /batches/:id/chat/messages        GET, POST
// /batches/:id/chat/participants    GET
// /batches/:id/chat/location        POST  (rider shares a map pin)
function isBatchChat(path: string[], method: string): boolean {
  const [root, batchId, chat, resource] = path;
  if (root !== 'batches' || !UUID_RE.test(batchId ?? '') || chat !== 'chat') return false;
  if (path.length === 3) return method === 'GET';
  if (path.length !== 4) return false;
  return (
    (resource === 'messages' && (method === 'GET' || method === 'POST')) ||
    (resource === 'participants' && method === 'GET') ||
    (resource === 'location' && method === 'POST')
  );
}

function isSafe(path: string[], method: string): boolean {
  if (!ALLOWED_ROOTS.has(path[0]) && !isBatchChat(path, method)) return false;
  return path.every((seg) => seg !== '.' && seg !== '..' && !seg.includes('\\'));
}

function forwardResponse(res: ServerResponse, upstream: Response, body: string): void {
  res.statusCode = upstream.status;
  res.setHeader('Content-Type', upstream.headers.get('Content-Type') ?? 'application/json');
  res.end(body);
}

async function callBackend(
  method: string,
  url: string,
  accessToken: string,
  body: string | undefined,
  idempotencyKey: string | undefined
): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json'
  };
  if (body) headers['Content-Type'] = 'application/json';
  if (MUTATING.has(method)) headers['Idempotency-Key'] = idempotencyKey ?? crypto.randomUUID();
  return fetch(url, { method, headers, body });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { path, search } = extractProxyPath(req.url ?? '');
  const method = (req.method ?? 'GET').toUpperCase();
  if (method === 'GET' && path.length === 1 && path[0] === 'campuses') {
    try {
      const upstream = await fetch(`${BACKEND_BASE_URL}/campuses`, {
        headers: { Accept: 'application/json' },
      });
      return forwardResponse(res, upstream, await upstream.text());
    } catch {
      return sendJson(res, 502, {
        error: { code: 'UPSTREAM_UNAVAILABLE', message: 'The campus directory is temporarily unavailable.' },
      });
    }
  }
  if (!isSafe(path, method)) {
    return sendJson(res, 403, {
      error: { code: 'FORBIDDEN_PATH', message: 'Path not allowed through this proxy.' }
    });
  }

  const cookies = parseCookies(req.headers.cookie);
  const accessToken = cookies[ACCESS_COOKIE];
  const refreshToken = cookies[REFRESH_COOKIE];
  if (!accessToken && !refreshToken) {
    return sendJson(res, 401, { error: { code: 'UNAUTHENTICATED', message: 'No active session.' } });
  }

  const url = `${BACKEND_BASE_URL}/${path.join('/')}${search}`;
  const body = MUTATING.has(method) ? await readBody(req) : undefined;
  const idempotencyKey = (req.headers['idempotency-key'] as string | undefined) ?? undefined;

  let rotated: Awaited<ReturnType<typeof refreshTokens>> = null;
  let upstream: Response | null = null;

  if (accessToken) {
    upstream = await callBackend(method, url, accessToken, body || undefined, idempotencyKey);
  }
  // Rider role/status claims can change after approval. Refresh once on assignment
  // permission denials so a newly verified rider does not stay blocked by an old JWT.
  const assignmentPermissionStale =
    upstream?.status === 403 && path[0] === 'rider' && path[1] === 'assignments';
  if ((!upstream || upstream.status === 401 || assignmentPermissionStale) && refreshToken) {
    rotated = await refreshTokens(refreshToken);
    if (rotated) {
      upstream = await callBackend(method, url, rotated.accessToken, body || undefined, idempotencyKey);
    }
  }

  if (!upstream) {
    return sendJson(res, 401, {
      error: { code: 'UNAUTHENTICATED', message: 'Session could not be refreshed.' }
    });
  }

  const text = await upstream.text();
  if (rotated) setSessionCookies(res, rotated);
  forwardResponse(res, upstream, text);
}
