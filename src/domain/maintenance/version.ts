// The version of the application and the notice of a newer one (Tracker
// App_Version, App_Updates). In a single file there is no announcement file
// beside an add-in: the build embedded in the page is compared with what the
// workspace remembers of the application that last wrote it, and with an
// announcement text the user may paste or a host may hand over (R-APP-62).

export interface BuildInfo {
  /** Name shown in titles and in About (C-APP-01). */
  title: string;
  /** x.y.z (C-APP-02). */
  version: string;
  /** Build identifier; "source" for a build that was not stamped (C-APP-03). */
  build: string;
  /** "dev" for a development profile, "" for a delivery. */
  profile?: string;
  /** ISO date of the build, when stamped. */
  date?: string;
}

/** The build that was not stamped: it checks nothing (C-APP-03). */
export const UNSTAMPED_BUILD = 'source';

/** "2.4.2 (build)" or "2.4.2-dev (build)". */
export function fullVersion(info: Pick<BuildInfo, 'version' | 'build' | 'profile'>): string {
  const profile = (info.profile ?? '').trim();
  return `${info.version}${profile.length > 0 ? `-${profile}` : ''} (${info.build})`;
}

/** "Tracker 2.4.2 (build)". */
export function versionTitle(info: BuildInfo): string {
  return `${info.title} ${fullVersion(info)}`;
}

/**
 * Compares two x.y.z versions: -1, 0 or 1. A "-suffix" is ignored; a part that
 * is missing or is not a number counts for 0.
 */
export function compareSemver(first: string, second: string): number {
  const parts = (text: string): number[] => {
    const core = text.trim().split('-')[0] ?? '';
    const pieces = core.split('.');
    return [0, 1, 2].map((index) => {
      const piece = (pieces[index] ?? '').trim();
      return /^\d+$/.test(piece) ? Number(piece) : 0;
    });
  };
  const a = parts(first);
  const b = parts(second);
  for (let index = 0; index < 3; index += 1) {
    if (a[index]! !== b[index]!) return a[index]! < b[index]! ? -1 : 1;
  }
  return 0;
}

/** The value of "key=value" in a text of lines; the key is compared case aside, both are trimmed (C-APP-27). */
export function fileValue(content: string, key: string): string {
  const wanted = key.trim().toLowerCase();
  for (const raw of content.replaceAll('\r', '\n').split('\n')) {
    const at = raw.indexOf('=');
    if (at <= 0) continue;
    if (raw.slice(0, at).trim().toLowerCase() === wanted) return raw.slice(at + 1).trim();
  }
  return '';
}

/** A build that was not stamped announces nothing and checks nothing (C-APP-03). */
export const checksForUpdates = (build: string): boolean => build.trim().length > 0 && build !== UNSTAMPED_BUILD;

/** The largest announcement read (C-APP-29). */
export const MAX_ANNOUNCEMENT_BYTES = 4096;

export interface NoticeTexts {
  /** "{title} {version} ({build}) is available: save your work and restart Excel." */
  available: string;
  /** Added when a workspace written by that version would open read-only here. */
  readOnlyUntil: string;
}

export const DEFAULT_NOTICE_TEXTS: NoticeTexts = {
  available: '{title} {version} ({build}) is available: save your work and reload the page with the new file.',
  readOnlyUntil: 'Until you do, a workspace already updated by this version opens read-only.',
};

const fill = (text: string, values: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);

/**
 * The notice of a newer version (R-APP-62): "" when the announcement names no
 * version or no build, when it is this very build (case aside), or when its
 * version is older; else the notice, with one more paragraph when the
 * announced version needs a higher schema than this application knows.
 */
export function noticeFor(
  content: string, own: { title: string; version: string; build: string; schema: number }, texts: NoticeTexts = DEFAULT_NOTICE_TEXTS,
): string {
  const text = content.slice(0, MAX_ANNOUNCEMENT_BYTES);
  const version = fileValue(text, 'version');
  const build = fileValue(text, 'build');
  if (version.length === 0 || build.length === 0) return '';
  if (build.toLowerCase() === own.build.toLowerCase()) return '';
  if (compareSemver(version, own.version) < 0) return '';
  let notice = fill(texts.available, { title: own.title, version, build });
  const minSchema = fileValue(text, 'min_addin_schema');
  if (/^\d+$/.test(minSchema) && Number(minSchema) > own.schema) notice += `\n\n${texts.readOnlyUntil}`;
  return notice;
}

/** A schema number read from a text: 0 for anything that is not a short positive integer (Dat_Migrations.ParseSchemaNumber). */
export function parseSchemaNumber(text: string): number {
  const trimmed = text.trim();
  return /^\d{1,9}$/.test(trimmed) ? Number(trimmed) : 0;
}

/** What the workspace remembers of the application that wrote it last, against the one running (single-file notice). */
export function writerNotice(
  lastWriter: { version: string; build: string } | undefined, own: { title: string; version: string; build: string }, texts: NoticeTexts = DEFAULT_NOTICE_TEXTS,
): string {
  if (!lastWriter || lastWriter.version.length === 0) return '';
  if (compareSemver(lastWriter.version, own.version) <= 0) return '';
  return fill(texts.available, { title: own.title, version: lastWriter.version, build: lastWriter.build });
}
