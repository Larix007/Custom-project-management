// What the history panel and the undo keys decide apart from the screen.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { KERNEL_ENTITIES, LIST_VALUE_DEF } from '../../../src/domain/model/kernel';
import type { EntityDef, FieldDef } from '../../../src/domain/model/schema';
import {
  countsText, exactTime, HISTORY_KEY_COMMANDS, keepsNativeUndo, namedDef, noteToAdopt, shownValue, toastsWrite, whenText, type ValueContext,
} from '../../../src/ui/shell/history-model';
import { SHELL_TEXTS } from '../../../src/ui/shell/texts';

const translator = (locale: 'fr' | 'en') => {
  const i18n = createI18n({ locale, extra: SHELL_TEXTS });
  return (key: string, params?: Record<string, unknown>): string => i18n.t(key, params);
};

describe('Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z everywhere', () => {
  it('are the keys of the history commands', () => {
    expect(HISTORY_KEY_COMMANDS).toEqual(['core.undo', 'core.redo', 'core.redoAlt']);
  });

  it('stay with a text box only while it holds text being typed', () => {
    // Outside a text box: a grid cell after its commit, a button, the page.
    expect(keepsNativeUndo({ typing: false, edited: false, empty: true })).toBe(false);
    expect(keepsNativeUndo({ typing: false, edited: true, empty: false })).toBe(false);
    // A field merely focused, or emptied (the "add a row" box after Enter): the gesture is undone.
    expect(keepsNativeUndo({ typing: true, edited: false, empty: false })).toBe(false);
    expect(keepsNativeUndo({ typing: true, edited: true, empty: true })).toBe(false);
    // Text being typed keeps the undo of the text.
    expect(keepsNativeUndo({ typing: true, edited: true, empty: false })).toBe(true);
  });
});

describe('the note that offers "Undo" after a write', () => {
  const gesture = { label: 'Edit' };

  it('is raised for the journaled gestures of the user only', () => {
    expect(toastsWrite({ kind: 'tx', historyId: 'h1', gesture })).toBe(true);
    expect(toastsWrite({ kind: 'delete', historyId: 'h1', gesture })).toBe(true);
    expect(toastsWrite({ kind: 'restore', historyId: 'h1', gesture })).toBe(true);
    expect(toastsWrite({ kind: 'history', historyId: 'h1', gesture })).toBe(true);
    // Not journaled (inside a group, a technical table), the application's own entries, the steps of the history themselves.
    expect(toastsWrite({ kind: 'tx', gesture })).toBe(false);
    expect(toastsWrite({ kind: 'tx', historyId: 'h1', gesture: { label: 'Delivered data', system: true } })).toBe(false);
    expect(toastsWrite({ kind: 'undo', historyId: 'h1', gesture })).toBe(false);
    expect(toastsWrite({ kind: 'redo', historyId: 'h1', gesture })).toBe(false);
    expect(toastsWrite({ kind: 'load', historyId: 'h1', gesture })).toBe(false);
  });

  it('completes the note the screen raised itself, and adds none when a way back is already offered', () => {
    const before = { id: 3, text: 'Earlier' };
    const own = { id: 5, text: 'Task created.' };
    const warning = { id: 6, text: 'Careful', level: 'warning' as const };
    const withAction = { id: 7, text: '3 deleted', action: { label: 'Undo' } };
    // Nothing was said: the write is told by its own label.
    expect(noteToAdopt([before], 3)).toBeUndefined();
    expect(noteToAdopt([], 0)).toBeUndefined();
    // The screen said it in its own words: that note gets the way back.
    expect(noteToAdopt([before, own], 3)).toBe(own);
    // A warning is not the success of the gesture.
    expect(noteToAdopt([before, warning], 3)).toBeUndefined();
    expect(noteToAdopt([before, own, warning], 3)).toBe(own);
    expect(noteToAdopt([before, own, withAction], 3)).toBe('none');
  });
});

