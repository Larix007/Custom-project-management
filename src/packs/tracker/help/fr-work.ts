// Le guide utilisateur du Tracker, en français : les vues de tous les jours
// (planning, dates et calcul, activités, agenda, diagramme de Gantt, jalons,
// aperçu). Mêmes rubriques que en-work.ts.
import type { HelpTexts } from './types';

export const FR_WORK: HelpTexts = {
  schedule: {
    title: 'Le planning',
    body: `Deux vues, une même grille. Le **planning des projets** a une ligne par projet et porte les étapes sans pièce ; le **planning des niveaux PN** a une ligne par niveau PN (une pièce qui change de fournisseur). À gauche, les **colonnes fixes** que vous avez choisies ; à droite, **une colonne par type d’activité**, regroupées sous des **étapes** colorées. Une colonne apparaît dès qu’une activité de son type existe.

## Lire une cellule

Une cellule montre la **Date de fin prévue** de l’activité, ou un état : \`Completed\`, \`Cancelled\`, ou *Manquant* quand une date était attendue et n’y est pas. Une cellule vide n’a pas d’activité.

| Couleur | Sens |
| --- | --- |
| rouge | la date est passée |
| jaune | elle tombe dans les quatorze jours |

**Étape en cours** (colonne calculée) nomme la première étape ouverte de la ligne, sous la forme *étape - type*.

## Cinq façons de lire la grille

**Vue** change ce que les cellules montrent et acceptent : **Dates**, **Prochaine échéance** (la tâche ouverte la plus proche, sinon la fin de l’activité), **Commentaires**, **Délai**, **Coût prévu** (avec un total par ligne). **Tâches** ajoute une colonne par tâche sous chaque activité. Les commandes de dates sont fermées hors des vues Dates et Prochaine échéance.

## Taper dans une cellule

- une **date** date l’activité (\`2027-03-15\` ; rien avant 2000) ;
- un **statut** (\`Open\`, \`In Progress\`, \`Blocked\`, \`Completed\`, \`Cancelled\`) change son état. Un statut fermant met *Terminée le* à aujourd’hui et ferme les tâches ouvertes ;
- sur une cellule vide, l’un ou l’autre **crée** l’activité ;
- toute autre saisie est refusée et rien n’est écrit.

Une date tapée sur une activité fermée la rouvre. Annuler demande une **justification**.

## La touche Delete

| La cellule montre | Delete |
| --- | --- |
| une date | efface la date ; l’activité reste |
| un état | supprime l’activité, après confirmation |
| une sélection mixte | demande : activités et dates, dates seules, ou rien |

Un compte rendu suit dès qu’une activité a été supprimée. Supprimer masque : **Restaurer les éléments supprimés** ramène une activité avec ses tâches et son budget. Une activité **requise par un jalon** ne se supprime pas.

## Colonnes fixes, étapes et vues

- **Colonnes** choisit et ordonne les colonnes fixes ; les colonnes clés restent. Un clic droit sur un en-tête **masque** une colonne ou toute une **étape**.
- Les colonnes fixes se saisissent sur place comme dans un formulaire : les listes fermées acceptent leurs valeurs quelle que soit la casse, les dates et les nombres sont contrôlés, un refus nomme la cellule. Les colonnes calculées et importées sont en lecture seule.
- Enregistrez ce que vous voyez (colonnes, mode, étapes masquées, filtres) comme **vue nommée**. *Standard* est la vue livrée ; *(modifiée)* dit que vous avez changé quelque chose depuis.
- Le menu d’en-tête offre aussi **Ajouter une activité…**, **Ajouter une tâche...**, **Changer d’étape…** et **Changer la couleur…** pour le type de la colonne.

## Plusieurs lignes à la fois

Collez un bloc : les valeurs seules, une entrée d’historique, les refus listés ensemble. **Mise à jour en masse...** écrit un champ sur les cellules sélectionnées (dates, statut, délai, commentaires remplacés ou ajoutés avec la date), crée les activités manquantes si vous le demandez, et montre le décompte avant d’écrire.

Voir aussi : [Dates et calcul](help:schedule-dates), [Activités](help:activities).`,
  },
  'schedule-dates': {
    title: 'Dates et calcul',
    body: `## Début, fin et délai

Une activité a une **Date de fin prévue** et un **Délai** en jours calendaires (le sien, sinon celui de son type). Sa **Date de début** en découle : début = fin − délai. Une activité du 1er au 10 janvier a un délai de 9.

Dans le formulaire, tapez deux valeurs et la troisième suit ; taper le début change le délai ou la fin, jamais le début seul. Trois valeurs en désaccord, ou un début après la fin, sont refusés. Une activité fermée garde sa date de début.

## Recalculer

Six commandes sous Planning → Dates, aussi dans le menu du clic droit :

| Commande | Elle date |
| --- | --- |
| **Mettre à jour la ligne : depuis la date choisie...** | tout le projet de la ligne, depuis la date de la cellule |
| **Mettre à jour la ligne : depuis la première date...** | tout le projet, vers l’avant depuis sa première date |
| **Mettre à jour la ligne : depuis la dernière date...** | les mêmes dates, décalées pour finir sur sa dernière date |
| **Tout mettre à jour : ...** | la même chose, pour tous les projets |

Chacune montre un **aperçu** (« N date(s) prévue(s) seront remplacées… ») et demande avant d’écrire. Elles écrivent la date de fin prévue et rien d’autre. Elles ne s’exécutent jamais d’elles-mêmes.

## Comment les dates se suivent

- Vers l’avant, une étape finit son délai après la fin **la plus tardive** de ses prédécesseurs. Exemple : A → B → (C 30 j, D 10 j) ; si B finit le jour J, C finit à J+30 et D à J+10.
- Vers l’arrière, chaque étape en amont finit quand commence la première étape qui la suit.
- Une étape **manquante** (absente, annulée, de type inactif, terminée sans date) est traversée. Une étape **terminée** et datée reste où elle est.
- Une **étape de projet** datée compte dans chaque niveau PN du projet ; les étapes de projet qui suivent les niveaux PN suivent le plus tardif.
- Une activité **sans prédécesseur** suit la première activité du projet.
- Les lignes non calculables (une boucle, un délai manquant) sont nommées dans l’aperçu et laissées telles quelles.

## Dépendances

**Dépendances...** montre ce qui précède et ce qui suit une activité, d’où vient chaque lien (ses propres prédécesseurs, son type, une étape de projet, l’ordre des colonnes), sa marge et si elle est sur le chemin critique. En lecture seule.

## La référence du planning

**Prendre une référence…** fige les dates et les statuts d’un projet dans une version numérotée, avec qui l’a approuvée et pourquoi. Une version n’est jamais changée ; la liste dit **Intacte**, ou **Altérée** si son contenu ne correspond plus à son empreinte. **Comparer deux références…** met deux versions côte à côte : activités en retard, plus grand glissement, écart de date de fin, activités ajoutées ou retirées.`,
  },
  activities: {
    title: 'Activités, tâches et niveaux PN',
    body: `## Créer des activités

| Voie | Quand |
| --- | --- |
| **Ajouter les activités des pièces** | la voie normale : choisir des niveaux PN, des types, des valeurs communes, revoir ligne à ligne (*Nouveau*, *Existe : ignoré*, *Refusé*), créer |
| un **Modèle de phases** | tout d’un coup pour un projet et ses niveaux PN ; seul ce qui manque est créé, et un nouveau niveau PN reçoit les activités du modèle de son projet |
| **Créer ici** | une activité, depuis une cellule vide |
| **Ajouter une activité de projet** | une étape de projet dont la colonne n’existe pas encore |

Le niveau vient du type : un type *Projet* vit sur la ligne du projet, un type *Niveau PN* sur les lignes des niveaux PN. Une activité par type et par ligne.

## Le formulaire d’activité

Ouvrez-le par un double-clic ou **Modifier l’activité**. Il porte le statut, les trois dates, les commentaires, le prochain suivi, et une section **Budget** : coût estimé (venu d’un import ECE), coût prévu, l’écart entre les deux, la devise, la catégorie de dépense, le type de budget et la **Répartition** (Début, Fin, Égale, Manuelle). **Répartition...** répartit le coût prévu mois par mois, en montants ou en pourcentages ; le total égale toujours les mois plus le non alloué.

**Clore l’activité** la termine à la date d’aujourd’hui et ferme ses tâches ouvertes. Une activité annulée demande une justification, gardée avec son auteur et sa date.

## Les tâches

La checklist d’une activité : un titre unique dans l’activité, un statut, une date prévue, une date de fin, un commentaire. Un seul niveau. La prochaine échéance de l’activité est sa tâche ouverte la plus proche, sinon sa propre fin. Une tâche bloquée montre \`[BLOCKED]\` dans l’Agenda.

Les tâches sont listées sous leur activité dans l’onglet **Arbre des activités**, et en colonnes du planning en mode Tâches.

## Les niveaux PN et leurs fournisseurs

Un niveau PN est la paire projet × pièce, unique même après une suppression. Son formulaire porte son statut, son type de substantiation, son équipe et ses champs de transition. **Fournisseurs...** liste ses lignes d’approvisionnement : rôle (*Current* ou *Future*), fournisseur, quota de 0 à 100, coût unitaire, NRE, devise, et le devis d’où vient le prix (*Valide*, *Expiré*, *Sans échéance*).

**Supprimer le niveau PN** le masque avec ses activités, ses tâches et ses lignes de budget.

## Le découpage

**Arbre des activités** montre projet → niveaux PN → activités → tâches en arbre où l’on saisit ; **WBS** dessine la même chose en diagramme.`,
  },
  agenda: {
    title: 'Agenda',
    body: `L’Agenda répond à *par quoi je commence ?* Il liste les activités et les tâches ouvertes et datées, classées par urgence : un bloc **En retard** d’abord, puis un bloc par semaine.

## Lire la page

Chaque activité vient avec ses tâches ouvertes. **Échéance** est l’échéance, **À commencer le** l’échéance moins le délai, **Prochaine action** la date de suivi quand vous l’avez reportée. La colonne **Signal** dit ce qui demande attention : *Sans tâche*, *Délai manquant*, *Sans date*, *Relance reportée*, *Reportée après l’échéance*. Rouge : passé ; jaune : dans les quatorze jours.

Les éléments fermés ou annulés, ceux sans date et ceux au-delà de la fenêtre sont laissés de côté.

## Semaines montrées

**Filtres de l’agenda...** règle le nombre de semaines : de 1 à 26, 4 par défaut. Le bloc En retard est toujours montré.

## Agir depuis l’Agenda

- tapez dans la cellule **Commentaires** : c’est le commentaire de l’activité ou de la tâche ;
- double-cliquez une ligne pour ouvrir son formulaire ;
- **Voir dans le planning** ouvre le planning du projet de la ligne ;
- **Reporter la relance…** fixe la date à laquelle vous y reviendrez. Aucune date de planification ne bouge : l’échéance reste, la ligne se classe simplement à sa date de suivi d’ici là.

> Note : dans le complément Excel, l’Agenda devait être rafraîchi ; ici il suit les données.`,
  },
  gantt: {
    title: 'Diagramme de Gantt',
    body: `Le diagramme de Gantt répond à *qu’est-ce qui suit quoi, et qu’est-ce qui glisse ?* On le lit, on n’y saisit pas.

## Ce qui est dessiné

- une **barre** de fin − délai à fin pour chaque activité datée ; un **losange** quand elle n’a pas de délai ;
- des lignes de synthèse pour les projets, les pièces et les étapes ; les tâches sous leur activité si vous le demandez ;
- les **marques de jalons** à leurs dates, colorées selon l’état ;
- le **chemin critique** : les activités sans marge ;
- la **référence** choisie, en ligne sous les barres, pour voir le glissement ;
- une ligne pour aujourd’hui.

## Réglages

**Réglages du Gantt...** choisit la portée (ce projet ou tous), l’échelle de temps (de la semaine à l’année), les lignes montrées (projet, pièce, activité, tâche, étape, jalons), si les activités fermées et le chemin critique sont montrés. **Référence...** choisit la version dessinée sous les barres.

## Agir sur une ligne

Cliquez ou double-cliquez une ligne pour ouvrir son enregistrement ; le menu du clic droit offre de modifier, fermer ou supprimer l’activité, d’ajouter une tâche, et les commandes de dates.`,
  },
  milestones: {
    title: 'Jalons',
    body: `Un jalon est une approbation Qualité. Il **informe, il ne bloque rien** : son état est calculé à partir des activités qu’il requiert, et rien n’est refusé parce qu’un jalon est en retard.

## Les états

Chaque jalon du modèle d’un projet a des types d’activité requis et une **Activité de clôture** qui lui donne sa date. Son état est *Atteint*, *En retard*, *Bientôt dû* (dans les 28 jours), *Ouvert*, *Sans date* ou *Sans élément de clôture*. Les colonnes disent combien d’activités requises sont fermées (x / y), lesquelles manquent, et lesquelles ont été annulées sans justification.

## Filtres et détail

Filtrez par état avec **Afficher** (tous, en retard, bientôt dus, manquants, non justifiés, terminés). **Détail du jalon** liste les activités requises d’un jalon avec l’état de chacune. **Ajouter les éléments manquants…** crée les activités requises qui n’existent pas encore, pour les types actifs du niveau.

## Les modèles

Le **Modèle de jalons** d’un projet se choisit dans son formulaire ; **Vérifier le modèle de jalons...** dit combien d’activités requises manquent à un projet. Les modèles se modifient dans les [Données de référence](help:reference-data). Celui qui est livré, *Default (from catalogue)*, a sept jalons, de *Initiating* à *Post-Gate C - Project Closing*.`,
  },
  overview: {
    title: 'Aperçu et tableaux de bord',
    body: `L’onglet **Aperçu** d’un projet rassemble des widgets : des décomptes, ce qui est en retard, les prochaines échéances, le budget en un coup d’œil. La page **Tableau de bord** fait de même pour tous les projets, avec vos favoris et vos projets épinglés.

Les widgets s’ajoutent, se déplacent et se retirent sur place ; la disposition est la vôtre (gardée avec votre profil). L’étoile et la punaise de l’en-tête d’un projet le mettent sur votre tableau de bord.`,
  },
};
