#!/usr/bin/env node
// Parity tooling (architecture § 8): keeps docs/parite/matrice.csv in step with the
// Tracker v2 inventory and with the inventory ids cited in the code.
//
//   node tools/parity.mjs extract   inventory -> matrix (merge, never deletes a row)
//   node tools/parity.mjs check     every id cited in src/** or tests/** exists in the matrix
//   node tools/parity.mjs mark      statuses, modules and tests from the citations
//   node tools/parity.mjs set <status> <ids> [--note <text>]
//                                   a decision written by hand: the status (and the note) of the
//                                   ids given, "R-APP-20..27,F-SMX-37" (a range is expanded)
//
// Plain Node, no dependency. `--root <dir>` points at another project root (used by tests).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const COLUMNS = ['id', 'kind', 'area', 'title', 'status', 'module', 'test', 'note'];
export const DEFAULT_STATUS = 'à faire';
/** Statuses of architecture § 8, plus "amélioré" added by § 8 bis A. */
export const STATUSES = ['à faire', 'partiel', 'fait', 'amélioré', 'remplacé', 'sans objet'];
/** Statuses decided by a person: `mark` never changes them. */
export const MANUAL_STATUSES = new Set(['amélioré', 'remplacé', 'sans objet']);
export const NO_TEST_NOTE = 'sans test';

const INVENTORY_DIR = 'docs/tracker-v2/inventaire';
const MATRIX_PATH = 'docs/parite/matrice.csv';
const CODE_DIRS = ['src', 'tests'];
const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.html']);
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
/** A file containing this marker holds fixtures, not citations (the tool's own tests). */
const IGNORE_MARKER = 'parity:ignore-file';
const LIST_SEPARATOR = ' ; ';
const MAX_RANGE_SPAN = 200;

const HEADING_ENTRY = /^###\s+([FR])-([A-Z]{3})-(\d+)\s+[—–-]\s+(\S.*)$/;
const TABLE_ENTRY = /^\|\s*(C)-([A-Z]{3})-(\d+)\s*\|/;
const ID_LOOKING_LINE = /^(#+|\|)\s*[`*]*[FRC]-[A-Z]{3}-\d+/;
const CITATION = /(?<![A-Za-z0-9-])([FRC])-([A-Z]{3})-(\d+)(?:\.\.(\d+))?(?![A-Za-z0-9])/g;

/** "R-DAT-4" and "R-DAT-04" are the same entry. */
export function idKey(id) {
  const m = /^([FRC])-([A-Z]{3})-(\d+)$/.exec(id.trim());
  return m ? `${m[1]}-${m[2]}-${Number(m[3])}` : id.trim();
}

// ---------------------------------------------------------------- inventory

/** Splits a Markdown table row into trimmed cells ("\|" is an escaped pipe). */
export function splitTableRow(line) {
  const cells = [];
  let cell = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && line[i + 1] === '|') { cell += '|'; i++; }
    else if (ch === '|') { cells.push(cell.trim()); cell = ''; }
    else cell += ch;
  }
  if (cell.trim() !== '') cells.push(cell.trim());
  return cells.slice(1); // text before the leading pipe is not a cell
}

/**
 * Reads the entries of one inventory file: "### F-XXX-NN — title", "### R-XXX-NN — title"
 * and table rows whose first cell is "C-XXX-NN" (title = second cell).
 * Lines that look like an entry but do not fit either format are returned in `unparsed`.
 */
export function parseInventory(text, file = '') {
  const entries = [];
  const unparsed = [];
  text.split(/\r?\n/).forEach((line, index) => {
    const heading = HEADING_ENTRY.exec(line);
    const row = heading ? null : TABLE_ENTRY.exec(line);
    const m = heading ?? row;
    const title = heading ? heading[4].trim() : row ? (splitTableRow(line)[1] ?? '') : '';
    if (m && title !== '') {
      entries.push({ id: `${m[1]}-${m[2]}-${m[3]}`, kind: m[1], area: m[2], title, file, line: index + 1 });
    } else if (ID_LOOKING_LINE.test(line)) {
      unparsed.push({ file, line: index + 1, text: line.slice(0, 120) });
    }
  });
  return { entries, unparsed };
}

// ---------------------------------------------------------------------- CSV

