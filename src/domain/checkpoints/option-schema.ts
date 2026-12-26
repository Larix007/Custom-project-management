// The options of the checkpoints feature as the configuration screen edits
// them (architecture § 8 bis D): the delivered templates of the checkpoints, when one is due soon, what a decision asks.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

const STATES = choices(['late', 'Late', 'En retard'], ['soon', 'Due soon', 'Bientôt dû'], ['undated', 'Undated', 'Sans date'], ['open', 'Open', 'Ouvert'], ['done', 'Done', 'Fait'], ['none', 'No closing item', 'Sans élément de clôture']);

export const CHECKPOINT_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    'derived.soonDays': { type: 'number', integer: true, min: 0, max: 365, label: both('A checkpoint is due soon within (days)', 'Un jalon est bientôt dû à moins de (jours)') },
    'derived.defaults': { type: 'items', label: both('Checkpoint templates', 'Modèles de jalons'), help: both('The checkpoints a project starts with: a name, the type that closes it, the types it requires.', 'Les jalons avec lesquels un projet démarre : un nom, le type qui le clôt, les types qu’il exige.') },
    'derived.defaults.*.name': { type: 'text', required: true, maxLength: 80, label: both('Name of the checkpoint', 'Nom du jalon') },
    'derived.defaults.*.required': { type: 'items', unique: true, label: both('Required types', 'Types exigés') },
    'derived.shows.*.states': { type: 'items', unique: true, label: both('States shown', 'États affichés') },
    'derived.shows.*.states.*': { type: 'choice', choices: STATES, label: both('State', 'État') },
    'derived.labels': { type: 'items', label: both('How the lines are named', 'Comment les lignes sont nommées'), help: both('For each level, the fields written one after the other: a number, then a name.', 'Pour chaque niveau, les champs écrits l’un après l’autre : un numéro, puis un nom.') },
    'approval.blocking': { type: 'bool', label: both('A step waits for its checkpoint', 'Une étape attend son jalon') },
    'approval.decisions.*.needsAll': { type: 'bool', label: both('Needs every required item done', 'Exige tous les éléments requis faits') },
    'approval.decisions.*.needsComment': { type: 'bool', label: both('Needs a comment', 'Exige un commentaire') },
    'approval.decisions.*.asksDate': { type: 'bool', label: both('Asks for a date', 'Demande une date') },
  },
};
