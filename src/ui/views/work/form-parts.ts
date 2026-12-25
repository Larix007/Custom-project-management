// What the work feature plugs into the generated windows of the records
// (architecture § 8 bis C): the three dates of an item that follow each
// other while they are typed and its save through the arbitration of the
// form (F-SCH-12, F-SCH-13, F-SCH-14), the quotes of the supplier in the form
// of a sourcing line (F-SCH-31), the other suppliers of a role in a list
// (F-SCH-26). The windows themselves are described by the pack.
import type { FormPart, FormPartInput, ListPart } from '../../../application/plugins/form-parts';
import { contextOf } from '../../../application/work/context';
import { eventFormChoices } from '../../../application/work/events';
import { isSourcingEntity, otherSuppliers, quoteChoices, sourcingFields } from '../../../application/work/form-lists';
import { dateFields, isItemEntity, liveDates, saveLive, typedStart, type FormEntries } from '../../../application/work/form-live';
import { itemLabel, lineLabel } from '../../../domain/work/model';
import type { App } from '../../shell/app-model';

const entriesOf = (input: FormPartInput): FormEntries => ({ record: input.record, draft: input.draft, opening: input.opening, typed: input.typed });

/** F-SCH-14: `work.dates`, named by the window of the work items. */
export const datesPart: FormPart<App> = {
  fieldLeft: (app, input, field) => (isItemEntity(app.ws, input.entity) ? liveDates(app.ws, entriesOf(input), field) : undefined),
  // A new item opened on its type (a cell of the schedule) starts with the lead time of that type.
  defaults(app, input) {
    const fields = isItemEntity(app.ws, input.entity) ? dateFields(app.ws) : undefined;
    if (!fields?.type || !fields.leadTime || input.draft[fields.type] === undefined) return undefined;
    return liveDates(app.ws, { draft: input.draft, opening: input.opening, typed: new Set() }, fields.type);
  },
  values: (app, input) => (isItemEntity(app.ws, input.entity) ? typedStart(app.ws, entriesOf(input)) : undefined),
  save: (app, input, save) => (isItemEntity(app.ws, input.entity) ? saveLive(app.ws, entriesOf(input), save.values, save.label) : undefined),
};

/** F-SCH-31: `work.sourcing`, named by the window of a sourcing line: its quotes are those of its supplier. */
export const sourcingPart: FormPart<App> = {
  choices(app, input, field) {
    const fields = isSourcingEntity(app.ws, input.entity) ? sourcingFields(app.ws) : undefined;
    if (!fields?.quote || field.key !== fields.quote) return undefined;
    return quoteChoices(app.ws, { supplier: input.draft[fields.supplier], line: input.draft[fields.line], held: input.record?.[fields.quote] });
  },
  // Another supplier picked: the quote of the previous one no longer applies.
  fieldLeft(app, input, field) {
    const fields = isSourcingEntity(app.ws, input.entity) ? sourcingFields(app.ws) : undefined;
    if (!fields?.quote || field !== fields.supplier || !input.draft[fields.quote]) return undefined;
    const offered = quoteChoices(app.ws, { supplier: input.draft[fields.supplier], line: input.draft[fields.line], held: undefined }) ?? [];
    return offered.some((choice) => choice.value === input.draft[fields.quote!]) ? undefined : { [fields.quote]: null };
  },
};

/** F-SCH-26: `work.sourcing` as a list part: `other:<ROLE>` = the suppliers of that role after the first. */
export const sourcingListPart: ListPart<App> = {
  text: (app, _entity, row, key) => (key.startsWith('other:') ? otherSuppliers(app.ws, row.id, key.slice('other:'.length)) : ''),
};

/** F-SCH-16, F-SCH-30: `work.labels`, how a window names the record it is opened on: an item with its line ("P / PN - Type"), a line with those above it ("P / PN"). */
export const labelsListPart: ListPart<App> = {
  text(app, entity, row, key) {
    const ctx = contextOf(app.ws);
    if (!ctx) return '';
    if (key === 'item') return entity === ctx.options.item.entity ? itemLabel(ctx, row) : '';
    const level = ctx.levels.find((candidate) => candidate.entity === entity);
    return key === 'line' && level ? lineLabel(ctx, { level, id: row.id }) : '';
  },
};

/**
 * F-SCH-42, R-SCH-76: `work.events`, named by the window of an event of a project: the lines offered are the living
 * lines of ITS project (the line of the event kept when it was deleted since), the categories leave the reserved ones out.
 */
export const eventsPart: FormPart<App> = {
  choices(app, input, field) {
    const options = contextOf(app.ws)?.options.events;
    if (!options || options.entity !== input.entity) return undefined;
    const isLine = field.key === options.fields.line;
    if (!isLine && field.key !== options.fields.category) return undefined;
    const project = input.draft[options.fields.project];
    const choices = eventFormChoices({ ...app.ws, i18n: { locale: app.locale, t: app.t, has: (key: string) => app.t(key) !== key } }, typeof project === 'string' ? project : '', input.record?.id);
    // The first item of each list (no line, no category) is the empty choice of the field itself.
    return (isLine ? choices.lines : choices.categories).filter((choice) => choice.value !== '');
  },
  // Another project picked: a line of the previous one no longer applies.
  fieldLeft(app, input, field) {
    const options = contextOf(app.ws)?.options.events;
    if (!options || options.entity !== input.entity || field !== options.fields.project || !options.fields.line || !input.draft[options.fields.line]) return undefined;
    const project = input.draft[options.fields.project];
    const lines = eventFormChoices(app.ws, typeof project === 'string' ? project : '').lines;
    return lines.some((line) => line.value === input.draft[options.fields.line!]) ? undefined : { [options.fields.line]: null };
  },
};
