// Which pack a workspace opens with: the one it was made with, never another.
import { describe, expect, it } from 'vitest';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { findPack, firstRunLocale, resolveOpening, type PackOption } from '../../../src/ui/shell/pack-choice';

const words = { fr: '', en: '' };
const OPTIONS: PackOption[] = [
  { pack: GENERIC_PACK, title: words, text: words },
  { pack: trackerPack, title: words, text: words },
];

describe('resolveOpening', () => {
  it('asks the user when nothing is stored', () => {
    expect(resolveOpening(OPTIONS, null)).toEqual({ kind: 'choose' });
  });

  it('opens a stored workspace with the pack it was made with', () => {
    expect(resolveOpening(OPTIONS, { pack: { id: 'tracker', version: 1 } })).toEqual({ kind: 'open', pack: trackerPack });
    expect(resolveOpening(OPTIONS, { pack: { id: 'generic', version: 1 } })).toEqual({ kind: 'open', pack: GENERIC_PACK });
  });

  it('opens with the stored pack whatever its version: updates are the business of the opening', () => {
    expect(resolveOpening(OPTIONS, { pack: { id: 'tracker', version: 99 } })).toEqual({ kind: 'open', pack: trackerPack });
  });

  it('says so when the stored workspace was made with a pack that is not delivered', () => {
    expect(resolveOpening(OPTIONS, { pack: { id: 'elsewhere', version: 3 } })).toEqual({ kind: 'unknown', packId: 'elsewhere' });
  });

  it('takes a workspace that names no pack as made with the first one', () => {
    expect(resolveOpening(OPTIONS, { pack: { id: '', version: 0 } })).toEqual({ kind: 'open', pack: GENERIC_PACK });
  });

  it('opens nothing when no pack is delivered', () => {
    expect(resolveOpening([], { pack: { id: '', version: 0 } })).toEqual({ kind: 'unknown', packId: '' });
  });
});

describe('findPack', () => {
  it('finds by id only', () => {
    expect(findPack(OPTIONS, 'tracker')).toBe(trackerPack);
    expect(findPack(OPTIONS, 'Tracker')).toBeUndefined();
  });
});

describe('firstRunLocale', () => {
  it('is French unless the browser says English', () => {
    expect(firstRunLocale('en-US')).toBe('en');
    expect(firstRunLocale('EN')).toBe('en');
    expect(firstRunLocale('fr-CA')).toBe('fr');
    expect(firstRunLocale('de-DE')).toBe('fr');
    expect(firstRunLocale(undefined)).toBe('fr');
  });
});
