import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const enPath = path.join(root, 'src/i18n/locales/en.ts');
const esPath = path.join(root, 'src/i18n/locales/es.ts');

const FORBIDDEN_ORPHAN_KEYS = ['topbar.lang.esUiEnData'];

function extractEntries(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const map = new Map();
  const re = /^\s*'([^']+)':\s*(['"`])((?:\\.|(?!\2)[^\\])*)\2\s*,?\s*$/gm;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (map.has(m[1])) {
      throw new Error(`Duplicate key in ${path.basename(filePath)}: ${m[1]}`);
    }
    map.set(m[1], m[3]);
  }
  return map;
}

const en = extractEntries(enPath);
const es = extractEntries(esPath);

const errors = [];
if (en.size === 0) errors.push('en.ts parsed 0 keys.');
if (es.size === 0) errors.push('es.ts parsed 0 keys.');

for (const forbidden of FORBIDDEN_ORPHAN_KEYS) {
  if (en.has(forbidden)) errors.push(`Removed mixed-mode orphan key in en.ts: ${forbidden}`);
  if (es.has(forbidden)) errors.push(`Removed mixed-mode orphan key in es.ts: ${forbidden}`);
}

for (const [k, v] of en) {
  if (!es.has(k)) errors.push(`Missing in es.ts: ${k}`);
  if (v.trim() === '') errors.push(`Empty value in en.ts: ${k}`);
}
for (const [k, v] of es) {
  if (!en.has(k)) errors.push(`Extra key in es.ts: ${k}`);
  if (v.trim() === '') errors.push(`Empty value in es.ts: ${k}`);
}

if (errors.length > 0) {
  console.error('Locale check FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Locale check PASSED: ${en.size} independent EN/ES keys verified with 0 orphans.`);
