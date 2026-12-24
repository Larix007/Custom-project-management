// The form of an entity as the workspace arranges it (architecture § 8 bis
// D): the order of the fields, their groups, the fields left out. Stored in
// the overrides of the pack, one gesture per change, undoable. Whether each
// user may lay his own arrangement over it is a setting of the workspace.
import type { JSX } from 'preact';
import { isEmptyLayout, workspaceLayout } from '../../../domain/config/form-layout';
import type { FormLayout } from '../../../domain/model/pack';
import { WORKSPACE_PREFS } from '../../../domain/model/preferences';
import { Button } from '../../kit/Button';
import { FormLayoutEditor } from '../../kit/FormLayoutEditor';
import { Toggle } from '../../kit/Segmented';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';

export function FormsSection({ item, onItem }: { item?: string; onItem(id: string): void }): JSX.Element | null {
  const app = useApp();
  const { t, ws, notifier } = app;
  useDataVersion();
  const pack = ws.config.pack();
  const def = pack.entities.find((entity) => entity.key === item) ?? pack.entities[0];
  if (!def) return null;
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  const layout = workspaceLayout(def);
  const store = (next: FormLayout): void => {
    const result = ws.config.updateOverrides((draft) => {
      const entities = (draft.entities ??= {});
      const change = (entities[def.key] ??= {});
      if (isEmptyLayout(next)) delete change.formLayout;
      else change.formLayout = next;
    }, { label: t('gesture.formLayout', { label: def.label }) });
    if (!result.ok) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  const allowed = app.personal.prefs.userLayoutsAllowed();
  return (
    <div class="config__split" data-testid="config-forms">
      <div class="config__pick">
        <Select
          label={t('config.entity')} choices={pack.entities.map((entity) => ({ value: entity.key, label: entity.label }))} value={def.key}
          onChange={(next) => next && onItem(next)} searchable
        />
        <Button icon="restore" disabled={locked ?? (isEmptyLayout(layout) ? t('config.formIsDelivered') : false)} onClick={() => store({})} data-testid="form-reset">{t('config.formReset')}</Button>
      </div>
      <Toggle
        checked={allowed} label={t('config.userLayouts')} disabled={locked !== undefined}
        onChange={(next) => {
          const result = ws.settings.set(WORKSPACE_PREFS.userFormLayouts, next);
          if (!result.ok) notifier.note(app.say(result.refusal), { level: 'warning' });
        }}
      />
      <FormLayoutEditor def={def} layout={layout} onChange={store} locked={locked} />
    </div>
  );
}
