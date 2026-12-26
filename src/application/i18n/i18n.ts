// Interface texts (architecture § 4, principle 9): the generic interface is in
// French and in English; the pack chooses the language and may override any
// label. The messages of a pack (the Tracker's, in English) come as they are.
import type { Refusal } from '../../domain/model/records';
import type { I18n } from '../ports/services';
import { DESIGN_TEXTS_EN, DESIGN_TEXTS_FR } from './design-texts';
import { REFUSALS_FR } from './refusals-fr';

export type Locale = 'fr' | 'en';
export type Dictionary = Record<string, string>;

const en: Dictionary = {
  ...DESIGN_TEXTS_EN,
  'app.name': 'Jalons',
  'app.loading': 'Loading…',
  'common.ok': 'OK',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.save': 'Save',
  'common.add': 'Add',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'common.restore': 'Restore',
  'common.create': 'Create',
  'common.search': 'Search or run an action',
  'common.yes': 'Yes',
  'common.no': 'No',
  'common.none': '(none)',
  'common.inactive': '(inactive)',
  'common.andOthers_one': '… and {count} other',
  'common.andOthers_other': '… and {count} others',
  'nav.projects': 'Projects',
  'nav.templates': 'Templates',
  'nav.settings': 'Settings',
  'save.saved': 'Saved',
  'save.pending': 'Unsaved changes',
  'save.saving': 'Saving…',
  'save.error': 'Not saved',
  'readOnly.banner': 'Read-only: {reason}',
  'undo.label': 'Undo {label}',
  'undo.nothing': 'Undo: nothing to undo',
  'undo.done': 'Undone: {label}.',
  'redo.label': 'Redo {label}',
  'redo.nothing': 'Redo: nothing to redo',
  'redo.done': 'Redone: {label}.',
  'delete.marked_one': '{count} record deleted.',
  'delete.marked_other': '{count} records deleted.',
  'restore.nothing': 'Nothing is deleted.',
  'restore.done_one': '{label} restored, with {count} row deleted with it.',
  'restore.done_other': '{label} restored, with {count} rows deleted with it.',
  'restore.stayed': '{count} element(s) deleted with it stay deleted, with what hangs under them: they are no longer at their place ({labels}).',
  'command.unknown': "Unknown command '{id}'.",
  'command.readOnly': 'Read-only: {reason}',
  'gesture.setting': 'Setting: {label}',
  'gesture.seed': 'Delivered data',
  'gesture.packUpdate': 'Pack update {number}: {description}',
  'update.warnings.title': 'Workspace data updated',
  'update.warnings': 'The update of the data of this workspace reports:\n\n{lines}\n\nThe whole report is in the activity log.',
  'update.summary': 'Workspace data updated: {labels}.',
  'update.kept': '{label} {name}{field} was changed, left as it is',
  'update.added': '{count} {labels} added',
  'update.addedOne': '1 {label} added',
  'update.valuesAdded': '{label}: {count} values added',
  'update.valueAdded': '{label}: 1 value added',
  'update.corrected': '{label} {name}: {field} corrected',
  'update.removed': '{label} {name} removed',
  'update.notCorrected': "{label} {name}: {field} '{from}' not changed to '{to}' ({reason})",
  'update.notAdded': '{label} {name} not added ({reason})',
  'update.notRemoved': '{label} {name} not removed ({reason})',
  'gesture.config': 'Configuration',
  'gesture.field.add': 'Add Field: {label}',
  'gesture.field.edit': 'Edit Field: {label}',
  'gesture.field.remove': 'Remove Field: {label}',
  'gesture.list.create': 'Add List: {label}',
  'gesture.list.remove': 'Remove List: {label}',
  'gesture.list.AddListValue': 'Add List Value',
  'gesture.list.ActivateListValue': 'Activate List Value',
  'gesture.list.DeactivateListValue': 'Deactivate List Value',
  'gesture.list.EditListValue': 'Edit List Value',
  'gesture.list.EditListValues': 'Edit List Values',
  'gesture.list.ReorderList': 'Reorder List',
  'gesture.list.EditList': 'Edit List',
  'gesture.view.saveAs': 'Save View: {label}',
  'gesture.view.save': 'Update View: {label}',
  'gesture.view.rename': 'Rename View: {label}',
  'gesture.view.delete': 'Delete View: {label}',
  'gesture.view.share': 'Share View: {label}',
  'gesture.view.unshare': 'Unshare View: {label}',
  'gesture.view.workspaceDefault': 'Default View: {label}',
  'gesture.profile.create': 'New Profile: {label}',
  'gesture.profile.edit': 'Edit Profile: {label}',
  'gesture.profile.remove': 'Remove Profile: {label}',
  'gesture.dashboard.deliver': 'Default Dashboard',
  'gesture.config.import': 'Import Configuration',
  // What stands against an undo, a redo or a value: the same sentences as the domain words them (the keys serve the other languages).
  'undo.problem.tableGone': 'the {entity} table no longer exists',
  'undo.problem.existsAgain': 'this {item} exists again',
  'undo.problem.gone': 'this {item} no longer exists',
  'undo.problem.createdChanged': 'the {item} it created has changed since',
  'undo.problem.linked': 'the {item} it created now has {count} linked record(s) ({names})',
  'undo.problem.deletedSince': 'this {item} has been deleted or restored since',
  'undo.problem.fieldChanged': 'the {field} of this {item} has changed since',
  'undo.problem.deadParent': 'the {parent} of this {item} is deleted',
  'undo.problem.config': 'the configuration has changed since',
  'problem.text': 'a text is expected',
  'problem.integer': 'a whole number is expected',
  'problem.cents': 'an amount in whole cents is expected',
  'problem.number': 'a number is expected',
  'problem.date': 'a date written yyyy-mm-dd is expected',
  'problem.month': 'a month written yyyy-mm is expected',
  'problem.bool': 'true or false is expected',
  'problem.texts': 'a list of texts is expected',
  'problem.belowMin': 'the value cannot be below {limit}',
  'problem.aboveMax': 'the value cannot be above {limit}',
  'problem.notAChoice': 'this value is not one of the choices',
};

