import type { RoleName } from '@omniops/domain';

/**
 * Per-tenant sign-in and directory settings (DEC-22, IDN-001 to IDN-004). Secrets are never stored here, only references to the vault (SEC-005).
 */
export type Level = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
export const LEVELS: readonly Level[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
export const SIGN_IN_KINDS = ['none', 'oidc', 'saml-metadata-later'] as const;
export type SignInKind = (typeof SIGN_IN_KINDS)[number];
export const DIRECTORY_KINDS = ['none', 'scim', 'microsoft-graph', 'google-workspace', 'okta'] as const;
export type DirectoryKind = (typeof DIRECTORY_KINDS)[number];

/** One row of the group table: everyone in the group gets the level and/or the named role (IDN-003). */
export interface GroupRule { group: string; level?: Level; role?: RoleName }

export interface DirectorySettings {
  kind: DirectoryKind;
  /** Minutes between pull syncs. Not used by SCIM, where the identity provider pushes. */
  syncIntervalMinutes: number;
  /** Microsoft Entra ID: the directory (tenant) id or domain, the app's client id and a vault reference to its client secret. */
  azureTenantId?: string; clientId?: string; clientSecretRef?: string;
  /** Google Workspace: customer id (my_customer by default), the administrator the service account acts for and a vault reference to its key file. */
  customerId?: string; adminEmail?: string; serviceAccountRef?: string;
  /** Okta: the organisation address and a vault reference to an API token. */
  orgUrl?: string; apiTokenRef?: string;
}

export interface IdentitySettings {
  provider: SignInKind;
  issuer?: string; clientId?: string; clientSecretRef?: string;
  /** Only addresses at these domains may sign in or be provisioned (lower case). */
  allowedEmailDomains: string[];
  samlMetadataUrl?: string;
  groupMapping: GroupRule[];
  /** Everyone found in the directory is a viewer unless a group says more (ROL-014). Fixed, shown for clarity. */
  defaultAccess: 'viewer';
  directory: DirectorySettings;
  updatedAt?: string; updatedBy?: string;
}

/** A person as the directory describes them. Work facts only (PPL-002). */
export interface DirectoryPerson {
  externalId: string; userName: string; email?: string; displayName: string;
  title?: string; manager?: string; department?: string; groups: string[]; active: boolean;
}

/** A person OmniOps knows from the directory. No password, no personal data beyond work facts (ROL-015, PPL-002). */
export interface PersonRecord {
  /** Principal id: `${tenantId}:${key}`. */
  id: string; tenantId: string; key: string;
  externalId?: string; userName: string; email?: string; displayName: string;
  title?: string; manager?: string; department?: string;
  /** Group names by where they were learned (sign-in claims, SCIM, a pull sync), so one source never erases another's. */
  groupsBySource: Record<string, string[]>;
  sources: string[];
  active: boolean; level: Level;
  /** Roles this person holds because a group says so. A role a tenant administrator gave is never in this list (ROL-015). */
  idpRoles: { role: RoleName; at: string }[];
  createdAt: string; updatedAt: string; leftAt?: string; lastSignInAt?: string;
}

export interface SyncRun {
  runId: string; tenantId: string; kind: DirectoryKind; mode: 'full'; trigger: 'manual' | 'schedule';
  startedAt: string; finishedAt: string;
  status: 'succeeded' | 'failed' | 'held' | 'skipped';
  /** The start time of the last successful run: everything is read again, but this says how far the directory was known good (JOB-011 language). A failed run never advances it. */
  watermark: string | null;
  counts: { read: number; added: number; changed: number; unchanged: number; left: number; guests: number };
  errors: string[]; leavers: string[];
}
