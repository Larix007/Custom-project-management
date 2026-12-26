// The rules of the Gantt chart ported from the Tracker, with its oracles:
// Tst_GanttBar (bars, urgency, spans, type order, milestone states, colours,
// levels, texts) and Tst_GanttBaseline (widen, note). The Tracker's words are
// the labels of its pack over the texts of the engine.
import { describe, expect, it } from 'vitest';
import { GANTT_TEXTS } from '../../../src/application/gantt/texts';
import { bySeverity, gateMarkers, markerSeverity, markerState, markerStateKey, requiredCodes, templateMarkers } from '../../../src/domain/gantt/markers';
import { DEFAULT_GANTT_OPTIONS, readGanttOptions } from '../../../src/domain/gantt/options';
import { effective, levelsText, parseLevels, readGanttState, readSettings, scaleOfWord, scaleWord, writeGanttState } from '../../../src/domain/gantt/settings';
import { addToSpan, colorOr, compareTypes, extentOf, groupAt, hasSpan, newSpans, segmentsOf, stageLabel } from '../../../src/domain/gantt/spans';
import { hexToRgb, rgbText, textColorOn } from '../../../src/domain/util/colors';
import { baselineNote, infoLine, legendText, widen, type Say } from '../../../src/domain/gantt/texts';
import { describeBar } from '../../../src/domain/planning/gantt';
import { toSerial, type IsoDate } from '../../../src/domain/util/dates';
import { fillTemplate } from '../../../src/domain/util/text';
import { ganttFeature, ganttLabels } from '../../../src/packs/tracker/features/gantt';

const d = toSerial;
const tracker = readGanttOptions(ganttFeature);
const say: Say = (key, params) => fillTemplate(ganttLabels[key] ?? GANTT_TEXTS.en[key] ?? key, params ?? {});
const asOf = d('2026-11-07');
const bar = (end: string | null, lead: number | null, more: { done?: boolean; cancelled?: boolean } = {}) =>
  describeBar({ done: more.done === true, cancelled: more.cancelled === true, end: end ? d(end as IsoDate) : 0, lead, today: asOf, nearDays: 14 });

describe('bars (Tst_GanttBar.TestBarOfOpenActivity, TestBarOfClosedActivity, TestMilestoneAndNoDate)', () => {
  it('R-PLN-41 draws an open item from its end minus its lead time to its end', () => {
    expect(bar('2026-12-31', 30)).toEqual({ kind: 'bar', state: 'normal', start: d('2026-12-01'), end: d('2026-12-31') });
    // No lead time left: a bar of one day.
    expect(bar('2026-11-10', 0)).toEqual({ kind: 'bar', state: 'near', start: d('2026-11-10'), end: d('2026-11-10') });
  });

  it('R-PLN-41 ends a completed item on the day it was completed, a cancelled one without that date on its forecast', () => {
    expect(bar('2026-10-05', 4, { done: true })).toEqual({ kind: 'bar', state: 'completed', start: d('2026-10-01'), end: d('2026-10-05') });
    expect(bar('2026-12-31', 30, { cancelled: true }).state).toBe('cancelled');
  });

  it('R-PLN-41 marks an item without lead time as a milestone, and draws nothing without an end date', () => {
    expect(bar('2026-11-01', null)).toEqual({ kind: 'milestone', state: 'overdue', start: d('2026-11-01'), end: d('2026-11-01') });
    expect(bar(null, 5)).toEqual({ kind: 'none', state: 'normal', start: 0, end: 0 });
  });

  it('R-PLN-42, C-PLN-34, C-PLN-35 reads the urgency of an open item: overdue before today, near within 14 days, bounds included (TestUrgency)', () => {
    const state = (offset: number): string => describeBar({ done: false, cancelled: false, end: asOf + offset, lead: null, today: asOf, nearDays: 14 }).state;
    expect([state(-1), state(0), state(14), state(15)]).toEqual(['overdue', 'near', 'near', 'normal']);
    // The threshold is configuration.
    expect(describeBar({ done: false, cancelled: false, end: asOf + 15, lead: null, today: asOf, nearDays: 30 }).state).toBe('near');
  });
});

