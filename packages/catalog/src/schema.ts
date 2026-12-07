import type { FieldDef, FieldType, TypeDefinition, TypeVersion } from './types.ts';

/** DAT-017: how risky a schema change is. */
export type ChangeClass = 'compatible' | 'needs-review' | 'breaking';
const RANK: Record<ChangeClass, number> = { compatible: 0, 'needs-review': 1, breaking: 2 };

export interface Change { kind: string; fieldId?: string; class: ChangeClass; detail: string }

/** Widening conversions that never lose information. Anything else is breaking. */
const WIDEN: Array<[FieldType, FieldType]> = [['Choice', 'Text'], ['Number', 'Text'], ['Yes or no', 'Text'], ['Time', 'Text'], ['Money', 'Text']];
const isWidening = (a: FieldType, b: FieldType) => a === b || WIDEN.some(([x, y]) => x === a && y === b);

export interface SchemaDiff { changes: Change[]; class: ChangeClass }

export function diffSchema(prev: TypeDefinition, next: TypeDefinition): SchemaDiff {
  const changes: Change[] = [];
  const before = new Map(prev.fields.map((f) => [f.id, f]));
  const after = new Map(next.fields.map((f) => [f.id, f]));

  for (const [id, f] of after) {
    const old = before.get(id);
    if (!old) {
      if (f.required && f.default === undefined) {
        changes.push({ kind: 'add-required-no-default', fieldId: id, class: 'breaking', detail: `Required field “${f.name}” has no default.` });
      } else if (f.required) {
        changes.push({ kind: 'add-required', fieldId: id, class: 'needs-review', detail: `Required field “${f.name}” added with a default.` });
      } else {
        changes.push({ kind: 'add-optional', fieldId: id, class: 'compatible', detail: `Optional field “${f.name}” added.` });
      }
      continue;
    }
    if (old.name !== f.name) changes.push({ kind: 'rename', fieldId: id, class: 'compatible', detail: `“${old.name}” shown as “${f.name}”.` });
    if (old.type !== f.type) {
      changes.push(isWidening(old.type, f.type)
        ? { kind: 'widen-type', fieldId: id, class: 'compatible', detail: `${old.type} widened to ${f.type}.` }
        : { kind: 'change-type', fieldId: id, class: 'breaking', detail: `${old.type} changed to ${f.type}.` });
    }
    if (Boolean(old.sensitive) !== Boolean(f.sensitive)) {
      changes.push({ kind: 'sensitivity', fieldId: id, class: 'needs-review', detail: `Sensitive flag turned ${f.sensitive ? 'on' : 'off'}.` });
    }
    const oc = new Set(old.choices ?? []), nc = new Set(f.choices ?? []);
    const removed = [...oc].filter((c) => !nc.has(c));
    if (removed.length) changes.push({ kind: 'remove-choice', fieldId: id, class: 'breaking', detail: `Choices removed: ${removed.join(', ')}.` });
    else if (nc.size > oc.size) changes.push({ kind: 'add-choice', fieldId: id, class: 'compatible', detail: 'Choice values added.' });
  }
  for (const [id, f] of before) {
    if (!after.has(id) && !f.deprecated) changes.push({ kind: 'remove', fieldId: id, class: 'breaking', detail: `Field “${f.name}” removed.` });
  }
  if (prev.identityKey.join('|') !== next.identityKey.join('|')) {
    changes.push({ kind: 'identity-key', class: 'needs-review', detail: 'The identity key changed.' });
  }
  if (prev.scope !== next.scope) changes.push({ kind: 'scope', class: 'needs-review', detail: 'The recognition rule or scope changed.' });
  const top = changes.reduce<ChangeClass>((m, c) => (RANK[c.class] > RANK[m] ? c.class : m), 'compatible');
  return { changes, class: top };
}

export const bump = (v: TypeVersion, cls: ChangeClass): TypeVersion =>
  cls === 'breaking' ? { major: v.major + 1, minor: 0 } : { major: v.major, minor: v.minor + 1 };

export interface Dependent { kind: 'dashboard' | 'agent' | 'link' | 'approval' | 'view'; id: string; fieldIds: string[] }
export interface ImpactPreview {
  diff: SchemaDiff;
  nextVersion: TypeVersion;
  /** Dependents that use a field changed in a breaking or review-needed way (DAT-019). */
  affected: Dependent[];
  /** Days old and new versions stay readable together: the shorter of 30 and retention (DAT-018). */
  dualReadDays: number;
  /** Pending approvals bound to changed evidence would be invalidated (DAT-020, DAT-022). */
  invalidatesApprovals: string[];
}

export function impactPreview(prev: TypeDefinition, next: TypeDefinition, dependents: Dependent[]): ImpactPreview {
  const diff = diffSchema(prev, next);
  const touched = new Set(diff.changes.filter((c) => c.class !== 'compatible' && c.fieldId).map((c) => c.fieldId!));
  const affected = dependents.filter((d) => d.fieldIds.some((f) => touched.has(f)));
  return {
    diff,
    nextVersion: bump(prev.version, diff.class),
    affected,
    dualReadDays: Math.min(30, prev.retentionDays),
    invalidatesApprovals: affected.filter((d) => d.kind === 'approval').map((d) => d.id),
  };
}

/**
 * Produce the next definition. Removed fields become deprecated rather than disappearing,
 * so history is never silently deleted (DAT-018). Rolling back is publishing the old shape again (DAT-021).
 */
export function applySchema(prev: TypeDefinition, next: TypeDefinition): { definition: TypeDefinition; diff: SchemaDiff } {
  const diff = diffSchema(prev, next);
  const kept = new Map(next.fields.map((f) => [f.id, f]));
  const deprecated: FieldDef[] = prev.fields.filter((f) => !kept.has(f.id)).map((f) => ({ ...f, deprecated: true }));
  return { definition: { ...next, version: bump(prev.version, diff.class), fields: [...next.fields, ...deprecated] }, diff };
}
