// "All commands": the command surface of the pack drawn as it is declared -
// its tabs, their groups, their controls in order (F-APP-38) - the equivalent
// of the Tracker ribbon in one panel. A contextual tab shows only in front of
// its views (F-APP-07); a control that cannot run stays visible, greyed, and
// says why (R-APP-13 to R-APP-17).
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { controlCommandId, controlLabel, visibleTabs, type SurfaceControl, type SurfaceTab } from '../../domain/maintenance';
import { Button } from '../kit/Button';
import { Dialog } from '../kit/Dialog';
import { Shortcut } from '../kit/KeyCap';
import { tabPanel, Tabs } from '../kit/Tabs';
import { useApp, useDataVersion, useUi } from './app-context';
import { controlState, runControl, surfaceOf, viewLabel } from './surface';

export function SurfaceMenu(): JSX.Element | null {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const open = useUi((state) => state.menu === true);
  const surface = surfaceOf(app);
  const ctx = app.ctx();
  const tabs = useMemo<SurfaceTab[]>(() => (surface ? visibleTabs(surface, ctx.view) : []), [surface, ctx.view]);
  const [active, setActive] = useState<string>('');
  const [query, setQuery] = useState('');
  if (!open || !surface || tabs.length === 0) return null;

  // Closed, the panel forgets the search and the tab: it opens on its first tab.
  const close = (): void => {
    setQuery('');
    setActive('');
    app.ui.set({ menu: false });
  };
  const shortcuts = new Map<string, string>();
  for (const [keys, ids] of app.registry.shortcuts()) for (const id of ids) if (!shortcuts.has(id)) shortcuts.set(id, keys);
  const shown = tabs.find((tab) => tab.id === active) ?? tabs[0]!;
  const wanted = query.trim().toLowerCase();
  const label = (control: SurfaceControl): string => controlLabel(control, viewLabel(app, ctx.view), ctx.view);
  const matches = (control: SurfaceControl): boolean => wanted.length === 0 || label(control).toLowerCase().includes(wanted);
  // A search looks in every tab shown; without one, only the chosen tab is drawn.
  const drawn = wanted.length === 0 ? [shown] : tabs;

  const button = (control: SurfaceControl): JSX.Element => {
    const state = controlState(app, control, ctx);
    const id = controlCommandId(control);
    const keys = shortcuts.get(id);
    return (
      <Button
        key={control.id} size={control.large ? 'md' : 'sm'} variant={control.large ? 'secondary' : 'ghost'} class={`surface__control${control.large ? ' surface__control--large' : ''}`}
        disabled={state === true ? false : state} title={control.hint}
        data-testid={`control-${control.id}`}
        onClick={() => {
          close();
          void runControl(app, control, ctx);
        }}
      >
        <span data-command={id}>{label(control)}</span>
        {keys ? <Shortcut keys={keys} /> : null}
      </Button>
    );
  };

  return (
    <Dialog title={t('maintenance.menu.title')} onClose={close} wide testId="surface-menu" footer={<Button onClick={close} data-testid="surface-close">{t('kit.close')}</Button>}>
      <div class="surface">
        <input
          class="input surface__search" type="search" value={query} placeholder={t('maintenance.menu.search')} aria-label={t('maintenance.menu.search')}
          data-testid="surface-search" data-autofocus onInput={(event) => setQuery(event.currentTarget.value)}
        />
        {wanted.length === 0 ? (
          <Tabs tabs={tabs.map((tab) => ({ id: tab.id, label: tab.label }))} active={shown.id} onChange={setActive} label={t('maintenance.menu.title')} panel="surface-panel" class="surface__tabs" />
        ) : null}
        <div class="surface__body" {...(wanted.length === 0 ? tabPanel('surface-panel', shown.id) : {})} data-testid="surface-body" data-tab={shown.id}>
          {drawn.map((tab) => tab.groups.map((group) => {
            const controls = group.controls.filter((control): control is SurfaceControl => control !== '-' && matches(control));
            if (controls.length === 0) return null;
            return (
              <fieldset key={`${tab.id}.${group.id}`} class="surface__group" data-group={group.id}>
                <legend>{wanted.length === 0 ? group.label : `${tab.label} › ${group.label}`}</legend>
                <div class="surface__controls">{controls.map(button)}</div>
              </fieldset>
            );
          }))}
        </div>
      </div>
    </Dialog>
  );
}
