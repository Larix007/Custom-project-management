// The choices offered by a list or a reference field of a form. A value the
// record already carries is always among them, even when the list no longer
// offers it or the record it points to is gone: it is shown, marked, and
// kept unless the user changes it (R-CFG-46, R-APP-68).
import type { ListService } from '../../../application/ports/services';
import type { RefOption } from '../../../domain/records/entry';
import { listKey } from '../../../domain/util/text';
import type { Choice } from '../choices';

/** The active values of a list, plus the values held that are no longer offered. */
export function listChoices(lists: Pick<ListService, 'offered' | 'label'>, listId: string, held: unknown, heldNote?: string): Choice[] {
  const offered = lists.offered(listId);
  const choices: Choice[] = offered.map((value) => ({ value: value.value, label: value.label ?? value.value, color: value.color }));
  const known = new Set(choices.map((choice) => listKey(choice.value)));
  for (const item of Array.isArray(held) ? held : [held]) {
    if (item === null || item === undefined || item === '') continue;
    const value = String(item);
    if (known.has(listKey(value))) continue;
    known.add(listKey(value));
    choices.push({ value, label: lists.label(listId, value), held: true, note: heldNote });
  }
  return choices;
}

/** C-SCH-60: what is said of a record held that is no longer offered; a pack words it per entity (`kit.heldNote.<entity>`: "(not in the parts list)"). */
export function heldNoteOf(t: (key: string) => string, entity: string | undefined): string {
  const key = `kit.heldNote.${entity ?? ''}`;
  const worded = entity ? t(key) : key;
  return worded === key ? t('kit.heldNote') : worded;
}

/** What tells a choice from another beside its label: the code the record is known by, when the label does not hold it already - never a technical identifier. */
function keyNote({ id, label, keys = [] }: RefOption): string | undefined {
  const said = keys.filter((key) => !label.toLowerCase().includes(key.toLowerCase()));
  return said.find((key) => key !== id) ?? said.find((key) => /^[A-Z][A-Z0-9_.-]*$/.test(key));
}

/** The records a reference may hold, plus the one held when it is no longer among them. */
export function refChoices(options: readonly RefOption[], held: unknown, heldLabel: (id: string) => string, heldNote?: string): Choice[] {
  const choices: Choice[] = options.map((option) => ({ value: option.id, label: option.label, note: keyNote(option) }));
  const known = new Set(choices.map((choice) => choice.value));
  for (const item of Array.isArray(held) ? held : [held]) {
    if (typeof item !== 'string' || item.length === 0 || known.has(item)) continue;
    known.add(item);
    choices.push({ value: item, label: heldLabel(item), held: true, note: heldNote });
  }
  return choices;
}
