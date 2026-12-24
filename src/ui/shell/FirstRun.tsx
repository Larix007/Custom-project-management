// The first-run screen: nothing is stored yet, the user says what the
// workspace starts from - one of the delivered packs, or an exported file.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { Locale } from '../../core/i18n';
import type { ConfigPack } from '../../core/model/pack';
import { Icon } from '../kit/icons';
import type { Translate } from '../kit/context';
import type { PackOption } from './pack-choice';

export interface FirstRunProps {
  options: readonly PackOption[];
  locale: Locale;
  t: Translate;
  /** Said above the choices: why the screen is shown when it is not a first run. */
  notice?: string;
  onStart(pack: ConfigPack): Promise<void>;
  /** Resolves with what went wrong, or nothing when the file was opened or none was picked. */
  onImport(): Promise<string | void>;
}

export function FirstRun({ options, locale, t, notice, onStart, onImport }: FirstRunProps): JSX.Element {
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
      <p class="firstrun__foot">{t('firstRun.foot')}</p>
    </main>
  );
}
