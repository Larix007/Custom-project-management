// What the generated settings form asks the application for (C-DAT-settings): the records a setting names, offered to be
// picked, and the command a setting is changed by when a plain write would leave the rest of the workspace behind.
import { recordTitle } from '../../domain/records/policy';
import type { SettingsFormProps } from '../kit/SettingsForm';
import type { App } from './app-model';

export function settingEditors(app: App): Pick<SettingsFormProps, 'records' | 'command' | 'groupLabel'> {
  const { store, i18n } = app.ws;
  return {
    groupLabel: (group) => (i18n.has(`settings.group.${group}`) ? app.t(`settings.group.${group}`) : group),
    records(entity) {
      const def = store.entityDef(entity);
      return def ? store.table(entity).all().map((rec) => ({ value: rec.id, label: recordTitle(def, rec, store) })) : undefined;
    },
    command(id) {
      const command = app.registry.get(id);
      return command && command.available?.() !== false ? { label: app.t('settings.changeBy'), run: () => void app.run(id) } : undefined;
    },
  };
}
