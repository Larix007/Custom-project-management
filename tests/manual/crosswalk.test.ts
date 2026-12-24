// The user manual of the Tracker v2 (inventory 01, the MAN entries) restates,
// in the words of its readers, behaviours the other inventories describe one
// by one. This test keeps the correspondence honest:
//  - every MAN entry is classified: carried by entries of the other areas
//    (crosswalk-f/r/c.ts), checked by a test of this folder, or decided
//    (replaced, improved, without object) with its reason;
//  - an entry listed below as VERIFIED rests only on entries the matrix holds
//    as done — the day one of them is not any more, this test names it;
//  - a decided entry carries that decision in the matrix and a row in
//    docs/parite/remplacements.md.
// VERIFIED is written from the matrix by the procedure of
// docs/parite/remplacements.md § 01 ; an entry whose equivalents are still
// partial is NOT listed (the matrix says "partiel" and why).
import { describe, expect, it } from 'vitest';
import { C_MAN } from './crosswalk-c';
import { F_MAN } from './crosswalk-f';
import { R_MAN } from './crosswalk-r';

const MATRIX = Object.values(import.meta.glob('../../docs/parite/matrice.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0] ?? '';
const REPLACEMENTS = Object.values(import.meta.glob('../../docs/parite/remplacements.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0] ?? '';

// verified:start
const VERIFIED: readonly string[] = [
  'C-MAN-01..19', 'C-MAN-21..24', 'C-MAN-26..40', 'C-MAN-43', 'C-MAN-45..53', 'C-MAN-55..64', 'C-MAN-66..67', 'C-MAN-69..98',
  'C-MAN-100..101', 'C-MAN-103..111', 'C-MAN-117', 'C-MAN-119', 'C-MAN-121..142', 'C-MAN-144..154', 'C-MAN-156..164', 'F-MAN-01..09',
  'F-MAN-11..15', 'F-MAN-17', 'F-MAN-20..21', 'F-MAN-24', 'F-MAN-28..42', 'F-MAN-45..54', 'F-MAN-56', 'F-MAN-60..63',
  'F-MAN-67', 'F-MAN-69..72', 'F-MAN-74..78', 'F-MAN-80..112', 'F-MAN-115..124', 'F-MAN-126..131', 'R-MAN-01', 'R-MAN-03..06',
  'R-MAN-08..12', 'R-MAN-15..21', 'R-MAN-23..41', 'R-MAN-44..45', 'R-MAN-47..53', 'R-MAN-55..110', 'R-MAN-112..115', 'R-MAN-131..143',
  'R-MAN-145..151', 'R-MAN-153..163', 'R-MAN-165..183', 'R-MAN-185',
];
// verified:end

interface Entry { id: string; equivalents: string[]; direct: boolean; decision?: { status: string; reason: string } }

const key = (id: string): string => {
  const match = /^([FRC])-([A-Z]{3})-(\d+)$/.exec(id.trim());
  return match ? `${match[1]}-${match[2]}-${Number(match[3])}` : id.trim();
};
function expand(token: string): string[] {
  const range = /^([FRC]-[A-Z]{3}-)(\d+)\.\.(\d+)$/.exec(token);
  if (!range) return [token];
  const out: string[] = [];
  for (let n = Number(range[2]); n <= Number(range[3]); n += 1) out.push(`${range[1]}${String(n).padStart(2, '0')}`);
  return out;
}
function read(source: string): Entry[] {
  return source.trim().split('\n').map((line) => {
    const at = line.indexOf(':');
    const id = line.slice(0, at).trim();
    const rest = line.slice(at + 1).trim();
    if (rest.startsWith('=')) {
      const colon = rest.indexOf(':');
      return { id, equivalents: [], direct: false, decision: { status: rest.slice(1, colon).trim(), reason: rest.slice(colon + 1).trim() } };
    }
    const tokens = rest.split(/\s+/).filter((token) => token !== '');
    return { id, direct: tokens.includes('+direct'), equivalents: tokens.filter((token) => token !== '+direct').flatMap(expand) };
  });
}
/** The status of each entry of the matrix, by id ("R-DAT-4" and "R-DAT-04" are the same entry). */
function statuses(): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of MATRIX.split('\n').slice(1)) {
    const match = /^([FRC]-[A-Z]{3}-\d+),[FRC],[A-Z]{3},("(?:[^"]|"")*"|[^,]*),([^,]*),/.exec(line);
    if (match) out.set(key(match[1]!), match[3]!);
  }
  return out;
}

const ENTRIES = [...read(F_MAN), ...read(R_MAN), ...read(C_MAN)];
const DONE = new Set(['fait', 'amélioré', 'remplacé', 'sans objet']);
const CARRIED = new Set(['fait', 'amélioré']);

describe('the user manual, entry by entry', () => {
  it('classifies each of the 481 entries of the manual once', () => {
    const inMatrix = [...statuses().keys()].filter((id) => id.includes('-MAN-'));
    expect(inMatrix).toHaveLength(481);
    const ids = ENTRIES.map((entry) => key(entry.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect([...inMatrix].sort()).toEqual([...ids].sort());
    // Nothing is left without an answer: equivalents, a test of its own, or a decision with its reason.
    expect(ENTRIES.filter((entry) => entry.equivalents.length === 0 && !entry.direct && !(entry.decision && entry.decision.reason.length > 20)).map((entry) => entry.id)).toEqual([]);
  });

  it('names equivalents that exist, in another area than the manual', () => {
    const known = statuses();
    const unknown = ENTRIES.flatMap((entry) => entry.equivalents.filter((id) => !known.has(key(id)) || id.includes('-MAN-')).map((id) => `${entry.id} -> ${id}`));
    expect(unknown).toEqual([]);
  });

  it('counts as verified only what rests on entries that are done', () => {
    const known = statuses();
    const verified = new Set(VERIFIED.flatMap(expand).map(key));
    const byId = new Map(ENTRIES.map((entry) => [key(entry.id), entry]));
    expect([...verified].filter((id) => !byId.has(id))).toEqual([]);
    const notDone: string[] = [];
    for (const id of verified) {
      const entry = byId.get(id)!;
      if (entry.decision) notDone.push(`${entry.id}: decided (${entry.decision.status}), not verified`);
      for (const equivalent of entry.equivalents) {
        const status = known.get(key(equivalent)) ?? '?';
        if (!DONE.has(status)) notDone.push(`${entry.id} rests on ${equivalent}, which is "${status}": move ${entry.id} out of VERIFIED and set it "partiel" with that reason`);
      }
      if (!entry.direct && !entry.equivalents.some((equivalent) => CARRIED.has(known.get(key(equivalent)) ?? ''))) notDone.push(`${entry.id}: no equivalent is carried by the application`);
    }
    expect(notDone).toEqual([]);
    // What is verified is said so by the matrix.
    expect([...verified].filter((id) => known.get(id) !== 'fait')).toEqual([]);
  });

  it('writes each decision in the matrix and in docs/parite/remplacements.md', () => {
    const known = statuses();
    const decided = ENTRIES.filter((entry) => entry.decision);
    expect(decided.filter((entry) => !['remplacé', 'amélioré', 'sans objet'].includes(entry.decision!.status)).map((entry) => entry.id)).toEqual([]);
    expect(decided.filter((entry) => known.get(key(entry.id)) !== entry.decision!.status).map((entry) => `${entry.id}: ${known.get(key(entry.id))} / ${entry.decision!.status}`)).toEqual([]);
    const cited = new Set<string>();
    for (const match of REPLACEMENTS.matchAll(/([FRC])-([A-Z]{3})-(\d+)(?:\.\.(\d+))?/g)) {
      const from = Number(match[3]);
      const to = match[4] ? Number(match[4]) : from;
      for (let n = from; n <= to; n += 1) cited.add(`${match[1]}-${match[2]}-${n}`);
    }
    expect(decided.filter((entry) => !cited.has(key(entry.id))).map((entry) => entry.id)).toEqual([]);
  });
});
