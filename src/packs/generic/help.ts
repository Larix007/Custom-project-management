// The short guide of the generic pack, as data (`features.help`): what the
// application is, and one topic per family of views, in French and in
// English. The "?" of a view opens the topic that names it (by its id, else
// by its kind, so a view the user adds finds its page too). Markdown subset
// of domain/help/markdown.ts.
import type { HelpFeature } from '../../domain/help/topics';

export const HELP_FEATURE: HelpFeature = {
  title: { fr: 'Guide de l’application', en: 'Application guide' },
  home: 'start',
  sections: [
    { id: 'guide', title: { fr: 'Guide', en: 'Guide' } },
    { id: 'more', title: { fr: 'Pour aller plus loin', en: 'Going further' } },
  ],
  topics: [
    {
      id: 'start', section: 'guide', pages: ['projects'],
      keywords: { fr: 'démarrer introduction enregistrer annuler', en: 'start introduction save undo' },
      title: { fr: 'Bien démarrer', en: 'Getting started' },
      body: {
        fr: `Cette application suit des **projets** : leurs tâches, leur calendrier, leurs phases, leur budget et leurs documents. Elle tient dans un seul fichier, fonctionne sans réseau et garde vos données dans ce navigateur.

## En trois gestes

1. **Créer** (barre du haut) → un projet.
2. Ouvrez-le : ses **onglets** sont ses vues (Tâches, Gantt, Agenda, Budget…).
3. Saisissez dans les grilles comme dans un tableur : tapez, collez, **Entrée** pour valider.

## Ce qu’il faut savoir

- **Tout est enregistré** au fur et à mesure ; la barre du haut dit *Enregistré*. **Ctrl+S** écrit une copie dans un fichier.
- **Tout s’annule** : Ctrl+Z, Ctrl+Y, et l’historique complet dans la barre du haut.
- **Supprimer masque** : un élément supprimé se restaure.
- **Ctrl+K** cherche une commande, un projet ou un enregistrement ; **F1** ouvre l’aide de la vue où vous êtes.

Le [guide de mise en route](cmd:guide.open) crée avec vous vos premiers projets.

Voir aussi : [Tâches](help:tasks), [Calendrier](help:planning), [Budget](help:budget), [Configurer](help:configure).`,
        en: `This application follows **projects**: their tasks, schedule, phases, budget and documents. It is a single file, works without a network and keeps your data in this browser.

## In three gestures

1. **Create** (top bar) → a project.
2. Open it: its **tabs** are its views (Tasks, Gantt, Agenda, Budget…).
3. Type in the grids as in a spreadsheet: type, paste, **Enter** to commit.

## What to know

- **Everything is saved** as you go; the top bar says *Saved*. **Ctrl+S** writes a copy to a file.
- **Everything can be undone**: Ctrl+Z, Ctrl+Y, and the full history in the top bar.
- **Delete hides**: a deleted element can be restored.
- **Ctrl+K** finds a command, a project or a record; **F1** opens the help of the view you are in.

The [setup guide](cmd:guide.open) creates your first projects with you.

See also: [Tasks](help:tasks), [Schedule](help:planning), [Budget](help:budget), [Configure](help:configure).`,
      },
    },
    {
      id: 'tasks', section: 'guide', views: ['tasks', 'wbs', 'projects'], kinds: ['tree', 'wbs', 'grid'],
      keywords: { fr: 'tâche sous-tâche arbre wbs grille colonnes filtre vue', en: 'task subtask tree wbs grid columns filter view' },
      title: { fr: 'Tâches et grilles', en: 'Tasks and grids' },
      body: {
        fr: `## Les tâches

L’onglet **Tâches** montre le découpage du projet en arbre : une tâche peut avoir des sous-tâches, sans limite de profondeur. **WBS** dessine le même découpage en diagramme.

- Une tâche a un titre, un statut, un responsable, un début, une échéance, une durée et des prédécesseurs.
- Terminer une tâche termine ses sous-tâches ; la dernière sous-tâche terminée termine sa tâche mère ; en rouvrir une la rouvre.
- Un double-clic ouvre la fiche dans un panneau latéral, sans quitter la liste.

## Les grilles

Toutes les listes se manient de la même façon :

- tapez dans une cellule, **F2** ou **Entrée** pour modifier, **Échap** pour renoncer ;
- collez un bloc venu d’un tableur : un seul geste, annulable, les refus listés ensemble ;
- triez, filtrez et groupez par les en-têtes ; épinglez des colonnes ;
- enregistrez ce que vous voyez comme **vue nommée**, personnelle ou partagée.`,
        en: `## Tasks

The **Tasks** tab shows the breakdown of the project as a tree: a task can have sub-tasks, to any depth. **WBS** draws the same breakdown as a diagram.

- A task has a title, a status, an owner, a start, a due date, a duration and predecessors.
- Completing a task completes its sub-tasks; the last sub-task completed completes its parent; reopening one reopens it.
- A double-click opens the record in a side panel, without leaving the list.

## Grids

Every list works the same way:

- type in a cell, **F2** or **Enter** to edit, **Escape** to give up;
- paste a block from a spreadsheet: one gesture, undoable, refusals listed together;
- sort, filter and group from the headers; pin columns;
- save what you see as a **named view**, personal or shared.`,
      },
    },
    {
      id: 'planning', section: 'guide', views: ['gantt', 'agenda'], kinds: ['gantt', 'agenda'],
      keywords: { fr: 'gantt agenda dates prédécesseurs baseline chemin critique retard', en: 'gantt agenda dates predecessors baseline critical path overdue' },
      title: { fr: 'Calendrier : Gantt et Agenda', en: 'Schedule: Gantt and Agenda' },
      body: {
        fr: `## Gantt

Chaque tâche datée est une barre, de son début à son échéance ; les liens suivent les prédécesseurs. Le chemin critique, la ligne d’aujourd’hui et une **baseline** (une version figée du calendrier) peuvent être affichés. Les réglages du Gantt choisissent l’échelle de temps et les lignes montrées.

Le recalcul des dates se demande : il montre un aperçu de ce qui va changer, puis écrit en un geste annulable.

## Agenda

L’Agenda classe par urgence ce qui est ouvert et daté : un bloc *En retard*, puis un bloc par semaine. On y commente sur place et on y **reporte un suivi** sans déplacer l’échéance.

## Baselines

Prenez une baseline pour figer le calendrier d’un projet ; comparez deux versions pour voir ce qui a glissé.`,
        en: `## Gantt

Each dated task is a bar, from its start to its due date; links follow the predecessors. The critical path, the line of today and a **baseline** (a frozen version of the schedule) can be shown. The Gantt settings choose the time scale and the rows shown.

Dates are recalculated on request: a preview shows what will change, then one undoable gesture writes.

## Agenda

The Agenda ranks by urgency what is open and dated: an *Overdue* block, then one block per week. Comment in place, and **postpone a follow-up** without moving the due date.

## Baselines

Take a baseline to freeze the schedule of a project; compare two versions to see what slipped.`,
      },
    },
    {
      id: 'lifecycle', section: 'guide', views: ['phases', 'gates', 'lifecycle'], kinds: ['gates', 'checkpoints'],
      keywords: { fr: 'phase gate jalon approbation cycle de vie', en: 'phase gate milestone approval lifecycle' },
      title: { fr: 'Phases et gates', en: 'Phases and gates' },
      body: {
        fr: `Un projet avance par **phases**, séparées par des **gates** (des points d’approbation). La bande du haut d’un projet montre ses phases dans l’ordre et l’état de chaque gate.

- Les onglets **Phases** et **Gates** sont des listes : ajoutez, ordonnez, datez.
- **Phases et gates** montre l’état calculé de chaque gate : ce qui est requis, ce qui manque, ce qui est en retard.
- Un gate informe : il ne bloque aucune saisie.`,
        en: `A project moves through **phases**, separated by **gates** (approval points). The strip at the top of a project shows its phases in order and the state of each gate.

- The **Phases** and **Gates** tabs are lists: add, order, date.
- **Phases and gates** shows the computed state of each gate: what is required, what is missing, what is late.
- A gate informs: it blocks no entry.`,
      },
    },
    {
      id: 'budget', section: 'guide', views: ['budget', 'budgetEntries', 'budgetVariance'], kinds: ['pivot', 'report'],
      keywords: { fr: 'budget prévision réel écart baseline mois clôture devise', en: 'budget forecast actual variance baseline month closing currency' },
      title: { fr: 'Budget et écarts', en: 'Budget and variance' },
      body: {
        fr: `## Budget

Une matrice de mois pour le projet. La **prévision** est calculée depuis le coût prévu des tâches, réparti sur leurs dates ; les **réels** se saisissent mois par mois ; la **baseline** est l’enveloppe approuvée, que l’on révise par versions.

- Tapez un réel dans une cellule modifiable ; une cellule qui refuse dit pourquoi.
- Les mois se **clôturent** ; corriger un mois clos demande une raison, gardée au journal.
- **Écritures de budget** liste les écritures une à une.

## Écarts de budget

Le rapport compare la baseline, la prévision et les réels, calcule la valeur acquise et signale les mois dont l’écart dépasse les seuils (Réglages).`,
        en: `## Budget

A matrix of months for the project. The **forecast** is computed from the planned cost of the tasks, spread over their dates; **actuals** are entered month by month; the **baseline** is the approved envelope, revised by versions.

- Type an actual in an editable cell; a cell that refuses says why.
- Months are **closed**; correcting a closed month asks for a reason, kept in a journal.
- **Budget entries** lists the entries one by one.

## Budget variance

The report compares baseline, forecast and actuals, computes the earned value and flags the months whose gap exceeds the thresholds (Settings).`,
      },
    },
    {
      id: 'portfolio', section: 'more', views: ['portfolio', 'overview', 'dashboard'], kinds: ['matrix', 'dashboard'], pages: ['dashboard'],
      keywords: { fr: 'portefeuille aperçu tableau de bord widgets favoris', en: 'portfolio overview dashboard widgets favourites' },
      title: { fr: 'Portefeuille et tableaux de bord', en: 'Portfolio and dashboards' },
      body: {
        fr: `**Portefeuille** montre tous les projets sur une grille, une ligne par projet, modifiable sur place. **Aperçu** rassemble les widgets d’un projet ; le **Tableau de bord** fait de même pour tous, avec vos favoris (l’étoile) et vos projets épinglés (la punaise).

Les widgets s’ajoutent, se déplacent et se retirent sur place ; la disposition est gardée avec votre profil.`,
        en: `**Portfolio** shows every project on a grid, one row per project, edited in place. **Overview** gathers the widgets of a project; the **Dashboard** does the same for all of them, with your favourites (the star) and pinned projects (the pin).

Widgets are added, moved and removed in place; the layout is kept with your profile.`,
      },
    },
    {
      id: 'documents-data', section: 'more', views: ['documents'], kinds: ['documents'],
      keywords: { fr: 'documents fichiers joindre import csv excel archive', en: 'documents files attach import csv excel archive' },
      title: { fr: 'Documents, imports et archives', en: 'Documents, imports and archives' },
      body: {
        fr: `- **Documents** : les références d’un projet, chacune avec au plus un fichier joint, gardé dans la bibliothèque de cet appareil.
- **Imports** : [ouvrez l’import](cmd:imports.open) pour charger un fichier CSV ou Excel avec un profil ; l’aperçu montre ce qui sera créé ou modifié avant d’écrire. L’import finit par son journal, une ligne par valeur refusée avec sa raison, que l’on copie ou que l’on garde dans un fichier ; il s’annule en un geste.
- **Archives** : un projet clos s’écrit dans un fichier d’archive et se ramène plus tard avec ses identifiants.`,
        en: `- **Documents**: the references of a project, each with at most one attached file, kept in the library of this device.
- **Imports**: [open the import](cmd:imports.open) to load a CSV or Excel file with a profile; the preview shows what will be created or changed before writing. The import ends with its journal, one line per value refused with its reason, to copy or to keep in a file; it is undone in one gesture.
- **Archives**: a closed project is written to an archive file and brought back later with its identifiers.`,
      },
    },
    {
      id: 'configure', section: 'more', pages: ['configuration', 'settings', 'preferences', 'referentials', 'templates'],
      keywords: { fr: 'configuration entité vue option langue profil champs listes libellés réglages préférences modèles raccourcis aide', en: 'configuration entity view option language profile fields lists labels settings preferences templates shortcuts help' },
      title: { fr: 'Configurer', en: 'Configure' },
      body: {
        fr: `Tout ce qui se configure se modifie dans l’application, et s’annule comme le reste.

| Page | On y change |
| --- | --- |
| **Configuration** | les entités, les champs, les formulaires, les vues et onglets, les listes de valeurs, les libellés, les options |
| **Référentiels** | les listes de référence (personnes, catégories…) |
| **Modèles** | les projets gardés comme modèles |
| **Réglages** | les réglages de l’espace de travail (seuils, devise…) |
| **Préférences** | vos choix : langue, thème, formats, raccourcis |

## Votre propre entité

Dans **Configuration → Entités**, donnez un nom, un pluriel, le nom du champ titre et ce dont elle dépend. Sous les projets, elle reçoit son onglet, sur la même grille que les autres listes ; ses champs s’ajoutent dans **Champs personnalisés**. **Vues et onglets** ajoute une vue, la renomme, la déplace ou la retire ; une vue livrée revient telle que livrée en un clic.

## Statuts et options

- **Peut devenir**, dans une liste de valeurs, dit quelles valeurs peuvent suivre chacune ; la règle vaut pour le formulaire, la grille, le collage et l’import.
- **Options** règle chaque fonction : un nom, une aide, des bornes ; une valeur hors des bornes est refusée avec la raison.
- La langue change aussi les noms livrés (vues, champs, commandes) ; ceux que votre équipe a donnés ne sont jamais traduits.
- Un profil se duplique, s’exporte et s’importe ; la configuration entière aussi, par le **Fichier de configuration**.

## Clavier

| Touche | Effet |
| --- | --- |
| **F1** | l’aide de la vue |
| **Ctrl+K** | chercher ou lancer une commande |
| **Alt+M** | toutes les commandes |
| **Ctrl+Z** / **Ctrl+Y** | annuler, rétablir |

La liste complète est dans [Raccourcis clavier](cmd:maintenance.keys).

## Cette aide

Une rubrique se réécrit (le crayon) et une rubrique à vous s’ajoute (le plus) ; **Rétablir le texte livré** revient à l’original.`,
        en: `Everything that can be configured is changed in the application, and undone like the rest.

| Page | You change |
| --- | --- |
| **Configuration** | entities, fields, forms, views and tabs, value lists, names, options |
| **Referentials** | the reference lists (people, categories…) |
| **Templates** | the projects kept as models |
| **Settings** | the settings of the workspace (thresholds, currency…) |
| **Preferences** | your choices: language, theme, formats, shortcuts |

## An entity of your own

In **Configuration → Entities**, give a name, a plural, the name of the title field and what it hangs under. Under the projects it gets its tab, on the same grid as the other lists; its fields are added in **Custom fields**. **Views and tabs** adds a view, renames it, moves it or removes it; a delivered view comes back as delivered in one click.

## Statuses and options

- **May become**, in a value list, says which values may follow each one; the rule holds for the form, the grid, the paste and the import.
- **Options** sets each feature: a name, a help, bounds; a value outside the bounds is refused with the reason.
- The language also changes the delivered names (views, fields, commands); those your team gave are never translated.
- A profile can be duplicated, exported and imported; so can the whole configuration, by the **Configuration file**.

## Keyboard

| Key | Does |
| --- | --- |
| **F1** | the help of the view |
| **Ctrl+K** | search or run a command |
| **Alt+M** | all commands |
| **Ctrl+Z** / **Ctrl+Y** | undo, redo |

The full list is in [Keyboard shortcuts](cmd:maintenance.keys).

## This help

A topic can be rewritten (the pencil) and a topic of your own added (the plus); **Restore the delivered text** comes back to the original.`,
      },
    },
  ],
};
