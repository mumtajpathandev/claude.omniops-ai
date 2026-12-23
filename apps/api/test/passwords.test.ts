import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePassword, hashPassword, passwordProblem, verifyAgainstNothing, verifyPassword } from '../src/passwords.ts';

test('SEC-009: a password is hashed with scrypt and a random salt; only the right one verifies', async () => {
  const h = await hashPassword('correct horse battery');
  assert.match(h, /^scrypt\$16384\$8\$1\$[\w-]+\$[\w-]+$/);
  assert.ok(!h.includes('correct horse'), 'the plain password is not in the hash');
  assert.notEqual(h, await hashPassword('correct horse battery'), 'two hashes of one password differ (random salt)');
  assert.equal(await verifyPassword(h, 'correct horse battery'), true);
  assert.equal(await verifyPassword(h, 'correct horse batterz'), false);
  assert.equal(await verifyPassword(h, ''), false);
});

test('SEC-009: malformed stored values never verify and never throw', async () => {
  for (const bad of ['', 'plain', 'md5$1$2$3$4$5', 'scrypt$16384$8$1$', 'scrypt$16384$8$1$AAAA$']) assert.equal(await verifyPassword(bad, 'x'), false);
  assert.equal(await verifyPassword('scrypt$1$1$1$AAAA$AAAA', 'x'), false, 'unusable cost parameters are refused, not thrown');
  assert.equal(await verifyAgainstNothing('anything'), false);
  assert.equal(await verifyAgainstNothing('again'), false, 'the dummy hash is reused');
});

test('SEC-009: weak passwords are refused with a plain reason; strong ones pass', () => {
  assert.match(passwordProblem('short')!, /at least 12/);
  assert.match(passwordProblem(42)!, /at least 12/);
  assert.match(passwordProblem('x'.repeat(201))!, /200/);
  assert.match(passwordProblem('aaaaaaaaaaaaaa')!, /variety/);
  assert.equal(passwordProblem('a long enough phrase 1'), null);
});

test('SEC-015: generated test passwords are long, random and use every character class', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const p = generatePassword();
    assert.equal(p.length, 24);
    assert.match(p, /[A-Z]/); assert.match(p, /[a-z]/); assert.match(p, /[0-9]/); assert.match(p, /[!#$%*+=?@^_-]/);
    assert.equal(passwordProblem(p), null);
    seen.add(p);
  }
  assert.equal(seen.size, 20);
});
