// The options of the imports feature as the configuration screen edits
// them (architecture § 8 bis D): the layouts of the files read: which gestures a profile offers and under which names, the formats it takes.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

export const IMPORT_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    profiles: { type: 'items', label: both('Import layouts', 'Dispositions d’import'), help: both('One per kind of file: its columns, what it creates and what it fills.', 'Une par sorte de fichier : ses colonnes, ce qu’elle crée et ce qu’elle remplit.') },
    'profiles.*.label': { type: 'text', required: true, maxLength: 80, label: both('Name of the layout', 'Nom de la disposition') },
    'profiles.*.description': { type: 'text', maxLength: 1000, label: both('What the file is', 'Ce qu’est le fichier') },
    'profiles.*.formats': { type: 'items', minItems: 1, unique: true, label: both('Formats read', 'Formats lus') },
    'profiles.*.formats.*': { type: 'choice', choices: choices('xlsx', 'csv', 'tsv', 'paste', 'json'), label: both('Format', 'Format') },
    'profiles.*.choices.create': { type: 'bool', label: both('May add records', 'Peut ajouter des fiches') },
    'profiles.*.choices.fill': { type: 'bool', label: both('May fill empty values', 'Peut remplir les valeurs vides') },
    'profiles.*.choices.replace': { type: 'bool', label: both('May replace values', 'Peut remplacer des valeurs') },
    'profiles.*.choices.clear': { type: 'bool', label: both('May clear values', 'Peut vider des valeurs') },
    'profiles.*.gesture': { type: 'text', required: true, maxLength: 80, label: both('Name of the gesture in the history', 'Nom du geste dans l’historique') },
    'estimates.*.label': { type: 'text', required: true, maxLength: 80, label: both('Name of the structured import', 'Nom de l’import structuré') },
    'estimates.*.description': { type: 'text', maxLength: 1000, label: both('What the file is', 'Ce qu’est le fichier') },
  },
};
