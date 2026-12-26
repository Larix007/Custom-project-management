// The projects a window of the templates may be asked for, by their name.
import { stepOptions } from '../../../application/templates/step-catalogue';
import { nounOf, recordTitle } from '../../../domain/records';
import type { Choice } from '../../kit/choices';
import type { App } from '../../shell/app-model';

export function projectChoices(app: App): Choice[] {
  const { store } = app.ws;
  const def = store.entityDef(app.projectEntity);
  if (!def) return [];
  return store.table(def.key).all().filter((rec) => !store.isHidden(def.key, rec.id)).map((rec) => ({ value: rec.id, label: recordTitle(def, rec, store) }));
}

/** What the steps of the pack are called in a sentence ("phases"). */
export function stepNoun(app: App): { items: string } {
  return { items: nounOf(app.ws.store.entityDef(stepOptions(app.ws)?.target.entity ?? '')?.labelPlural ?? '') };
}