/** RFC 4180 parser: quoted fields, doubled quotes, CR LF or LF, optional BOM. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}

export function csvField(value) {
  const s = String(value ?? '');
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(rows) {
  const lines = [COLUMNS.join(',')];
  for (const row of rows) lines.push(COLUMNS.map((c) => csvField(row[c])).join(','));
  return lines.join('\n') + '\n';
}

/** Matrix rows as objects; columns are found by header name, unknown columns are ignored. */
export function parseMatrix(text) {
  const [header, ...lines] = parseCsv(text);
  if (!header) return [];
  const at = Object.fromEntries(COLUMNS.map((c) => [c, header.indexOf(c)]));
  if (at.id < 0) throw new Error(`matrix has no "id" column (header: ${header.join(',')})`);
  return lines.map((cells) => Object.fromEntries(COLUMNS.map((c) => [c, at[c] >= 0 ? (cells[at[c]] ?? '') : ''])));
}

// -------------------------------------------------------------------- merge

/**
 * Inventory entries + existing rows -> new rows, in inventory order.
 * An existing row keeps status/module/test/note; a vanished id keeps its row (at the end).
 */
export function mergeMatrix(entries, existingRows) {
  const existing = new Map(existingRows.map((r) => [idKey(r.id), r]));
  const seen = new Set();
  const rows = [];
  const added = [];
  const duplicates = [];
  for (const e of entries) {
    const key = idKey(e.id);
    if (seen.has(key)) { duplicates.push(e); continue; }
    seen.add(key);
    const old = existing.get(key);
    if (!old) added.push(e.id);
    rows.push({
      id: e.id, kind: e.kind, area: e.area, title: e.title,
      status: old?.status || DEFAULT_STATUS, module: old?.module ?? '', test: old?.test ?? '', note: old?.note ?? '',
    });
  }
  const vanished = existingRows.filter((r) => !seen.has(idKey(r.id)));
  return { rows: [...rows, ...vanished], added, vanished: vanished.map((r) => r.id), duplicates };
}

// ---------------------------------------------------------------- citations

/** Ids cited in a text; "R-APP-13..17" is expanded to its five ids. */
export function findCitations(text) {
  const found = [];
  text.split(/\r?\n/).forEach((lineText, index) => {
    for (const m of lineText.matchAll(CITATION)) {
      const first = Number(m[3]);
      const last = m[4] === undefined ? first : Number(m[4]);
      const ranged = last > first && last - first <= MAX_RANGE_SPAN;
      for (let n = first; n <= (ranged ? last : first); n++) {
        found.push({ key: `${m[1]}-${m[2]}-${n}`, written: m[0], line: index + 1 });
      }
    }
  });
  return found;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (TEXT_EXTENSIONS.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

/** Citations of src/** and tests/**: [{ key, written, line, file, isTest }], file relative to root. */
export function scanCode(root) {
  const citations = [];
  for (const dir of CODE_DIRS) {
    for (const full of walk(path.join(root, dir)).sort()) {
      const file = path.relative(root, full).split(path.sep).join('/');
      const isTest = dir === 'tests' || TEST_FILE.test(file);
      const text = fs.readFileSync(full, 'utf8');
      if (text.includes(IGNORE_MARKER)) continue;
      for (const c of findCitations(text)) citations.push({ ...c, file, isTest });
    }
  }
  return citations;
}

// --------------------------------------------------------------------- mark

function fileList(citations, key, isTest) {
  const files = citations.filter((c) => c.key === key && c.isTest === isTest).map((c) => c.file);
  return [...new Set(files)].sort().join(LIST_SEPARATOR);
}

/**
 * Applies the citations to the rows (mutates them) and returns what changed.
 * - cited in a test -> "fait"; cited in src only -> "partiel" + note "sans test";
 * - a manual status (remplacé, sans objet, amélioré) is never changed;
 * - a "partiel" carrying a hand-written note and a "fait" are never downgraded or upgraded.
 */
export function applyMarks(rows, citations) {
  const cited = new Set(citations.map((c) => c.key));
  const changes = { done: [], partial: [], keptManual: [], keptPartial: [], doneWithoutTest: [], doneNotCited: [] };
  for (const row of rows) {
    const key = idKey(row.id);
    if (!cited.has(key)) {
      if (row.status === 'fait' && (row.module !== '' || row.test !== '')) changes.doneNotCited.push(row.id);
      continue;
    }
    const module = fileList(citations, key, false);
    const test = fileList(citations, key, true);
    row.module = module;
    row.test = test;
    const autoNote = row.note === '' || row.note === NO_TEST_NOTE;
    if (MANUAL_STATUSES.has(row.status)) changes.keptManual.push(row.id);
    else if (row.status === 'partiel' && !autoNote) changes.keptPartial.push(row.id);
    else if (test !== '') {
      if (row.status !== 'fait') changes.done.push(row.id);
      row.status = 'fait';
      if (row.note === NO_TEST_NOTE) row.note = '';
    } else if (row.status === 'fait') changes.doneWithoutTest.push(row.id);
    else {
      if (row.status !== 'partiel') changes.partial.push(row.id);
      row.status = 'partiel';
      row.note = NO_TEST_NOTE;
    }
  }
  return changes;
}

// ------------------------------------------------------------------ reports

/** Text cross table: one line per value of `rowField`, one column per value of `colField`, plus totals. */
export function crossTable(rows, rowField, colField, fixedColumns = []) {
  const extra = [...new Set(rows.map((r) => r[colField]))].filter((v) => !fixedColumns.includes(v));
  const columns = [...fixedColumns, ...extra];
  const groups = [...new Set(rows.map((r) => r[rowField]))];
  const count = (pred) => rows.filter(pred).length;
  const table = [[rowField, ...columns, 'total']];
  for (const g of groups) {
    table.push([g, ...columns.map((c) => count((r) => r[rowField] === g && r[colField] === c)), count((r) => r[rowField] === g)]);
  }
  table.push(['total', ...columns.map((c) => count((r) => r[colField] === c)), rows.length]);
  const widths = table[0].map((_, i) => Math.max(...table.map((line) => String(line[i]).length)));
  return table
    .map((line) => line.map((v, i) => (i === 0 ? String(v).padEnd(widths[i]) : String(v).padStart(widths[i]))).join('  '))
    .join('\n');
}

export const summaryTable = (rows, groupBy) => crossTable(rows, groupBy, 'status', STATUSES);

// ---------------------------------------------------------------------- CLI

function readInventory(root) {
  const dir = path.join(root, INVENTORY_DIR);
  const all = { entries: [], unparsed: [] };
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) {
    const one = parseInventory(fs.readFileSync(path.join(dir, name), 'utf8'), name);
    all.entries.push(...one.entries);
    all.unparsed.push(...one.unparsed);
  }
  return all;
}

function readMatrix(root) {
  const file = path.join(root, MATRIX_PATH);
  return fs.existsSync(file) ? parseMatrix(fs.readFileSync(file, 'utf8')) : null;
}

function writeMatrix(root, rows) {
  const file = path.join(root, MATRIX_PATH);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, toCsv(rows), 'utf8');
}

