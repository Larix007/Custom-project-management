// "One record per value picked" (a PN Level for each part chosen in the form,
// F-SCH-24): every record is saved by the same use case as a single one, the
// whole is ONE gesture in the history, and the records refused are reported
// with their reason while the others are kept.
import type { GestureInfo, Rec, Refusal, Result } from '../../domain/model/records';
import type { Store } from '../ports/store';

export interface EachOutcome<T> {
  created: Rec[];
  refused: { item: T; refusal: Refusal }[];
}

export function createEach<T>(store: Store, gesture: GestureInfo, items: readonly T[], save: (item: T) => Result<Rec>): EachOutcome<T> {
  const run = (): EachOutcome<T> => {
    const outcome: EachOutcome<T> = { created: [], refused: [] };
    for (const item of items) {
      const result = save(item);
      if (result.ok) outcome.created.push(result.value);
      else outcome.refused.push({ item, refusal: result.refusal });
    }
    return outcome;
  };
  // A single record is its own gesture already.
  return items.length > 1 ? store.group(gesture, run) : run();
}
