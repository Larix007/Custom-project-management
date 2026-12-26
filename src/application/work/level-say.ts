// The sentences of a change of level (R-SCH-53..58) in two voices: what the
// user reads, in the language of the interface; and what is WRITTEN in the
// comments of the items, in the reference language of the pack - a note is
// data that every user of the workspace reads, and that the engine knows again.
import { LEVEL_TEXTS, type LevelSay } from '../../domain/work/level-texts';
import type { LevelDef } from '../../domain/model/schema';
import { fillTemplate } from '../../domain/util/text';
import { lineOwnLabel, type LineRef, type WorkContext } from '../../domain/work/model';
import type { WorkServices } from './context';
import { sayOf, type SpokenServices } from './say';

export type { SpokenServices } from './say';

const written = (labels: Record<string, string>, key: string): string => labels[key] ?? LEVEL_TEXTS[key] ?? key;

/** What the user reads: the pack's words, in the language of the interface. */
export const levelSayOf = (services: SpokenServices): LevelSay => sayOf(services, LEVEL_TEXTS);

/** What is written in the data: the pack's words in its own language. */
export const levelNoteSay = (services: Pick<WorkServices, 'config'>): LevelSay => (key, params = {}) => fillTemplate(written(services.config.reference().labels, key), params);

/** How the levels and their lines are named in the sentences. */
export interface LevelPlaces {
  /** "the project row" / "PN Levels": where the items of a level are. */
  where(level: LevelDef, plural?: boolean): string;
  /** "PN Level 0332417130", or the place of the upper level. */
  line(line: LineRef): string;
  /** "the project activity", "the PN Level activities". */
  one(level: LevelDef): string;
  many(level: LevelDef): string;
}

export function levelPlaces(ctx: WorkContext, say: LevelSay): LevelPlaces {
  const isRoot = (level: LevelDef): boolean => ctx.levels[0]?.key === level.key;
  return {
    where: (level, plural = false) => say(isRoot(level) ? (plural ? 'work.level.ats' : 'work.level.at') : 'work.level.lines', { level: level.label }),
    line: (line) => (isRoot(line.level) ? say('work.level.at', { level: line.level.label }) : say('work.level.line', { level: line.level.label, line: lineOwnLabel(ctx, line) })),
    one: (level) => say('work.level.one', { level: level.label }),
    many: (level) => say('work.level.many', { level: level.label }),
  };
}
