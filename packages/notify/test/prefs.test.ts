import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disposition, inQuietHours, validatePrefs, digestOf, type Notification } from '../src/index.ts';

const n = (topic: Notification['topic']): Notification => ({ id: 'i', tenantId: 't', to: 'u', email: 'u@x.co', topic, subject: 'S', body: 'B', createdAt: '2026-12-07T10:00:00Z', status: 'queued' });
const IST = 330;
const at = (hhmm: string) => Date.parse(`2026-12-07T${hhmm}:00Z`) - IST * 60_000; // that local time in IST

test('quiet hours, including a window that crosses midnight', () => {
  const night = { start: '22:00', end: '07:00', utcOffsetMinutes: IST };
  assert.equal(inQuietHours(night, at('23:30')), true);
  assert.equal(inQuietHours(night, at('06:59')), true);
  assert.equal(inQuietHours(night, at('07:00')), false);
  assert.equal(inQuietHours(night, at('12:00')), false);
  const lunch = { start: '12:00', end: '13:00', utcOffsetMinutes: -60 };
  assert.equal(inQuietHours(lunch, Date.parse('2026-12-07T13:30:00Z')), true);
  assert.equal(inQuietHours({ start: '00:00', end: '01:00', utcOffsetMinutes: -300 }, Date.parse('2026-12-07T02:00:00Z')), false, 'negative offsets wrap correctly');
});

test('only asset changes can be held or kept in-app; approvals and tenant changes always send (NTF-004)', () => {
  const quiet = { quietHours: { start: '22:00', end: '07:00', utcOffsetMinutes: IST } };
  assert.equal(disposition(n('asset-change'), null, 0), 'send');
  assert.equal(disposition(n('asset-change'), quiet, at('23:00')), 'hold');
  assert.equal(disposition(n('asset-change'), quiet, at('12:00')), 'send');
  assert.equal(disposition(n('asset-change'), { digest: 'daily' }, at('12:00')), 'hold');
  assert.equal(disposition(n('asset-change'), { digest: 'off' }, at('12:00')), 'send');
  assert.equal(disposition(n('asset-change'), { assetChangeInAppOnly: true, digest: 'daily' }, at('12:00')), 'in-app');
  for (const t of ['approval-needed', 'approval-decided', 'admin-change'] as const) assert.equal(disposition(n(t), { ...quiet, digest: 'daily', assetChangeInAppOnly: true }, at('23:00')), 'send', t);
});

test('validation and digest text', () => {
  assert.deepEqual(validatePrefs({}), { ok: true, prefs: {} });
  assert.match((validatePrefs({ quietHours: { start: '25:00', end: '07:00', utcOffsetMinutes: 0 } }) as any).error, /start and an end/);
  assert.match((validatePrefs({ quietHours: { start: '22:00', end: '07:00', utcOffsetMinutes: 9999 } }) as any).error, /utcOffsetMinutes/);
  assert.match((validatePrefs({ digest: 'weekly' }) as any).error, /digest/);
  const ok = validatePrefs({ quietHours: { start: '22:00', end: '07:00', utcOffsetMinutes: '330' }, digest: 'daily', assetChangeInAppOnly: true });
  assert.deepEqual(ok, { ok: true, prefs: { quietHours: { start: '22:00', end: '07:00', utcOffsetMinutes: 330 }, digest: 'daily', assetChangeInAppOnly: true } });
  assert.equal((validatePrefs({ assetChangeInAppOnly: 'yes' }) as any).prefs.assetChangeInAppOnly, false);
  assert.equal(digestOf([n('asset-change')]).subject, 'OmniOps digest: 1 change');
  assert.match(digestOf([n('asset-change'), n('asset-change')]).subject, /2 changes/);
});
