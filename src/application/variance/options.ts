// The options of the report, edited in the application: which sections it
// shows and in which order, the columns of each, the rows of the commitments,
// the charts, and where the progress of the earned value comes from (C-VAR-35:
// estimated from time, or entered on a field of the work item). They are the
// options of the pack (`features.variance`) as the workspace changed them:
// saved as ONE gesture of the history, read at once by every report.
import { ok, refusal, refused, type Result } from '../../domain/model/records';
import {
  CHART_IDS, COMMITMENT_ROWS, SECTION_IDS, SECTION_MEASURES, VARIANCE_FEATURE,
  type ChartId, type CommitmentRow, type SectionId, type VarianceOptions,
} from '../../domain/variance/options';
import { varianceContext, type VarianceContext, type VarianceServices } from './context';

export const OPTIONS_COMMAND = 'variance.options';

/** What the window of the options changes; a part left out keeps its value. */
export interface OptionsPatch {
  /** The sections shown, in order. */
  sections?: readonly string[];
  /** The columns shown of a section, in order. */
  columns?: Partial<Record<SectionId, readonly string[]>>;
  commitmentRows?: readonly string[];
  charts?: readonly string[];
  /** A field of the work item that holds an entered progress; null: the progress is estimated from time. */
  progressField?: string | null;
}

const NUMERIC = new Set(['integer', 'number', 'percent']);

/** C-VAR-35: the fields of the work item an entered progress can be read from: its numbers. */
export function progressFields(ctx: VarianceContext): { key: string; label: string }[] {
  const entity = ctx.budget.work?.options.item.entity;
  const def = entity ? ctx.budget.reader.entityDef(entity) : undefined;
  return (def?.fields ?? []).filter((field) => NUMERIC.has(field.kind)).map((field) => ({ key: field.key, label: field.label }));
}

const within = <T extends string>(given: readonly string[], known: readonly T[]): T[] | null => {
  const unique = [...new Set(given)];
  return unique.every((id) => (known as readonly string[]).includes(id)) ? (unique as T[]) : null;
};

/**
 * Checks and saves the options of the report. A report keeps at least one
 * section and a section at least one column; nothing unknown is stored.
 */
export function updateVarianceOptions(services: VarianceServices, patch: OptionsPatch, label: string): Result<VarianceOptions> {
  const ctx = varianceContext(services);
  const no = (code: string, params: Record<string, string> = {}): Result<VarianceOptions> => refused(refusal(code, services.i18n.t(`refusal.${code}`, params), { params }));
  if (!ctx) return no('VAR_OPTIONS_NONE');
  const change: Record<string, unknown> = {};
  if (patch.sections) {
    const sections = within<SectionId>(patch.sections, SECTION_IDS);
    if (!sections || sections.length === 0) return no('VAR_OPTIONS_SECTIONS');
    change.sections = sections;
  }
  if (patch.columns) {
    const columns: Partial<Record<SectionId, string[]>> = { ...ctx.options.columns };
    for (const [section, ids] of Object.entries(patch.columns) as [SectionId, readonly string[]][]) {
      const kept = SECTION_MEASURES[section] ? within(ids, SECTION_MEASURES[section]) : null;
      if (!kept || kept.length === 0) return no('VAR_OPTIONS_COLUMNS', { section: services.i18n.t(`variance.section.${section}`) });
      columns[section] = kept;
    }
    change.columns = columns;
  }
  if (patch.commitmentRows) {
    const rows = within<CommitmentRow>(patch.commitmentRows, COMMITMENT_ROWS);
    if (!rows) return no('VAR_OPTIONS_UNKNOWN');
    change.commitmentRows = rows;
  }
  if (patch.charts) {
    const charts = within<ChartId>(patch.charts, CHART_IDS);
    if (!charts) return no('VAR_OPTIONS_UNKNOWN');
    change.charts = charts;
  }
  if (patch.progressField !== undefined) {
    const field = patch.progressField ?? '';
    if (field !== '' && !progressFields(ctx).some((candidate) => candidate.key === field)) return no('VAR_OPTIONS_PROGRESS', { field });
    // An override replaces an option: an empty name turns the entered progress off.
    change.progressField = field;
  }
  const saved = services.config.updateOverrides((draft) => {
    const features = (draft.features ?? {}) as Record<string, Record<string, unknown>>;
    draft.features = { ...features, [VARIANCE_FEATURE]: { ...features[VARIANCE_FEATURE], ...change } };
  }, { label, command: OPTIONS_COMMAND });
  if (!saved.ok) return saved;
  return ok(varianceContext(services)!.options);
}
