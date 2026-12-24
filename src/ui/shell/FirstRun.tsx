// The first-run screen: nothing is stored yet, the user says what the
// workspace starts from - one of the delivered packs, or an exported file.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { Locale } from '../../application/i18n/i18n';
import type { Environment } from '../../application/ports/environment';
import type { ProfileDraft } from '../../application/personal';
import type { ConfigPack } from '../../domain/model/pack';
import { colorOf, initialsOf, PROFILE_COLORS } from '../../domain/personal';
import { Avatar, Swatches } from '../kit/Avatar';
import { Icon } from '../kit/icons';
import type { Translate } from '../kit/context';
import type { PackOption } from './pack-choice';
import { RestorePoints } from './RestorePoints';

export interface FirstRunProps {
  options: readonly PackOption[];
  locale: Locale;
  t: Translate;
  /** Said above the choices: why the screen is shown when it is not a first run. */
  notice?: string;
  onStart(pack: ConfigPack): Promise<void>;
  /** Resolves with what went wrong, or nothing when the file was opened or none was picked. */
  onImport(): Promise<string | void>;
  /** The restore points of this device: a workspace left or replaced can be taken back from here. */
  env: Pick<Environment, 'restorePoints'>;
  onRestore(pointId: string): Promise<string | void>;
  /** Who uses this device: the profile the workspace opens with, editable afterwards. */
  profile: ProfileDraft;
  onProfile(profile: ProfileDraft): void;
}

export function FirstRun({ options, locale, t, notice, onStart, onImport, env, onRestore, profile, onProfile }: FirstRunProps): JSX.Element {
  const [who, setWho] = useState(profile);
  const change = (patch: Partial<ProfileDraft>): void => {
    const next = { ...who, ...patch };
    setWho(next);
    onProfile(next);
  };
  const color = who.color || colorOf(who.name);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const act = (gesture: () => Promise<string | void>) => (): void => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    void gesture().then(
      (said) => {
        setBusy(false);
        if (said) setProblem(said);
      },
      (error: unknown) => {
        setBusy(false);
        setProblem(error instanceof Error ? error.message : String(error));
      },
    );
  };
  return (
    <main class="firstrun" data-testid="first-run" aria-busy={busy}>
      <header class="firstrun__head">
        <span class="firstrun__logo" aria-hidden="true">J</span>
        <h1>{t('firstRun.title')}</h1>
        <p>{t('firstRun.lead')}</p>
      </header>
      {notice ? <p class="firstrun__notice" role="status" data-testid="first-run-notice">{notice}</p> : null}
      {problem ? <p class="firstrun__problem" role="alert" data-testid="first-run-problem">{problem}</p> : null}
      <section class="firstrun__profile" aria-label={t('profile.you')}>
        <Avatar initials={initialsOf(who.name)} color={color} size="lg" />
        <label class="firstrun__name">
          <span>{t('profile.yourName')}</span>
          <input
            type="text" class="input" value={who.name} maxLength={60} autocomplete="off" data-testid="first-run-name"
            onInput={(event) => change({ name: event.currentTarget.value })}
          />
        </label>
        <Swatches colors={PROFILE_COLORS} value={color} onChange={(next) => change({ color: next })} label={t('profile.color')} />
      </section>
      <ul class="firstrun__choices">
        {options.map((option) => (
          <li key={option.pack.id}>
            <button type="button" class="firstrun__choice" disabled={busy} onClick={act(() => onStart(option.pack))} data-testid={`first-run-${option.pack.id}`}>
              <span class="firstrun__icon"><Icon name="projects" size="lg" /></span>
              <strong>{option.title[locale]}</strong>
              <span>{option.text[locale]}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" class="firstrun__choice" disabled={busy} onClick={act(onImport)} data-testid="first-run-import">
            <span class="firstrun__icon"><Icon name="upload" size="lg" /></span>
            <strong>{t('firstRun.import')}</strong>
            <span>{t('firstRun.importText')}</span>
          </button>
        </li>
      </ul>
      <RestorePoints env={env} t={t} onRestore={onRestore} quiet />
      <p class="firstrun__foot">{t('firstRun.foot')}</p>
    </main>
  );
}
