import crypto from 'node:crypto';
import { createAdminAuthService } from '../../src/server/adminAuth.ts';

function getDerivedSessionSecret(): string | undefined {
  if (process.env.ADMIN_SESSION_SECRET) {
    return process.env.ADMIN_SESSION_SECRET;
  }
  const passcode = (process.env.ADMIN_PASSCODE || '').trim();
  if (!passcode) return undefined;
  return crypto
    .createHash('sha256')
    .update(`electrocalc-bd-admin-session:${passcode}`)
    .digest('hex');
}

const adminAuth = createAdminAuthService({
  sessionSecret: getDerivedSessionSecret(),
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

function getClientIp(req: Request): string {
  const nfIp = req.headers.get('x-nf-client-connection-ip');
  if (nfIp && nfIp.trim()) return nfIp.trim();
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return 'unknown';
}

function getAction(pathname: string): string {
  const cleaned = pathname.replace(/\/+$/, '');
  const parts = cleaned.split('/');
  return parts[parts.length - 1] || '';
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const action = getAction(url.pathname);
  const method = req.method.toUpperCase();

  if (method === 'GET' && action === 'status') {
    return jsonResponse(adminAuth.getStatus());
  }

  if (method === 'GET' && action === 'session') {
    const token = extractBearerToken(req);
    if (!adminAuth.verifyToken(token)) {
      return jsonResponse({ authenticated: false }, 401);
    }
    return jsonResponse({ authenticated: true });
  }

  if (method === 'POST' && action === 'logout') {
    const token = extractBearerToken(req);
    adminAuth.revokeToken(token);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && (action === 'claim' || action === 'login')) {
    let payload: { passcode?: unknown } = {};
    try {
      payload = (await req.json()) as { passcode?: unknown };
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    if (action === 'claim') {
      const result = adminAuth.claimInitialPasscode(payload?.passcode);
      if (!result.ok) {
        return jsonResponse({ error: result.error }, result.status);
      }
      return jsonResponse(result.session, 201);
    }

    const result = adminAuth.loginWithPasscode(payload?.passcode, getClientIp(req));
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status);
    }
    return jsonResponse(result.session);
  }

  return jsonResponse({ error: 'Not found' }, 404);
}
