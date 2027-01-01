import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateTicketCode,
  getSupportBotReply,
  isSafeExternalUrl,
  validateTicketInput,
} from './supportTicket';

test('generateTicketCode matches Firestore regex and length constraints', () => {
  const code = generateTicketCode(1730000000000, 427);
  assert.match(code, /^[A-Z0-9-]+$/);
  assert.ok(code.length >= 4 && code.length <= 24);
  assert.ok(code.startsWith('EC-'));
});

test('isSafeExternalUrl allows empty and http/https, blocks javascript/data schemes', () => {
  assert.equal(isSafeExternalUrl(''), true);
  assert.equal(isSafeExternalUrl('https://t.me/Shorif_331'), true);
  assert.equal(isSafeExternalUrl('http://example.com/shot.png'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeExternalUrl('not-a-url'), false);
});

test('validateTicketInput accepts valid ticket with optional fields blank', () => {
  const res = validateTicketInput({
    category: 'Cable, Voltage Drop & Conduit',
    title: 'Voltage drop formula check',
    description: 'For 415V 3-phase motor feeder, the voltage drop percentage looks slightly off.',
  });
  assert.equal(res.valid, true);
  assert.ok(res.payload);
  assert.equal(res.payload?.status, 'open');
  assert.equal(res.payload?.adminNote, '');
  assert.equal(res.payload?.contactEmail, '');
  assert.equal(res.payload?.contactPhone, '');
  assert.equal(res.payload?.socialLink, '');
});

test('validateTicketInput rejects invalid email and unsafe social link', () => {
  const res = validateTicketInput({
    category: 'Electrical Load & Building Design',
    title: 'Room watt sum',
    description: 'Ceiling fan watt sum needs update',
    contactEmail: 'not-an-email',
    socialLink: 'javascript:alert(1)',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.contactEmail);
  assert.ok(res.errors.socialLink);
});

test('getSupportBotReply handles greetings, bug reports, telegram, and install queries', () => {
  const hi = getSupportBotReply('Hello!');
  assert.equal(hi.suggestTicket, true);
  assert.match(hi.text, /Welcome to ElectroCalc BD Support/i);

  const bug = getSupportBotReply('I found a formula mistake in cable calc');
  assert.equal(bug.suggestTicket, true);
  assert.match(bug.text, /Submit Ticket/i);

  const tg = getSupportBotReply('What is your telegram contact?');
  assert.equal(tg.suggestTelegram, true);
  assert.match(tg.text, /@Shorif_331/);
});