const fr: Dictionary = {
  ...DESIGN_TEXTS_FR,
  ...REFUSALS_FR,
  'app.name': 'Jalons',
  'app.loading': 'Chargement…',
  'common.ok': 'OK',
  'common.cancel': 'Annuler',
  'common.close': 'Fermer',
  'common.save': 'Enregistrer',
  'common.add': 'Ajouter',
  'common.edit': 'Modifier',
  'common.delete': 'Supprimer',
  'common.restore': 'Restaurer',
  'common.create': 'Créer',
  'common.search': 'Rechercher ou lancer une action',
  'common.yes': 'Oui',
  'common.no': 'Non',
  'common.none': '(aucun)',
  'common.inactive': '(inactive)',
  'common.andOthers_one': '… et {count} autre',
  'common.andOthers_other': '… et {count} autres',
  'nav.projects': 'Projets',
  'nav.templates': 'Modèles',
  'nav.settings': 'Réglages',
  'save.saved': 'Enregistré',
  'save.pending': 'Modifications non enregistrées',
  'save.saving': 'Enregistrement…',
  'save.error': 'Non enregistré',
  'readOnly.banner': 'Lecture seule : {reason}',
  'undo.label': 'Annuler {label}',
  'undo.nothing': 'Annuler : rien à annuler',
  'undo.done': 'Annulé : {label}.',
  'redo.label': 'Rétablir {label}',
  'redo.nothing': 'Rétablir : rien à rétablir',
  'redo.done': 'Rétabli : {label}.',
  'delete.marked_one': '{count} enregistrement supprimé.',
  'delete.marked_other': '{count} enregistrements supprimés.',
  'restore.nothing': 'Rien n’est supprimé.',
  'restore.done_one': '{label} restauré, avec {count} ligne supprimée en même temps.',
  'restore.done_other': '{label} restauré, avec {count} lignes supprimées en même temps.',
  'restore.stayed': '{count} élément(s) supprimé(s) en même temps restent supprimés, avec ce qui en dépend : ils ne sont plus à leur place ({labels}).',
  'command.unknown': 'Commande inconnue « {id} ».',
  'command.readOnly': 'Lecture seule : {reason}',
  'refusal.COMMAND_UNAVAILABLE': 'Cet espace de travail n’a rien à quoi cette commande s’applique.',
  'gesture.setting': 'Réglage : {label}',
  'gesture.seed': 'Données livrées',
  'gesture.packUpdate': 'Mise à jour du pack {number} : {description}',
  'update.warnings.title': 'Données de l’espace mises à jour',
  'update.warnings': 'La mise à jour des données de cet espace signale :\n\n{lines}\n\nLe compte rendu complet est dans le journal d’activité.',
  'update.summary': 'Données de l’espace mises à jour : {labels}.',
  'update.kept': '{label} {name}{field} modifié par l’équipe, laissé tel quel',
  'update.added': '{labels} : {count} ajouté(s)',
  'update.addedOne': '{label} : 1 ajouté(e)',
  'update.valuesAdded': '{label} : {count} valeurs ajoutées',
  'update.valueAdded': '{label} : 1 valeur ajoutée',
  'update.corrected': '{label} {name} : {field} corrigé',
  'update.removed': '{label} {name} retiré',
  'update.notCorrected': '{label} {name} : {field} « {from} » non remplacé par « {to} » ({reason})',
  'update.notAdded': '{label} {name} non ajouté ({reason})',
  'update.notRemoved': '{label} {name} non retiré ({reason})',
  'gesture.config': 'Configuration',
  'gesture.field.add': 'Ajout du champ : {label}',
  'gesture.field.edit': 'Modification du champ : {label}',
  'gesture.field.remove': 'Retrait du champ : {label}',
  'gesture.list.create': 'Ajout de la liste : {label}',
  'gesture.list.remove': 'Retrait de la liste : {label}',
  'refusal.LIST_VALUE_UNKNOWN': '{label} : valeur inconnue « {value} » (acceptées : {accepted}).',
  'refusal.LIST_NO_LABEL': 'Une liste a besoin d’un nom.',
  'refusal.LIST_EXISTS': 'Une liste nommée « {label} » existe déjà.',
  'refusal.LIST_IN_USE': '{label} donne ses valeurs à {fields} : retirez d’abord ces champs.',
  'gesture.list.AddListValue': 'Ajout d’une valeur de liste',
  'gesture.list.ActivateListValue': 'Activation d’une valeur de liste',
  'gesture.list.DeactivateListValue': 'Désactivation d’une valeur de liste',
  'gesture.list.EditListValue': 'Modification d’une valeur de liste',
  'gesture.list.EditListValues': 'Modification de valeurs de liste',
  'gesture.list.ReorderList': 'Réordonnancement d’une liste',
  'gesture.list.EditList': 'Modification d’une liste',
  'gesture.view.saveAs': 'Enregistrement de la vue : {label}',
  'gesture.view.save': 'Mise à jour de la vue : {label}',
  'gesture.view.rename': 'Renommage de la vue : {label}',
  'gesture.view.delete': 'Suppression de la vue : {label}',
  'gesture.view.share': 'Partage de la vue : {label}',
  'gesture.view.unshare': 'Fin du partage de la vue : {label}',
  'gesture.view.workspaceDefault': 'Vue par défaut : {label}',
  'gesture.profile.create': 'Nouveau profil : {label}',
  'gesture.profile.edit': 'Modification du profil : {label}',
  'gesture.profile.remove': 'Retrait du profil : {label}',
  'gesture.dashboard.deliver': 'Tableau de bord par défaut',
  'gesture.config.import': 'Import de la configuration',
  'refusal.UNDO_BLOCKED': '« {label} » ne peut pas être annulé seul : {count} geste(s) fait(s) ensuite ont écrit les mêmes données ({blockers}). Rien n’a été modifié.',
  'refusal.REDO_BLOCKED': '« {label} » ne peut pas être rétabli seul : {count} autre(s) geste(s) annulé(s) ont écrit les mêmes données ({blockers}). Rien n’a été modifié.',
  'refusal.NOTHING_TO_UNDO': 'Rien à annuler ni à rétablir ici.',
  'refusal.UNDO_REFUSED': 'Annulation de « {label} » refusée : {problem}.\n\nRien n’a été modifié. Ce geste a été retiré de la liste Annuler.',
  'refusal.REDO_REFUSED': 'Rétablissement de « {label} » refusé : {problem}.\n\nRien n’a été modifié. Ce geste a été retiré de la liste Rétablir.',
  'refusal.UNDO_KEPT': 'Annulation de « {label} » refusée : {problem}.\n\nRien n’a été modifié.',
  'refusal.REDO_KEPT': 'Rétablissement de « {label} » refusé : {problem}.\n\nRien n’a été modifié.',
  'undo.problem.tableGone': 'la table {entity} n’existe plus',
  'undo.problem.existsAgain': 'cet élément ({item}) existe de nouveau',
  'undo.problem.gone': 'cet élément ({item}) n’existe plus',
  'undo.problem.createdChanged': 'l’élément créé par ce geste ({item}) a changé depuis',
  'undo.problem.linked': 'l’élément créé par ce geste ({item}) a maintenant {count} {count|enregistrement lié|enregistrements liés} ({names})',
  'undo.problem.deletedSince': 'cet élément ({item}) a été supprimé ou restauré depuis',
  'undo.problem.fieldChanged': '« {field} » de cet élément ({item}) a changé depuis',
  'undo.problem.deadParent': 'le parent ({parent}) de cet élément ({item}) est supprimé',
  'undo.problem.config': 'la configuration a changé depuis',
  'problem.text': 'un texte est attendu',
  'problem.integer': 'un nombre entier est attendu',
  'problem.cents': 'un montant en cents entiers est attendu',
  'problem.number': 'un nombre est attendu',
  'problem.date': 'une date écrite aaaa-mm-jj est attendue',
  'problem.month': 'un mois écrit aaaa-mm est attendu',
  'problem.bool': 'vrai ou faux est attendu',
  'problem.texts': 'une liste de textes est attendue',
  'problem.belowMin': 'la valeur ne peut pas être inférieure à {limit}',
  'problem.aboveMax': 'la valeur ne peut pas être supérieure à {limit}',
  'problem.notAChoice': 'cette valeur ne fait pas partie des choix',
  'refusal.VIEW_NO_NAME': 'Une vue a besoin d’un nom.',
  'refusal.VIEW_RESERVED_NAME': 'Ce nom est réservé à la vue livrée : choisissez-en un autre.',
  'refusal.VIEW_NAME_LONG': 'Le nom d’une vue compte {max} caractères au plus.',
  'refusal.VIEW_NAME_SIGN': 'Le nom d’une vue ne peut pas contenir le caractère « {sign} ».',
  'refusal.VIEW_NAME_TAKEN': 'Une vue de cet écran s’appelle déjà « {name} ».',
  'refusal.VIEW_DELIVERED': 'Standard est la vue livrée : elle ne peut être ni renommée, ni remplacée, ni supprimée. Utilisez « Enregistrer la vue sous… » pour garder ces réglages sous un nom.',
  'refusal.VIEW_NOT_OWNER': '« {name} » appartient à un autre utilisateur : dupliquez-la pour modifier votre propre copie.',
  'refusal.VIEW_UNKNOWN': 'Cette vue n’existe plus.',
  'refusal.VIEW_SELECT_ONE': 'Sélectionnez exactement une vue.',
  'refusal.VIEW_SELECT_SOME': 'Sélectionnez au moins une vue.',
  'refusal.PROFILE_NO_NAME': 'Un profil a besoin d’un nom.',
  'refusal.PROFILE_NAME_LONG': 'Un nom compte {max} caractères au plus.',
  'refusal.PROFILE_NAME_TAKEN': 'Un profil s’appelle déjà « {name} ».',
  'refusal.PROFILE_UNKNOWN': 'Ce profil n’existe plus.',
  'refusal.PROFILE_IN_USE': 'Le profil utilisé ne peut pas être retiré : passez d’abord sur un autre profil.',
  'refusal.SHORTCUT_PLAIN': 'Un raccourci comporte Ctrl ou Alt, ou est une touche de fonction.',
  'refusal.SHORTCUT_TAKEN': '{shortcut} est déjà le raccourci de « {command} ».',
  'refusal.LABEL_LONG': 'Un nom compte {max} caractères au plus.',
  'refusal.CONFIG_FILE_UNREADABLE': 'Ce fichier n’est pas un fichier de configuration lisible.',
  'refusal.CONFIG_FILE_NEWER': 'Ce fichier de configuration a été écrit par une version plus récente de l’application.',
  'refusal.CONFIG_FILE_OTHER_PACK': 'Ce fichier de configuration est celui d’un autre type d’espace ({pack}) : il ne peut pas être appliqué ici.',
  'refusal.GESTURE_OPEN': 'Un geste est encore en cours : réessayez quand il sera terminé.',
  'refusal.READ_ONLY': 'Lecture seule : {reason}',
  'refusal.REQUIRED': '{label} est obligatoire.',
  'refusal.INVALID_VALUE': '{label} : {problem}.',
  'refusal.DUPLICATE': '{label} « {value} » est déjà utilisé par un autre élément ({item}).',
  'refusal.LOCKED_ON_EDIT': '{label} ne se modifie plus une fois l’élément ({item}) créé.',
  'refusal.LAST_RECORD': 'Il faut au moins un élément ({item}).',
  'refusal.REFERENCED': 'Cet élément ({title}) est encore utilisé par {count} enregistrement(s) : il ne peut pas être retiré.',
  'refusal.PARENT_MISSING': 'Le parent ({parentItem}) de cet élément ({item}) n’existe plus.',
  'refusal.PARENT_DELETED': 'Son parent ({parentItem} {parentTitle}) est supprimé : restaurez-le d’abord.',
  'refusal.REFERENCE_DELETED': '{parentItem} {parentTitle} est supprimé, et cet élément ({item}) en a besoin : restaurez d’abord {parentItem} {parentTitle}.',
  'refusal.CASCADE_PARENT_DELETED': '« {title} » ({item}) revient avec cet élément, et son parent ({parentItem} {parentTitle}) est supprimé : restaurez d’abord {parentItem} {parentTitle}.',
  'refusal.CASCADE_PARENT_MISSING': '« {title} » ({item}) revient avec cet élément, et son parent ({parentItem} {parentTitle}) n’existe plus : restaurez d’abord {parentItem} {parentTitle}.',
  'refusal.CASCADE_REFERENCE_DELETED': '« {title} » ({item}) revient avec cet élément, et {parentItem} {parentTitle} dont il a besoin est supprimé : restaurez d’abord {parentItem} {parentTitle}.',
  'refusal.LIVE_TWIN': '« {title} » ({item}) ne peut pas revenir : un élément vivant occupe déjà sa place. Supprimez d’abord celui-ci, ou gardez-le.',
  'refusal.STALE': 'Cet élément ({item}) a changé depuis sa lecture : rien n’a été enregistré.',
};

