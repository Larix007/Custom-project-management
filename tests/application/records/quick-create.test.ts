import { describe, expect, it } from 'vitest';
import { createdAnywhere, quickCreate, quickEntity } from '../../../src/application/records/quick-create';
import { textToAdd } from '../../../src/ui/kit/choices';
import { trackerPack } from '../../../src/packs/tracker';
import { genericBudget } from '../budget/support';

describe('a record added from the field that asks for it (§ 8 bis C)', () => {
  it('a person is added by his name in one gesture, with the rules of his own form; the pack says which entities allow it', async () => {
    const { ws } = await genericBudget();
    const field = (entity: string, key: string) => ws.store.entityDef(entity)!.fields.find((candidate) => candidate.key === key)!;
    expect(createdAnywhere(ws.store).map((def) => def.key)).toEqual(['person']);
    expect(quickEntity(ws.store, field('gateApprover', 'gate'))).toBeUndefined();
    const person = quickEntity(ws.store, field('gateApprover', 'person'))!;
    const before = ws.store.undoStack().length;
    const made = quickCreate(ws.store, person, ' Ana Diaz ', 'Ajout : Personne');
    expect(made.ok && made.value).toMatchObject({ name: 'Ana Diaz', active: true });
    expect(ws.store.undoStack()).toHaveLength(before + 1);
    expect(quickCreate(ws.store, person, 'ana diaz', 'Ajout : Personne').ok).toBe(false);
    ws.store.setReadOnly('test');
    expect(quickEntity(ws.store, field('gateApprover', 'person'))).toBeUndefined();
    // The referentials of the Tracker are kept by those in charge of them: a list there is only chosen from.
    expect(trackerPack.entities.filter((def) => def.options?.createAnywhere)).toEqual([]);
  });
  it('the list offers to add what was searched, unless a choice bears that name', () => {
    const choices = [{ value: 'U1', label: 'Ana Diaz' }];
    expect(textToAdd(choices, ' Ana ')).toBe('Ana');
    expect(textToAdd(choices, 'ANA DIAZ')).toBeUndefined();
    expect(textToAdd(choices, '  ')).toBeUndefined();
  });
});
