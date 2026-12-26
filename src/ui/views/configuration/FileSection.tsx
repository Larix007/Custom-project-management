// The configuration alone, as a file (architecture § 8 bis D): what the
// workspace changed of its pack - names, fields, forms, lists, settings -
// without any record, to start another workspace from it. Loading one is one
// gesture: one undo takes it back.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { exportConfiguration, importConfiguration, type ConfigFileDeps } from '../../../application/config';
import { Button } from '../../kit/Button';
import { useApp, useDataVersion } from '../../shell/app-context';

export function FileSection(): JSX.Element {
  const app = useApp();
  const { t, ws, env, notifier } = app;
  useDataVersion();
  const [said, setSaid] = useState('');
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  const deps: ConfigFileDeps = {
    store: ws.store, config: ws.config, lists: ws.lists, settings: ws.settings, clock: ws.clock,
    name: (key, fallback, params) => (ws.i18n.has(key) ? ws.i18n.t(key, params) : fallback),
  };
  const overrides = ws.config.overrides();
  const counts = {
    entities: Object.keys(overrides.entities ?? {}).length,
    fields: Object.values(overrides.entities ?? {}).reduce((sum, change) => sum + (change.customFields?.length ?? 0), 0),
  };
  const save = async (): Promise<void> => {
    const file = exportConfiguration(deps, ws.settings.getText('organisation', '') || t('app.name'));
    env.files.saveText(file.fileName, file.text, 'application/json');
    notifier.note(t('config.exported', { file: file.fileName }));
  };
  const load = async (): Promise<void> => {
    const file = await env.files.pickText('.json,application/json');
    if (!file) return;
    const yes = await notifier.confirm(t('config.importConfirm', { file: file.name }), { title: t('config.import'), yes: t('config.import'), no: t('kit.cancel') });
    if (!yes) return;
    const result = importConfiguration(deps, file.text);
    if (!result.ok) {
      setSaid(t('config.importRefused', { file: file.name, problem: app.say(result.refusal) }));
      return;
    }
    const report = result.value;
    setSaid([
      t('config.imported', { file: file.name, lists: report.lists, settings: report.settings }),
      report.unknownLists.length > 0 ? t('config.importUnknownLists', { lists: report.unknownLists.join(', ') }) : '',
      report.refusedSettings.length > 0 ? t('config.importRefusedSettings', { settings: report.refusedSettings.map((left) => `${left.label} (${app.say(left.refusal)})`).join(' ; ') }) : '',
    ].filter((line) => line.length > 0).join(' '));
    notifier.note(t('config.importedNote'), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  return (
    <div class="config__split" data-testid="config-file">
      <p>{t('config.fileLead')}</p>
      <p class="muted" data-testid="config-summary">{t('config.fileSummary', { entities: counts.entities, fields: counts.fields })}</p>
      <div class="config__pick">
        <Button variant="primary" icon="download" onClick={() => void save()} data-testid="config-export">{t('config.export')}</Button>
        <Button icon="upload" disabled={locked ?? false} onClick={() => void load()} data-testid="config-import">{t('config.import')}</Button>
      </div>
      {said ? <p class="page__notice" role="status" data-testid="config-import-report">{said}</p> : null}
    </div>
  );
}
