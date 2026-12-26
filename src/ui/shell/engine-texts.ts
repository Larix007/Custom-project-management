// The texts of the interface the features and the shell bring, in both
// languages, over those of the kernel (application/i18n): one place the
// application reads them from, and the test of the bilingual packs with it.
import { AGENDA_TEXTS } from '../../application/agenda/texts';
import { ARCHIVE_TEXTS } from '../../application/archive/texts';
import { ADJUST_TEXTS } from '../../application/budget-adjust/texts';
import { VERSION_TEXTS } from '../../application/budget-versions/texts';
import { BUDGET_TEXTS } from '../../application/budget/texts';
import { CHECKPOINT_TEXTS } from '../../application/checkpoints/texts';
import { COMMENT_TEXTS } from '../../application/comments/texts';
import { DOCUMENT_TEXTS } from '../../application/documents/texts';
import { GANTT_TEXTS } from '../../application/gantt/texts';
import { GUIDE_TEXTS } from '../../application/guide/texts';
import { HELP_TEXTS } from '../../application/help/texts';
import { IMPORT_TEXTS } from '../../application/imports/texts';
import { MAINTENANCE_TEXTS } from '../../application/maintenance/texts';
import { MATRIX_TEXTS } from '../../application/matrix/texts';
import { OUTLINE_TEXTS } from '../../application/outline/texts';
import { OVERVIEW_TEXTS } from '../../application/overview/texts';
import { PLANNING_TEXTS } from '../../application/planning/texts';
import { PROJECTS_TEXTS } from '../../application/projects/texts';
import { REFERENTIALS_TEXTS } from '../../application/referentials/texts';
import { TEMPLATE_TEXTS } from '../../application/templates/texts';
import { VARIANCE_TEXTS } from '../../application/variance/texts';
import { WORK_TEXTS } from '../../application/work/texts';
import { KIT_TEXTS } from '../kit/texts';
import { SHELL_TEXTS } from './texts';

export const ENGINE_TEXTS: Record<'en' | 'fr', Record<string, string>> = {
  en: {
    ...DOCUMENT_TEXTS.en,
    ...ARCHIVE_TEXTS.en,
    ...KIT_TEXTS.en,
    ...SHELL_TEXTS.en,
    ...MAINTENANCE_TEXTS.en,
    ...REFERENTIALS_TEXTS.en,
    ...GUIDE_TEXTS.en,
    ...HELP_TEXTS.en,
    ...WORK_TEXTS.en,
    ...MATRIX_TEXTS.en,
    ...PLANNING_TEXTS.en,
    ...GANTT_TEXTS.en,
    ...IMPORT_TEXTS.en,
    ...CHECKPOINT_TEXTS.en,
    ...BUDGET_TEXTS.en,
    ...ADJUST_TEXTS.en,
    ...VERSION_TEXTS.en,
    ...AGENDA_TEXTS.en,
    ...TEMPLATE_TEXTS.en,
    ...OUTLINE_TEXTS.en,
    ...OVERVIEW_TEXTS.en,
    ...COMMENT_TEXTS.en,
    ...PROJECTS_TEXTS.en,
    ...VARIANCE_TEXTS.en,
  },
  fr: {
    ...DOCUMENT_TEXTS.fr,
    ...ARCHIVE_TEXTS.fr,
    ...KIT_TEXTS.fr,
    ...SHELL_TEXTS.fr,
    ...MAINTENANCE_TEXTS.fr,
    ...REFERENTIALS_TEXTS.fr,
    ...GUIDE_TEXTS.fr,
    ...HELP_TEXTS.fr,
    ...WORK_TEXTS.fr,
    ...MATRIX_TEXTS.fr,
    ...PLANNING_TEXTS.fr,
    ...GANTT_TEXTS.fr,
    ...IMPORT_TEXTS.fr,
    ...CHECKPOINT_TEXTS.fr,
    ...BUDGET_TEXTS.fr,
    ...ADJUST_TEXTS.fr,
    ...VERSION_TEXTS.fr,
    ...AGENDA_TEXTS.fr,
    ...TEMPLATE_TEXTS.fr,
    ...OUTLINE_TEXTS.fr,
    ...OVERVIEW_TEXTS.fr,
    ...COMMENT_TEXTS.fr,
    ...PROJECTS_TEXTS.fr,
    ...VARIANCE_TEXTS.fr,
  },
};
