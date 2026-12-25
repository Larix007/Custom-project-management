// PREFERENCES-RAW-CODES-NOT-VALIDATED: the preferences of the Gantt of the generic pack are picked among choices;
// a value that is none of them is refused, whoever writes it, and the chart still saves its own settings.
import { describe, expect, it } from 'vitest';
import { saveGanttSettings } from '../../src/application/gantt/settings';
import { fitsChoices, settingChoices, settingParts, settingSeparator } from '../../src/domain/model/preferences';
import { GANTT_SETTINGS } from '../../src/packs/generic/gantt';
import { genericFixture } from '../application/work/support';

const def = (key: string) => GANTT_SETTINGS.find((setting) => setting.key === key)!;

describe('the Gantt preferences of the generic pack', () => {
  it('PREFERENCES-RAW-CODES-NOT-VALIDATED the scale, the critical path and the rows drawn are choices with a label; several rows are picked together', () => {
    expect(settingChoices(def('ganttScale'))!.map((choice) => choice.value)).toEqual(['DAYS', 'WEEKS', 'MONTHS', 'QUARTERS', 'YEARS']);
    expect(settingChoices(def('ganttCritical'))!.map((choice) => choice.value)).toEqual(['SHOWN', 'HIDDEN']);
    expect(settingChoices(def('ganttLevels'))!.every((choice) => choice.label !== choice.value)).toBe(true);
    expect(settingSeparator(def('ganttLevels'))).toBe('|');
    expect(settingSeparator(def('ganttScale'))).toBeUndefined();
    expect(settingParts(def('ganttLevels'), 'ROOT|ITEM| STAGES')).toEqual(['ROOT', 'ITEM', 'STAGES']);
    expect(fitsChoices(def('ganttLevels'), 'ROOT|ITEM')).toBe(true);
    expect(fitsChoices(def('ganttLevels'), 'ROOT|NOPE')).toBe(false);
    expect(fitsChoices(def('ganttScale'), 'WEEKS')).toBe(true);
    expect(fitsChoices(def('ganttScale'), 'weeks')).toBe(false);
    expect(fitsChoices(def('ganttScope'), 'anything')).toBe(true);
  });

  it('PREFERENCES-RAW-CODES-NOT-VALIDATED an unknown code is refused and nothing is stored; a choice is stored; the chart saves its own settings', async () => {
    const f = await genericFixture();
    const { settings } = f.ws;
    for (const [key, wrong] of [['ganttScale', 'FORTNIGHTS'], ['ganttCritical', 'MAYBE'], ['ganttLevels', 'ROOT|EVERYTHING']] as const) {
      const refused = settings.set(key, wrong);
      expect(refused.ok, key).toBe(false);
      expect(refused.ok ? '' : refused.refusal.code).toBe('INVALID_VALUE');
      expect(settings.isStored(key), key).toBe(false);
    }
    expect(settings.set('ganttScale', 'MONTHS').ok).toBe(true);
    expect(settings.set('ganttLevels', 'ROOT|ITEM|MARKERS').ok).toBe(true);
    expect(settings.get('ganttLevels')).toBe('ROOT|ITEM|MARKERS');
    // The dialog of the chart writes the same settings, in the words the choices hold.
    const saved = saveGanttSettings(f.ws, { scale: 'quarter', critical: false, levels: { root: true, line: false, item: true, stages: true, markers: false, subItems: true } }, 'Gantt settings');
    expect(saved.ok ? '' : saved.refusal.message).toBe('');
    expect(settings.get('ganttScale')).toBe('QUARTERS');
    expect(settings.get('ganttCritical')).toBe('HIDDEN');
    expect(fitsChoices(def('ganttLevels'), settings.get('ganttLevels'))).toBe(true);
  });
});
