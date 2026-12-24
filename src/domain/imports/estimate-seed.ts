// The starting values of a type an import creates from a column of an
// estimate sheet: its name, a free name when the catalogue already has it,
// its level, its expense category, its stage. The words and the categories
// are data of the pack. R-IMP-52, C-IMP-27
import { normalizeCode } from '../util/text';
import type { ColumnKind } from './estimate';

export interface TypeSeedSetup {
  /** The expense categories, in the order they are proposed. */
  categories: string[];
  /** The category that is never proposed by resemblance. */
  other: string;
  /** Cost category of the row -> expense category, when the name of the column names none. */
  byCost: Record<string, string>;
  /** The cost category whose columns seed no expense category. */
  silentCost: string;
  /** The stage of a type that has none. */
  noStage: string;
  /** The word of the suffix of a project step whose name is taken: "Name (Project)", "Name (Project 2)". */
  projectWord: string;
}

/** The name the type starts with: the type of the column, else (blank, or a name the reader generated) its category. */
export function seedTypeName(type: string, category: string, generated: boolean): string {
  return (generated ? '' : type.trim()) || category.trim();
}

/** A name no type of the catalogue has, spaces and case aside: "(Project)", "(Project 2)" for a project step, "(2)", "(3)" otherwise. */
export function freeTypeName(name: string, taken: readonly string[], projectStep: boolean, setup: Pick<TypeSeedSetup, 'projectWord'>): string {
  const base = name.trim();
  if (base === '') return '';
  const used = new Set(taken.map(normalizeCode));
  let candidate = base;
  for (let n = 2; used.has(normalizeCode(candidate)); n++) {
    candidate = projectStep ? `${base} (${setup.projectWord}${n > 2 ? ` ${n - 1}` : ''})` : `${base} (${n})`;
  }
  return candidate;
}

/** The level of the type: hours without part, or a column no part row fills, make a step of the project. */
export function seedLevel(kind: ColumnKind, hasPartRows: boolean): 'project' | 'part' {
  return kind === 'genericHours' || !hasPartRows ? 'project' : 'part';
}

const overlap = (a: string, b: string): boolean => a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a));
const singular = (name: string): string => (name.length > 4 && name.endsWith('S') ? name.slice(0, -1) : name);

/** The expense category a name designates: the same name, else the first one whose name holds it or is held by it. */
export function suggestExpenseCategory(name: string, setup: Pick<TypeSeedSetup, 'categories' | 'other'>): string {
  const wanted = name.trim().toUpperCase().replace(/[ -]/g, '_');
  if (wanted === '') return '';
  return setup.categories.find((known) => known === wanted)
    ?? setup.categories.find((known) => known !== setup.other && (overlap(wanted, known) || overlap(wanted, singular(known)))) ?? '';
}

/** The expense category of the type: the one its column names, else the one of its cost; none for an attribute. */
export function seedCategory(category: string, cost: string, setup: TypeSeedSetup): string {
  const own = cost.trim().toUpperCase();
  if (own === setup.silentCost.toUpperCase()) return '';
  return suggestExpenseCategory(category, setup) || (Object.entries(setup.byCost).find(([known]) => known.toUpperCase() === own)?.[1] ?? '');
}

const alphaNumeric = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** The stage named like the expense category, spaces, underscores and case aside; else the "no stage" of the pack. */
export function seedStage(expenseCategory: string, stages: ReadonlyArray<{ id: string; name: string }>, setup: Pick<TypeSeedSetup, 'noStage'>): string {
  const wanted = alphaNumeric(expenseCategory);
  if (wanted === '') return setup.noStage;
  const found = stages.find((stage) => stage.id.trim() !== '' && alphaNumeric(stage.name) === wanted);
  return found ? found.id.trim().toUpperCase() : setup.noStage;
}

// ───────────── The attribute columns of an estimate: which field a title feeds. R-IMP-48, C-IMP-23 ─────────────

export interface AttributeTarget { entity: string; field: string; number?: boolean }

export interface AttributeSetup {
  /** Spellings replaced before the words are read ("P/N" -> " PN "). */
  spellings: Array<[string, string]>;
  /** Words that say nothing ("OF", "NUMBER", "Y", "N"). */
  dropped: string[];
  /** Word -> the word it stands for ("HARDWARE" -> "HW"). */
  canonical: Record<string, string>;
  /** Signature of a title -> the field it feeds. */
  targets: Record<string, AttributeTarget>;
}

/** The words of a title that count, each once, in alphabetical order: two titles with the same signature name the same thing. */
export function titleSignature(title: string, setup: Pick<AttributeSetup, 'spellings' | 'dropped' | 'canonical'>): string {
  let cleaned = title.toUpperCase();
  for (const [spelling, word] of setup.spellings) cleaned = cleaned.split(spelling).join(word);
  const words = new Set<string>();
  for (const piece of cleaned.replace(/[^A-Z0-9]/g, ' ').split(' ')) {
    const word = setup.canonical[piece] ?? piece;
    if (word !== '' && !setup.dropped.includes(piece)) words.add(word);
  }
  return [...words].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(' ');
}

/** The field an attribute column feeds, by its title; undefined when the workspace has no field for it. */
export function attributeTarget(title: string, setup: AttributeSetup): AttributeTarget | undefined {
  const signature = titleSignature(title, setup);
  return Object.prototype.hasOwnProperty.call(setup.targets, signature) ? setup.targets[signature] : undefined;
}
