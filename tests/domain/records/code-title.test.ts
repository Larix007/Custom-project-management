// F-SCH-02, F-SCH-30: a record whose id is the code the user typed is named by that code, never by its first value.
import { describe, expect, it } from 'vitest';
import { recordTitle, refTitle } from '../../../src/domain/records';
import { trackerPack } from '../../../src/packs/tracker';
import { matrixFixture } from '../../application/matrix/support';

describe('the title of a record identified by its code', () => {
  it('F-SCH-02, F-SCH-30 the currency of an activity and of a supplier line reads "USD", not its rate "1"', async () => {
    const { ws } = await matrixFixture();
    const reader = ws.store;
    const def = reader.entityDef('currency')!;
    const usd = reader.table('currency').get('USD')!;
    expect(String(usd.rate)).toBe('1');
    expect(recordTitle(def, usd, reader)).toBe('USD');
    for (const entity of ['activity', 'sourcing']) {
      const field = trackerPack.entities.find((one) => one.key === entity)!.fields.find((one) => one.key === 'currency')!;
      expect([entity, refTitle(reader, field.ref!, 'USD')]).toEqual([entity, 'USD']);
    }
  });

  it('F-SCH-30 every entity whose id is a typed code, without a title of its own, is named by the code', async () => {
    const { ws } = await matrixFixture();
    for (const def of trackerPack.entities.filter((one) => one.idSpec?.kind === 'code' && !one.titleField && !(one.businessKey ?? []).length)) {
      expect([def.key, recordTitle(def, { id: 'CODE', _v: 1 }, ws.store)]).toEqual([def.key, 'CODE']);
    }
  });
});
