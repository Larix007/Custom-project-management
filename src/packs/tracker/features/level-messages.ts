// The words of a change of level of an activity type (R-SCH-53..58): the
// question, the report and the log of the workbook (Dom_LevelConvert,
// Dom_LevelPast, Dom_LevelChange), each with its French. Two sentences differ
// on purpose: the change is one gesture here, that Undo takes back, and a
// refusal of totals sends to the support without the path of a log file.
/** What has to wait for the type to be saved, and what has to be fixed before (AGAIN, FIX_FIRST). */
const AGAIN = {
  en: ', then open the type again in Activity Types and Save: the conversion is offered again for what is left on the other level',
  fr: ', puis rouvrez le type dans Activity Types et enregistrez : la conversion est proposée à nouveau pour ce qui reste à l’autre niveau',
};
const FIX_FIRST = {
  en: ' (Cancel this question first: once the type is saved, the Schedule no longer shows them), then Save the type again',
  fr: ' (annulez d’abord cette question : une fois le type enregistré, l’Échéancier ne les montre plus), puis enregistrez à nouveau le type',
};

const TEXTS: Record<string, readonly [english: string, french: string]> = {
  'work.level.at': ['the project row', 'la ligne du projet'],
  'work.level.ats': ['the project rows', 'les lignes de projet'],
  'work.level.lines': ['{level}s', 'les {level}s'],
  'work.level.on': ['the {level}', 'le {level}'],
  'work.level.line': ['{level} {line}', '{level} {line}'],
  'work.level.one': ['the project activity', 'l’activité de projet'],
  'work.level.many': ['the {level} activities', 'les activités {level}'],
  'work.level.noRoot': ['(no {level} Number)', '(sans numéro de {level})'],
  'work.level.cost': [', forecast cost {amount}', ', coût prévu {amount}'],
  'work.level.ask.change': [
    "Change the level of '{type}' from {from} to {to}. {count} activity(ies) of this type are on {where}, in {projects} project(s): there, they would belong nowhere.",
    'Changer le niveau de « {type} » de {from} à {to}. {count} activité(s) de ce type sont sur {where}, dans {projects} projet(s) : là, elles n’auraient plus leur place.'],
  'work.level.ask.left': [
    "{count} activity(ies) of '{type}' are still on {where}, in {projects} project(s), while the type is a {to} step: the Schedule does not show them.",
    '{count} activité(s) de « {type} » sont encore sur {where}, dans {projects} projet(s), alors que le type est une étape {to} : l’Échéancier ne les montre pas.'],
  'work.level.ask.none': [
    "Change the level of '{type}' from {from} to {to}?\n\nNo activity of this type exists on {where}.",
    'Changer le niveau de « {type} » de {from} à {to} ?\n\nAucune activité de ce type n’existe sur {where}.'],
  'work.level.ask.yesNo': ['Yes: save the type. No: nothing changes.', 'Oui : enregistrer le type. Non : rien ne change.'],
  'work.level.ask.list': ['Project by project, what Convert does', 'Projet par projet, ce que fait Convertir'],
  'work.level.ask.choice': ['What to do with them', 'Que faire d’elles'],
  'work.level.plan.merge': ['{project}: {count} activity(ies){parts}{cost} -> {outcome}{taking}{past}.', '{project} : {count} activité(s){parts}{cost} -> {outcome}{taking}{past}.'],
  'work.level.plan.new': ['one project activity', 'une activité de projet'],
  'work.level.plan.existing': ['added to the project activity already there', 'ajoutées à l’activité de projet déjà présente'],
  'work.level.plan.taking': [', taking {taken}', ', qui prend {taken}'],
  'work.level.plan.mergeRefused': ['{project}: {count} activity(ies){parts}{cost} -> NOT converted: {refusal}.', '{project} : {count} activité(s){parts}{cost} -> NON converties : {refusal}.'],
  'work.level.plan.split': ['{project}: {one}{cost} -> one activity on each of its {count} open {to}(s){share}{past}{tasks}.', '{project} : {one}{cost} -> une activité sur chacun de ses {count} {to}(s) ouvert(s){share}{past}{tasks}.'],
  'work.level.plan.share': [', {taken} in {count} equal part(s)', ', {taken} en {count} part(s) égale(s)'],
  'work.level.plan.tasks': ['; its {count} task(s) go to {line}', ' ; ses {count} tâche(s) vont à {line}'],
  'work.level.plan.splitRefused': ['{project}: {one}{cost} -> NOT converted: {refusal}.', '{project} : {one}{cost} -> NON convertie : {refusal}.'],
  'work.level.taken': ['the cost', 'le coût'],
  'work.level.fact.tasks': ['Delete takes their {count} task(s) along.', 'Supprimer emporte leurs {count} tâche(s).'],
  'work.level.fact.attached': ['With Delete, their {attached} stay in the workspace, hidden with them.', 'Avec Supprimer, leurs {attached} restent dans l’espace de travail, cachées avec elles.'],
  'work.level.fact.attached.budgetEntry': ['{count} budget line(s)', '{count} ligne(s) de budget'],
  'work.level.fact.attached.eceEntry': ['{count} ECE row(s)', '{count} ligne(s) d’ECE'],
  'work.level.fact.and': ['{first} and {last}', '{first} et {last}'],
  'work.level.fact.budget': [
    'Deleting them also takes their budget out of the totals, actual and baseline included. To keep it, choose Convert: the past stays on the old activities.',
    'Les supprimer retire aussi leur budget des totaux, réel et référence compris. Pour le garder, choisissez Convertir : le passé reste sur les anciennes activités.'],
  'work.level.fact.budgetOne': [
    'Deleting it also takes its budget out of the totals, actual and baseline included. To keep it, choose Convert: the past stays on the old activities.',
    'La supprimer retire aussi son budget des totaux, réel et référence compris. Pour le garder, choisissez Convertir : le passé reste sur les anciennes activités.'],
  'work.level.fact.milestones': [
    'The Milestone(s) {names} cite this type on its old level: they will read it Missing, or Completed where Convert keeps an old activity with its past; change them in Milestone Templates.',
    'Le(s) jalon(s) {names} citent ce type à son ancien niveau : ils le liront manquant, ou terminé là où Convertir garde une ancienne activité avec son passé ; changez-les dans les modèles de jalons.'],
  'work.level.fact.milestonesNone': [
    'The Milestone(s) {names} cite this type on {where}: they will read it Missing; change them in Milestone Templates.',
    'Le(s) jalon(s) {names} citent ce type sur {where} : ils le liront manquant ; changez-les dans les modèles de jalons.'],
  'work.level.fact.reserved': ['{count} Phase Template activity(ies) reserve this type to Substantiation Types: a project step ignores them.', '{count} activité(s) de modèle de phase réservent ce type à des types de substantiation : une étape de projet les ignore.'],
  'work.level.fact.links': ['{count} activity(ies) name this type among their own predecessors: they keep it.', '{count} activité(s) citent ce type parmi leurs propres prédécesseurs : elles le gardent.'],
  'work.level.foot.merge': [
    'Convert (recommended): project by project, its {from} activities become ONE project activity: the earliest start, the latest dates, the most pressing status (Blocked, In Progress, Open, then Completed), the comments line by line, the tasks moved to it, and their forecast from the current month on, added up.',
    'Convertir (recommandé) : projet par projet, ses activités {from} deviennent UNE activité de projet : le début le plus tôt, les dates les plus tardives, le statut le plus pressant (bloqué, en cours, ouvert, puis terminé), les commentaires ligne par ligne, les tâches qui la rejoignent, et leur prévision à partir du mois en cours, additionnée.'],
  'work.level.foot.split': [
    'Convert (recommended): project by project, the project activity is copied on each open {to} of its project (dates, status, comments, lead time, predecessors), its forecast from the current month on shared out in equal parts to the cent; its tasks go to the first {to}.',
    'Convertir (recommandé) : projet par projet, l’activité de projet est copiée sur chaque {to} ouvert de son projet (dates, statut, commentaires, délai, prédécesseurs), sa prévision à partir du mois en cours partagée en parts égales au cent près ; ses tâches vont au premier {to}.'],
  'work.level.foot.past': [
    'The past stays on the old activities: one with ACTUAL or BASELINE lines, or a forecast in past months, keeps them and is closed (Completed at the end of last month); the others are deleted (their estimates and ECE rows stay with them). An old activity kept is closed rather than Cancelled so that its forecast of the past months still counts; it stays in the Budget, the Variance and the Activities list, not in the Schedule (its type is on the other level). The totals stay the same: forecast, actual, baseline. {baseline} A project marked NOT converted keeps its activities as they are: its line says what to fix, and whether to Cancel first.',
    'Le passé reste sur les anciennes activités : celle qui a des lignes ACTUAL ou BASELINE, ou une prévision dans des mois passés, les garde et est fermée (terminée à la fin du mois dernier) ; les autres sont supprimées (leurs estimations et leurs lignes d’ECE restent avec elles). Une ancienne activité gardée est fermée plutôt qu’annulée pour que sa prévision des mois passés compte encore ; elle reste dans le Budget, les Écarts et la liste des activités, pas dans l’Échéancier (son type est à l’autre niveau). Les totaux restent les mêmes : prévision, réel, référence. {baseline} Un projet marqué NON converti garde ses activités telles quelles : sa ligne dit quoi corriger, et s’il faut d’abord annuler.'],
  'work.level.foot.delete': [
    'Delete: the activities on the old level are deleted, with their tasks (Setup > Restore Deleted... brings them back once the level is set back).',
    'Supprimer : les activités de l’ancien niveau sont supprimées, avec leurs tâches (Setup > Restore Deleted... les ramène une fois le niveau remis).'],
  'work.level.foot.leave': ['Leave them as they are: the type is saved, they stay.', 'Les laisser telles quelles : le type est enregistré, elles restent.'],
  'work.level.foot.undo': [
    'Cancel: nothing is saved. One Undo takes back the whole change, Convert or Delete; the report then says, project by project, what was done.',
    'Annuler : rien n’est enregistré. Un seul « Annuler » dans l’historique reprend tout le changement, Convertir ou Supprimer ; le rapport dit ensuite, projet par projet, ce qui a été fait.'],
  'work.level.note.created': ['created in place of {count} {from} activity(ies)', 'créée à la place de {count} activité(s) {from}'],
  'work.level.note.restored': ['restored (deleted by an earlier change of level); {count} {from} activity(ies) added to it', 'restaurée (supprimée par un changement de niveau précédent) ; {count} activité(s) {from} y sont ajoutées'],
  'work.level.note.existing': ['{count} {from} activity(ies) added to it', '{count} activité(s) {from} y sont ajoutées'],
  'work.level.note.moved': ['; its forecast cost {amount} moved there', ' ; son coût prévu {amount} y est passé'],
  'work.level.note.aligned': ['its {changes} (those of the cost of {many}).', 'ses {changes} (ceux du coût : {many}).'],
  'work.level.note.allCancelled': ['all its {from} activities were Cancelled.', 'toutes ses activités {from} étaient annulées.'],
  'work.level.no.root': ['these activities have no Project Number. Give them one in the Schedule' + FIX_FIRST.en, 'ces activités n’ont pas de numéro de projet. Donnez-leur-en un dans l’Échéancier' + FIX_FIRST.fr],
  'work.level.no.upperHeld': [
    'a project activity of this type deleted by hand holds the place on {at}. Restore it (Setup > Restore Deleted...) once the type is a {to} step' + AGAIN.en,
    'une activité de projet de ce type, supprimée à la main, tient la place sur {at}. Restaurez-la (Setup > Restore Deleted...) une fois que le type est une étape {to}' + AGAIN.fr],
  'work.level.no.sum': [
    'their forecast costs cannot be added up: different currencies, expense categories or budget types, or a manual spread. Give them the same values, and Even, Start or End as Spread Mode, in their activity forms' + FIX_FIRST.en,
    'leurs coûts prévus ne s’additionnent pas : devises, catégories de dépense ou types de budget différents, ou répartition manuelle. Donnez-leur les mêmes valeurs, et Even, Start ou End comme mode de répartition, dans leurs formulaires' + FIX_FIRST.fr],
  'work.level.no.cancelled': [
    'the project activity of this type already there is Cancelled and carries a forecast cost of its own. Set its cost to 0 or reopen it once the type is a {to} step' + AGAIN.en,
    'l’activité de projet de ce type déjà présente est annulée et porte un coût prévu à elle. Mettez son coût à 0 ou rouvrez-la une fois que le type est une étape {to}' + AGAIN.fr],
  'work.level.no.several': ['{count} project activities of this type are on its {at}. Delete the extra ones' + FIX_FIRST.en, '{count} activités de projet de ce type sont sur {at}. Supprimez celles en trop' + FIX_FIRST.fr],
  'work.level.no.openLine': [
    'it has no open {to} (living, neither Completed nor Cancelled): its project activity stays as it is. Add a {to}' + AGAIN.en + '; or delete the activity',
    'il n’a aucun {to} ouvert (vivant, ni terminé ni annulé) : son activité de projet reste telle quelle. Ajoutez un {to}' + AGAIN.fr + ' ; ou supprimez l’activité'],
  'work.level.no.manual': ['its project activity has a manual spread. Choose Even, Start or End as its Spread Mode' + FIX_FIRST.en, 'son activité de projet a une répartition manuelle. Choisissez Even, Start ou End comme mode de répartition' + FIX_FIRST.fr],
  'work.level.no.lowerHeld': [
    'an activity of this type deleted by hand holds the place on {line}. Restore it (Setup > Restore Deleted...) once the type is a {to} step' + AGAIN.en,
    'une activité de ce type, supprimée à la main, tient la place sur {line}. Restaurez-la (Setup > Restore Deleted...) une fois que le type est une étape {to}' + AGAIN.fr],
  'work.level.no.conflict': [
    'the activity of this type already on {line} cannot take a part of the cost: it is Cancelled (or the project activity is), it has a manual spread, or another currency, expense category or budget type. Align it once the type is a {to} step' + AGAIN.en,
    'l’activité de ce type déjà sur {line} ne peut pas prendre une part du coût : elle est annulée (ou l’activité de projet l’est), elle a une répartition manuelle, ou une autre devise, catégorie de dépense ou type de budget. Alignez-la une fois que le type est une étape {to}' + AGAIN.fr],
  'work.level.no.totals': [
    'the totals of the type did not agree once converted ({before} before, {after} after): nothing was changed for this project, for safety. Please report it to the support',
    'les totaux du type ne concordaient pas après conversion ({before} avant, {after} après) : rien n’a été changé pour ce projet, par sécurité. Signalez-le au support'],

  // The report.
  'work.level.done.head': [
    "Activity type '{type}' is a {to} step. {converted} project(s) converted, {refused} not converted. {baseline} Project by project:",
    'Le type d’activité « {type} » est une étape {to}. {converted} projet(s) converti(s), {refused} non converti(s). {baseline} Projet par projet :'],
  'work.level.done.none': ["Activity type '{type}' is a {to} step.", 'Le type d’activité « {type} » est une étape {to}.'],
  'work.level.done.merge': ['{project}: {made} from {count} {from} activity(ies){parts}: {status}, {start} to {end}{takes}{checked}{tasks}. {fate}.', '{project} : {made} à partir de {count} activité(s) {from}{parts} : {status}, du {start} au {end}{takes}{checked}{tasks}. {fate}.'],
  'work.level.done.created': ['one project activity created', 'une activité de projet créée'],
  'work.level.done.restored': ['the project activity deleted by an earlier change of level restored and completed', 'l’activité de projet supprimée par un changement de niveau précédent, restaurée et complétée'],
  'work.level.done.existing': ['the project activity already there completed', 'l’activité de projet déjà présente, complétée'],
  'work.level.done.takes': ['; it takes their {taken}', ' ; elle prend leur {taken}'],
  'work.level.done.checked': ['; totals of the type in the project, the same before and after: {totals}', ' ; totaux du type dans le projet, les mêmes avant et après : {totals}'],
  'work.level.done.moved': ['; {count} task(s) moved to it', ' ; {count} tâche(s) y sont passées'],
  // Its links are by id: a row left on an activity converted stays there, as in the Tracker.
  'work.level.done.stay.eceEntry.merge': ['; {count} ECE row(s) stay on the PN Level activities (an ECE row belongs to the part of its folder)', ' ; {count} ligne(s) d’ECE restent sur les activités de niveau PN (une ligne d’ECE appartient à la pièce de son dossier)'],
  'work.level.done.stay.eceEntry.split': ['; {count} ECE row(s) without a part stay on the project activity', ' ; {count} ligne(s) d’ECE sans pièce restent sur l’activité de projet'],
  'work.level.done.fate': ['{many}: {fate}{closed}', '{many} : {fate}{closed}'],
  'work.level.done.closed': [' (Completed at the end of last month unless already closed, their actual and baseline with them)', ' (terminées à la fin du mois dernier sauf si déjà fermées, leur réel et leur référence avec elles)'],
  'work.level.done.split': ['{project}: {one} copied on {count} open {to}(s) ({created} created{existing}{restoredCount}){shared}{checked}{tasks}. {fate}.', '{project} : {one} copiée sur {count} {to}(s) ouvert(s) ({created} créée(s){existing}{restoredCount}){shared}{checked}{tasks}. {fate}.'],
  'work.level.done.took': [', {count} already there took their part', ', {count} déjà présente(s) ont pris leur part'],
  'work.level.done.back': [', {count} deleted by an earlier change of level restored to take it', ', {count} supprimée(s) par un changement de niveau précédent restaurée(s) pour la prendre'],
  'work.level.done.shared': ['; {taken} shared out: {amount} each', ' ; {taken} partagée : {amount} chacune'],
  'work.level.done.last': [', {amount} on the last one', ', {amount} sur la dernière'],
  'work.level.done.movedFirst': ['; its {count} task(s) moved to {line}', ' ; ses {count} tâche(s) sont passées à {line}'],
  'work.level.done.keeps': ['The project activity keeps its past, closed (Completed at the end of last month unless already closed, its actual and baseline with it)', 'L’activité de projet garde son passé, fermée (terminée à la fin du mois dernier sauf si déjà fermée, son réel et sa référence avec elle)'],
  'work.level.done.gone': ['The project activity is deleted', 'L’activité de projet est supprimée'],
  'work.level.done.refused': [
    '{project}: NOT converted, {refusal}. Its {count} activity(ies) stay as they are on {where}: the Schedule does not show them now, their cost still counts in the forecast.',
    '{project} : NON converti, {refusal}. Ses {count} activité(s) restent telles quelles sur {where} : l’Échéancier ne les montre plus, leur coût compte encore dans la prévision.'],

  // The log.
  'work.level.log.deleted': [
    "Activity type '{type}' moved from {from} to {to}: {count} activity(ies) on {where} deleted (Setup > Restore Deleted... brings them back){projects}.",
    'Type d’activité « {type} » passé de {from} à {to} : {count} activité(s) sur {where} supprimée(s) (Setup > Restore Deleted... les ramène){projects}.'],
  'work.level.log.leftDeleted': [
    "Activity type '{type}' stays a {to} step: {count} activity(ies) left on {where} deleted (Setup > Restore Deleted... brings them back once the level is set back){projects}.",
    'Le type d’activité « {type} » reste une étape {to} : {count} activité(s) restée(s) sur {where} supprimée(s) (Setup > Restore Deleted... les ramène une fois le niveau remis){projects}.'],
  'work.level.log.byProject': ['; by project: {list}', ' ; par projet : {list}'],
  'work.level.log.changed': ["Activity type '{type}' moved from {from} to {to}.", 'Type d’activité « {type} » passé de {from} à {to}.'],

  // The data update 8 (Set_LevelUpdate.MoveProjectSteps).
  'work.level.update.inactive': ['activity type {type} kept (inactive)', 'type d’activité {type} laissé (inactif)'],
  'work.level.update.reserved': [
    'activity type {type} kept on {where}: {count} Phase Template activity(ies) reserve it to Substantiation Types (a project step ignores them). Clear them in Phase Templates, then change its level in Activity Types.',
    'type d’activité {type} laissé sur {where} : {count} activité(s) de modèle de phase le réservent à des types de substantiation (une étape de projet les ignore). Retirez-les dans les modèles de phase, puis changez son niveau dans Activity Types.'],
  'work.level.update.done': ['activity type {type} made a {to} step ({converted} activity(ies) converted, {created} created)', 'type d’activité {type} devenu une étape {to} ({converted} activité(s) converties, {created} créée(s))'],
  'work.level.update.warning': ['WARNING {text}', 'ATTENTION {text}'],
  'work.level.update.closing': ['Milestone {name} now closes with {type}', 'Le jalon {name} se ferme maintenant avec {type}'],

  // The cut of the past (Dom_LevelPast).
  'work.level.past.taken': ['forecast {amount} from {month}', 'prévision {amount} à partir de {month}'],
  'work.level.past.merge': [
    '{count} of them keep(s) the past, closed on {where} (Completed at the end of last month unless already closed): actual {actual}, baseline shown {baseline}, forecast of the past months {past}',
    '{count} d’entre elles garde(nt) le passé, fermée(s) sur {where} (Completed à la fin du mois dernier sauf si déjà fermée) : réel {actual}, référence affichée {baseline}, prévision des mois passés {past}'],
  'work.level.past.split': [
    'it keeps its past, closed on {where} (Completed at the end of last month unless already closed): actual {actual}, baseline shown {baseline}, forecast of the past months {past}',
    'elle garde son passé, fermée sur {where} (Completed à la fin du mois dernier sauf si déjà fermée) : réel {actual}, référence affichée {baseline}, prévision des mois passés {past}'],
  'work.level.past.deleted': ['{count} deleted the same day', '{count} supprimée(s) le jour même'],
  'work.level.past.closed': ['{count} closed with the past', '{count} fermée(s) avec le passé'],
  'work.level.past.baseline': ['The baseline is not changed: take a baseline revision to bring the new activities in.', 'La référence n’est pas changée : prenez une révision de référence pour y faire entrer les nouvelles activités.'],
  'work.level.past.totals': ['forecast {forecast}, actual {actual}, baseline {baseline}', 'prévision {forecast}, réel {actual}, référence {baseline}'],
  'work.level.past.keptCancelled': [
    'the activity of this type on {place} was kept Cancelled by an earlier change of level, with its actual and baseline: a Cancelled activity takes no forecast',
    'l’activité de ce type sur {place} a été gardée annulée par un changement de niveau précédent, avec son réel et sa référence : une activité annulée ne prend pas de prévision'],
  'work.level.past.ownPast': [
    'the activity of this type on {place} already has a forecast of {amount} in the months before {month}: a part added to it would be spread over its window and change those months, while the past must stay as it is',
    'l’activité de ce type sur {place} a déjà une prévision de {amount} dans les mois avant {month} : une part ajoutée serait répartie sur sa fenêtre et changerait ces mois, alors que le passé doit rester tel quel'],
  'work.level.past.textLead': [
    'the activity of this type on {place} has a lead time that is a text ({lead}): its window cannot be cut at {month}, while the past must stay as it is. Type its lead time in days in its activity form' + AGAIN.en,
    'l’activité de ce type sur {place} a un délai qui est un texte ({lead}) : sa fenêtre ne peut pas être coupée à {month}, alors que le passé doit rester tel quel. Saisissez son délai en jours dans son formulaire' + AGAIN.fr],
};

const pick = (language: 0 | 1): Record<string, string> => Object.fromEntries(Object.entries(TEXTS).map(([key, texts]) => [key, texts[language]]));

/** The labels of the pack, in its own language. */
export const levelLabels: Record<string, string> = pick(0);
/** Their French, by source text as every translation of a pack. */
export const TRACKER_FRENCH_LEVEL: Record<string, string> = Object.fromEntries(Object.values(TEXTS).map(([english, french]) => [english, french]));
