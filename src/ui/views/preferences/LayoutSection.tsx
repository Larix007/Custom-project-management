// What the user arranges of the screens (architecture § 8 bis D): the tabs
// of a project he shows and their order, and - when the workspace allows it
// - his own arrangement of each form over the one the workspace gives.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { isEmptyLayout } from '../../../domain/config/form-layout';
import { arrangeTabs, moveTab, NO_TAB_CHOICE, setTabHidden } from '../../../domain/personal';
import { Button, IconButton } from '../../kit/Button';
import { FormLayoutEditor } from '../../kit/FormLayoutEditor';
import { Toggle } from '../../kit/Segmented';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';

export function LayoutSection(): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  useDataVersion();
  const prefs = app.personal.prefs;
  const [entity, setEntity] = useState('');
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  const said = (result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): void => {
    if (!result.ok && result.refusal) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  const choice = prefs.tabs();
  const all = app.allProjectViews();
  const tabs = arrangeTabs(all, choice, true);
  const order = tabs.map((tab) => tab.id);
  const hidden = new Set(choice.hidden);
  const shownCount = tabs.filter((tab) => !hidden.has(tab.id)).length;
  const customised = choice.order.length > 0 || choice.hidden.length > 0;

  const entities = ws.config.pack().entities;
  const def = entities.find((item) => item.key === entity) ?? entities[0];
  const allowed = prefs.userLayoutsAllowed();
  const mine = def ? prefs.userLayout(def) : undefined;

  return (
    <div class="prefs__section" data-testid="prefs-layout">
      <div class="prefs__bar">
        <h2 class="prefs__title">{t('prefs.tabs')}</h2>
        <Button size="sm" icon="restore" disabled={locked ?? (customised ? false : t('settings.isDefault'))} onClick={() => said(prefs.setTabs(NO_TAB_CHOICE))} data-testid="tabs-reset">{t('settings.restoreDefault')}</Button>
      </div>
      <p class="muted">{t('prefs.tabsText')}</p>
      <ul class="prefs__tabs" data-testid="tabs-editor">
        {tabs.map((tab, index) => (
          <li key={tab.id} class="prefs__tab" data-testid="tab-row" data-tab={tab.id} data-hidden={hidden.has(tab.id) ? 'true' : 'false'}>
            <Toggle
              checked={!hidden.has(tab.id)} label={tab.label} disabled={locked !== undefined || (!hidden.has(tab.id) && shownCount <= 1)}
              onChange={(shown) => said(prefs.setTabs(setTabHidden(choice, tab.id, !shown)))}
            />
            <span class="grow" />
            <IconButton size="sm" icon="arrowUp" label={t('prefs.tabUp', { tab: tab.label })} disabled={locked ?? index === 0} onClick={() => said(prefs.setTabs(moveTab(order, choice, tab.id, -1)))} data-testid="tab-up" />
            <IconButton size="sm" icon="arrowDown" label={t('prefs.tabDown', { tab: tab.label })} disabled={locked ?? index === tabs.length - 1} onClick={() => said(prefs.setTabs(moveTab(order, choice, tab.id, 1)))} data-testid="tab-down" />
          </li>
        ))}
      </ul>

      <h2 class="prefs__title">{t('prefs.forms')}</h2>
      {!allowed || !def ? <p class="muted" data-testid="forms-not-allowed">{t('prefs.formsNotAllowed')}</p> : (
        <>
          <p class="muted">{t('prefs.formsText')}</p>
          <div class="prefs__bar">
            <Select label={t('prefs.formOf')} choices={entities.map((item) => ({ value: item.key, label: item.label }))} value={def.key} onChange={(next) => next && setEntity(next)} searchable />
            <Button size="sm" icon="restore" disabled={locked ?? (isEmptyLayout(mine) ? t('settings.isDefault') : false)} onClick={() => said(prefs.setUserLayout(def, undefined))} data-testid="my-form-reset">{t('settings.restoreDefault')}</Button>
          </div>
          <FormLayoutEditor def={def} layout={prefs.formLayout(def)} onChange={(next) => said(prefs.setUserLayout(def, next))} locked={locked} testId="my-form-layout" />
        </>
      )}
    </div>
  );
}
