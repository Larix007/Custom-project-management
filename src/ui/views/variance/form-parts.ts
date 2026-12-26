// What the variance report plugs into the generated windows of the records:
// the comment of a month, an event begun for the reader (F-VAR-11, V-134).
import type { FormPart } from '../../../application/plugins/form-parts';
import { varianceContext } from '../../../application/variance/context';
import { commentProblem, eventOptions } from '../../../application/variance/events';
import { wordsOf } from '../../../application/variance/report';
import type { App } from '../../shell/app-model';
import { servicesOf } from './state';

/** `variance.comment`, named by the window of an event: its first words left alone describe nothing. */
export const commentPart: FormPart<App> = {
  problem(app, input, save) {
    const ctx = varianceContext(servicesOf(app));
    const options = ctx ? eventOptions(ctx) : undefined;
    if (!ctx || !options || input.mode !== 'create' || input.entity !== options.entity) return undefined;
    return commentProblem(ctx, input.opening, save.values[options.fields.description], wordsOf(ctx).month);
  },
};
