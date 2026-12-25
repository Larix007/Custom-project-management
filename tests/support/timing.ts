// How a performance test measures a computation so that the load of the machine does not
// decide its result. The ceiling of a test says what the code costs, never what the machine
// was doing: other processes can only make a run slower, so the fastest run is the measure,
// and a run is charged the processor time it used when the wall clock says more (a run
// that was put aside by the system did not work during that time).

export interface TimingOptions {
  /** Runs always made, to let the engine warm up. */
  warmRuns?: number;
  /** The test stops measuring as soon as one run is under this ceiling (milliseconds). */
  ceiling: number;
  /** The most runs made when none came under the ceiling. */
  maxRuns?: number;
  /** The measuring stops once this time is spent, whatever the number of runs (milliseconds). */
  budget?: number;
}

const DEFAULT_WARM_RUNS = 3;
const DEFAULT_MAX_RUNS = 40;
const DEFAULT_BUDGET = 20_000;
const MICROSECONDS = 1000;

/** The part of Node this file reads (no Node typings in this project). */
interface CpuUsage { user: number; system: number }
declare const process: { cpuUsage(previous?: CpuUsage): CpuUsage };

/** One run: the smaller of the time elapsed and of the processor time this process used. */
function oneRun(run: () => void): number {
  const cpuBefore = process.cpuUsage();
  const started = performance.now();
  run();
  const wall = performance.now() - started;
  const cpu = process.cpuUsage(cpuBefore);
  return Math.min(wall, (cpu.user + cpu.system) / MICROSECONDS);
}

/**
 * The fastest of several runs, in milliseconds. At least `warmRuns` runs; then more, until one
 * is under the ceiling, `maxRuns` are made or the budget is spent. A code that is really too
 * slow fails every run; a loaded machine only makes the test longer.
 */
export function fastestRun(run: () => void, options: TimingOptions): number {
  const warmRuns = options.warmRuns ?? DEFAULT_WARM_RUNS;
  const maxRuns = Math.max(warmRuns, options.maxRuns ?? DEFAULT_MAX_RUNS);
  const deadline = performance.now() + (options.budget ?? DEFAULT_BUDGET);
  let fastest = Number.POSITIVE_INFINITY;
  for (let done = 0; done < maxRuns; done++) {
    fastest = Math.min(fastest, oneRun(run));
    if (done + 1 >= warmRuns && (fastest < options.ceiling || performance.now() > deadline)) break;
  }
  return fastest;
}
