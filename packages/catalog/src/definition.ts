import { checkFrequency } from './frequency.ts';
import { FIELD_TYPES, type TypeDefinition } from './types.ts';

export interface Problem { field: string; message: string }

/** Validate a definition before it is saved (DAT-004, DAT-012, DAT-015). */
export function validateDefinition(def: TypeDefinition, existing: TypeDefinition[]): Problem[] {
  const out: Problem[] = [];
  const n = def.name.trim();
  if (!n) out.push({ field: 'name', message: 'Give the type a name.' });
  if (existing.some((e) => e.tenantId === def.tenantId && e.id !== def.id && e.name.toLowerCase() === n.toLowerCase())) {
    out.push({ field: 'name', message: 'A type with this name already exists. Choose another name.' });
  }
  if (!def.fields.length) out.push({ field: 'fields', message: 'Add at least one field.' });
  const ids = new Set<string>();
  for (const f of def.fields) {
    if (ids.has(f.id)) out.push({ field: 'fields', message: `Duplicate field id ${f.id}.` });
    ids.add(f.id);
    if (!FIELD_TYPES.includes(f.type)) out.push({ field: 'fields', message: `Unknown field type ${f.type}.` });
    if (f.required && f.default === undefined) out.push({ field: 'fields', message: `Required field “${f.name}” needs a default.` });
  }
  if (def.identityKey.some((k) => !ids.has(k))) out.push({ field: 'identityKey', message: 'The identity key names a field that does not exist.' });
  if (!def.source.trim()) out.push({ field: 'source', message: 'Choose a source, or mark it as to be connected.' });
  if (def.retry.attempts < 1 || def.retry.attempts > 10) out.push({ field: 'retry', message: 'Attempts must be 1 to 10.' });
  if (def.retry.waitMinutes < 1) out.push({ field: 'retry', message: 'Wait at least one minute between attempts.' });
  if (def.retentionDays < 1) out.push({ field: 'retentionDays', message: 'Keep for at least one day.' });
  const f = checkFrequency(def.family, def.schedule.frequency, def.schedule.expectedCount);
  if (!f.ok) out.push({ field: 'schedule', message: f.message });
  if (def.kind === 'data' && def.describes === undefined) out.push({ field: 'describes', message: 'Say which assets this data describes, or “none”.' });
  return out;
}
