import { describe, expect, it } from 'vitest';
import { nextPane } from '../../../src/ui/shell/panes';
import { choiceLabel, filterChoices, letterIndex, listKeyIndex, requiredName, stepIndex } from '../../../src/ui/kit/choices';
import { KIT_TEXTS } from '../../../src/ui/kit/texts';
import { boundedLines, messageChannel, noteText } from '../../../src/ui/kit/notify-rules';
import { placePanel } from '../../../src/ui/kit/place';

describe('message channels (R-APP-39)', () => {
  it('a short message or question goes to a dialog', () => {
    expect(messageChannel('message', 'Saved.')).toBe('dialog');
    expect(messageChannel('question', 'Delete the 2 selected rows?')).toBe('dialog');
  });
  it('a question of more than 8 lines or 400 characters, a message of more than 1000 characters go to the report window', () => {
    expect(messageChannel('question', Array(9).fill('line').join('\n'))).toBe('report');
    expect(messageChannel('question', Array(8).fill('line').join('\n'))).toBe('dialog');
    expect(messageChannel('question', 'x'.repeat(401))).toBe('report');
    expect(messageChannel('message', 'x'.repeat(1000))).toBe('dialog');
    expect(messageChannel('message', 'x'.repeat(1001))).toBe('report');
  });
  it('a discreet note is one line cut at 250 characters', () => {
    expect(noteText('Done.\n  2 rows.')).toBe('Done. 2 rows.');
    expect(noteText('x'.repeat(300))).toHaveLength(250);
    expect(noteText('x'.repeat(300)).endsWith('…')).toBe(true);
  });
  it('bounds a list of examples with "and N more"', () => {
    expect(boundedLines(['a', 'b', 'c', 'd'], 2, (n) => `… and ${n} more`)).toEqual(['a', 'b', '… and 2 more']);
    expect(boundedLines(['a'], 2, (n) => `${n}`)).toEqual(['a']);
  });
});

describe('choices', () => {
  const choices = [
    { value: 'OPEN', label: 'Ouvert' }, { value: 'IN_PROGRESS', label: 'En cours' },
    { value: 'DONE', label: 'Terminé', note: 'fermé' }, { value: 'LEGACY', label: 'Hérité', held: true },
  ];
  it('searches the label, the value and the note, case and accents aside, prefix matches first', () => {
    expect(filterChoices(choices, 'termine').map((c) => c.value)).toEqual(['DONE']);
    expect(filterChoices(choices, 'ferme').map((c) => c.value)).toEqual(['DONE']);
    expect(filterChoices(choices, 'e').map((c) => c.value)).toEqual(['IN_PROGRESS', 'OPEN', 'DONE', 'LEGACY']);
    expect(filterChoices(choices, '')).toHaveLength(4);
    expect(filterChoices(choices, 'zzz')).toEqual([]);
  });
  it('labels a value, the value itself when it is not among the choices', () => {
    expect(choiceLabel(choices, 'DONE')).toBe('Terminé');
    expect(choiceLabel(choices, 'GONE')).toBe('GONE');
    expect(choiceLabel(choices, null)).toBe('');
  });
  it('steps through a list and wraps around', () => {
    expect(stepIndex(3, 2, 1)).toBe(0);
    expect(stepIndex(3, 0, -1)).toBe(2);
    expect(stepIndex(3, -1, 1)).toBe(0);
    expect(stepIndex(0, 0, 1)).toBe(-1);
  });
});

describe('a control that must be filled', () => {
  it('says so in the name assistive technologies read: the star of the label is only seen', () => {
    const t = (key: string): string => KIT_TEXTS.fr[key] ?? key;
    expect(requiredName('Statut', true, t)).toBe('Statut (obligatoire)');
    expect(requiredName('Status', true, (key) => KIT_TEXTS.en[key] ?? key)).toBe('Status (required)');
    // A control that may stay empty, or that has no name of its own, is left as it is
    expect(requiredName('Statut', false, t)).toBe('Statut');
    expect(requiredName('Statut', undefined, t)).toBe('Statut');
    expect(requiredName(undefined, true, t)).toBeUndefined();
  });
});

describe('placement of a floating panel', () => {
  const viewport = { width: 1000, height: 600 };
  it('opens under its anchor, aligned on its left edge', () => {
    expect(placePanel({ left: 100, top: 50, right: 200, bottom: 80 }, { width: 240, height: 200 }, viewport)).toEqual({ left: 100, top: 84 });
  });
  it('flips above when there is no room below, and stays inside the window', () => {
    expect(placePanel({ left: 900, top: 500, right: 980, bottom: 530 }, { width: 240, height: 200 }, viewport))
      .toEqual({ left: 1000 - 240 - 8, top: 500 - 4 - 200 });
    expect(placePanel({ left: 900, top: 500, right: 980, bottom: 530 }, { width: 240, height: 200 }, viewport, 'end').left).toBe(740);
  });
});

describe('the keyboard of menus, tabs and parts of the window (F-APP-39)', () => {
  it('F-APP-39 the arrows of the list wrap around, Home and End reach its ends, the other keys are left alone', () => {
    expect(listKeyIndex('ArrowDown', 3, 2, 'vertical')).toBe(0);
    expect(listKeyIndex('ArrowUp', 3, 0, 'vertical')).toBe(2);
    expect(listKeyIndex('End', 3, 0, 'vertical')).toBe(2);
    expect(listKeyIndex('Home', 3, 2, 'horizontal')).toBe(0);
    expect(listKeyIndex('ArrowRight', 3, 0, 'horizontal')).toBe(1);
    expect(listKeyIndex('ArrowDown', 3, 0, 'horizontal')).toBeNull();
    expect(listKeyIndex('Home', 0, -1, 'vertical')).toBeNull();
  });

  it('F-APP-39 a letter goes to the next line of the menu that starts with it, accents and case aside', () => {
    const labels = ['Edit', 'Delete', 'Éditer', 'Export'];
    expect(letterIndex(labels, 'e', 0)).toBe(2);
    expect(letterIndex(labels, 'D', 2)).toBe(1);
    expect(letterIndex(labels, 'z', 0)).toBeNull();
  });

  it('F-APP-39 F6 goes from one part of the window to the next, from the innermost one that holds the focus', () => {
    expect(nextPane([true, false, false], 1)).toBe(1);
    expect(nextPane([true, false, false], -1)).toBe(2);
    expect(nextPane([false, true, true, false], 1)).toBe(3);
    expect(nextPane([false, false], 1)).toBe(0);
    expect(nextPane([], 1)).toBe(-1);
  });
});
