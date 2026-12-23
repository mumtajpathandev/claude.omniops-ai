import { readFileSync } from 'node:fs';

/** Fails if a PRD requirement ID is defined twice or referenced but never defined (DOC-003). */
const P = 'PRN|ROL|INV|EVD|GOV|FIN|ENG|AGT|JOB|SAF|SEC|UX|AOC|USE|DSH|CHT|NTF|DAT|ARC|API|NFR|ACC|MET|SCP|DEC|DOC|TIR|PRG|EXE|FUT|ABT|HLP|GLS|USG|CMT|OWN|TRD|PPL|TEAM|DIG|BRD|SRC|SMP|IDN|PLT|COM|LIC|DBR|APP';
const text = readFileSync('docs/prd/MASTER-PRD.md', 'utf8');
const defined = [...text.matchAll(new RegExp(`^\\| ((?:${P})-\\d+) \\|`, 'gm'))].map((m) => m[1]!);
const dup = defined.filter((id, i) => defined.indexOf(id) !== i);
const referenced = new Set([...text.matchAll(new RegExp(`\\b(?:${P})-\\d+\\b`, 'g'))].map((m) => m[0]));
const undefinedIds = [...referenced].filter((id) => !defined.includes(id));
console.log(`${defined.length} IDs defined, ${new Set(defined).size} unique`);
if (dup.length || undefinedIds.length) {
  console.error('Duplicate IDs:', dup.join(', ') || 'none');
  console.error('Referenced but not defined:', undefinedIds.join(', ') || 'none');
  process.exit(1);
}