function listIds(log, label, ids) {
  if (ids.length > 0) log(`${label} (${ids.length}): ${ids.join(', ')}`);
}

export function runExtract(root, log = console.log) {
  const { entries, unparsed } = readInventory(root);
  const merged = mergeMatrix(entries, readMatrix(root) ?? []);
  writeMatrix(root, merged.rows);
  log(`${MATRIX_PATH}: ${merged.rows.length} rows (${merged.added.length} added, ${merged.vanished.length} vanished)`);
  log(crossTable(merged.rows.filter((r) => !merged.vanished.includes(r.id)), 'area', 'kind', ['F', 'R', 'C']));
  listIds(log, 'Vanished from the inventory, row kept', merged.vanished);
  listIds(log, 'Defined twice in the inventory, first kept', merged.duplicates.map((d) => `${d.id} (${d.file}:${d.line})`));
  listIds(log, 'Lines that look like an entry but could not be parsed', unparsed.map((u) => `${u.file}:${u.line} ${u.text}`));
  return 0;
}

export function runCheck(root, log = console.log) {
  const rows = readMatrix(root);
  if (!rows) { log(`${MATRIX_PATH} is missing: run "node tools/parity.mjs extract" first.`); return 1; }
  const known = new Set(rows.map((r) => idKey(r.id)));
  const citations = scanCode(root);
  const unknown = citations.filter((c) => !known.has(c.key));
  const inventoryKeys = new Set(readInventory(root).entries.map((e) => idKey(e.id)));
  log(summaryTable(rows, 'area'));
  log('');
  log(summaryTable(rows, 'kind'));
  log('');
  log(`${new Set(citations.map((c) => c.key)).size} distinct ids cited in ${CODE_DIRS.join(', ')} (${citations.length} citations).`);
  listIds(log, 'Warning - unknown status', rows.filter((r) => !STATUSES.includes(r.status)).map((r) => `${r.id}="${r.status}"`));
  listIds(log, 'Warning - in the inventory but not in the matrix, run extract', [...inventoryKeys].filter((k) => !known.has(k)));
  listIds(log, 'Warning - cited but vanished from the inventory',
    [...new Set(citations.filter((c) => known.has(c.key) && !inventoryKeys.has(c.key)).map((c) => c.key))]);
  if (unknown.length === 0) { log('OK: every cited id exists in the matrix.'); return 0; }
  log(`ERROR: ${unknown.length} citation(s) of ids absent from the matrix:`);
  for (const u of unknown) log(`  ${u.file}:${u.line}  ${u.key}${u.written === u.key ? '' : ` (written ${u.written})`}`);
  return 1;
}

