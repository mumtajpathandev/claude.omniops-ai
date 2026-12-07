import type { FieldDef, TypeDefinition } from './types.ts';

/**
 * Bulk upload planning (MASTER-PRD DAT-029 to DAT-035). Pure: it decides what would change and writes nothing.
 * A plan is never applied directly: an L5 reviews it and a different L5 approves it first (DAT-034).
 */

export const MAX_ROWS = 10_000;
export const CLEAR = '[clear]';

/** RFC 4180 style reader: quoted cells, doubled quotes, CRLF or LF, optional byte-order mark. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const quote = (v: string): string => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** The template a user downloads: the identity column, then every managed field (DAT-029). */
export function templateCsv(def: TypeDefinition): string {
  return `${[identityField(def), ...managedFields(def)].map((f) => quote(f.name)).join(',')}\n`;
}

const identityField = (def: TypeDefinition): FieldDef => def.fields.find((f) => f.id === def.identityKey[0])!;
const managedFields = (def: TypeDefinition): FieldDef[] =>
  def.fields.filter((f) => f.managed && !f.deprecated && f.id !== def.identityKey[0]);

export interface ExistingAsset { key: string; managed: Record<string, string> }
export interface FieldChange { field: string; before: string; after: string }
export type RowAction = 'create' | 'update' | 'unchanged' | 'rejected';
export interface RowResult { row: number; key: string; action: RowAction; changes: FieldChange[]; errors: { column: string; message: string }[] }
export interface BulkOptions {
  /** Stop if any row is rejected (default) or apply the valid rows (DAT-033). */
  mode?: 'stop-on-error' | 'apply-valid';
  /** Turn off creation of assets that do not exist yet (DAT-031). Default true. */
  allowCreate?: boolean;
  /** Needed to touch sensitive fields (DAT-034). */
  canEditSensitive?: boolean;
}
export interface BulkPlan {
  /** True when the plan can be applied: the file is readable and, in stop-on-error mode, no row is rejected. */
  canApply: boolean;
  headerErrors: string[];
  counts: { create: number; update: number; unchanged: number; rejected: number };
  rows: RowResult[];
}

const YES = new Set(['yes', 'true', 'y', '1']);
const NO = new Set(['no', 'false', 'n', '0']);

/** Returns the cleaned value, or an error message. */
function check(f: FieldDef, raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const v = raw.trim();
  switch (f.type) {
    case 'Number': case 'Money':
      return Number.isFinite(Number(v)) ? { ok: true, value: String(Number(v)) } : { ok: false, message: `“${v}” is not a number.` };
    case 'Time': {
      // Excel stores a date as a day count from 1899-12-30; accept it as the date it shows.
      if (/^\d{5}(\.\d+)?$/.test(v)) return { ok: true, value: new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86_400_000).toISOString().slice(0, 10) };
      return Number.isNaN(Date.parse(v)) ? { ok: false, message: `“${v}” is not a date. Use a form like 2026-12-31.` } : { ok: true, value: v };
    }
    case 'Yes or no':
      if (YES.has(v.toLowerCase())) return { ok: true, value: 'yes' };
      return NO.has(v.toLowerCase()) ? { ok: true, value: 'no' } : { ok: false, message: `“${v}” must be yes or no.` };
    case 'Choice': {
      const hit = (f.choices ?? []).find((c) => c.toLowerCase() === v.toLowerCase());
      return hit ? { ok: true, value: hit } : { ok: false, message: `“${v}” is not one of: ${(f.choices ?? []).join(', ')}.` };
    }
    default:
      return { ok: true, value: v };
  }
}

/**
 * Decide what an uploaded table would do. Row 1 is the header, so the first data row is reported as row 2,
 * which matches what the user sees in Excel.
 */
