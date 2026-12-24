// Which configuration a workspace opens with. A stored workspace names the pack
// it was made with and opens with that one; an empty storage asks the user
// (the first-run screen). Pure: the shell reads the storage and draws.
import type { Locale } from '../../application/i18n/i18n';
import type { ConfigPack } from '../../domain/model/pack';
import type { Snapshot } from '../../domain/model/records';

/** A pack the application can start a workspace from, as the first-run screen names it. */
export interface PackOption {
  pack: ConfigPack;
  title: Record<Locale, string>;
  text: Record<Locale, string>;
}

export type Opening =
  /** A workspace is stored and its pack is delivered here: it opens with it. */
  | { kind: 'open'; pack: ConfigPack }
  /** Nothing is stored yet: the user says what to start from. */
  | { kind: 'choose' }
  /** A workspace is stored, made with a pack this application does not deliver. */
  | { kind: 'unknown'; packId: string };

/** The delivered pack of that id; a workspace that names no pack is taken as made with the first one. */
export function findPack(options: readonly PackOption[], packId: string): ConfigPack | undefined {
  if (packId.length === 0) return options[0]?.pack;
  return options.find((option) => option.pack.id === packId)?.pack;
}

export function resolveOpening(options: readonly PackOption[], stored: Pick<Snapshot, 'pack'> | null): Opening {
  if (!stored) return { kind: 'choose' };
  const packId = stored.pack?.id ?? '';
  const pack = findPack(options, packId);
  return pack ? { kind: 'open', pack } : { kind: 'unknown', packId };
}

/** The language of the screens shown before any pack is chosen: the browser's, French unless it says English. */
export function firstRunLocale(browserLanguage: string | undefined): Locale {
  return (browserLanguage ?? '').toLowerCase().startsWith('en') ? 'en' : 'fr';
}
