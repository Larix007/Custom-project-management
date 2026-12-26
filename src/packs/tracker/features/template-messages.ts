// The words of the application of a Phase Template (R-SCH-72, R-SCH-134,
// R-SCH-135): the report and the notes of the workbook
// (Dom_Phases.ApplicationReport, UntypedPartNote, ReservedNote;
// Sch_PhaseApply.StageNewTransition; Sch_Transitions), each with its French.
const TEXTS: Record<string, readonly [english: string, french: string]> = {
  // F-SCH-38 (Ref_Phases.ApplyToProject, ChooseProject): Apply To Project... and its window.
  'work.applyTemplate': ['Apply a Phase Template to a project...', 'Appliquer un modèle de phases à un projet...'],
  'work.applyTemplate.title': ['Phase Template Applied', 'Modèle de phases appliqué'],
  'work.applyTemplate.ask': ['Apply Phase Template', 'Appliquer un modèle de phases'],
  'work.applyTemplate.template': ['Phase Template', 'Modèle de phases'],
  'work.applyTemplate.note': [
    'The project follows this template from now on: its new PN Levels receive its PN Level activities. The activities and tasks the project and its open PN Levels lack are created now; nothing that exists is changed.',
    'Le projet suit ce modèle à partir de maintenant : ses nouveaux niveaux PN en reçoivent les activités de niveau PN. Les activités et tâches qui manquent au projet et à ses niveaux PN ouverts sont créées maintenant ; rien de ce qui existe n’est modifié.'],
  'work.applyTemplate.replace': ["The project follows the Phase Template '{old}'. Make it follow '{new}' instead?", 'Le projet suit le modèle de phases « {old} ». Lui faire suivre « {new} » à la place ?'],
  'work.applyTemplate.noTemplate': ['There is no Phase Template yet: create one first (Home > Phase Templates).', 'Il n’y a pas encore de modèle de phases : créez-en un d’abord (Accueil > Modèles de phases).'],
  'work.applyTemplate.noProject': ['There is no project yet: create one first (Home, Projects).', 'Il n’y a pas encore de projet : créez-en un d’abord (Accueil, Projets).'],
  'refusal.WORK_TEMPLATE_NONE': ['{line} follows no Phase Template: choose the one to apply.', '{line} ne suit aucun modèle de phases : choisissez celui à appliquer.'],
  'refusal.WORK_TEMPLATE_GONE': ["The Phase Template '{template}' no longer exists.", 'Le modèle de phases « {template} » n’existe plus.'],
  'work.template.gesture': ['Apply {template}', 'Appliquer {template}'],
  'work.template.applied': ["Phase Template '{template}' applied to project {target}.", 'Modèle de phases « {template} » appliqué au projet {target}.'],
  'work.template.nothing': ['Nothing was missing: no activity or task was created.', "Rien ne manquait : aucune activité ni tâche n'a été créée."],
  'work.template.created': ['{count} {count|activity|activities} created, with {subItems} task(s).', '{count} {count|activité créée|activités créées}, avec {subItems} tâche(s).'],
  'work.template.waiting': ['{count} PN Level {count|activity|activities} will be created with each new PN Level.', '{count} {count|activité|activités} de niveau PN {count|sera créée|seront créées} avec chaque nouveau niveau PN.'],
  'work.template.left': ['Existing activities are left as they are.', 'Les activités existantes sont laissées telles quelles.'],
  'work.template.createdHeading': ['Created:', 'Créées :'],
  'work.template.skippedHeading': ['Skipped or adjusted:', 'Écartées ou ajustées :'],
  'work.template.unknownType': ['{type}: not in the activity catalogue.', "{type} : absent du catalogue d'activités."],
  'work.template.inactiveType': ['{name} ({type}): inactive in the catalogue.', '{name} ({type}) : inactif dans le catalogue.'],
  'work.template.ownRefused': [
    '{item}: created with the predecessors of its type; those of the template were refused ({reason})',
    '{item} : créée avec les prédécesseurs de son type ; ceux du modèle ont été refusés ({reason})'],
  'work.template.ownSelf': ['{type} cannot be its own predecessor: nothing was saved.', "{type} ne peut pas être son propre prédécesseur : rien n'a été enregistré."],
  'work.template.ownUnknown': ['Predecessor {type} is not an activity type of the catalogue: nothing was saved.', "Le prédécesseur {type} n'est pas un type d'activité du catalogue : rien n'a été enregistré."],
  'work.template.loop': ['they would make a loop: {path}', 'ils feraient une boucle : {path}'],
  'work.template.loopIn': ['{loop}, in the PN Level {line}', '{loop}, dans le niveau PN {line}'],
  'work.template.untyped': [
    '{line}: no Substantiation Type, so {count} {count|activity|activities} of the template reserved to Substantiation Types ({values}) {count|waits|wait} for one. Give the PN Level its Substantiation Type, then Apply To Project again.',
    '{line} : pas de type de substantiation, donc {count} {count|activité|activités} du modèle {count|réservée|réservées} à des types de substantiation ({values}) en {count|attend|attendent} un. Donnez au niveau PN son type de substantiation, puis refaites Appliquer au projet.'],
  'work.template.reserved': [
    '{count} PN Level {count|activity is|activities are} reserved to Substantiation Types ({values}): each new PN Level receives those of its Substantiation Type.',
    '{count} {count|activité de niveau PN est réservée|activités de niveau PN sont réservées} à des types de substantiation ({values}) : chaque nouveau niveau PN reçoit celles de son type.'],
  'work.template.lineDone': ["{line}: {items} activities and {subItems} tasks of the Phase Template '{template}'.", '{line} : {items} activités et {subItems} tâches du modèle de phases « {template} ».'],
  'work.template.lineWaits': ["{count} {count|activity|activities} of '{template}' {count|waits|wait} for a Substantiation Type.", '{count} {count|activité|activités} de « {template} » {count|attend|attendent} un type de substantiation.'],
  'work.template.linesDone': ["PN Levels created, with the activities of the project's Phase Template.", 'Niveaux PN créés, avec les activités du modèle de phases du projet.'],
  'work.template.linesUntyped': [
    "PN Levels created, with the activities of the project's Phase Template; {count} without Substantiation Type received the common activities only.",
    "Niveaux PN créés, avec les activités du modèle de phases du projet ; {count} sans type de substantiation n'ont reçu que les activités communes."],
  'work.template.gone': [
    "the Phase Template '{template}' of the project no longer exists; no activity was created from it.",
    "le modèle de phases « {template} » du projet n'existe plus ; aucune activité n'en a été créée."],
  'work.template.lineProblems': ['The Phase Template of the project could not give everything to the new PN Levels:', "Le modèle de phases du projet n'a pas pu tout donner aux nouveaux niveaux PN :"],
};

const pick = (language: 0 | 1): Record<string, string> => Object.fromEntries(Object.entries(TEXTS).map(([key, texts]) => [key, texts[language]]));

/** The labels of the pack, in its own language. */
export const templateApplyLabels: Record<string, string> = pick(0);
/** Their French, by source text as every translation of a pack. */
export const TRACKER_FRENCH_TEMPLATE: Record<string, string> = Object.fromEntries(Object.values(TEXTS).map(([english, french]) => [english, french]));