describe('spans of the summary rows (Tst_GanttBar.TestSpans)', () => {
  const spans = newSpans(3);
  addToSpan(spans, 1, 100, 120);
  addToSpan(spans, 1, 90, 110);
  addToSpan(spans, 3, 115, 140);
  addToSpan(spans, 0, 80, 95);
  addToSpan(spans, 7, 1, 999);

  it('R-PLN-48 keeps the envelope of each stage and ignores an unknown rank', () => {
    expect([spans.starts[1], spans.ends[1]]).toEqual([90, 120]);
    expect(hasSpan(spans, 2)).toBe(false);
    expect(hasSpan(spans, 3)).toBe(true);
    expect(extentOf(spans)).toEqual({ start: 80, end: 140 });
  });

  it('R-PLN-48 colours a period by the most advanced stage that overlaps it', () => {
    expect(groupAt(spans, 112, 119)).toBe(3);
    expect(groupAt(spans, 96, 100)).toBe(1);
    expect(groupAt(spans, 80, 85)).toBe(0);
    expect(groupAt(spans, 141, 150)).toBe(-1);
  });

  it('R-PLN-48 cuts a summary bar into segments on the continuous axis, the most advanced stage on top', () => {
    const segments = segmentsOf(spans);
    expect(segments[0]).toEqual({ rank: 0, start: 80, end: 89 });
    expect(segments[segments.length - 1]).toEqual({ rank: 3, start: 115, end: 140 });
    // No day is drawn twice and none is lost.
    expect(segments.reduce((sum, segment) => sum + segment.end - segment.start + 1, 0)).toBe(61);
  });

  it('R-PLN-45 names a stage, "(no stage)" for none or an unnamed one', () => {
    expect(stageLabel(2, 'Project Launch', say('gantt.noStage'))).toBe('Project Launch');
    expect(stageLabel(0, 'x', say('gantt.noStage'))).toBe('(no stage)');
    expect(stageLabel(3, ' ', say('gantt.noStage'))).toBe('(no stage)');
  });
});

describe('order, states and colours', () => {
  it('R-PLN-44 orders the types by the catalogue, then by name, unknown ones last (TestTypeOrder)', () => {
    expect(compareTypes(true, 1, 'B', true, 2, 'A')).toBe(-1);
    expect(compareTypes(true, 3, 'A', true, 2, 'B')).toBe(1);
    expect(compareTypes(true, 2, 'a', true, 2, 'B')).toBe(-1);
    expect(compareTypes(true, 99, 'Z', false, 0, 'A')).toBe(-1);
    expect(compareTypes(false, 0, 'A', true, 99, 'Z')).toBe(1);
  });

  it('R-PLN-49, C-PLN-40 reads the state of a milestone in words and ranks them (TestGateStates)', () => {
    expect(markerStateKey('Late')).toBe('late');
    expect(markerStateKey('noMilestone')).toBe('nomilestone');
    expect(markerStateKey('No milestone')).toBe('nomilestone');
    expect(markerStateKey('Due Soon')).toBe('soon');
    expect(markerStateKey('No Closing Activity')).toBe('nomilestone');
    expect(markerStateKey('whatever')).toBeUndefined();
    const ranks = ['late', 'soon', 'open', 'done', 'undated'].map((state) => markerSeverity(markerStateKey(state)));
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
    expect(new Set(ranks.slice(0, 4)).size).toBe(4);
  });

  it('R-PLN-49 gives a milestone its state: done, late, soon within the threshold (bounds included), open', () => {
    expect(markerState(false, false, true, 10, 5, 28)).toBe('nomilestone');
    expect(markerState(true, true, true, 1, 5, 28)).toBe('done');
    expect(markerState(true, false, false, 0, 5, 28)).toBe('undated');
    expect(markerState(true, false, true, 4, 5, 28)).toBe('late');
    expect(markerState(true, false, true, 33, 5, 28)).toBe('soon');
    expect(markerState(true, false, true, 34, 5, 28)).toBe('open');
  });

  it('R-PLN-49 places the milestones of a template on the latest date of their closing type and frames a missing required type', () => {
    const known = new Set(['A', 'B', 'C']);
    const defs = [
      { id: 'M1', name: 'Kick-off', atRoot: false, closingType: 'a', required: requiredCodes('B; C') },
      { id: 'M2', name: 'Launch', atRoot: false, closingType: 'B', required: ['ZZ'] },
      { id: 'M3', name: 'Project gate', atRoot: true, closingType: 'A', required: [] },
      { id: 'M4', name: 'Unknown', atRoot: false, closingType: 'ZZ', required: [] },
      { id: 'M5', name: 'Undated', atRoot: false, closingType: 'C', required: [] },
    ];
    const scope = [{ type: 'A', closed: true, end: 100 }, { type: 'A', closed: true, end: 120 }, { type: 'B', closed: false, end: 90 }, { type: 'C', closed: false, end: 0 }];
    const marks = templateMarkers('l:x', false, defs, scope, known, 95, 28);
    expect(marks.map((mark) => [mark.id, mark.day, mark.state, mark.missing])).toEqual([['M1', 120, 'done', false], ['M2', 90, 'late', true]]);
    expect(templateMarkers('p:x', true, defs, scope, known, 95, 28).map((mark) => mark.id)).toEqual(['M3']);
    // The most severe is drawn last, above the others.
    expect(bySeverity(marks).map((mark) => mark.id)).toEqual(['M1', 'M2']);
  });

  it('R-PLN-49 places dated gates on their project: decided, late, soon, open; an undated gate is not placed', () => {
    const gates = [{ id: 'G1', name: 'Go', day: 90, closed: true }, { id: 'G2', name: 'Late', day: 94, closed: false }, { id: 'G3', name: 'Soon', day: 100, closed: false }, { id: 'G4', name: 'Far', day: 200, closed: false }, { id: 'G5', name: 'None', day: 0, closed: false }];
    expect(gateMarkers('p:1', gates, 95, 14).map((mark) => mark.state)).toEqual(['done', 'late', 'soon', 'open']);
  });

  it('C-PLN-38 reads a hexadecimal colour, falls back on a bad one, and writes white on dark, dark on light (TestColors)', () => {
    expect(hexToRgb('#1f2a44')).toEqual({ r: 31, g: 42, b: 68 });
    expect(hexToRgb('22A7D6')).toEqual({ r: 34, g: 167, b: 214 });
    expect(colorOr('#12345', '#000007')).toBe('#000007');
    expect(colorOr('#12345G', '#000007')).toBe('#000007');
    expect(textColorOn(rgbText({ r: 31, g: 42, b: 68 }), '#010101')).toBe('#ffffff');
    expect(textColorOn(rgbText({ r: 242, g: 197, b: 0 }), '#010101')).toBe('#010101');
  });

  it('C-PLN-36, C-PLN-37, C-PLN-39, C-PLN-40 delivers the colours and symbols of the Tracker, each one configuration', () => {
    const colors = DEFAULT_GANTT_OPTIONS.colors;
    expect(colors.states.overdue).toEqual({ fill: '#ffcdce', text: '#9e0000' });
    expect(colors.states.near).toEqual({ fill: '#ffffcc', text: '#706d00' });
    expect(colors.states.completed.fill).toBe('#c0e6f5');
    expect(colors.states.cancelled.fill).toBe('#d9d9d9');
    expect([colors.today, colors.baseline, colors.missing]).toEqual(['#9e0000', '#404040', '#ff8c00']);
    expect(colors.markers).toEqual({ done: '#1e5631', late: '#d92d20', soon: '#f2c500', open: '#3fae5a', other: '#eceff2' });
    expect(DEFAULT_GANTT_OPTIONS.symbols).toEqual({ milestone: '\u25C6', critical: '\u25B6', marker: '\u25B2' });
    const changed = readGanttOptions({ colors: { today: '#00FF00', states: { near: { fill: 'nope' } } }, symbols: { milestone: 'M' } });
    expect(changed.colors.today).toBe('#00ff00');
    expect(changed.colors.states.near.fill).toBe('#ffffcc');
    expect(changed.symbols.milestone).toBe('M');
  });
});

