// The view switcher of a screen (Tracker R-SMX-84, F-SMX-14..17): a menu with
// the delivered view then the saved ones, the active one checked, "Save",
// "Save as…" and "Manage…"; the name of the view shown, marked "(modified)"
// when the screen no longer shows what was saved (R-SMX-80). It knows no
// screen and no storage: the caller gives the views and receives the gestures.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from './Button';
import { useT } from './context';
import { Dialog } from './Dialog';
import { Field } from './Field';
import { TextInput } from './inputs';
import { MenuButton } from './Menu';
import { Toggle } from './Segmented';

/** One saved view as the switcher shows it; the delivered view is not in the list. */
export interface SwitcherView {
  id: string;
  name: string;
  shared: boolean;
  /** The user owns it: he may replace, rename, share and delete it. */
  mine: boolean;
  personalDefault: boolean;
  workspaceDefault: boolean;
}

export interface ViewSwitcherProps {
  views: readonly SwitcherView[];
  /** "" for the delivered view. */
  activeId: string;
  modified: boolean;
  /** Which view the user, and the workspace, start with ("" for the delivered one, undefined: none chosen). */
  personalDefault: string | undefined;
  workspaceDefault: string;
  /** Why nothing can be saved here (a read-only workspace): applying stays possible (R-SMX-82). */
  locked?: string;
  onApply(id: string): void;
  /** Each gesture answers with what went wrong, if anything: the dialog shows it and stays open. */
  onSave(): string | void;
  onSaveAs(name: string, shared: boolean): string | void;
  onRename(id: string, name: string): string | void;
  onDelete(ids: readonly string[]): string | void;
  onDuplicate(id: string): string | void;
  onShare(id: string, shared: boolean): string | void;
  onPersonalDefault(id: string | undefined): string | void;
  onWorkspaceDefault(id: string): string | void;
  onReset(): void;
}

const DELIVERED = '';
const APPLY = 'apply:';

