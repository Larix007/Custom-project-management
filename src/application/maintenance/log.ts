// The activity log of this device (Tracker App_Log: the text file of %TEMP%
// and the last lines kept in the workbook). It lives outside the workspace:
// writing a line never enters the history, never marks the workspace changed
// and works in read-only (R-APP-40). The retention is a setting.
import {
  appendEntry, DEFAULT_LOG_BOUNDS, filterEntries, logLine, parseLogLine, perfMessage, readTail, rotate,
  type LogBounds, type LogEntry, type LogFilter, type LogLevel, type TailTexts,
} from '../../domain/maintenance/log';
import type { Clock, DeviceMemory } from '../ports/system';

export const LOG_KEY = 'jalons.log';
export const LOG_OLD_KEY = 'jalons.log.old';
/** How the log is named to the user: the equivalent of the file of the Tracker (C-APP-18). */
export const LOG_NAME = 'jalons-log.txt';

export interface ActivityLog {
  write(message: string, level?: LogLevel, source?: string): void;
  entries(filter?: LogFilter): LogEntry[];
  /** What the log window shows: a header, the last lines, where the log is. */
  tail(texts?: TailTexts): string;
  /** The whole log as a text file: the older lines first. */
  exportText(filter?: LogFilter): string;
  clear(): void;
  /** Starts a measure; the function returned ends it and writes a PERF line when durations are logged (C-APP-23). */
  measure(label: string): () => number;
  /** A sentence added to the last measure of the same label. */
  subscribe(listener: () => void): () => void;
  size(): number;
}

export interface LogOptions {
  memory: DeviceMemory;
  clock: Clock;
  /** Read at each write: the retention is a setting the user changes. */
  bounds?: () => Partial<LogBounds>;
  /** Whether the durations are written (C-APP-23). */
  perf?: () => boolean;
  /** Milliseconds of a monotonic timer; durations are 0 without one. */
  timer?: () => number;
}

export function createActivityLog(options: LogOptions): ActivityLog {
  const { memory, clock } = options;
  const listeners = new Set<() => void>();
  const bounds = (): LogBounds => ({ ...DEFAULT_LOG_BOUNDS, ...(options.bounds?.() ?? {}) });
  const read = (key: string): string => memory.get(key) ?? '';
  const lines = (text: string): string[] => (text.length === 0 ? [] : text.split('\n'));
  let busy = false;

  const log: ActivityLog = {
    write(message, level = 'INFO', source = '') {
      // A failure of the log never raises, and never logs itself.
      if (busy) return;
      busy = true;
      try {
        const limits = bounds();
        const turned = rotate(read(LOG_KEY), limits.maxBytes);
        if (turned.older !== null) memory.set(LOG_OLD_KEY, turned.older);
        memory.set(LOG_KEY, appendEntry(lines(turned.current), { at: clock(), level, source, message }, limits).join('\n'));
        for (const listener of Array.from(listeners)) listener();
      } catch {
        // The device refuses: the gesture goes on without its line.
      } finally {
        busy = false;
      }
    },
    entries(filter = {}) {
      return filterEntries(lines(read(LOG_KEY)).map(parseLogLine), filter);
    },
    tail(texts) {
      const limits = bounds();
      return readTail(read(LOG_KEY), LOG_NAME, read(LOG_OLD_KEY).length > 0, limits, texts);
    },
    exportText(filter = {}) {
      const all = [...lines(read(LOG_OLD_KEY)), ...lines(read(LOG_KEY))].map(parseLogLine);
      return filterEntries(all, filter).map(logLine).join('\n');
    },
    clear() {
      memory.set(LOG_KEY, '');
      memory.set(LOG_OLD_KEY, '');
      for (const listener of Array.from(listeners)) listener();
    },
    measure(label) {
      const start = options.timer?.() ?? 0;
      return () => {
        const elapsed = (options.timer?.() ?? 0) - start;
        if (options.perf?.()) log.write(perfMessage(label, elapsed), 'PERF', label);
        return elapsed;
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    size: () => read(LOG_KEY).length + read(LOG_OLD_KEY).length,
  };
  return log;
}
