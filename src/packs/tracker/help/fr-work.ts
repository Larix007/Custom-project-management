// Le guide utilisateur du Tracker, en français : les vues de tous les jours
// (Schedule, dates et calcul, activités, Agenda, Gantt Chart, Milestones,
// aperçu). Mêmes rubriques que en-work.ts.
import type { HelpTexts } from './types';

export const FR_WORK: HelpTexts = {
  schedule: {
    title: 'Le Schedule',
    body: `Deux vues, une même grille. Le **Project Schedule** a une ligne par projet et porte les étapes sans pièce ; le **PN Level Schedule** a une ligne par PN Level (une pièce qui change de fournisseur). À gauche, les **colonnes fixes** que vous avez choisies ; à droite, **une colonne par type d’activité**, regroupées sous des **stages** colorés. Une colonne apparaît dès qu’une activité de son type existe.

## Lire une cellule

Une cellule montre la **Forecasted Completion Date** de l’activité, ou un état : \`Completed\`, \`Cancelled\`, ou \`Missing\` quand une date était attendue et n’y est pas. Une cellule vide n’a pas d’activité.

| Couleur | Sens |
| --- | --- |
| rouge | la date est passée |
| jaune | elle tombe dans les quatorze jours |

**Current Step** (colonne calculée) nomme la première étape ouverte de la ligne, sous la forme *stage - type*.

## Cinq façons de lire la grille

**View** change ce que les cellules montrent et acceptent : **Dates**, **Next Deadline** (la tâche ouverte la plus proche, sinon la fin de l’activité), **Comments**, **Lead Time**, **Forecasted Cost** (avec un total par ligne). **Tasks** ajoute une colonne par tâche sous chaque activité. Les commandes de dates sont fermées hors des vues Dates et Next Deadline.

## Taper dans une cellule

- une **date** date l’activité (\`2027-03-15\` ; rien avant 2000) ;
- un **statut** (\`Open\`, \`In Progress\`, \`Blocked\`, \`Completed\`, \`Cancelled\`) change son état. Un statut fermant met *Completed On* à aujourd’hui et ferme les tâches ouvertes ;
- sur une cellule vide, l’un ou l’autre **crée** l’activité ;
- toute autre saisie est refusée et rien n’est écrit.

Une date tapée sur une activité fermée la rouvre. Annuler demande une **justification**.

## La touche Delete

| La cellule montre | Delete |
| --- | --- |
| une date | efface la date ; l’activité reste |
| un état | supprime l’activité, après confirmation |
| une sélection mixte | demande : activités et dates, dates seules, ou rien |

Un compte rendu suit dès qu’une activité a été supprimée. Supprimer masque : **Restore Deleted** ramène une activité avec ses tâches et son budget. Une activité **requise par un Milestone** ne se supprime pas.

## Colonnes fixes, stages et vues

- **Columns...** choisit et ordonne les colonnes fixes ; les colonnes clés restent. Un clic droit sur un en-tête **masque** une colonne ou tout un **stage**.
- Les colonnes fixes se saisissent sur place comme dans un formulaire : les listes fermées acceptent leurs valeurs quelle que soit la casse, les dates et les nombres sont contrôlés, un refus nomme la cellule. Les colonnes calculées et importées sont en lecture seule.
- Enregistrez ce que vous voyez (colonnes, mode, stages masqués, filtres) comme **vue nommée**. *Standard* est la vue livrée ; *(modified)* dit que vous avez changé quelque chose depuis.
- Le menu d’en-tête offre aussi **Add Activity...**, **Add Task...**, **Change Stage...** et **Change Color...** pour le type de la colonne.

## Plusieurs lignes à la fois

Collez un bloc : les valeurs seules, une entrée d’historique, les refus listés ensemble. **Mass Update...** écrit un champ sur les cellules sélectionnées (dates, statut, lead time, commentaires remplacés ou ajoutés avec la date), crée les activités manquantes si vous le demandez, et montre le décompte avant d’écrire.

Voir aussi : [Dates et calcul](help:schedule-dates), [Activités](help:activities).`,
  },
  'schedule-dates': {
    title: 'Dates et calcul',
    body: `## Début, fin et lead time

Une activité a une **Forecasted Completion Date** et un **Lead Time** en jours calendaires (le sien, sinon celui de son type). Sa **Start Date** en découle : début = fin − lead time. Une activité du 1er au 10 janvier a un lead time de 9.

Dans le formulaire, tapez deux valeurs et la troisième suit ; taper le début change le lead time ou la fin, jamais le début seul. Trois valeurs en désaccord, ou un début après la fin, sont refusés. Une activité fermée garde sa Start Date.

## Recalculer

Six commandes sous Schedule → Dates, aussi dans le menu du clic droit :

| Commande | Elle date |
| --- | --- |
| **Update Line → From Selected Date...** | tout le projet de la ligne, depuis la date de la cellule |
| **Update Line → From First Date...** | tout le projet, vers l’avant depuis sa première date |
| **Update Line → From Last Date...** | les mêmes dates, décalées pour finir sur sa dernière date |
| **Update All → ...** | la même chose, pour tous les projets |

Chacune montre un **aperçu** (« N forecast date(s) will be replaced… ») et demande avant d’écrire. Elles écrivent la Forecasted Completion Date et rien d’autre. Elles ne s’exécutent jamais d’elles-mêmes.

## Comment les dates se suivent

- Vers l’avant, une étape finit son lead time après la fin **la plus tardive** de ses prédécesseurs. Exemple : A → B → (C 30 j, D 10 j) ; si B finit le jour J, C finit à J+30 et D à J+10.
- Vers l’arrière, chaque étape en amont finit quand commence la première étape qui la suit.
- Une étape **manquante** (absente, annulée, de type inactif, terminée sans date) est traversée. Une étape **terminée** et datée reste où elle est.
- Une **étape de projet** datée compte dans chaque PN Level du projet ; les étapes de projet qui suivent les PN Levels suivent le plus tardif.
- Une activité **sans prédécesseur** suit la première activité du projet.
- Les lignes non calculables (une boucle, un lead time manquant) sont nommées dans l’aperçu et laissées telles quelles.

## Dependencies

**Dependencies...** montre ce qui précède et ce qui suit une activité, d’où vient chaque lien (ses propres prédécesseurs, son type, une étape de projet, l’ordre des colonnes), sa marge et si elle est sur le chemin critique. En lecture seule.

## La baseline du Schedule

**Take Schedule Baseline...** fige les dates et les statuts d’un projet dans une version numérotée, avec qui l’a approuvée et pourquoi. Une version n’est jamais changée ; la liste dit **Intact**, ou **Altered** si son contenu ne correspond plus à son empreinte. **Compare Baselines...** met deux versions côte à côte : activités en retard, plus grand glissement, écart de date de fin, activités ajoutées ou retirées.`,
  },
  activities: {
    title: 'Activités, tâches et PN Levels',
    body: `## Créer des activités

| Voie | Quand |
| --- | --- |
| **Add Parts Activities** | la voie normale : choisir des PN Levels, des types, des valeurs communes, revoir ligne à ligne (*New*, *Exists: skipped*, *Refused*), créer |
| un **Phase Template** | tout d’un coup pour un projet et ses PN Levels ; seul ce qui manque est créé, et un nouveau PN Level reçoit les activités du template de son projet |
| **Create Here** | une activité, depuis une cellule vide |
| **Add Project Activity** | une étape de projet dont la colonne n’existe pas encore |

Le niveau vient du type : un type *Project* vit sur la ligne du projet, un type *PN Level* sur les lignes des PN Levels. Une activité par type et par ligne.

## Le formulaire d’activité

Ouvrez-le par un double-clic ou **Edit Activity**. Il porte le statut, les trois dates, les commentaires, le prochain suivi, et une section **Budget** : Estimated Cost (venu d’un import ECE), Forecasted Cost, l’écart entre les deux, la devise, l’Expense Category, le Budget Type et le **Spread** (Start, End, Even, Manual). **Spread...** répartit le Forecasted Cost mois par mois, en montants ou en pourcentages ; le total égale toujours les mois plus le non alloué.

**Close Activity** la met Completed aujourd’hui et ferme ses tâches ouvertes. Une activité annulée demande une justification, gardée avec son auteur et sa date.

## Les tâches

La checklist d’une activité : un titre unique dans l’activité, un statut, une date prévue, une date de fin, un commentaire. Un seul niveau. La Next Deadline de l’activité est sa tâche ouverte la plus proche, sinon sa propre fin. Une tâche bloquée montre \`[BLOCKED]\` dans l’Agenda.

Les tâches sont listées sous leur activité dans l’onglet **Activity Tree**, et en colonnes du Schedule en mode Tasks.

## Les PN Levels et leurs fournisseurs

Un PN Level est la paire projet × pièce, unique même après une suppression. Son formulaire porte son statut, son Substantiation Type, son équipe et ses champs de transition. **Suppliers...** liste ses lignes de sourcing : rôle (*Current* ou *Future*), fournisseur, quota de 0 à 100, coût unitaire, NRE, devise, et la quote d’où vient le prix (*Valid*, *Expired*, *No expiry*).

**Delete PN Level** le masque avec ses activités, ses tâches et ses lignes de budget.

## Le découpage

**Activity Tree** montre projet → PN Levels → activités → tâches en arbre où l’on saisit ; **WBS** dessine la même chose en diagramme.`,
  },
  agenda: {
    title: 'Agenda',
    body: `L’Agenda répond à *par quoi je commence ?* Il liste les activités et les tâches ouvertes et datées, classées par urgence : un bloc **Overdue** d’abord, puis un bloc par semaine.

## Lire la page

Chaque activité vient avec ses tâches ouvertes. **Due date** est l’échéance, **Start by** l’échéance moins le lead time, **Next action** la date de suivi quand vous en avez reporté un. La colonne **Flag** dit ce qui demande attention : *No task*, *Lead time missing*, *No date*, *Postponed*, *Postponed past due*. Rouge : passé ; jaune : dans les quatorze jours.

Les éléments fermés ou annulés, ceux sans date et ceux au-delà de la fenêtre sont laissés de côté.

## Semaines montrées

**Agenda Filters...** règle le nombre de semaines : de 1 à 26, 4 par défaut. Le bloc Overdue est toujours montré.

## Agir depuis l’Agenda

- tapez dans la cellule **Comments** : c’est le commentaire de l’activité ou de la tâche ;
- double-cliquez une ligne pour ouvrir son formulaire ;
- **Show in Schedule** ouvre le Schedule du projet de la ligne ;
- **Postpone Follow-up...** fixe la date à laquelle vous y reviendrez. Aucune date de planification ne bouge : l’échéance reste, la ligne se classe simplement à sa date de suivi d’ici là.

> Note : dans le complément Excel, l’Agenda devait être rafraîchi ; ici il suit les données.`,
  },
  gantt: {
    title: 'Gantt Chart',
    body: `Le Gantt Chart répond à *qu’est-ce qui suit quoi, et qu’est-ce qui glisse ?* On le lit, on n’y saisit pas.

## Ce qui est dessiné

- une **barre** de fin − lead time à fin pour chaque activité datée ; un **losange** quand elle n’a pas de lead time ;
- des lignes de synthèse pour les projets, les pièces et les stages ; les tâches sous leur activité si vous le demandez ;
- les **marques de Milestones** à leurs dates, colorées selon l’état ;
- le **chemin critique** : les activités sans marge ;
- la **baseline** choisie, en ligne sous les barres, pour voir le glissement ;
- une ligne pour aujourd’hui.

## Réglages

**Gantt Settings...** choisit la portée (ce projet ou tous), l’échelle de temps (de la semaine à l’année), les lignes montrées (projet, pièce, activité, tâche, stage, Milestones), si les activités fermées et le chemin critique sont montrés. **Baseline...** choisit la version dessinée sous les barres.

## Agir sur une ligne

Cliquez ou double-cliquez une ligne pour ouvrir son enregistrement ; le menu du clic droit offre de modifier, fermer ou supprimer l’activité, d’ajouter une tâche, et les commandes de dates.`,
  },
  milestones: {
    title: 'Milestones',
    body: `Un Milestone est une approbation Qualité. Il **informe, il ne bloque rien** : son état est calculé à partir des activités qu’il requiert, et rien n’est refusé parce qu’un Milestone est en retard.

## Les états

Chaque Milestone du template d’un projet a des types d’activité requis et une **Closing Activity** qui lui donne sa date. Son état est *Done*, *Late*, *Due Soon* (dans les 28 jours), *Open*, *Undated* ou *No Closing Activity*. Les colonnes disent combien d’activités requises sont fermées (x / y), lesquelles manquent, et lesquelles ont été annulées sans justification.

## Filtres et détail

Filtrez par état avec **Show** (tous, en retard, bientôt dus, manquants, non justifiés, terminés). **Milestone Detail...** liste les activités requises d’un Milestone avec l’état de chacune. **Add Missing Activities...** crée les activités requises qui n’existent pas encore, pour les types actifs du niveau.

## Les templates

Le **Milestone Template** d’un projet se choisit dans son formulaire ; **Check Milestone Template...** dit combien d’activités requises manquent à un projet. Les templates se modifient dans les [Données de référence](help:reference-data). Celui qui est livré, *Default (from catalogue)*, a sept Milestones, de *Initiating* à *Post-Gate C - Project Closing*.`,
  },
  overview: {
    title: 'Aperçu et tableaux de bord',
    body: `L’onglet **Overview** d’un projet rassemble des widgets : des décomptes, ce qui est en retard, les prochaines échéances, le budget en un coup d’œil. La page **Tableau de bord** fait de même pour tous les projets, avec vos favoris et vos projets épinglés.

Les widgets s’ajoutent, se déplacent et se retirent sur place ; la disposition est la vôtre (gardée avec votre profil). L’étoile et la punaise de l’en-tête d’un projet le mettent sur votre tableau de bord.`,
  },
};
