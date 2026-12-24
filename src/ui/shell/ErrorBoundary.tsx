// The error boundary of the shell (F-APP-35): a screen
// that fails to draw never leaves a blank page. The user reads what went
// wrong in plain words, with a report to copy, and chooses how to go on:
// try again, go back to the projects, save a copy of the workspace, reload.
// The error goes to the activity log, never to a raw alert.
import { Component, type ComponentChildren, type JSX } from 'preact';
import { Button } from '../kit/Button';
import { copyText } from '../kit/notify';
import type { App } from './app-model';
import { saveCopy } from './upkeep-commands';
import { failureReport, upkeepOf } from './upkeep';

interface Props {
  app: App;
  children: ComponentChildren;
}

interface State {
  error: Error | null;
  /** Where it failed, as the report names it. */
  source: string;
  copied: boolean;
}

/** Makes the next drawing of the shell fail: the way the developer tools test the boundary. */
let crash: (() => void) | null = null;
export function crashForTest(): void {
  crash?.();
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, source: '', copied: false };

  override componentDidMount(): void {
    crash = () => this.setState({ error: new Error('Test failure raised from the developer tools'), source: 'developer tools' });
  }

  override componentWillUnmount(): void {
    crash = null;
  }

  override componentDidCatch(error: unknown): void {
    const failure = error instanceof Error ? error : new Error(String(error));
    const route = window.location.hash || '#/';
    upkeepOf(this.props.app).log.write(`${failure.name}: ${failure.message} @ ${route}`, 'ERROR', 'screen');
    this.setState({ error: failure, source: '', copied: false });
  }

  private report(): string {
    const { app } = this.props;
    const upkeep = upkeepOf(app);
    const pack = app.ws.config.pack();
    return failureReport(this.state.error ?? new Error(''), {
      source: this.state.source || app.t('maintenance.error.screen'),
      version: `${upkeep.build.title} ${upkeep.build.version}${upkeep.build.build ? ` (${upkeep.build.build})` : ''}`,
      pack: `${pack.id} v${pack.version}`, at: app.env.clock(), route: window.location.hash || '#/',
      wrong: app.t('maintenance.error.wrong'), code: app.t('maintenance.error.code'),
    });
  }

  render(): JSX.Element {
    const { app, children } = this.props;
    if (!this.state.error) return <>{children}</>;
    const { t } = app;
    const report = this.report();
    const again = (): void => this.setState({ error: null, source: '', copied: false });
    return (
      <div class="failure" role="alert" data-testid="error-boundary">
        <h1 class="failure__title">{t('maintenance.error.title')}</h1>
        <p class="failure__text">{t('maintenance.error.safe')}</p>
        <pre class="failure__report" data-testid="error-report" tabIndex={0}>{report}</pre>
        <div class="failure__buttons">
          <Button variant="primary" onClick={again} data-testid="error-retry">{t('maintenance.error.retry')}</Button>
          <Button
            onClick={() => {
              window.location.hash = '#/projects';
              app.ui.set({ route: { page: 'projects' }, drawer: null, selection: null, palette: false, history: false, menu: false });
              again();
            }}
            data-testid="error-home"
          >{t('maintenance.error.home')}</Button>
          <Button icon="download" onClick={() => void saveCopy(app)} data-testid="error-copy-workspace">{t('maintenance.cmd.saveCopy')}</Button>
          <Button icon="copy" onClick={() => void copyText(report).then(() => this.setState({ copied: true }))} data-testid="error-copy">
            {this.state.copied ? `${t('maintenance.error.copy')} ✓` : t('maintenance.error.copy')}
          </Button>
          <Button variant="ghost" onClick={() => window.location.reload()} data-testid="error-reload">{t('maintenance.error.reload')}</Button>
        </div>
      </div>
    );
  }
}
