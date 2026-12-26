// Choices of a select or of a cell editor, and how they are searched.
import { foldText } from '../../domain/records/listing';

export interface Choice {
  value: string;
  label: string;
  /** Small text after the label ("inactive", a code). */
  note?: string;
  /** Carried by the record but no longer offered: shown, selected and kept (R-CFG-46). */
  held?: boolean;
  /** Colour of the pack for this value (dot). */
  color?: string;
}

/** The choices whose label, value or note contain every word typed; case and accents aside. */
export function filterChoices(choices: readonly Choice[], query: string): Choice[] {
  const words = foldText(query).split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return choices.slice();
  const scored: { choice: Choice; rank: number; index: number }[] = [];
  choices.forEach((choice, index) => {
    const label = foldText(choice.label);
    const hay = `${label}\u0001${foldText(choice.value)}\u0001${foldText(choice.note ?? '')}`;
    if (!words.every((word) => hay.includes(word))) return;
    // A label that starts with what was typed comes first.
    scored.push({ choice, rank: label.startsWith(words[0]!) ? 0 : 1, index });
  });
  return scored.sort((a, b) => a.rank - b.rank || a.index - b.index).map((item) => item.choice);
}

/** What a list may add to: a record that is not in it yet, by the text searched. */
export interface NewChoice {
  /** Adds it; the value to pick, or why it cannot be added. */
  add(text: string): { value: string } | { problem: string };
}

/** The text a list offers to add: what was searched, unless a choice already bears that name. */
export function textToAdd(choices: readonly Choice[], query: string): string | undefined {
  const text = query.trim();
  return text === '' || choices.some((choice) => foldText(choice.label) === foldText(text)) ? undefined : text;
}

/** The label of a value among the choices; the value itself when it is not among them. */
export function choiceLabel(choices: readonly Choice[], value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return choices.find((choice) => choice.value === value)?.label ?? value;
}

/** Index of the next choice from `from` in a direction, wrapping around; -1 for an empty list. */
export function stepIndex(count: number, from: number, delta: number): number {
  if (count <= 0) return -1;
  if (from < 0) return delta > 0 ? 0 : count - 1;
  return (from + delta + count) % count;
}

/** The name assistive technologies read for a control: "Statut (obligatoire)" when a value must be given. */
export function requiredName(label: string | undefined, required: boolean | undefined, t: (key: string) => string): string | undefined {
  return label !== undefined && required ? `${label} (${t('form.required')})` : label;
}

/**
 * F-APP-39: where a key moves in a list of `count` items (a menu, a row of tabs), the active one being `from`: the arrows of
 * its direction wrap around, Home and End go to the ends. Null when the key is not one of the list.
 */
export function listKeyIndex(key: string, count: number, from: number, direction: 'vertical' | 'horizontal'): number | null {
  if (count <= 0) return null;
  const [back, on] = direction === 'vertical' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  if (key === on) return stepIndex(count, from, 1);
  if (key === back) return stepIndex(count, from, -1);
  if (key === 'Home') return 0;
  return key === 'End' ? count - 1 : null;
}

/** The next item whose label starts with the letter typed, after the active one; null when none does. */
export function letterIndex(labels: readonly string[], letter: string, from: number): number | null {
  const wanted = foldText(letter);
  if (wanted.trim() === '') return null;
  for (let step = 1; step <= labels.length; step++) {
    const index = (from + step) % labels.length;
    if (foldText(labels[index] ?? '').startsWith(wanted)) return index;
  }
  return null;
}
