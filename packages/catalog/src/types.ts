/** Data and asset type definitions (MASTER-PRD DAT-004 to DAT-014). */
export const FIELD_TYPES = ['Text', 'Number', 'Time', 'Choice', 'Money', 'Yes or no'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface FieldDef {
  /** Immutable. References from dashboards, agents and links use this, never the name (DAT-019). */
  id: string;
  name: string;
  type: FieldType;
  sensitive?: boolean;
  /** People own this field, so a bulk upload may set it. Discovered fields (managed false) come only from the source (DAT-030). */
  managed?: boolean;
  required?: boolean;
  default?: string;
  choices?: string[];
  /** Removing a field only marks it deprecated; history stays readable (DAT-018). */
  deprecated?: boolean;
}

export type FreshnessMode = 'balanced' | 'realtime' | 'scheduled';
export type TypeKind = 'asset' | 'data';

export interface SchedulePolicy {
  /** One of the AFREQ labels, for example "Every 15 minutes". */
  frequency: string;
  mode: FreshnessMode;
  /** Rough count used to estimate source calls per hour (DAT-015). */
  expectedCount: number;
  fullReconciliation: 'Weekly' | 'Monthly' | 'Never';
}

export interface RetryPolicy { attempts: number; waitMinutes: number }

export interface TypeVersion { major: number; minor: number }

export interface TypeDefinition {
  id: string;
  tenantId: string;
  kind: TypeKind;
  /** Asset family for recommendations, such as "cache" or "repo". "custom" when unknown (Appendix D). */
  family: string;
  name: string;
  version: TypeVersion;
  fields: FieldDef[];
  /** Field ids that identify a record. Changing them needs review (DAT-017). */
  identityKey: string[];
  source: string;
  /** Recognition rule or scope filter. Changing it needs review (DAT-017). */
  scope: string;
  schedule: SchedulePolicy;
  retry: RetryPolicy;
  retentionDays: number;
  audience: string;
  /** For data types: which asset type the records describe, "any", or none (DAT-014). */
  describes?: string;
  /** For asset types: may be reviewed as stale (DAT-012). */
  staleEligible?: boolean;
  owner: string;
}
