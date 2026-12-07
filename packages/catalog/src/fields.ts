import { FIELD_TYPES, type FieldDef, type FieldType } from './types.ts';

export type ParseResult = { ok: true; fields: FieldDef[] } | { ok: false; error: string };

export const slug = (t: string): string => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Parse "name: Type" lines (UX-019 field editor, text form).
 * Each field gets an immutable id derived from its first name.
 */
export function parseFieldLines(text: string): ParseResult {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { ok: false, error: 'Add at least one field.' };
  const fields: FieldDef[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    // Optional flags after the type: "Owner: Text (managed, required)". managed = people own it, so a bulk upload may set it (DAT-030).
    const flagged = line.match(/^(.*?)\s*\(([a-z ,]+)\)\s*$/i);
    const flags = flagged ? flagged[2]!.toLowerCase().split(',').map((x) => x.trim()) : [];
    const bad = flags.find((x) => !['managed', 'required', 'sensitive'].includes(x));
    const m = (flagged && !bad ? flagged[1]! : line).match(/^(.+?)\s*:\s*(.+)$/);
    const type = m && FIELD_TYPES.find((t) => t.toLowerCase() === m[2]!.trim().toLowerCase());
    if (!m || !type) {
      return { ok: false, error: `“${line}” must look like “name: type”. Types: ${FIELD_TYPES.join(', ')}.` };
    }
    const name = m[1]!.trim();
    const id = `fld-${slug(name)}`;
    if (seen.has(id)) return { ok: false, error: `The field “${name}” appears twice.` };
    seen.add(id);
    fields.push({ id, name, type: type as FieldType, ...(flags.includes('managed') && !bad ? { managed: true } : {}), ...(flags.includes('required') && !bad ? { required: true } : {}), ...(flags.includes('sensitive') && !bad ? { sensitive: true } : {}) });
  }
  return { ok: true, fields };
}
