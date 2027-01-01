import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminAuthService } from './adminAuth.ts';

test('first-run claim sets scrypt hash once, locks re-claim, and validates login + Bearer token', () => {
  const auth = createAdminAuthService({ getEnvPasscode: () => '' });
  assert.deepEqual(auth.getStatus(), { mode: 'claim', source: 'unclaimed' });

  const claimRes = auth.claimInitialPasscode('MySecretPass123@');
  assert.equal(claimRes.ok, true);
  if (!claimRes.ok) return;

  assert.equal(auth.verifyToken(claimRes.session.token), true);
  assert.deepEqual(auth.getStatus(), { mode: 'login', source: 'claimed' });

  // Second claim must be rejected (locked)
  const secondClaim = auth.claimInitialPasscode('AnotherPass456@');
  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) assert.equal(secondClaim.status, 409);

  // Wrong password rejected
  const badLogin = auth.loginWithPasscode('wrongpass', '127.0.0.1');
  assert.equal(badLogin.ok, false);
  if (!badLogin.ok) assert.equal(badLogin.status, 401);

  // Correct password succeeds
  const okLogin = auth.loginWithPasscode('MySecretPass123@', '127.0.0.1');
  assert.equal(okLogin.ok, true);
  if (okLogin.ok) {
    assert.equal(auth.verifyToken(okLogin.session.token), true);
    auth.revokeToken(okLogin.session.token);
    assert.equal(auth.verifyToken(okLogin.session.token), false);
  }
});

test('configured process.env ADMIN_PASSCODE overrides claim flow immediately', () => {
  const auth = createAdminAuthService({ getEnvPasscode: () => 'EnvConfigured99@' });
  assert.deepEqual(auth.getStatus(), { mode: 'login', source: 'env' });

  const claimAttempt = auth.claimInitialPasscode('HijackPass99@');
  assert.equal(claimAttempt.ok, false);

  const ok = auth.loginWithPasscode('EnvConfigured99@', '10.0.0.1');
  assert.equal(ok.ok, true);
});

test('rate limiter blocks after 10 consecutive failed password attempts', () => {
  const auth = createAdminAuthService({ getEnvPasscode: () => 'CorrectPass99@' });
  for (let i = 0; i < 10; i += 1) {
    const res = auth.loginWithPasscode('nope', '192.168.1.5');
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.status, 401);
  }
  const blocked = auth.loginWithPasscode('CorrectPass99@', '192.168.1.5');
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.status, 429);
});
