// What the opening of a workspace has to do and to say beside reading it
// (R-GAP-01, R-GAP-02, R-APP-09, R-APP-10, R-APP-62, R-APP-63): set the
// stored workspace aside before a conversion, word the read-only reason and
// the notices as the pack words them (the Tracker keeps its exact messages),
// and tell an application older than the one that wrote the workspace last.
import { META } from '../../domain/model/kernel';
import type { Snapshot, Verdict } from '../../domain/model/records';
import { compatibility, ENGINE_SCHEMA } from '../../domain/workspace/format';
import type { I18n } from '../ports/services';
import type { Store } from '../ports/store';

/** Wording: the text of the pack or of the interface under `key`, else `fallback`. */
export type Say = (key: string, fallback: string, params?: Record<string, unknown>) => string;

/** The words of an open workspace: those of the pack, else the French ones of the engine (`refusal.open.*`), else what the opening said. */
export const openingSay = (i18n: I18n): Say => (key, fallback, params) => {
  const known = [key, `refusal.${key}`].find((candidate) => i18n.has(candidate));
  return known === undefined ? fallback : i18n.t(known, params);
};

/** What opening this stored workspace entails, before it is opened. */
export function upgradePlan(stored: Pick<Snapshot, 'schemaVersion' | 'minEngineSchema'> | null, engine: number = ENGINE_SCHEMA): { verdict: Verdict; backup: boolean } {
  if (!stored) return { verdict: 'CURRENT', backup: false };
  const verdict = compatibility(stored.schemaVersion, stored.minEngineSchema, engine);
  // Only a conversion rewrites the stored workspace: only then is a copy set aside first.
  return { verdict, backup: verdict === 'MIGRATE' };
}

/**
 * R-GAP-01: what to say of a stored workspace BEFORE it replaces the one that is open: written by an application too
 * recent for this one, it will open read-only. `text` is the sentence for it; '' when it can be changed.
 */
export function replacementWarning(stored: Pick<Snapshot, 'schemaVersion' | 'minEngineSchema'>, text: (params: Record<string, unknown>) => string, engine: number = ENGINE_SCHEMA): string {
  return upgradePlan(stored, engine).verdict === 'TOO_OLD' ? text({ stored: stored.schemaVersion, min: stored.minEngineSchema, engine }) : '';
}

export interface OpeningFacts {
  verdict: Verdict;
  /** Schema of the workspace as it was stored, and the lowest engine it accepts. */
  storedSchema: number;
  minEngine: number;
  engine: number;
  /** The reason the workspace is read-only, as the opening gave it; '' when it is not. */
  readOnly: string;
  /** The notices of the opening. */
  notices: readonly string[];
  /** Where the copy taken before a conversion is kept; undefined when none was taken. */
  backup?: string;
}

export interface OpeningTexts {
  /** The read-only reason to show; undefined when the workspace can be changed. */
  reason?: string;
  /** What is said once, in dialogs. */
  notices: string[];
}

/**
 * The words of the opening. A pack that words a case (`open.tooOld`,
 * `open.newer`, `open.converted`, `open.convertedCopy`, `open.stepFailed`)
 * is used as it is; otherwise what the opening said is kept.
 */
export function openingTexts(facts: OpeningFacts, say: Say): OpeningTexts {
  const params = { stored: facts.storedSchema, min: facts.minEngine, engine: facts.engine };
  const notices: string[] = [];
  let reason = facts.readOnly.length > 0 ? facts.readOnly : undefined;
  if (facts.verdict === 'TOO_OLD' && reason !== undefined) reason = say('open.tooOld', reason, params);
  if (facts.verdict === 'NEWER') notices.push(...facts.notices.map((notice) => say('open.newer', notice, params)));
  else notices.push(...facts.notices);
  if (facts.verdict === 'MIGRATE') {
    if (reason !== undefined) {
      // A conversion that failed: the workspace is read-only, the next opening tries again (R-GAP-02).
      reason = say('open.stepFailed', reason, { ...params, problem: reason });
    } else {
      const converted = say('open.converted', '', params);
      const copy = facts.backup ? say('open.convertedCopy', '', { ...params, where: facts.backup }) : '';
      const text = [converted, copy].filter((part) => part.length > 0).join('\n\n');
      if (text.length > 0) notices.push(text);
    }
  }
  return { reason, notices };
}

/** What claims the writing: the host port, or nothing at all. */
export interface WriterClaimer {
  claimWriter?(): Promise<boolean>;
}

/**
 * One window writes a stored workspace at a time (R-APP-07, ADR "single
 * writer" of the Tracker): true when this page may write. A host that cannot
 * claim, or whose claim fails, lets the page write - a lock that does not
 * work must never lock the user out. `attempts` > 1 asks again after `wait`:
 * a page that is reloaded may ask before the one it replaces has let go.
 */
export async function claimWriting(host: WriterClaimer | undefined, attempts = 1, wait: () => Promise<void> = async () => undefined): Promise<boolean> {
  if (!host?.claimWriter) return true;
  for (let attempt = 1; attempt <= Math.max(1, attempts); attempt += 1) {
    try {
      if (await host.claimWriter()) return true;
    } catch {
      return true;
    }
    if (attempt < attempts) await wait();
  }
  return false;
}

/**
 * The read-only reason of a page that is not the writer (R-APP-08): the words
 * of the pack (`open.readOnly`) when it gives them, else those of the engine.
 */
export function otherWriterReason(say: Say, engineText: string): string {
  return say('open.readOnly', engineText);
}

/** The key of the workspace metadata that remembers the application that wrote it last (single-file "new version" notice). */
export const WRITER_META = 'lastWriter';

export interface WriterMark {
  version: string;
  build: string;
}

/**
 * Reads the application that wrote the workspace last, then marks this one
 * when it is as recent or more: an older application opened later is told a
 * newer one exists (R-APP-62 for a single file, where no announcement file is
 * shared). A read-only workspace is never marked. `compare` orders versions.
 */
export function stampWriter(store: Store, own: WriterMark, compare: (a: string, b: string) => number): WriterMark | undefined {
  const raw = store.getMeta<Partial<WriterMark>>(WRITER_META);
  const last = raw && typeof raw.version === 'string' ? { version: raw.version, build: typeof raw.build === 'string' ? raw.build : '' } : undefined;
  if (!store.readOnly().on && own.version.length > 0 && (!last || compare(own.version, last.version) > 0 || (compare(own.version, last.version) === 0 && own.build !== last.build))) {
    store.setMeta(WRITER_META, { version: own.version, build: own.build });
  }
  return last;
}

/** The schema of the workspace as stored and the lowest engine it accepts, for the words of the opening. */
export function storedSchemas(store: Store): { storedSchema: number; minEngine: number } {
  const number = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
  return { storedSchema: number(store.getMeta(META.schemaVersion)), minEngine: number(store.getMeta(META.minEngineSchema)) };
}
