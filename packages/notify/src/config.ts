import type { Mailer, Message } from './index.ts';

/** Per-tenant email settings (NTF-009, NTF-011). Secrets are never stored here, only a reference to the vault (SEC-005). */
export const PROVIDERS = ['outbox', 'resend', 'smtp', 'ses', 'webhook'] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface MailConfig {
  provider: Provider;
  fromAddress: string;
  fromName?: string;
  host?: string;
  port?: number;
  secure?: boolean;
  region?: string;
  url?: string;
  /** Reference to the credential in the vault, for example "vault:mail/acme". */
  secretRef?: string;
}

/** Providers this build can actually send with. The others are accepted and validated but report that they cannot send yet. */
export const SENDABLE: ReadonlySet<Provider> = new Set(['outbox', 'webhook', 'resend']);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SECRET_KEYS = /pass|secret(?!Ref)|token|api.?key|credential/i;

export type ConfigResult = { ok: true; config: MailConfig } | { ok: false; error: string };

export function validateMailConfig(input: Record<string, unknown>): ConfigResult {
  for (const k of Object.keys(input)) {
    if (SECRET_KEYS.test(k)) return { ok: false, error: `“${k}” looks like a secret. Store it in the vault and send only secretRef.` };
  }
  const provider = String(input['provider'] ?? '') as Provider;
  if (!PROVIDERS.includes(provider)) return { ok: false, error: `provider must be one of: ${PROVIDERS.join(', ')}.` };
  const fromAddress = String(input['fromAddress'] ?? '').trim();
  if (!EMAIL.test(fromAddress)) return { ok: false, error: 'fromAddress must be an email address.' };
  const c: MailConfig = { provider, fromAddress };
  const str = (k: string) => (input[k] === undefined ? undefined : String(input[k]).trim());
  if (str('fromName')) c.fromName = str('fromName')!;
  if (str('secretRef')) {
    if (!/^vault:\S+$/.test(str('secretRef')!)) return { ok: false, error: 'secretRef must look like vault:path/name.' };
    c.secretRef = str('secretRef')!;
  }
  if (provider === 'smtp') {
    const port = Number(input['port']);
    if (!str('host')) return { ok: false, error: 'SMTP needs a host.' };
    if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, error: 'SMTP needs a port between 1 and 65535.' };
    c.host = str('host')!; c.port = port; c.secure = input['secure'] !== false;
  }
  if (provider === 'resend' && !c.secretRef) return { ok: false, error: 'Resend needs secretRef, a vault reference to the API key, for example vault:mail/resend.' };
  if (provider === 'ses') {
    if (!str('region')) return { ok: false, error: 'SES needs a region, for example eu-west-1.' };
    c.region = str('region')!;
  }
  if (provider === 'webhook') {
    if (!/^https:\/\/\S+$/.test(str('url') ?? '')) return { ok: false, error: 'A webhook needs an https url.' };
    c.url = str('url')!;
  }
  return { ok: true, config: c };
}

/** The mailer for a tenant's settings. Falls back to the given default when none are set. */
export function mailerFor(cfg: MailConfig | null, fallback: Mailer, secret: (ref: string) => string | undefined = () => undefined): Mailer {
  if (!cfg || cfg.provider === 'outbox') return fallback;
  if (cfg.provider === 'resend') {
    // Resend sends over HTTPS and has a free plan, so it needs no mail server (NTF-011). The key comes from the vault, never from the setting.
    return {
      async send(m: Message): Promise<void> {
        const key = secret(cfg.secretRef!);
        if (!key) throw new Error(`The credential ${cfg.secretRef} is not available in the vault, so nothing was sent.`);
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
          body: JSON.stringify({ from: cfg.fromName ? `${cfg.fromName} <${cfg.fromAddress}>` : cfg.fromAddress, to: [m.to], subject: m.subject, text: m.body }),
        });
        if (res.status >= 300) throw new Error(`Resend answered ${res.status}.`);
      },
    };
  }
  if (cfg.provider === 'webhook') {
    return {
      async send(m: Message): Promise<void> {
        const res = await fetch(cfg.url!, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: cfg.fromAddress, fromName: cfg.fromName, ...m }) });
        if (res.status >= 300) throw new Error(`The webhook answered ${res.status}.`);
      },
    };
  }
  return { send: () => Promise.reject(new Error(`The ${cfg.provider} sender is not installed in this build, so nothing was sent.`)) };
}
