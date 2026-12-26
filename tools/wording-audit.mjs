#!/usr/bin/env node
// Wording audit (architecture § 4 principle 9, C-BUD-58): the sentences of the Tracker are
// carried word for word by the Tracker pack. This tool reads the string literals of the VBA
// modules of the Tracker (message constants and the pieces of concatenated messages), keeps
// those that read like a sentence, a window title or a caption, and reports the ones that
// appear nowhere in the texts of the application.
//
//   node tools/wording-audit.mjs --modules "Bud_*,Dom_Budget*"   the modules named (glob on the file name)
//   node tools/wording-audit.mjs --area budget                   a feature area (see AREAS)
//   node tools/wording-audit.mjs --all                           every area, one count per area
//   options: --tracker <dir>   Tracker sources (default ../tracker-v2/src, read only)
//            --root <dir>      project root (default: the parent of tools/)
//            --constants       only literals of `Const … As String = "…"` declarations
//            --accepted <file> literals known to have no counterpart (default tools/wording-accepted.json)
//            --list            print every absent literal (default with --modules and --area)
//            --json            machine output
//            --strict          exit 1 when a literal is absent and not accepted
//
// A literal is "present" when its text (spaces collapsed) is a substring of the text of a
// source file of the application: a message cut by a variable in VBA ("This order was " & s &
// " and goes back to OPEN") is found piece by piece around the placeholder of the pack message.
//
// Plain Node, no dependency.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Feature areas: globs on the module file name (without extension). */
export const AREAS = {
  budget: ['Bmx_*', 'Bud_*', 'Dom_Budget*', 'Dom_Baseline*', 'Dom_GroupAdjust', 'Dom_Forecast*', 'Dom_Spread',
    'Dom_ManualSpread', 'Dom_ActualCorrection', 'Dom_Currency', 'Dat_Adjustments', 'Dat_Corrections', 'Dat_Currencies',
    'Dat_Forecast*', 'Dat_Spread', 'Set_Currencies', 'Set_LevelBudget', 'Frm_Spread*'],
  schedule: ['Sch_*', 'Smx_*', 'Bsl_*', 'Dom_Batch', 'Dom_CellEdit', 'Dom_CostView', 'Dom_Dates', 'Dom_FreeZone',
    'Dom_GridKeep', 'Dom_HeaderMenu', 'Dom_Leaving', 'Dom_Level*', 'Dom_Links', 'Dom_Phases', 'Dom_ProjectEvent',
    'Dom_RowWrite', 'Dom_Rules', 'Dom_ScheduleBaseline', 'Dom_Sourcing', 'Dom_StartDate', 'Dom_TaskLists',
    'Dom_TypeGraph', 'Dom_ViewFilters', 'Dom_Views', 'Dom_Choices', 'Frm_Activity*', 'Frm_Batch*'],
  planning: ['Dom_Cpm*', 'Gnt_*', 'Dom_Gantt*', 'Gat_*', 'Dom_Gates', 'Agd_*', 'Dom_Agenda'],
  variance: ['Var_*', 'Dom_Variance*', 'Dom_EarnedValue'],
  imports: ['Imp_*', 'Dom_Ece*', 'Dom_Wats*', 'Dom_ESync*', 'Dom_ImportDiff', 'Doc_*', 'Set_ESyncUpdate'],
  referentials: ['Ref_*', 'Dom_Roles', 'Dom_NameCopies', 'Dat_NameCopies', 'Dat_Steps'],
  setup: ['Set_Guide*', 'Dom_Guide*', 'Frm_Guide*', 'Set_Catalog', 'Set_Demo', 'Set_Import', 'Set_LevelUpdate',
    'Set_Rules', 'Set_Settings'],
  shell: ['App_*', 'Rnd_*', 'Set_Archive*', 'Set_DataUpdates', 'Set_Maintenance', 'Set_Repair', 'Set_Restore',
    'Set_Ribbon', 'Set_Verify', 'Set_Workbook', 'Dom_Archive', 'Dom_Deleted', 'Dom_Undo', 'Dom_Json', 'Dom_Text',
    'Dat_*', 'Frm_*', 'frmHost'],
};

