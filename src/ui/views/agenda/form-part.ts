// `agenda.followUp`: the questions a follow-up date raises, asked by the
// window of a work item or of a sub-item before it saves (R-PLN-74), in the
// words of the follow-up dialog. Named by the window of the pack.
import { formFollowUpWarnings } from '../../../application/agenda/form-follow-up';
import type { FormPart } from '../../../application/plugins/form-parts';
import { warningText } from '../../../domain/agenda/wording';
import type { App } from '../../shell/app-model';
import { servicesOf } from './state';

export const followUpPart: FormPart<App> = {
  questions: (app, input) => formFollowUpWarnings(servicesOf(app), input.entity, { record: input.record, draft: input.draft })
    .map((warning) => warningText({ ...warning, date: app.formats().date(warning.date) as typeof warning.date }, app.t)),
};