export function ViewSwitcher(props: ViewSwitcherProps): JSX.Element {
  const t = useT();
  const { views, activeId, modified, locked } = props;
  const [dialog, setDialog] = useState<'saveAs' | 'manage' | null>(null);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [problem, setProblem] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const active = views.find((view) => view.id === activeId);
  const activeName = active?.name ?? t('views.standard');
  const title = `${t('views.current', { name: activeName })}${modified ? ` ${t('views.modified')}` : ''}`;

  const close = (): void => {
    setDialog(null);
    setProblem('');
    setRenaming(null);
  };
  /** Runs a gesture of the dialog; a refusal is shown in it. */
  const attempt = (gesture: () => string | void, done?: () => void): void => {
    const refused = gesture();
    setProblem(refused ?? '');
    if (!refused) done?.();
  };
  const run = (id: string): void => {
    if (id.startsWith(APPLY)) props.onApply(id.slice(APPLY.length));
    else if (id === 'save') {
      const refused = props.onSave();
      if (refused) {
        setProblem(refused);
        setDialog('manage');
      }
    } else if (id === 'saveAs') {
      setName('');
      setShared(false);
      setProblem('');
      setDialog('saveAs');
    } else if (id === 'manage') {
      setPicked(activeId ? [activeId] : []);
      setProblem('');
      setDialog('manage');
    } else if (id === 'reset') props.onReset();
  };
  const mark = (id: string, label: string): string => `${id === activeId ? '✓ ' : '   '}${label}`;
  const items = () => [
    { kind: 'command' as const, id: `${APPLY}${DELIVERED}`, label: mark(DELIVERED, t('views.standard')), enabled: true },
    ...views.map((view) => ({
      kind: 'command' as const, id: `${APPLY}${view.id}`, enabled: true,
      label: mark(view.id, view.shared ? t('views.sharedName', { name: view.name }) : view.name),
    })),
    { kind: 'separator' as const },
    // Save needs a view of the user that is active (R-SMX-82): the delivered view is never replaced.
    {
      kind: 'command' as const, id: 'save', label: t('views.save'), enabled: !locked && active !== undefined && active.mine && modified,
      reason: locked ?? (!active ? t('views.saveStandard') : !active.mine ? t('views.notOwner') : !modified ? t('views.unchanged') : undefined),
    },
    { kind: 'command' as const, id: 'saveAs', label: t('views.saveAs'), enabled: !locked, reason: locked },
    { kind: 'command' as const, id: 'manage', label: t('views.manage'), enabled: true },
    { kind: 'separator' as const },
    { kind: 'command' as const, id: 'reset', label: t('views.reset'), enabled: true },
  ];

  const one = picked.length === 1 ? views.find((view) => view.id === picked[0]) : undefined;
  const pickedViews = views.filter((view) => picked.includes(view.id));
  const allMine = pickedViews.length > 0 && pickedViews.every((view) => view.mine);
  const needOne = one ? undefined : t('views.selectOne');
  const needMine = locked ?? needOne ?? (one!.mine ? undefined : t('views.notOwner'));
  const toggle = (id: string, on: boolean): void => setPicked(on ? [...picked, id] : picked.filter((item) => item !== id));

  return (
    <span class="viewswitch" data-testid="view-switcher" data-view={activeName} data-modified={modified ? 'true' : 'false'}>
      <MenuButton items={items} onRun={run} label={t('views.menu')} text={title} icon="list" size="sm" testId="view-menu" />
      {dialog === 'saveAs' ? (
        <Dialog
          title={t('views.saveAs')} onClose={close} testId="view-save-as"
          footer={(
            <>
              <Button onClick={close}>{t('kit.cancel')}</Button>
              <Button variant="primary" data-testid="view-save-as-ok" onClick={() => attempt(() => props.onSaveAs(name, shared), close)}>{t('form.save')}</Button>
            </>
          )}
        >
          <form
            class="stack" onSubmit={(event) => {
              event.preventDefault();
              attempt(() => props.onSaveAs(name, shared), close);
            }}
          >
            <Field id="view-name" label={t('views.name')} required error={problem || undefined}>
              <TextInput id="view-name" value={name} onInput={setName} autoFocus invalid={problem.length > 0} />
            </Field>
            <Toggle checked={shared} onChange={setShared} label={t('views.shareWithTeam')} id="view-shared" />
          </form>
        </Dialog>
      ) : null}
      {dialog === 'manage' ? (
        <Dialog title={t('views.manage')} onClose={close} wide testId="view-manage" footer={<Button variant="primary" data-autofocus="" onClick={close}>{t('kit.close')}</Button>}>
          <div class="stack">
            {problem ? <p class="viewswitch__problem" role="alert">{problem}</p> : null}
            <ul class="viewswitch__list" aria-label={t('views.menu')}>
              <li class="viewswitch__row">
                <span class="viewswitch__check" />
                <span class="viewswitch__name">{t('views.standard')}</span>
                <span class="viewswitch__tags">
                  <span class="viewswitch__tag">{t('views.delivered')}</span>
                  {props.personalDefault === DELIVERED ? <span class="viewswitch__tag">{t('views.myDefault')}</span> : null}
                  {props.workspaceDefault === DELIVERED ? <span class="viewswitch__tag">{t('views.teamDefault')}</span> : null}
                </span>
              </li>
              {views.map((view) => (
                <li key={view.id} class="viewswitch__row" data-testid="view-row" data-name={view.name}>
                  <input
                    type="checkbox" class="viewswitch__check" checked={picked.includes(view.id)} aria-label={view.name}
                    onChange={(event) => toggle(view.id, event.currentTarget.checked)}
                  />
                  {renaming === view.id ? (
                    <form
                      class="viewswitch__rename" onSubmit={(event) => {
                        event.preventDefault();
                        attempt(() => props.onRename(view.id, name), () => setRenaming(null));
                      }}
                    >
                      <TextInput value={name} onInput={setName} autoFocus label={t('views.name')} />
                      <Button size="sm" type="submit" variant="primary">{t('kit.ok')}</Button>
                    </form>
                  ) : <span class="viewswitch__name">{view.name}</span>}
                  <span class="viewswitch__tags">
                    {view.id === activeId ? <span class="viewswitch__tag viewswitch__tag--on">{t('views.active')}</span> : null}
                    <span class="viewswitch__tag">{view.shared ? t('views.shared') : t('views.personal')}</span>
                    {view.mine ? null : <span class="viewswitch__tag">{t('views.ofAnother')}</span>}
                    {props.personalDefault === view.id ? <span class="viewswitch__tag">{t('views.myDefault')}</span> : null}
                    {view.workspaceDefault ? <span class="viewswitch__tag">{t('views.teamDefault')}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
            {views.length === 0 ? <p class="muted">{t('views.none')}</p> : null}
            <div class="viewswitch__actions">
              <Button size="sm" disabled={needOne ?? false} onClick={() => attempt(() => props.onApply(one!.id), close)}>{t('views.apply')}</Button>
              <Button
                size="sm" disabled={needMine ?? false} data-testid="view-rename"
                onClick={() => {
                  setName(one!.name);
                  setRenaming(one!.id);
                }}
              >
                {t('views.rename')}
              </Button>
              <Button size="sm" disabled={locked ?? needOne ?? false} onClick={() => attempt(() => props.onDuplicate(one!.id))}>{t('views.duplicate')}</Button>
              <Button size="sm" disabled={needMine ?? false} data-testid="view-share" onClick={() => attempt(() => props.onShare(one!.id, !one!.shared))}>
                {one?.shared ? t('views.unshare') : t('views.share')}
              </Button>
              <Button
                size="sm" disabled={locked ?? needOne ?? false}
                onClick={() => attempt(() => props.onPersonalDefault(props.personalDefault === one!.id ? undefined : one!.id))}
              >
                {one && props.personalDefault === one.id ? t('views.unsetMyDefault') : t('views.setMyDefault')}
              </Button>
              <Button
                size="sm" disabled={locked ?? needOne ?? false}
                onClick={() => attempt(() => props.onWorkspaceDefault(one!.workspaceDefault ? DELIVERED : one!.id))}
              >
                {one?.workspaceDefault ? t('views.unsetTeamDefault') : t('views.setTeamDefault')}
              </Button>
              <Button
                size="sm" variant="danger" data-testid="view-delete"
                disabled={locked ?? (picked.length === 0 ? t('views.selectSome') : allMine ? false : t('views.notOwner'))}
                onClick={() => attempt(() => props.onDelete(picked), () => setPicked([]))}
              >
                {t('views.delete')}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </span>
  );
}
