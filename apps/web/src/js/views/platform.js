/* Operator console (platform realm only) and screens that are not connected yet. Staff see none of a tenant's data. */
import { get, post } from '../api.js';
import { session, can } from '../session.js';
import { esc, ico, head, panel, callout, tbl, pill, btn, guarded, fmtDate, ago, kv } from '../util.js';
import { toast, formDialog, overlay } from '../ui.js';

/* Screens whose backend does not exist yet. They show an honest "not connected" page, never invented figures (PRN-011). */
export const SOON = [
  { id: 'inventory', realm: 'tenant', label: 'Asset inventory', icon: 'box', what: 'Every asset with its owner, cost and evidence.' },
  { id: 'approvals', realm: 'tenant', label: 'Approval Centre', icon: 'checkc', what: 'One inbox for the decisions that need you.' },
  { id: 'stale', realm: 'tenant', label: 'Stale assets', icon: 'clock', what: 'Candidates, evidence and the two-person approval to classify an asset as stale.' },
  { id: 'imports', realm: 'tenant', label: 'Bulk uploads', icon: 'file', what: 'Upload systems, costs and initiatives for approval.' },
  { id: 'admin', realm: 'tenant', label: 'Admin control center', icon: 'gear', what: 'Roles, sign-in and directory settings, thresholds and notifications.' },
  { id: 'licences', realm: 'tenant', label: 'Licences', icon: 'clock', what: 'What the organisation pays for, with expiry flags and renewal suggestions.' },
  { id: 'console-health', realm: 'platform', label: 'Platform health', icon: 'pulse', what: 'Service health and worker queues.' },
  { id: 'console-audit', realm: 'platform', label: 'Platform audit', icon: 'file', what: 'What OmniOps staff did, and when.' },
  { id: 'console-commercial', realm: 'platform', label: 'Plans and billing', icon: 'coins', what: 'Plans, subscriptions and invoices. No billing provider is connected.' },
];

const ST = { active: ['good', 'Active'], suspended: ['crit', 'Suspended'], offboarding: ['warn', 'Offboarding'] };
const tenantsView = {
  id: 'tenants', realm: 'platform', group: 'Operator console', label: 'Tenants', icon: 'server',
  needs: { t: '/v1/platform/tenants' },
  render(d) {
    const ts = d.t || [], mk = can('platform.tenants.create');
    return `${head({ crumb: 'Operator console', answer: ts.length ? `${ts.length} ${ts.length === 1 ? 'organisation is' : 'organisations are'} on the platform.` : 'No organisations exist yet.', sub: 'Operators manage organisations. They cannot see an organisation\u2019s assets, costs or people.', actions: guarded('Create organisation', mk, { act: 'tenant-new', kind: 'primary', icon: 'plus' }) })}
    ${panel({ title: 'Organisations', body: tbl({ label: 'Organisations', cols: [{ h: 'Organisation' }, { h: 'Identifier' }, { h: 'Status' }, { h: 'Created' }, { h: 'Data' }], rows: ts.map((t) => [`<b>${esc(t.name)}</b>`, `<code>${esc(t.id)}</code>`, pill(...(ST[t.status] || ['neutral', t.status])), fmtDate(t.createdAt), t.sample ? pill('warn', 'SAMPLE DATA') : pill('neutral', 'Own data')]), empty: ['No organisations', 'Create the first one.'] }) })}`;
  },
};
const accountView = {
  id: 'account', realm: 'both', group: 'Account', label: 'Your account', icon: 'user',
  needs: { s: '/v1/auth/sessions' },
  render(d) {
    const me = session.me, ss = d.s || [];
    return `${head({ crumb: 'Account', answer: `Signed in as ${me.name}.`, sub: 'Sessions end after 8 hours. Revoke any you do not recognise.' })}
    ${panel({ title: 'You', body: kv([['Email', esc(me.email)], ['Realm', me.realm === 'platform' ? 'OmniOps staff' : 'Organisation: ' + esc(me.tenant.name)], ['Level', me.level ? esc(me.level) : '<span class="muted">Not applicable</span>'], ['Roles', me.roles.length ? esc(me.roles.join(', ')) : '<span class="muted">None</span>']]) })}
    ${panel({ title: 'Your active sessions', body: tbl({ label: 'Active sessions', cols: [{ h: 'Device' }, { h: 'Started' }, { h: 'Expires' }, { h: '' }], rows: ss.map((s) => [esc(s.userAgent || 'Unknown device') + (s.current ? ' ' + pill('info', 'This session') : ''), ago(s.createdAt), fmtDate(s.expiresAt), s.current ? '<span class="muted sm">Use Sign out</span>' : btn('Revoke', { act: 'sess-revoke', id: s.id, sm: 1 })]), empty: ['No sessions', ''] }) })}`;
  },
};
const actions = {
  'sess-revoke': async (t, ctx) => { await (await import('../api.js')).api('DELETE', `/v1/auth/sessions/${encodeURIComponent(t.dataset.id)}`); toast('Session revoked.'); await ctx.refresh(); },
  'tenant-new': (t, ctx) => formDialog({ title: 'Create an organisation', intro: '<p class="sm muted">The new organisation starts empty, with no sample data. You will get a one-time invitation for its first super administrator.</p>', fields: [
    { id: 'id', label: 'Identifier (3 to 40 characters: a to z, 0 to 9, dash)', required: 'Choose an identifier.' }, { id: 'name', label: 'Organisation name', required: 'Enter the name.' }, { id: 'email', label: 'Super administrator email', type: 'email', required: 'Enter an email address.' }], confirm: 'Create organisation',
    onSubmit: async (v) => {
      const r = await post('/v1/platform/tenants', { id: v.id, name: v.name, superAdminEmail: v.email });
      await ctx.refresh();
      setTimeout(() => overlay('dialog', 'Invitation for ' + r.tenant.name, `<p>Give this one-time invitation to <b>${esc(r.invitation.email)}</b>. It is shown once and expires ${fmtDate(r.invitation.expiresAt)}.</p><p><code class="token" id="inv-token">${esc(r.invitation.token)}</code></p>`, [{ label: 'Done', kind: 'primary' }]), 0);
    } }),
};
export const platformViews = [tenantsView, accountView];
export const platformActions = actions;