export const DICTIONARIES: Record<Locale, Dictionary> = { en, fr };

/**
 * The plural category of a count: French counts 0 and 1 as singular,
 * English only 1.
 */
export function pluralCategory(locale: Locale, count: number): 'one' | 'other' {
  const n = Math.abs(count);
  if (locale === 'fr') return n < 2 ? 'one' : 'other';
  return n === 1 ? 'one' : 'other';
}

/** `one` or `other` according to the count: plural(2, 'task', 'tasks', 'en') → "tasks". */
export function plural(count: number, one: string, other: string, locale: Locale = 'en'): string {
  return pluralCategory(locale, count) === 'one' ? one : other;
}

/**
 * `{name}` gives the value of a parameter; `{name|one|other}` gives the word that agrees with the count
 * `name` in the language of the text: "{rows} {rows|row|rows} in {tables} {tables|table|tables}". A sentence
 * with one count may also be written twice, under "key_one" and "key_other" (see `createI18n`).
 */
function fill(template: string, params: Record<string, unknown>, locale: Locale): string {
  return template.replace(/\{(\w+)(?:\|([^{}|]*)\|([^{}|]*))?\}/g, (whole, name: string, one: string | undefined, other: string | undefined) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return whole;
    if (one === undefined || other === undefined) return String(params[name] ?? '');
    return pluralCategory(locale, Number(params[name])) === 'one' ? one : other;
  });
}

