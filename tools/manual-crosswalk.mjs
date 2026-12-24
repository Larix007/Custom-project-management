// The entries of the user manual (inventory 01, MAN) restate entries of the
// other inventories. tests/manual/crosswalk-{f,r,c}.ts says which, or the
// decision taken; this tool derives the status of each MAN entry from the
// matrix and writes it back — ONLY the MAN rows, the others are left as read:
//   - every equivalent done (fait, amélioré, remplacé, sans objet), one at
//     least carried or a test of tests/manual -> listed as VERIFIED in
//     tests/manual/crosswalk.test.ts, hence "fait";
//   - a decision ("= remplacé: reason")      -> that status, the reason as note,
//     and a row in docs/parite/remplacements.md § 01;
//   - an equivalent still partial or to do   -> "partiel" (or "à faire" when
//     nothing is carried yet), the note naming what is left and in which lot.
// Run it again when another lot finishes: its MAN entries move by themselves.
//   node tools/manual-crosswalk.mjs            writes
//   node tools/manual-crosswalk.mjs --check    prints the counts, writes nothing
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyMarks, applySet, idKey, parseMatrix, scanCode, toCsv } from './parity.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => path.join(root, ...parts);
const MATRIX = at('docs', 'parite', 'matrice.csv');
const REPLACEMENTS = at('docs', 'parite', 'remplacements.md');
const TEST = at('tests', 'manual', 'crosswalk.test.ts');
const check = process.argv.includes('--check');

const DONE = new Set(['fait', 'amélioré', 'remplacé', 'sans objet']);
const CARRIED = new Set(['fait', 'amélioré']);
const LOTS = { DAT: 'données', SMX: 'matrice du Schedule', SCH: 'activités et PN Levels', PLN: 'planification', BUD: 'budget', VAR: 'écarts', IMP: 'imports et documents', CFG: 'configuration', APP: 'application', GAP: 'compléments' };

function expand(token) {
  const range = /^([FRC]-[A-Z]{3}-)(\d+)\.\.(\d+)$/.exec(token);
  if (!range) return [token];
  const out = [];
  for (let n = Number(range[2]); n <= Number(range[3]); n += 1) out.push(`${range[1]}${String(n).padStart(2, '0')}`);
  return out;
}

function readEntries() {
  const entries = [];
  for (const letter of ['f', 'r', 'c']) {
    const text = fs.readFileSync(at('tests', 'manual', `crosswalk-${letter}.ts`), 'utf8');
    const body = text.slice(text.indexOf('= `') + 3, text.lastIndexOf('`'));
    for (const line of body.trim().split('\n')) {
      const colon = line.indexOf(':');
      const id = line.slice(0, colon).trim();
      const rest = line.slice(colon + 1).trim();
      if (rest.startsWith('=')) {
        const cut = rest.indexOf(':');
        entries.push({ id, equivalents: [], direct: false, decision: { status: rest.slice(1, cut).trim(), reason: rest.slice(cut + 1).trim() } });
      } else {
        const tokens = rest.split(/\s+/).filter((token) => token !== '');
        entries.push({ id, direct: tokens.includes('+direct'), equivalents: tokens.filter((token) => token !== '+direct').flatMap(expand) });
      }
    }
  }
  return entries;
}

/** "F-MAN-04..09" for a run of consecutive ids, as the parity tool reads a citation. */
function ranges(ids) {
  const out = [];
  const sorted = ids.map((id) => /^([FRC]-MAN-)(\d+)$/.exec(id)).filter(Boolean).map((match) => ({ prefix: match[1], n: Number(match[2]) }))
    .sort((a, b) => a.prefix.localeCompare(b.prefix) || a.n - b.n);
  const pad = (n) => String(n).padStart(2, '0');
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].prefix === sorted[i].prefix && sorted[j + 1].n === sorted[j].n + 1) j += 1;
    out.push(j === i ? `${sorted[i].prefix}${pad(sorted[i].n)}` : `${sorted[i].prefix}${pad(sorted[i].n)}..${pad(sorted[j].n)}`);
    i = j + 1;
  }
  return out;
}

const rows = parseMatrix(fs.readFileSync(MATRIX, 'utf8'));
const byKey = new Map(rows.map((row) => [idKey(row.id), row]));
const entries = readEntries();
const verified = [];
const plan = [];
for (const entry of entries) {
  const row = byKey.get(idKey(entry.id));
  if (!row) throw new Error(`${entry.id} is not in the matrix`);
  if (entry.decision) {
    plan.push({ id: entry.id, status: entry.decision.status, note: entry.decision.reason });
    continue;
  }
  const states = entry.equivalents.map((id) => {
    const found = byKey.get(idKey(id));
    if (!found) throw new Error(`${entry.id}: ${id} is not in the matrix`);
    return { id, status: found.status, area: found.area };
  });
  const left = states.filter((state) => !DONE.has(state.status));
  const carried = states.filter((state) => CARRIED.has(state.status));
  if (left.length === 0 && (carried.length > 0 || entry.direct)) {
    verified.push(entry.id);
    plan.push({ id: entry.id, status: 'fait', note: '' });
    continue;
  }
  const lots = [...new Set(left.map((state) => LOTS[state.area] ?? state.area))].join(', ');
  const leftText = left.map((state) => `${state.id} (${state.status})`).join(', ');
  const doneText = states.filter((state) => DONE.has(state.status)).map((state) => state.id).join(', ');
  // A manual "partiel" somebody wrote by hand on the row says more than this tool can: it is kept.
  const handNote = row.status === 'partiel' && row.note !== '' && !row.note.startsWith('Manuel : ');
  const started = carried.length > 0 || entry.direct || left.some((state) => state.status === 'partiel');
  if (!started) plan.push({ id: entry.id, status: 'à faire', note: `Manuel : rien n'est encore porté ; à faire dans le lot ${lots} : ${leftText}` });
  else if (handNote) plan.push({ id: entry.id, status: 'partiel', note: row.note });
  else plan.push({ id: entry.id, status: 'partiel', note: `Manuel : porté par ${doneText || (entry.direct ? 'un test de tests/manual' : 'des entrées elles-mêmes partielles')} ; reste dans le lot ${lots} : ${leftText}` });
}