describe('texts of a line of the history', () => {
  it('says when in the language of the interface, and the day itself beyond a week', () => {
    const now = '2026-03-10T12:00:00Z';
    const fr = translator('fr');
    const en = translator('en');
    expect(whenText(fr, '2026-03-10T11:59:50Z', now)).toBe('à l’instant');
    expect(whenText(fr, '2026-03-10T11:59:00Z', now)).toBe('il y a 1 minute');
    expect(whenText(fr, '2026-03-10T11:15:00Z', now)).toBe('il y a 45 minutes');
    expect(whenText(fr, '2026-03-10T09:00:00Z', now)).toBe('il y a 3 heures');
    expect(whenText(fr, '2026-03-08T12:00:00Z', now)).toBe('il y a 2 jours');
    expect(whenText(en, '2026-03-10T11:00:00Z', now)).toBe('1 hour ago');
    expect(whenText(en, '2026-03-09T11:00:00Z', now)).toBe('1 day ago');
    expect(whenText(en, '2026-01-02T08:00:00Z', now)).toBe('2026-01-02');
  });

  it('gives the exact instant in the time of the user', () => {
    const at = '2026-11-07T14:05:09Z';
    const local = new Date(at);
    const pad = (value: number): string => String(value).padStart(2, '0');
    expect(exactTime(at)).toBe(`${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())} ${pad(local.getHours())}:${pad(local.getMinutes())}:${pad(local.getSeconds())}`);
    expect(exactTime(at)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:09$/);
    expect(exactTime('not a date')).toBe('not a date');
  });

  it('counts the records by kind', () => {
    expect(countsText({ counts: [{ entity: 'task', label: 'Tâches', count: 2 }, { entity: 'project', label: 'Projet', count: 1 }] })).toBe('2 Tâches, 1 Projet');
    expect(countsText({ counts: [] })).toBe('');
  });

  it('shows a value as the grids do: lists by label, references by title, nothing as "(empty)"', () => {
    const ctx: ValueContext = {
      empty: '(vide)', yes: 'Oui', no: 'Non', group: ' ',
      refLabel: (field, id) => `${field.ref}:${id}`,
      lists: { label: (list: string, value: unknown) => `${list}/${String(value)}`, resolve: () => undefined, def: () => undefined } as unknown as ValueContext['lists'],
    };
    const field = (kind: FieldDef['kind'], extra: Partial<FieldDef> = {}): FieldDef => ({ key: 'f', label: 'F', kind, ...extra });
    expect(shownValue(field('text'), undefined, ctx)).toBe('(vide)');
    expect(shownValue(field('text'), '', ctx)).toBe('(vide)');
    expect(shownValue(field('multilist'), [], ctx)).toBe('(vide)');
    expect(shownValue(field('text'), 'Hello', ctx)).toBe('Hello');
    expect(shownValue(field('bool'), false, ctx)).toBe('Non');
    expect(shownValue(field('money'), 123456, ctx)).toBe('1 234.56');
    expect(shownValue(field('list', { list: 'STATUS' }), 'DONE', ctx)).toBe('STATUS/DONE');
    expect(shownValue(field('ref', { ref: 'person' }), 'p1', ctx)).toBe('person:p1');
    expect(shownValue(field('multiref', { ref: 'person' }), ['p1', 'p2'], ctx)).toBe('person:p1; person:p2');
    // A field the schema no longer has: the stored value as it is.
    expect(shownValue(undefined, 'raw', ctx)).toBe('raw');
    expect(shownValue(undefined, { a: 1 }, ctx)).toBe('{"a":1}');
  });
});

describe('the records of the application itself in the history', () => {
  it('are named in the language of the interface, with their fields', () => {
    // Given the list values, as the kernel declares them (in English)
    const french = namedDef(LIST_VALUE_DEF, translator('fr'));
    // Then the French panel reads "Valeur de liste", "Libellé", ...
    expect(french?.label).toBe('Valeur de liste');
    expect(french?.labelPlural).toBe('Valeurs de liste');
    expect(french?.fields.find((field) => field.key === 'label')?.label).toBe('Libellé');
    expect(namedDef(LIST_VALUE_DEF, translator('en'))?.labelPlural).toBe('List values');
  });

  it('have a name in both languages for every kind and every field', () => {
    for (const locale of ['fr', 'en'] as const) {
      const t = translator(locale);
      for (const def of KERNEL_ENTITIES) {
        expect(t(`kernel.${def.key}.one`)).not.toBe(`kernel.${def.key}.one`);
        expect(t(`kernel.${def.key}.many`)).not.toBe(`kernel.${def.key}.many`);
        for (const field of def.fields) expect([field.key, t(`kernel.field.${field.key}`) !== `kernel.field.${field.key}`]).toEqual([field.key, true]);
      }
    }
  });

  it('leaves the kinds of the pack under the names the pack and the workspace gave them', () => {
    const task: EntityDef = { key: 'task', label: 'Tâche', labelPlural: 'Tâches', class: 'work', removal: 'soft', undo: true, fields: [{ key: 'name', label: 'Titre', kind: 'text' }] };
    expect(namedDef(task, translator('en'))).toBe(task);
    expect(namedDef(undefined, translator('fr'))).toBeUndefined();
  });
});
