// The variance report on the dashboard of a project, from the same use case
// as the view: the S-curve of the earned value, the variance at completion
// by category, and the cost indicators of the project as figures.
import type { ComponentChildren, JSX } from 'preact';
import { varianceReport, wordsOf, type VarianceResult } from '../../../application/variance/report';
import { cellIsBad, cellText } from '../../../domain/variance/report';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { WidgetProps } from '../../shell/plugins';
import { SCurve, VarianceBars, type ChartWords } from './Charts';
import { chartDimensionLabel, reportView, servicesOf } from './state';

function Frame({ projectId, testId, children }: { projectId?: string; testId: string; children(result: VarianceResult, words: ChartWords, dimension: string): ComponentChildren }): JSX.Element {
  const app = useApp();
  useDataVersion();
  const { t } = app;
  if (!projectId) return <p class="widget__empty" data-testid={testId}>{t('variance.widget.noProject')}</p>;
  const formats = app.formats();
  const signs = { group: formats.group, decimal: formats.decimal };
  const result = varianceReport(servicesOf(app), projectId, { signs });
  if (!result) return <p class="widget__empty" data-testid={testId}>{t('variance.empty.noReport')}</p>;
  const words = wordsOf(result.ctx, signs);
  const viewId = reportView(app);
  return (
    <div class="variance-widget" data-testid={testId}>
      {children(result, { t, money: words.money, month: words.month }, chartDimensionLabel(app, result.ctx))}
      {viewId ? <button type="button" class="variance-link" onClick={() => app.navigate({ page: 'project', projectId, viewId })}>{t('variance.widget.open')}</button> : null}
    </div>
  );
}

export function CurveWidget({ projectId }: WidgetProps): JSX.Element {
  return (
    <Frame projectId={projectId} testId="variance-widget-curve">
      {(result, words) => <SCurve compact points={result.curve} statusMonth={result.data.earned?.statusMonth ?? result.data.currentMonth} words={words} />}
    </Frame>
  );
}

export function BarsWidget({ projectId }: WidgetProps): JSX.Element {
  return (
    <Frame projectId={projectId} testId="variance-widget-bars">
      {(result, words, dimension) => <VarianceBars compact bars={result.bars} dimension={dimension} words={words} />}
    </Frame>
  );
}

/** The first row of the indicators and of the earned value (the project): each measure as a figure, the unfavourable ones said so. */
export function IndicatorsWidget({ projectId }: WidgetProps): JSX.Element {
  return (
    <Frame projectId={projectId} testId="variance-widget-indicators">
      {(result, words) => {
        const tiles = result.report.sections.filter((section) => section.id === 'indicators' || section.id === 'earned').flatMap((section) => {
          const row = section.rows[0];
          const wanted = section.id === 'earned' ? section.columns.filter((column) => column.format === 'index') : section.columns;
          return row ? wanted.map((column) => ({ id: `${section.id}.${column.id}`, title: column.title, text: cellText(column, row.cells[column.id]), bad: cellIsBad(column, row.cells[column.id]) })) : [];
        });
        if (tiles.length === 0) return <p class="widget__empty">{words.t('variance.chart.empty')}</p>;
        return (
          <dl class="variance-tiles">
            {tiles.map((tile) => (
              <div key={tile.id} class={`variance-tile${tile.bad ? ' variance-tile--bad' : ''}`}>
                <dt>{tile.title}</dt>
                <dd>{tile.text === '' ? '—' : tile.text}{tile.bad ? <span class="variance-tile__flag"> {words.t('variance.tone.bad')}</span> : null}</dd>
              </div>
            ))}
          </dl>
        );
      }}
    </Frame>
  );
}
