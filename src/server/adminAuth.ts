import crypto from 'node:crypto';

export interface AdminAuthStatus {
  mode: 'login' | 'claim';
  source: 'env' | 'claimed' | 'unclaimed';
}

export interface SessionTokenResult {
  token: string;
  expiresInMs: number;
}

interface StoredHash {
  salt: string;
  hashHex: string;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MIN_PASSCODE_LENGTH = 6;
const MAX_PASSCODE_LENGTH = 128;

function hashPasscode(passcode: string, salt?: string): StoredHash {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 64);
  return {
    salt: actualSalt,
    hashHex: derived.toString('hex'),
  };
}

function verifyHash(passcode: string, stored: StoredHash): boolean {
  const candidate = crypto.scryptSync(passcode, stored.salt, 64);
  const expected = Buffer.from(stored.hashHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function createAdminAuthService(options?: {
  getEnvPasscode?: () => string | undefined;
  sessionSecret?: string;
  now?: () => number;
}) {
  const getEnvPasscode = options?.getEnvPasscode ?? (() => process.env.ADMIN_PASSCODE);
  const signingKey =
    options?.sessionSecret ||
    process.env.ADMIN_SESSION_SECRET ||
    crypto.randomBytes(32).toString('hex');
  const now = options?.now ?? (() => Date.now());

  let claimedHash: StoredHash | null = null;
  let cachedEnvRaw: string | null = null;
  let cachedEnvHash: StoredHash | null = null;
  const revokedTokenIds = new Map<string, number>();
  const rateLimits = new Map<string, RateLimitEntry>();

  function getActiveEnvHash(): StoredHash | null {
    const raw = (getEnvPasscode() || '').trim();
    if (!raw) return null;
    if (raw !== cachedEnvRaw || !cachedEnvHash) {
      cachedEnvRaw = raw;
      cachedEnvHash = hashPasscode(raw);
    }
    return cachedEnvHash;
  }

  function getStatus(): AdminAuthStatus {
    if (getActiveEnvHash()) {
      return { mode: 'login', source: 'env' };
    }
    if (claimedHash) {
      return { mode: 'login', source: 'claimed' };
    }
    return { mode: 'claim', source: 'unclaimed' };
  }

  function validatePasscodeFormat(passcode: unknown): string | null {
    if (typeof passcode !== 'string') return 'Password is required.';
    const trimmed = passcode.trim();
    if (trimmed.length < MIN_PASSCODE_LENGTH) {
      return `Password must be at least ${MIN_PASSCODE_LENGTH} characters.`;
    }
    if (trimmed.length > MAX_PASSCODE_LENGTH) {
      return `Password must be at most ${MAX_PASSCODE_LENGTH} characters.`;
    }
    return null;
  }

  function issueToken(): SessionTokenResult {
    const tokenId = crypto.randomBytes(16).toString('hex');
    const exp = now() + SESSION_TTL_MS;
    const payload = `${tokenId}.${exp}`;
    const sig = crypto.createHmac('sha256', signingKey).update(payload).digest('base64url');
    return {
      token: `${payload}.${sig}`,
      expiresInMs: SESSION_TTL_MS,
    };
  }

  function pruneRevoked() {
    const current = now();
    for (const [id, exp] of revokedTokenIds.entries()) {
      if (exp <= current) revokedTokenIds.delete(id);
    }
  }

  function verifyToken(token: string | undefined | null): boolean {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [tokenId, expStr, sig] = parts;
    if (!tokenId || !expStr || !sig) return false;

    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp <= now()) return false;

    pruneRevoked();
    if (revokedTokenIds.has(tokenId)) return false;

    const payload = `${tokenId}.${expStr}`;
    const expectedSig = crypto
      .createHmac('sha256', signingKey)
      .update(payload)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expectedBuf);
  }

  function revokeToken(token: string | undefined | null): void {
    if (!token || typeof token !== 'string') return;
    const parts = token.split('.');
    if (parts.length !== 3) return;
    const [tokenId, expStr] = parts;
    const exp = Number(expStr);
    if (tokenId && Number.isFinite(exp) && exp > now()) {
      revokedTokenIds.set(tokenId, exp);
    }
  }

  function isRateLimited(clientKey: string): boolean {
    const entry = rateLimits.get(clientKey);
    if (!entry) return false;
    if (entry.resetAt <= now()) {
      rateLimits.delete(clientKey);
      return false;
    }
    return entry.count >= RATE_LIMIT_MAX_ATTEMPTS;
  }

  function recordFailure(clientKey: string): void {
    const current = now();
    const existing = rateLimits.get(clientKey);
    if (!existing || existing.resetAt <= current) {
      rateLimits.set(clientKey, { count: 1, resetAt: current + RATE_LIMIT_WINDOW_MS });
      return;
    }
    existing.count += 1;
  }

  function clearFailures(clientKey: string): void {
    rateLimits.delete(clientKey);
  }

  function claimInitialPasscode(
    passcode: unknown
  ): { ok: true; session: SessionTokenResult } | { ok: false; status: number; error: string } {
    const currentStatus = getStatus();
    if (currentStatus.mode !== 'claim') {
      return {
        ok: false,
        status: 409,
        error: 'Admin password is already configured. Please sign in with your password.',
      };
    }

    const formatError = validatePasscodeFormat(passcode);
    if (formatError) {
      return { ok: false, status: 400, error: formatError };
    }

    claimedHash = hashPasscode((passcode as string).trim());
    return { ok: true, session: issueToken() };
  }

  function loginWithPasscode(
    passcode: unknown,
    clientKey: string
  ): { ok: true; session: SessionTokenResult } | { ok: false; status: number; error: string } {
    if (isRateLimited(clientKey)) {
      return {
        ok: false,
        status: 429,
        error: 'Too many failed attempts. Please wait a few minutes and try again.',
      };
    }

    if (typeof passcode !== 'string' || !passcode.trim()) {
      return { ok: false, status: 400, error: 'Please enter the admin password.' };
    }

    const activeHash = getActiveEnvHash() || claimedHash;
    if (!activeHash) {
      return {
        ok: false,
        status: 409,
        error: 'Admin password has not been set yet.',
      };
    }

    const matched = verifyHash(passcode.trim(), activeHash);
    if (!matched) {
      recordFailure(clientKey);
      return { ok: false, status: 401, error: 'Incorrect admin password.' };
    }

    clearFailures(clientKey);
    return { ok: true, session: issueToken() };
  }

  return {
    getStatus,
    claimInitialPasscode,
    loginWithPasscode,
    verifyToken,
    revokeToken,
  };
}