const VBA_EXTENSIONS = new Set(['.bas', '.cls', '.frm']);
const APP_DIRS = ['src'];
const APP_EXTENSIONS = new Set(['.ts', '.tsx']);
const DEFAULT_ACCEPTED = 'tools/wording-accepted.json';
const MIN_WORDS = 2;
const MIN_LETTERS = 6;

// ------------------------------------------------------------------ VBA side

/**
 * String literals of a VBA module, in order: [{ text, line, constant }].
 * A quote doubled inside a literal is one quote; a comment (apostrophe or Rem outside a
 * literal) ends the line; `constant` is the name of the `Const` the literal initialises. A literal
 * continued on the next line by `& _` is joined to it: the sentence is compared whole.
 */
export function vbaLiterals(source) {
  const found = [];
  // A literal continued on the next line (`"..." & _` then `"..."`) is ONE sentence of the source: it is read as one.
  let open = null;
  source.split(/\r?\n/).forEach((lineText, index) => {
    const constant = /^\s*(?:Public |Private |Global )?Const\s+([A-Za-z_]\w*)/.exec(lineText)?.[1];
    if (/^\s*Rem\b/i.test(lineText) || /^\s*Attribute\s/.test(lineText)) { open = null; return; }
    let i = 0;
    if (open && !/^\s*"/.test(lineText)) open = null;
    while (i < lineText.length) {
      const ch = lineText[i];
      if (ch === "'") break;
      if (ch !== '"') { i++; if (!/\s/.test(ch)) open = null; continue; }
      let text = '';
      i++;
      for (; i < lineText.length; i++) {
        if (lineText[i] === '"' && lineText[i + 1] === '"') { text += '"'; i++; }
        else if (lineText[i] === '"') break;
        else text += lineText[i];
      }
      i++;
      if (open) open.text += text;
      else { open = { text, line: index + 1, ...(constant ? { constant } : {}) }; found.push(open); }
      // Continued only when nothing but `& _` follows the literal on its line.
      if (!/^\s*&\s*_\s*$/.test(lineText.slice(i))) open = null;
      else break;
    }
  });
  return found;
}

/** Spaces collapsed, ends trimmed: what is compared on both sides. */
export function normalise(text) {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Does a literal read like wording shown to a person (sentence, title, caption)? Keys,
 * column lists, formats, addresses, table and range names, and single words are left out:
 * a single word is found in any text and proves nothing.
 */
export function isWording(text) {
  const t = normalise(text);
  const letters = t.replace(/[^A-Za-z]/g, '');
  if (letters.length < MIN_LETTERS) return false;
  const words = t.split(' ').filter((w) => /[A-Za-z]{2,}/.test(w));
  if (words.length < MIN_WORDS) return false;
  if (/^[\w.]+(;[\w. ]+)+;?$/.test(t)) return false;                 // "a;b;c" lists of keys or widths
  if (/\d+ pt(;|$)/.test(t)) return false;                             // column widths
  if (/^(tb_|rng_|Tracker_|xl|vb)/.test(t)) return false;              // tables, names, constants
  if (/^[A-Z0-9_ |.-]+$/.test(t) && !/ [A-Z]{2,} /.test(` ${t} `.replace(/[_|.-]/g, ''))) return false;
  if (/[#0]{2,}|yyyy|mmm|dd\/|hh:/.test(t) && words.length <= 2) return false;   // number and date formats
  if (/^[=@]|^\$?[A-Z]+\$?\d+(:|$)/.test(t)) return false;            // formulas, addresses
  if (/^(Select|Update|Insert|Delete) .* (From|Into|Set) /i.test(t) && /\[|\$/.test(t)) return false;
  if (TRACE.test(t)) return false;                                     // labels of the performance log, procedure names
  return true;
}

/** "Bmx: model", "Bmx_Menu rebuild", "Set_Import.ImportV1": a trace of the code, never shown as wording. */
const TRACE = /^(App|Agd|Bmx|Bud|Dat|Doc|Dom|Frm|Gat|Gnt|Imp|Pln|Ref|Sch|Set|Smx|Tst|Var)(_\w+)?(\.\w+)?(: | )[a-z]/;

/**
 * A menu or ribbon definition ("Budget|Add Entry...|Bud_AddEntry|W"): what a person reads of it is its
 * caption, the segment before the procedure name. Returns the caption, or null when the literal is no such line.
 */
export function menuCaption(text) {
  const parts = text.split('|');
  const at = parts.findIndex((part) => /^[A-Z][a-z]{2}_\w+$/.test(part.trim()));
  return at >= 1 && parts.length >= 3 ? parts[at - 1].trim() : null;
}

/** Wording literals of one module: [{ text (normalised), line, constant? }], duplicates removed. */
export function wordingOf(source, { constantsOnly = false } = {}) {
  const seen = new Set();
  const out = [];
  for (const literal of vbaLiterals(source)) {
    if (constantsOnly && !literal.constant) continue;
    if (!isWording(literal.text)) continue;
    const text = normalise(literal.text);
    if (seen.has(text)) continue;
    seen.add(text);
    out.push({ ...literal, text });
  }
  return out;
}

// ------------------------------------------------------------------ app side

/**
 * A sentence a pack composes with a constant of its file (`${FILTERS}` for `const FILTERS = 'Budget Filters...'`)
 * reads with the words of the constant: the interpolations of one-line string constants are resolved, twice (a
 * constant may be made of another).
 */
export function withConstants(source) {
  const constants = new Map();
  for (const match of source.matchAll(/^(?:export )?const ([A-Z][A-Z0-9_]*)(?::[^=]+)? = (['"`])((?:\\.|(?!\2).)*)\2;?\s*$/gm)) constants.set(match[1], match[3]);
  if (constants.size === 0) return source;
  let text = source;
  for (let pass = 0; pass < 2; pass += 1) text = text.replace(/\$\{([A-Z][A-Z0-9_]*)\}/g, (whole, name) => constants.get(name) ?? whole);
  return text;
}

/**
 * The text of an application source file as its strings read once evaluated: escapes
 * resolved, a string cut over several source lines by `+` joined, spaces collapsed.
 */
export function appText(source) {
  return normalise(
    withConstants(source)
      .replace(/(['"`])\s*\+\s*\n?\s*(['"`])/g, '')      // 'a ' + 'b'  ->  a b
      .replace(/\\n/g, ' ')
      .replace(/\\(['"`\\])/g, '$1')
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))),
  );
}

function walk(dir, extensions, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, extensions, out);
    else if (extensions.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

/** Every text of the application, as one searchable string. */
export function readCorpus(root) {
  const parts = [];
  for (const dir of APP_DIRS) {
    for (const file of walk(path.join(root, dir), APP_EXTENSIONS).sort()) parts.push(appText(fs.readFileSync(file, 'utf8')));
  }
  return parts.join('\n');
}

// --------------------------------------------------------------------- audit

export function globToRegExp(glob) {
  return new RegExp(`^${glob.trim().replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
}

/** Tracker modules whose file name matches one of the globs: [{ name, file }]. */
export function findModules(trackerDir, globs) {
  const tests = globs.map(globToRegExp);
  return walk(trackerDir, VBA_EXTENSIONS)
    .filter((file) => !file.split(path.sep).includes('tests'))
    .map((file) => ({ name: path.basename(file, path.extname(file)), file }))
    .filter((m) => tests.some((re) => re.test(m.name)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Accepted literals: { "<module>": { "<literal>": "<why it has no counterpart>" } } ; the
 * module "*" holds literals accepted wherever they are met; "<module>": "<why>" accepts a
 * whole module (unreachable code, a module that only serves the workbook).
 */
export function readAccepted(file) {
  if (!file || !fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** The audit of a list of modules against a corpus: per module, its absent literals. */
export function audit(modules, corpus, { constantsOnly = false, accepted = {} } = {}) {
  const report = [];
  for (const module of modules) {
    const literals = wordingOf(fs.readFileSync(module.file, 'latin1'), { constantsOnly });
    const absent = [];
    let acceptedCount = 0;
    // A module accepted whole (its value is the reason): code that cannot be reached, or that only exists for the workbook.
    const whole = typeof accepted[module.name] === 'string';
    for (const literal of literals) {
      if (corpus.includes(literal.text)) continue;
      const caption = menuCaption(literal.text);
      if (caption !== null && (caption.length === 0 || corpus.includes(normalise(caption)))) continue;
      if (whole || accepted[module.name]?.[literal.text] !== undefined || accepted['*']?.[literal.text] !== undefined) { acceptedCount++; continue; }
      absent.push(literal);
    }
    report.push({ module: module.name, total: literals.length, accepted: acceptedCount, absent });
  }
  return report;
}

// ----------------------------------------------------------------------- CLI

function option(argv, name) {
  const at = argv.indexOf(name);
  return at >= 0 ? argv[at + 1] : undefined;
}

function summary(report) {
  const total = report.reduce((n, m) => n + m.total, 0);
  const absent = report.reduce((n, m) => n + m.absent.length, 0);
  const accepted = report.reduce((n, m) => n + m.accepted, 0);
  return { modules: report.length, total, present: total - absent - accepted, accepted, absent };
}

function printList(report) {
  for (const m of report) {
    if (m.absent.length === 0) continue;
    console.log(`\n${m.module} — ${m.absent.length} absent of ${m.total}`);
    for (const literal of m.absent) console.log(`  ${String(literal.line).padStart(5)}  ${literal.constant ? `[${literal.constant}] ` : ''}${literal.text}`);
  }
}

export function main(argv) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(option(argv, '--root') ?? path.join(here, '..'));
  const tracker = path.resolve(option(argv, '--tracker') ?? path.join(root, '..', 'tracker-v2', 'src'));
  if (!fs.existsSync(tracker)) { console.error(`wording-audit: Tracker sources not found at ${tracker}`); return 2; }
  const options = {
    constantsOnly: argv.includes('--constants'),
    accepted: readAccepted(path.resolve(root, option(argv, '--accepted') ?? DEFAULT_ACCEPTED)),
  };
  const corpus = readCorpus(root);
  const all = argv.includes('--all');
  const area = option(argv, '--area');
  if (area && !AREAS[area]) { console.error(`wording-audit: unknown area "${area}" (${Object.keys(AREAS).join(', ')})`); return 2; }
  const sets = all
    ? Object.entries(AREAS)
    : [[area ?? 'modules', area ? AREAS[area] : (option(argv, '--modules') ?? '').split(',').filter((g) => g.trim() !== '')]];
  if (!all && sets[0][1].length === 0) { console.error('wording-audit: give --modules "<globs>", --area <name> or --all'); return 2; }

  const done = new Set();   // a module belongs to the first area that names it
  const results = [];
  for (const [name, globs] of sets) {
    const modules = findModules(tracker, globs).filter((m) => !done.has(m.name));
    modules.forEach((m) => done.add(m.name));
    results.push({ area: name, report: audit(modules, corpus, options) });
  }
  if (argv.includes('--json')) { console.log(JSON.stringify(results, null, 1)); }
  else {
    for (const { area: name, report } of results) {
      const s = summary(report);
      console.log(`${name}: ${s.modules} module(s), ${s.total} wording literal(s) — ${s.present} present, ${s.accepted} accepted, ${s.absent} absent`);
      if (!all || argv.includes('--list')) printList(report);
    }
  }
  const absent = results.reduce((n, r) => n + summary(r.report).absent, 0);
  return argv.includes('--strict') && absent > 0 ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
