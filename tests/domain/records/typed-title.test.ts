import { describe, expect, it } from 'vitest';
import type { EntityDef } from '../../../src/domain/model/schema';
import { typedTitle } from '../../../src/domain/records';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';

const of = (entities: readonly EntityDef[], key: string): EntityDef => entities.find((def) => def.key === key)!;

describe('the line that adds a record by its name (F-DAT-14, § 8 bis B)', () => {
  it('is offered where a name can be typed: never for an entry of the budget, whose first field is its project', () => {
    expect(typedTitle(of(GENERIC_PACK.entities, 'workItem'))?.key).toBe('title');
    expect(typedTitle(of(GENERIC_PACK.entities, 'budgetEntry'))).toBeUndefined();
    expect(typedTitle(of(GENERIC_PACK.entities, 'budgetVersion'))).toBeUndefined();
    expect(typedTitle(of(trackerPack.entities, 'activity'))).toBeUndefined();
    expect(typedTitle(of(trackerPack.entities, 'part'))?.key).toBe('number');
  });
  it('is not offered for a title the screen already gives', () => {
    expect(typedTitle(of(GENERIC_PACK.entities, 'project'), ['name'])).toBeUndefined();
  });
});
