import { describe, expect, it } from 'vitest';
import { createActivityLog, LOG_KEY, LOG_NAME, LOG_OLD_KEY } from '../../../src/application/maintenance/log';
import { memoryOfTest } from '../../support/workspace';

const clockOf = () => {
  let second = 0;
  return () => `2026-03-02T08:00:${String(second++).padStart(2, '0')}`;
};

describe('activity log of the device (App_Log)', () => {
  it('R-APP-40 F-APP-25 an operation and an error are written as lines, read back and filtered', () => {
    const memory = memoryOfTest();
    const log = createActivityLog({ memory, clock: clockOf() });
    log.write('Workspace opened', 'INFO', 'open');
    log.write('Error 9 in Gantt: Out of range', 'ERROR', 'Gantt');
    log.write('=cmd', 'WARN');
    expect(memory.get(LOG_KEY)).toBe(
      '2026-03-02T08:00:00  INFO  [open] Workspace opened\n2026-03-02T08:00:01  ERROR  [Gantt] Error 9 in Gantt: Out of range\n2026-03-02T08:00:02  WARN   =cmd',
    );
    expect(log.entries({ levels: ['ERROR'] }).map((entry) => entry.source)).toEqual(['Gantt']);
    expect(log.entries({ text: 'opened' })).toHaveLength(1);
    expect(log.size()).toBe(memory.get(LOG_KEY)!.length);
  });

  it('R-APP-40 C-APP-20 the retention is read at each write: the setting applies at once', () => {
    let keep = 3;
    const log = createActivityLog({ memory: memoryOfTest(), clock: clockOf(), bounds: () => ({ maxLines: keep }) });
    for (let index = 1; index <= 5; index += 1) log.write(`m${index}`);
    expect(log.entries().map((entry) => entry.message)).toEqual(['m3', 'm4', 'm5']);
    keep = 2;
    log.write('m6');
    expect(log.entries().map((entry) => entry.message)).toEqual(['m5', 'm6']);
  });

  it('R-APP-40 C-APP-19 C-APP-18 a full journal becomes the older lines; the export gives them first; the tail names the log', () => {
    const memory = memoryOfTest();
    const log = createActivityLog({ memory, clock: clockOf(), bounds: () => ({ maxBytes: 60 }) });
    log.write('first line of the journal that is long enough');
    log.write('second');
    expect(memory.get(LOG_OLD_KEY)).toContain('first line');
    expect(log.entries().map((entry) => entry.message)).toEqual(['second']);
    expect(log.exportText().split('\n').map((line) => line.slice(line.lastIndexOf('  ') + 2))).toEqual(['first line of the journal that is long enough', 'second']);
    expect(log.tail()).toBe(`Last 1 lines of ${LOG_NAME} (1 KB)\nOlder lines: ${LOG_NAME}.old\n\n2026-03-02T08:00:01  INFO  second\n\n-- end of log -- file: ${LOG_NAME}`);
    log.clear();
    expect(log.entries()).toEqual([]);
    expect(log.tail()).toContain('(the log is empty)');
  });

  it('F-APP-36 C-APP-23 a duration is measured always and written only when the durations are logged', () => {
    let now = 0;
    let perf = false;
    const log = createActivityLog({ memory: memoryOfTest(), clock: clockOf(), perf: () => perf, timer: () => now });
    let finish = log.measure('Gantt.Refresh');
    now = 250;
    expect(finish()).toBe(250);
    expect(log.entries()).toEqual([]);
    perf = true;
    finish = log.measure('Gantt.Refresh');
    now = 1500;
    finish();
    expect(log.entries()).toEqual([{ at: '2026-03-02T08:00:00', level: 'PERF', source: 'Gantt.Refresh', message: 'PERF Gantt.Refresh 1.250 s' }]);
  });

  it('R-APP-40 the log never raises: a memory that refuses a write loses the line, not the gesture; listeners are told of a line', () => {
    const broken = { get: () => null, set: () => { throw new Error('quota'); } };
    expect(() => createActivityLog({ memory: broken, clock: clockOf() }).write('x')).not.toThrow();
    const log = createActivityLog({ memory: memoryOfTest(), clock: clockOf() });
    let told = 0;
    const stop = log.subscribe(() => { told += 1; });
    log.write('a');
    stop();
    log.write('b');
    expect(told).toBe(1);
  });
});