describe('settings (Tst_GanttBar.TestLevels and the scale words)', () => {
  const flags = (root: boolean, line: boolean, item: boolean, stages: boolean, markers: boolean, subItems = false) => ({ root, line, item, stages, markers, subItems });

  it('C-PLN-32 stores the levels as the words of the pack joined by "|"', () => {
    expect(levelsText(flags(true, false, true, false, true), tracker)).toBe('PROJECT|ACTIVITY|GATES');
    expect(levelsText(flags(false, false, true, false, false, true), tracker)).toBe('ACTIVITY|TASKS');
  });

  it('R-PLN-52 reads the levels whatever their case, and the three base levels when none of them reads', () => {
    expect(parseLevels('activity|tasks', tracker)).toEqual(flags(false, false, true, false, false, true));
    expect(parseLevels('part|stages', tracker)).toEqual(flags(false, true, false, true, false));
    expect(parseLevels('', tracker)).toEqual(flags(true, true, true, false, false));
    expect(parseLevels('GATES', tracker)).toEqual(flags(true, true, true, false, true));
    // The values of a list of choices read the same.
    expect(parseLevels(['PROJECT', 'STAGES'], tracker)).toEqual(flags(true, false, false, true, false));
  });

  it('C-PLN-30 reads the scale of a word, an unknown one as weeks; C-PLN-31, C-PLN-33, C-PLN-29 read the other settings', () => {
    expect(scaleOfWord(' months ', tracker)).toBe('month');
    expect(scaleOfWord('days', tracker)).toBe('week');
    for (const scale of ['week', 'month', 'quarter', 'year'] as const) expect(scaleOfWord(scaleWord(scale, tracker), tracker)).toBe(scale);
    const never = readSettings({}, tracker);
    expect(never).toMatchObject({ configured: false, all: false, scale: 'week', showClosed: false, critical: true });
    const set = readSettings({ scope: '*all*', scale: 'QUARTERS', showClosed: true, critical: 'hidden', levels: ['ACTIVITY'] }, tracker);
    expect(set).toMatchObject({ configured: true, all: true, scopeText: '', scale: 'quarter', showClosed: true, critical: false });
    expect(readSettings({ scope: 'P-100' }, tracker)).toMatchObject({ configured: true, all: false, scopeText: 'P-100' });
  });

  it('F-PLN-33 keeps with a saved view what differs from the settings, and draws the view first, then the setting', () => {
    const settings = readSettings({ scope: '*ALL*', scale: 'MONTHS' }, tracker);
    const plain = readGanttState(undefined);
    expect(writeGanttState(plain)).toEqual({});
    expect(effective(plain, settings)).toMatchObject({ all: true, scale: 'month', links: true, floats: false, critical: true });
    const state = readGanttState({ zoom: 30, levels: ['item', 'subItems'], all: false, links: false, collapsed: ['p:1', 7], split: 50, table: true });
    expect(state).toMatchObject({ zoom: 30, levels: ['item', 'subItems'], all: false, links: false, collapsed: ['p:1'], split: 160, table: true });
    expect(effective(state, settings)).toMatchObject({ all: false, scale: 'day', links: false });
    expect(readGanttState(writeGanttState(state))).toEqual(state);
    // Levels without a base level do not read: the settings decide.
    expect(readGanttState({ levels: ['stages'] }).levels).toBeUndefined();
  });
});