/** "R-APP-20..27, F-SMX-37" as the list of ids it names, each once, in the order written. */
export function expandIds(text) {
  const ids = [];
  for (const citation of findCitations(String(text).replace(/[,;]/g, ' '))) {
    if (!ids.includes(citation.key)) ids.push(citation.key);
  }
  return ids;
}

/**
 * Writes a status decided by hand, and its note when one is given, on the rows of these ids
 * (mutates the rows). Nothing is written when the status or one of the ids is unknown.
 */
export function applySet(rows, ids, status, note) {
  const byKey = new Map(rows.map((row) => [idKey(row.id), row]));
  const unknown = ids.filter((id) => !byKey.has(idKey(id)));
  const result = { changed: [], unchanged: [], unknown, badStatus: !STATUSES.includes(status) };
  if (result.badStatus || unknown.length > 0) return result;
  for (const id of ids) {
    const row = byKey.get(idKey(id));
    const nextNote = note === undefined ? row.note : note;
    if (row.status === status && row.note === nextNote) { result.unchanged.push(row.id); continue; }
    row.status = status;
    row.note = nextNote;
    result.changed.push(row.id);
  }
  return result;
}

export function runSet(root, { ids, status, note }, log = console.log) {
  const rows = readMatrix(root);
  if (!rows) { log(`${MATRIX_PATH} is missing: run "node tools/parity.mjs extract" first.`); return 1; }
  if (ids.length === 0) { log('ERROR: no id given.'); return 1; }
  const result = applySet(rows, ids, status, note);
  if (result.badStatus) { log(`ERROR: unknown status "${status}". Known: ${STATUSES.join(', ')}.`); return 1; }
  if (result.unknown.length > 0) { listIds(log, 'ERROR: ids absent from the matrix, nothing written', result.unknown); return 1; }
  writeMatrix(root, rows);
  listIds(log, `Now "${status}"`, result.changed);
  listIds(log, 'Already so', result.unchanged);
  return 0;
}

export function runMark(root, log = console.log) {
  const rows = readMatrix(root);
  if (!rows) { log(`${MATRIX_PATH} is missing: run "node tools/parity.mjs extract" first.`); return 1; }
  const changes = applyMarks(rows, scanCode(root));
  writeMatrix(root, rows);
  listIds(log, 'Now "fait"', changes.done);
  listIds(log, 'Now "partiel" (sans test)', changes.partial);
  listIds(log, 'Manual status kept (module/test updated)', changes.keptManual);
  listIds(log, 'Manual "partiel" kept (has a note)', changes.keptPartial);
  listIds(log, 'Warning - "fait" but no longer cited in a test', changes.doneWithoutTest);
  listIds(log, 'Warning - "fait" with a module or test but no longer cited anywhere', changes.doneNotCited);
  log(summaryTable(rows, 'area'));
  return 0;
}

function main(argv) {
  const args = argv.slice(2);
  const rootAt = args.indexOf('--root');
  const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const root = rootAt >= 0 && args[rootAt + 1] ? path.resolve(args[rootAt + 1]) : defaultRoot;
  if (args[0] === 'set') {
    const noteAt = args.indexOf('--note');
    const flagged = new Set([rootAt, rootAt + 1, noteAt, noteAt + 1].filter((index) => index > 0));
    const plain = args.slice(1).filter((_, index) => !flagged.has(index + 1));
    if (plain.length < 2) {
      console.error('Usage: node tools/parity.mjs set <status> <ids> [--note <text>] [--root <dir>]');
      return 2;
    }
    return runSet(root, { status: plain[0], ids: expandIds(plain.slice(1).join(' ')), note: noteAt >= 0 ? args[noteAt + 1] ?? '' : undefined });
  }
  const modes = { extract: runExtract, check: runCheck, mark: runMark };
  const run = modes[args[0]];
  if (!run) {
    console.error('Usage: node tools/parity.mjs <extract|check|mark|set> [--root <dir>]');
    return 2;
  }
  return run(root);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv);
}