export interface I18nOptions {
  locale: Locale;
  /** Label overrides of the pack (and of the workspace): they win over the dictionaries. */
  labels?: Dictionary | (() => Dictionary);
  /** Extra dictionaries registered by features, by locale. */
  extra?: Partial<Record<Locale, Dictionary>>;
}

export interface I18nApi extends I18n {
  /** Adds the texts of a feature; a key already present is replaced. */
  register(locale: Locale, dictionary: Dictionary): void;
  /** From now on the texts come in `locale`: the language of the user, once it is known (the services keep this same object). */
  speak(locale: Locale): void;
  plural(count: number, one: string, other: string): string;
}

/**
 * Text lookup: pack labels, then the dictionary of the locale, then English,
 * then the key itself. With a numeric `count`, "key_one" / "key_other" is
 * tried first; a word inside a sentence agrees with any count through
 * `{name|one|other}`. A pack that words `key` itself (the exact sentence of
 * the application it ports, "N row(s)") is heard before the plural forms of
 * the engine.
 */
export function createI18n(options: I18nOptions): I18nApi {
  let locale = options.locale;
  const local: Record<Locale, Dictionary> = {
    en: { ...en, ...options.extra?.en },
    fr: { ...fr, ...options.extra?.fr },
  };
  const labels = (): Dictionary =>
    typeof options.labels === 'function' ? options.labels() : options.labels ?? {};
  const find = (key: string): string | undefined => {
    const overrides = labels();
    if (Object.prototype.hasOwnProperty.call(overrides, key)) return overrides[key];
    return local[locale][key] ?? local.en[key];
  };
  /** The sentence written for the count; a pack that words the key itself is heard before the plural forms of the engine. */
  const counted = (key: string, count: number): string | undefined => {
    const overrides = labels();
    const form = `${key}_${pluralCategory(locale, count)}`;
    if (Object.prototype.hasOwnProperty.call(overrides, form)) return overrides[form];
    if (Object.prototype.hasOwnProperty.call(overrides, key)) return overrides[key];
    return local[locale][form] ?? (local[locale][key] === undefined ? local.en[form] : undefined);
  };
  return {
    get locale() {
      return locale;
    },
    t(key, params = {}) {
      let template: string | undefined;
      if (typeof params.count === 'number') template = counted(key, params.count);
      template ??= find(key);
      return template === undefined ? key : fill(template, params, locale);
    },
    has(key) {
      return find(key) !== undefined;
    },
    register(target, dictionary) {
      Object.assign(local[target], dictionary);
    },
    speak(next) {
      locale = next;
    },
    plural(count, one, other) {
      return plural(count, one, other, locale);
    },
  };
}