export function planBulk(def: TypeDefinition, existing: ExistingAsset[], table: string[][], opts: BulkOptions = {}): BulkPlan {
  const mode = opts.mode ?? 'stop-on-error';
  const allowCreate = opts.allowCreate !== false;
  const empty = (headerErrors: string[]): BulkPlan => ({ canApply: false, headerErrors, counts: { create: 0, update: 0, unchanged: 0, rejected: 0 }, rows: []});

  if (table.length === 0) return empty(['The file is empty. Download the template and fill it in.']);
  const idField = identityField(def);
  const header = table[0]!.map((h) => h.trim());
  const data = table.slice(1);
  if (data.length > MAX_ROWS) return empty([`The file has ${data.length} rows. The limit is ${MAX_ROWS}; split it into smaller files.`]);

  const headerErrors: string[] = [];
  const byName = new Map(def.fields.map((f) => [f.name.toLowerCase(), f]));
  const columns: (FieldDef | null)[] = header.map((h) => {
    const f = byName.get(h.toLowerCase());
    if (!f) { headerErrors.push(`Column “${h}” is not a field of ${def.name}.`); return null; }
    if (f.id !== idField.id && !f.managed) { headerErrors.push(`Column “${h}” comes from the source and cannot be changed by an upload.`); return null; }
    if (f.deprecated) { headerErrors.push(`Column “${h}” is deprecated.`); return null; }
    return f;
  });
  if (!columns.some((f) => f?.id === idField.id)) headerErrors.push(`The identity column “${idField.name}” is missing.`);
  const seenCols = new Set<string>();
  for (const f of columns) {
    if (f && seenCols.has(f.id)) headerErrors.push(`Column “${f.name}” appears twice.`);
    if (f) seenCols.add(f.id);
  }
  if (headerErrors.length) return empty(headerErrors);

  const known = new Map(existing.map((e) => [e.key, e]));
  const seen = new Set<string>();
  const rows: RowResult[] = data.map((cells, i) => {
    const res: RowResult = { row: i + 2, key: '', action: 'unchanged', changes: [], errors: [] };
    const fail = (column: string, message: string) => res.errors.push({ column, message });
    const get = (f: FieldDef) => (cells[columns.findIndex((c) => c?.id === f.id)] ?? '').trim();

    res.key = get(idField);
    if (!res.key) fail(idField.name, 'The identity value is empty.');
    else if (seen.has(res.key)) fail(idField.name, `“${res.key}” appears more than once in this file.`);
    seen.add(res.key);
    const current = known.get(res.key);
    if (res.key && !current && !allowCreate) fail(idField.name, `“${res.key}” does not exist and creation is turned off.`);

    for (const f of columns) {
      if (!f || f.id === idField.id) continue;
      const raw = get(f);
      if (raw === '') {
        if (!current && f.required) fail(f.name, 'A value is required to create an asset.');
        continue;
      }
      if (f.sensitive && !opts.canEditSensitive) { fail(f.name, 'Only an L5 user can change a sensitive field.'); continue; }
      const before = current?.managed[f.id] ?? '';
      if (raw === CLEAR) {
        if (f.required) fail(f.name, 'A required field cannot be cleared.');
        else if (before !== '') res.changes.push({ field: f.name, before, after: '' });
        continue;
      }
      const c = check(f, raw);
      if (!c.ok) fail(f.name, c.message);
      else if (c.value !== before) res.changes.push({ field: f.name, before, after: c.value });
    }
    res.action = res.errors.length ? 'rejected' : !current ? 'create' : res.changes.length ? 'update' : 'unchanged';
    if (res.action === 'rejected') res.changes = [];
    return res;
  });

  const counts = { create: 0, update: 0, unchanged: 0, rejected: 0 };
  rows.forEach((r) => { counts[r.action]++; });
  return {
    canApply: mode === 'apply-valid' || counts.rejected === 0,
    headerErrors: [], counts, rows,
  };
}

/** The reject file: only the rejected rows, with the reasons in a last column (DAT-032). */
export function rejectedCsv(plan: BulkPlan, table: string[][]): string {
  const header = [...table[0]!, 'Reason'];
  const lines = plan.rows.filter((r) => r.action === 'rejected')
    .map((r) => [...table[r.row - 1]!, r.errors.map((e) => `${e.column}: ${e.message}`).join(' ')].map(quote).join(','));
  return [header.map(quote).join(','), ...lines].join('\n') + '\n';
}
