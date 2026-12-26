// Every setting a feature of a pack names exists in the pack (or in the preferences of the kernel): a feature that
// names an unknown key would store its value outside the declared settings - no label, no scope, no bounds.
import { describe, expect, it } from 'vitest';
import type { ConfigPack } from '../../src/domain/model/pack';
import { preferenceSettings } from '../../src/domain/model/preferences';
import { GENERIC_PACK } from '../../src/packs/generic';
import { trackerPack } from '../../src/packs/tracker';

/** The strings a feature gives as the key of a setting: `xSetting: 'key'`, and the values of a `settings: { … }` object. */
function namedSettings(value: unknown, path: string, inSettings: boolean, out: { path: string; key: string }[]): void {
  if (typeof value === 'string') { if (inSettings && value !== '') out.push({ path, key: value }); return; }
  if (Array.isArray(value)) { value.forEach((entry, index) => namedSettings(entry, `${path}[${index}]`, false, out)); return; }
  if (value === null || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    const names = /Setting$/.test(key) || key === 'settings' || (inSettings && typeof child === 'object');
    namedSettings(child, `${path}.${key}`, names || (inSettings && typeof child === 'string'), out);
  }
}

describe.each([['generic', GENERIC_PACK], ['tracker', trackerPack]] as [string, ConfigPack][])('settings named by the features of the %s pack', (_name, pack) => {
  it('C-PLN-57, C-PLN-51: each setting a feature names is declared, so it has a label, a scope and its bounds', () => {
    const declared = new Set([...pack.settings, ...preferenceSettings(pack.locale)].map((setting) => setting.key));
    const named: { path: string; key: string }[] = [];
    namedSettings(pack.features, 'features', false, named);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((entry) => !declared.has(entry.key))).toEqual([]);
  });
});