/**
 * The text of a refusal: a translation registered under "refusal.<CODE>" for
 * the locale when there is one, else the message it carries. The messages are
 * written in English: only another locale needs translations.
 */
export function refusalText(i18n: I18n, refusal: Refusal): string {
  const key = `refusal.${refusal.code}`;
  // A refusal may carry a variant (the level it speaks of...): a text written for it wins.
  const variant = refusal.params?.variant;
  // A part of the sentence worded on its own (what is wrong with a value, why a step is refused): `problemKey` names its text.
  const part = refusal.params?.problemKey;
  // The reason is itself a refusal ("Mar 2027: <what is wrong with the amount>"): `cause` is its code.
  const cause = refusal.params?.cause;
  const params: Record<string, unknown> = {
    ...refusal.params, ...(typeof part === 'string' && i18n.has(part) ? { problem: i18n.t(part, refusal.params ?? {}) } : {}),
    ...(typeof cause === 'string' && i18n.has(`refusal.${cause}`) ? { reason: i18n.t(`refusal.${cause}`, refusal.params ?? {}) } : {}),
  };
  const named = (typeof variant === 'string' || typeof variant === 'number') && i18n.has(`${key}.${variant}`) ? `${key}.${variant}` : key;
  if (!i18n.has(named)) return refusal.message;
  // A sentence the rule adds to its refusal: `noteKey` names it, `note` is its engine text.
  const noteKey = refusal.params?.noteKey;
  const note = typeof noteKey === 'string' && i18n.has(noteKey) ? i18n.t(noteKey, params) : refusal.params?.note;
  return `${i18n.t(named, params)}${typeof noteKey === 'string' && typeof note === 'string' ? `\n\n${note}` : ''}`;
}

/** The refusal with its message worded for the user, each of its reasons too when it gives several (R-GAP-07). */
export function wordedRefusal(i18n: I18n, refusal: Refusal): Refusal {
  if (!refusal.reasons) return { ...refusal, message: refusalText(i18n, refusal) };
  const reasons = refusal.reasons.map((reason) => ({ ...reason, message: refusalText(i18n, reason) }));
  return { ...refusal, message: reasons.map((reason) => reason.message).join('\n'), reasons };
}
