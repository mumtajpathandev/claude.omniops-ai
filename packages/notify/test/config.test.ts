import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMailConfig, mailerFor, OutboxMailer, type MailConfig } from '../src/index.ts';

const err = (i: Record<string, unknown>) => { const r = validateMailConfig(i); return r.ok ? '' : r.error; };
const base = { fromAddress: 'ops@acme.example' };

test('validation: provider, sender address, per-provider fields', () => {
  assert.match(err({ ...base }), /provider must be one of/);
  assert.match(err({ provider: 'smtp', fromAddress: 'nope' }), /fromAddress/);
  assert.match(err({ provider: 'smtp', ...base }), /needs a host/);
  assert.match(err({ provider: 'smtp', ...base, host: 'smtp.x' }), /port/);
  assert.match(err({ provider: 'smtp', ...base, host: 'smtp.x', port: 70000 }), /port/);
  assert.match(err({ provider: 'ses', ...base }), /region/);
  assert.match(err({ provider: 'webhook', ...base, url: 'http://x' }), /https/);
  assert.match(err({ provider: 'webhook', ...base }), /https/);
  assert.match(err({ provider: 'smtp', ...base, host: 'h', port: 25, secretRef: 'plain' }), /vault:/);
});

test('secrets are refused; only a vault reference is accepted (SEC-005)', () => {
  for (const k of ['password', 'smtpPassword', 'apiKey', 'token', 'secret', 'credentials']) assert.match(err({ provider: 'outbox', ...base, [k]: 'x' }), /looks like a secret/, k);
  const ok = validateMailConfig({ provider: 'smtp', ...base, host: ' smtp.x ', port: '587', fromName: 'OmniOps', secretRef: 'vault:mail/acme' });
  assert.deepEqual(ok, { ok: true, config: { provider: 'smtp', fromAddress: 'ops@acme.example', fromName: 'OmniOps', secretRef: 'vault:mail/acme', host: 'smtp.x', port: 587, secure: true } });
  const plain = validateMailConfig({ provider: 'smtp', ...base, host: 'h', port: 25, secure: false });
  assert.equal(plain.ok && plain.config.secure, false);
  const ses = validateMailConfig({ provider: 'ses', ...base, region: 'eu-west-1' });
  assert.equal(ses.ok && ses.config.region, 'eu-west-1');
  const wh = validateMailConfig({ provider: 'webhook', ...base, url: 'https://relay.example/send' });
  assert.equal(wh.ok && wh.config.url, 'https://relay.example/send');
});

test('mailerFor: no settings or outbox use the default; unsendable providers fail honestly; a webhook posts the message', async () => {
  const fallback = new OutboxMailer();
  assert.equal(mailerFor(null, fallback), fallback);
  assert.equal(mailerFor({ provider: 'outbox', fromAddress: 'a@b.co' }, fallback), fallback);
  const smtp: MailConfig = { provider: 'smtp', fromAddress: 'a@b.co', host: 'h', port: 25 };
  await assert.rejects(() => mailerFor(smtp, fallback).send({ to: 'x', subject: 's', body: 'b' }) as Promise<void>);

  const g = globalThis as any;
  const real = g.fetch;
  const calls: any[] = [];
  let status = 200;
  g.fetch = async (url: string, init: any) => { calls.push({ url, body: JSON.parse(init.body) }); return { status }; };
  try {
    const wh: MailConfig = { provider: 'webhook', fromAddress: 'ops@acme.example', fromName: 'OmniOps', url: 'https://relay.example/send' };
    await mailerFor(wh, fallback).send({ to: 'chen@acme.example', subject: 'S', body: 'B' });
    assert.deepEqual(calls[0], { url: 'https://relay.example/send', body: { from: 'ops@acme.example', fromName: 'OmniOps', to: 'chen@acme.example', subject: 'S', body: 'B' } });
    status = 502;
    await assert.rejects(() => mailerFor(wh, fallback).send({ to: 'x', subject: 's', body: 'b' }) as Promise<void>);
  } finally { g.fetch = real; }
});
