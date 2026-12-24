// Interface texts (architecture § 4, principle 9): the generic interface is in
// French and in English; the pack chooses the language and may override any
// label. The messages of a pack (the Tracker's, in English) come as they are.
import type { Refusal } from '../../domain/model/records';
import type { I18n } from '../ports/services';

export type Locale = 'fr' | 'en';
export type Dictionary = Record<string, string>;

const en: Dictionary = {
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
  'command.unknown': "Unknown command '{id}'.",
  'command.readOnly': 'Read-only: {reason}',
  'gesture.setting': 'Setting: {label}',
  'gesture.seed': 'Delivered data',
  'gesture.packUpdate': 'Pack update {number}: {description}',
  'gesture.config': 'Configuration',
  'gesture.field.add': 'Add Field: {label}',
  'gesture.field.edit': 'Edit Field: {label}',
  'gesture.field.remove': 'Remove Field: {label}',
  'gesture.list.AddListValue': 'Add List Value',
  'gesture.list.ActivateListValue': 'Activate List Value',
  'gesture.list.DeactivateListValue': 'Deactivate List Value',
  'gesture.list.EditListValue': 'Edit List Value',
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
};

const fr: Dictionary = {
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
  'command.unknown': 'Commande inconnue « {id} ».',
  'command.readOnly': 'Lecture seule : {reason}',
  'gesture.setting': 'Réglage : {label}',
  'gesture.seed': 'Données livrées',
  'gesture.packUpdate': 'Mise à jour du pack {number} : {description}',
  'gesture.config': 'Configuration',
  'gesture.field.add': 'Ajout du champ : {label}',
  'gesture.field.edit': 'Modification du champ : {label}',
  'gesture.field.remove': 'Retrait du champ : {label}',
  'gesture.list.AddListValue': 'Ajout d’une valeur de liste',
  'gesture.list.ActivateListValue': 'Activation d’une valeur de liste',
  'gesture.list.DeactivateListValue': 'Désactivation d’une valeur de liste',
  'gesture.list.EditListValue': 'Modification d’une valeur de liste',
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
  'refusal.VIEW_NO_NAME': 'Une vue a besoin d’un nom.',
  'refusal.VIEW_RESERVED_NAME': 'Ce nom est réservé à la vue livrée : choisissez-en un autre.',
  'refusal.VIEW_NAME_LONG': 'Le nom d’une vue compte {max} caractères au plus.',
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

function fill(template: string, params: Record<string, unknown>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name] ?? '') : whole);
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
  plural(count: number, one: string, other: string): string;
}

/**
 * Text lookup: pack labels, then the dictionary of the locale, then English,
 * then the key itself. With a numeric `count`, "key_one" / "key_other" is
 * tried first.
 */
export function createI18n(options: I18nOptions): I18nApi {
  const locale = options.locale;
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
  return {
    locale,
    t(key, params = {}) {
      let template: string | undefined;
      if (typeof params.count === 'number') template = find(`${key}_${pluralCategory(locale, params.count)}`);
      template ??= find(key);
      return template === undefined ? key : fill(template, params);
    },
    has(key) {
      return find(key) !== undefined;
    },
    register(target, dictionary) {
      Object.assign(local[target], dictionary);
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
  if ((typeof variant === 'string' || typeof variant === 'number') && i18n.has(`${key}.${variant}`)) return i18n.t(`${key}.${variant}`, refusal.params ?? {});
  return i18n.has(key) ? i18n.t(key, refusal.params ?? {}) : refusal.message;
}