describe('texts (Tst_GanttBar.TestTexts, Tst_GanttBaseline.TestNote, TestWiden)', () => {
  it('R-PLN-53 writes the information line of the Tracker', () => {
    const line = infoLine({ scope: 'P1 - Alpha', scale: 'week', showClosed: false, count: 12, undated: 2, criticalWarning: '', asOf: '2026-11-07', generated: '2026-11-07 12:00' }, say);
    expect(line.startsWith('Scope: P1 - Alpha')).toBe(true);
    expect(line).toContain('Weekly');
    expect(line).toContain('Closed activities hidden');
    expect(line).toContain('12 activities, 2 without an end date (no bar)');
    expect(line).toContain('As of 2026-11-07, generated 2026-11-07 12:00');
    const cut = infoLine({ scope: 'All projects', scale: 'quarter', showClosed: true, count: 0, undated: 0, cut: { columns: 520 }, criticalWarning: 'loop', asOf: '2026-11-07', generated: '2026-11-07 12:00' }, say);
    expect(cut).toContain('Quarterly');
    expect(cut).toContain('No activity in this scope.');
    expect(cut).toContain('Axis cut after 520 columns');
    expect(cut).toContain('Critical path not shown: loop');
    expect(cut.split('  |  ')).toHaveLength(7);
  });

  it('R-PLN-53 names the critical path and the milestones in the legend only when they are drawn', () => {
    const base = { nearDays: 14, milestone: 'M', critical: 'C', marker: 'G' };
    const plain = legendText({ ...base, showsCritical: false, showsMarkers: false }, say);
    expect(plain).toBe('Red overdue, yellow within 14 days, blue completed, grey cancelled, M no lead time, red line today');
    const full = legendText({ ...base, showsCritical: true, showsMarkers: true }, say);
    expect(full).toContain('C critical path');
    expect(full).toContain("G Milestone (its state's colour; orange border: required missing)");
  });

  it('R-PLN-51 notes the baselines shown, one per project', () => {
    expect(baselineNote([], [], say)).toBe('');
    expect(baselineNote(['P1'], ['Version 2 - Name (2026-11-01)'], say)).toBe('Baseline (dark line under the bars): P1 Version 2 - Name (2026-11-01)');
    expect(baselineNote(['P1', 'P2'], ['Version 2 - Name (2026-11-01)', 'Version 1 - Plan (2026-10-01) - Altered'], say))
      .toBe('Baselines (dark line under the bars): P1 Version 2 - Name (2026-11-01); P2 Version 1 - Plan (2026-10-01) - Altered');
    expect(baselineNote(['P1', 'P2'], ['one'], say)).toBe('');
  });

  it('R-PLN-51 widens the axis with the spans of the baseline', () => {
    let extent = widen(null, 46010, 46020);
    expect(extent).toEqual({ start: 46010, end: 46020 });
    extent = widen(extent, 46000, 46015);
    expect(extent).toEqual({ start: 46000, end: 46020 });
    expect(widen(extent, 46012, 46030)).toEqual({ start: 46000, end: 46030 });
  });

  it('says every text of the chart in both languages, the refusals included', () => {
    expect(Object.keys(GANTT_TEXTS.fr).sort()).toEqual(Object.keys(GANTT_TEXTS.en).sort());
    for (const key of Object.keys(ganttLabels)) expect(GANTT_TEXTS.en[key], key).toBeDefined();
  });
});
