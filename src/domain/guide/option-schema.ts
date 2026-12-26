// The options of the guide feature as the configuration screen edits
// them (architecture § 8 bis D): its steps, their stage, what is optional.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

export const GUIDE_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    title: { type: 'text', required: true, maxLength: 80, label: both('Title of the guide', 'Titre du guide') },
    startQuestion: { type: 'text', maxLength: 1000, label: both('Question asked at the first opening', 'Question posée à la première ouverture') },
    stages: { type: 'items', minItems: 1, label: both('Stages', 'Étapes du parcours') },
    'stages.*.label': { type: 'text', required: true, maxLength: 60, label: both('Name of the stage', 'Nom de l’étape') },
    steps: { type: 'items', minItems: 1, label: both('Steps of the guide', 'Pas du guide'), help: both('In order: each one has a name, a title, a text and what makes it done.', 'Dans l’ordre : chacun a un nom, un titre, un texte et ce qui le rend fait.') },
    'steps.*.name': { type: 'text', required: true, maxLength: 80, label: both('Name of the step', 'Nom du pas') },
    'steps.*.title': { type: 'text', maxLength: 200, label: both('Title of the step', 'Titre du pas') },
    'steps.*.text': { type: 'text', maxLength: 2000, label: both('Text of the step', 'Texte du pas') },
    'steps.*.optional': { type: 'bool', label: both('Optional step', 'Pas facultatif') },
    'steps.*.closeCaption': { type: 'text', maxLength: 40, label: both('Caption of "close"', 'Libellé de « fermer »') },
    'dates.missingWord': { type: 'text', maxLength: 40, label: both('Word for a missing date', 'Mot pour une date manquante') },
  },
};
