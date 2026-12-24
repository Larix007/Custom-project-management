// The options of the report, edited in the application: the sections shown
// and their order, the columns of each, the rows of the commitments, the
// charts, and where the progress of the earned value comes from (C-VAR-35).
// Saved as one gesture of the history; every report reads them at once.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { VarianceContext } from '../../../application/variance/context';
import { progressFields, updateVarianceOptions } from '../../../application/variance/options';
import { CHART_IDS, COMMITMENT_ROWS, SECTION_IDS, SECTION_MEASURES, type SectionId } from '../../../domain/variance/options';
import { Button, IconButton } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf, warn } from './state';

const toggled = (list: readonly string[], value: string, on: boolean, order: readonly string[]): string[] =>
  order.filter((id) => (id === value ? on : list.includes(id)));

export function OptionsDialog({ ctx, onClose }: { ctx: VarianceContext; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { options } = ctx;
  // Every section is listed: those shown first, in their order, then the others.
  const [order, setOrder] = useState<SectionId[]>(() => [...options.sections, ...SECTION_IDS.filter((id) => !options.sections.includes(id))]);
  const [shown, setShown] = useState<string[]>(() => [...options.sections]);
  const [columns, setColumns] = useState<Record<string, string[]>>(() => Object.fromEntries(
    SECTION_IDS.map((id) => [id, [...(options.columns[id] ?? SECTION_MEASURES[id])]]),
  ));
  const [rows, setRows] = useState<string[]>(() => [...options.commitmentRows]);
  const [charts, setCharts] = useState<string[]>(() => [...options.charts]);
  const [progress, setProgress] = useState(options.progressField ?? '');
  const fields = progressFields(ctx);
  const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
  const move = (index: number, by: number): void => {
    const next = [...order];
    const [taken] = next.splice(index, 1);
    next.splice(index + by, 0, taken!);
    setOrder(next);
  };
  const save = (): void => {
    const sections = order.filter((id) => shown.includes(id));
    const saved = updateVarianceOptions(servicesOf(app), {
      sections, columns: Object.fromEntries(sections.map((id) => [id, columns[id] ?? []])), commitmentRows: rows, charts, progressField: progress === '' ? null : progress,
    }, t('variance.options.title'));
    if (!saved.ok) { warn(app, saved.refusal); return; }
    onClose();
  };
  return (
    <Dialog
      title={t('variance.options.title')} onClose={onClose} testId="variance-options"
      footer={<>
        <Button onClick={onClose}>{t('variance.options.cancel')}</Button>
        <Button variant="primary" onClick={save} data-testid="variance-options-save"><span data-autofocus>{t('variance.options.save')}</span></Button>
      </>}
    >
      <div class="stack variance-options">
        <fieldset><legend>{t('variance.options.sections')}</legend>
          <p class="variance-options__help">{t('variance.options.sectionsHelp')}</p>
          {order.map((id, index) => (
            <div key={id} class="variance-options__section" data-testid={`variance-options-section-${id}`}>
              <div class="variance-options__head">
                <label><input type="checkbox" checked={shown.includes(id)} onChange={(event) => setShown(toggled(shown, id, checked(event), SECTION_IDS))} data-testid={`variance-options-show-${id}`} /> <strong>{t(`variance.section.${id}`)}</strong></label>
                <IconButton icon="chevronUp" label={t('variance.options.up')} disabled={index === 0} onClick={() => move(index, -1)} data-testid={`variance-options-up-${id}`} />
                <IconButton icon="chevronDown" label={t('variance.options.down')} disabled={index === order.length - 1} onClick={() => move(index, 1)} data-testid={`variance-options-down-${id}`} />
              </div>
              {shown.includes(id) ? (
                <div class="variance-options__columns">
                  {SECTION_MEASURES[id].map((measure) => (
                    <label key={measure}><input
                      type="checkbox" checked={(columns[id] ?? []).includes(measure)} data-testid={`variance-options-column-${id}-${measure}`}
                      onChange={(event) => setColumns({ ...columns, [id]: toggled(columns[id] ?? [], measure, checked(event), SECTION_MEASURES[id]) })}
                    /> {t(`variance.col.${id}.${measure}`)}</label>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </fieldset>
        {shown.includes('commitments') ? (
          <fieldset><legend>{t('variance.options.rows')}</legend>
            <div class="variance-options__columns">
              {COMMITMENT_ROWS.map((id) => (
                <label key={id}><input type="checkbox" checked={rows.includes(id)} onChange={(event) => setRows(toggled(rows, id, checked(event), COMMITMENT_ROWS))} data-testid={`variance-options-row-${id}`} /> {t(`variance.row.${id}`)}</label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <fieldset><legend>{t('variance.options.charts')}</legend>
          <div class="variance-options__columns">
            {CHART_IDS.map((id) => (
              <label key={id}><input type="checkbox" checked={charts.includes(id)} onChange={(event) => setCharts(toggled(charts, id, checked(event), CHART_IDS))} data-testid={`variance-options-chart-${id}`} /> {t(`variance.chart.${id}`)}</label>
            ))}
          </div>
        </fieldset>
        <label class="field__label" style={{ display: 'block' }}>{t('variance.options.progress')}{' '}
          <select class="input" value={progress} onChange={(event) => setProgress((event.target as HTMLSelectElement).value)} data-testid="variance-options-progress">
            <option value="">{t('variance.options.progressTime')}</option>
            {fields.map((field) => <option key={field.key} value={field.key}>{field.label}</option>)}
          </select>
        </label>
        <p class="variance-options__help">{t('variance.options.progressHelp')}</p>
      </div>
    </Dialog>
  );
}