const count = {};
for (const step of plan) count[step.status] = (count[step.status] ?? 0) + 1;
console.log(`manual: ${plan.length} entries - ${Object.entries(count).map(([status, n]) => `${status} ${n}`).join(', ')}`);
if (check) {
  const moved = plan.filter((step) => byKey.get(idKey(step.id)).status !== step.status);
  console.log(moved.length === 0 ? 'manual: the matrix is up to date' : `manual: ${moved.length} entries would move: ${moved.map((step) => `${step.id} -> ${step.status}`).join(', ')}`);
  process.exit(0);
}

// 1. The list the test cites (the parity tool reads the citations of a test as "done").
const test = fs.readFileSync(TEST, 'utf8');
const listed = ranges(verified);
const lines = [];
for (let i = 0; i < listed.length; i += 8) lines.push(`  ${listed.slice(i, i + 8).map((id) => `'${id}'`).join(', ')},`);
const block = `// verified:start\nconst VERIFIED: readonly string[] = [\n${lines.join('\n')}\n];\n// verified:end`;
fs.writeFileSync(TEST, test.replace(/\/\/ verified:start[\s\S]*?\/\/ verified:end/, block), 'utf8');

// 2. The MAN rows of the matrix: the status decided here, then the files that cite each entry.
const manual = rows.filter((row) => row.area === 'MAN');
for (const step of plan) applySet(manual, [step.id], step.status, step.note);
const citations = scanCode(root).filter((citation) => citation.key.includes('-MAN-'));
const cited = new Set(citations.map((citation) => citation.key));
// A row no file cites any more keeps no stale module or test.
for (const row of manual) if (!cited.has(idKey(row.id))) { row.module = ''; row.test = ''; }
applyMarks(manual, citations);
// The matrix is read again right before writing: only the MAN rows are replaced.
const fresh = parseMatrix(fs.readFileSync(MATRIX, 'utf8'));
const mine = new Map(manual.map((row) => [idKey(row.id), row]));
fs.writeFileSync(MATRIX, toCsv(fresh.map((row) => mine.get(idKey(row.id)) ?? row)), 'utf8');

// 3. The decisions, in docs/parite/remplacements.md § 01.
const decided = entries.filter((entry) => entry.decision);
const cell = (text) => text.replace(/\|/g, '/');
const table = [
  '## 01 — Manuel utilisateur (MAN)', '',
  'Source : `docs/tracker-v2/condenses/01-manuel-utilisateur.md`, § 5.', '',
  'Les entrées du manuel reprennent, dans les mots de ses lecteurs, des comportements que les autres inventaires décrivent un par un. `tests/manual/crosswalk-{f,r,c}.ts` dit, pour chacune, quelles entrées la portent ; `node tools/manual-crosswalk.mjs` en déduit son statut dans la matrice (« fait » quand tout ce qui la porte est fait, « partiel » avec ce qui reste et dans quel lot sinon) et écrit ce tableau. Une entrée portée par une entrée elle-même remplacée (Document Root, Freeze Panes, Ctrl+S, Reset par copie…) renvoie à la ligne de cette entrée, dans sa section. Ne figurent ici que les décisions propres au manuel.', '',
  '| Comportement Excel | Identifiants d\'inventaire | Remplacement web |', '|---|---|---|',
  ...decided.map((entry) => `| ${cell(byKey.get(idKey(entry.id)).title)} | ${entry.id} | ${entry.decision.status === 'remplacé' ? '' : `${entry.decision.status[0].toUpperCase()}${entry.decision.status.slice(1)} : `}${cell(entry.decision.reason)} |`),
  '| Filtre Excel, Freeze Panes | — | Filtres mémorisés, colonnes figées |',
  '| Limites de feuille : 1 500 lignes Gantt, colonnes omises, 255 caractères | — | Supprimées |',
  '', '',
].join('\n');
const doc = fs.readFileSync(REPLACEMENTS, 'utf8');
const start = doc.indexOf('## 01 — Manuel utilisateur (MAN)');
const end = doc.indexOf('\n## ', start + 1);
if (start < 0 || end < 0) throw new Error('docs/parite/remplacements.md: section 01 not found');
fs.writeFileSync(REPLACEMENTS, `${doc.slice(0, start)}${table}${doc.slice(end + 1)}`, 'utf8');
console.log(`manual: ${verified.length} verified entries listed in tests/manual/crosswalk.test.ts, ${decided.length} decisions written in docs/parite/remplacements.md`);
