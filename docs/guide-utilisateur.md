# Guide utilisateur

Ce guide est le texte de l’aide intégrée de l’application (touche F1) pour le pack Tracker, en français. Il est produit à partir des rubriques du pack (`src/packs/tracker/help`) : pour le changer, modifiez les rubriques puis lancez `node tools/guide.mjs`. Les noms des vues, des commandes et des champs sont ceux que l’application affiche.

## Pour commencer

### En un coup d’œil

Le **Project Tracker** suit des **pièces qui passent d’un fournisseur à un autre** : qui fait quoi, pour quand, et combien cela coûte. Si vous ne lisez qu’une page, lisez celle-ci.

#### Les six vues

| Vue | Elle répond à | Vous |
| --- | --- | --- |
| **Project Schedule** | où en est chaque projet ? | **saisissez** dates et statuts |
| **PN Level Schedule** | où en est chaque pièce ? | **saisissez** dates et statuts |
| **Agenda** | par quoi je commence ? | **lisez** un classement par urgence, commentez |
| **Gantt Chart** | qu’est-ce qui suit quoi, qu’est-ce qui glisse ? | **lisez** les activités sur un axe de temps |
| **Budget** | combien cela coûte ? | **saisissez** des montants |
| **Budget Variance** | où en est-on par rapport à l’approuvé ? | **lisez** |

Ouvrez un projet, puis choisissez une vue dans ses onglets. L’onglet **Milestones** montre l’état des approbations Qualité, **Activity Tree** et **WBS** le découpage du projet, **Documents** et **Quotes** ce qui est classé. Chaque onglet a un **?** qui ouvre son aide ; **F1** fait de même partout.

#### Les gestes qui couvrent l’essentiel

| Geste | Où |
| --- | --- |
| Créer un projet, une pièce, un fournisseur, un PN Level | **Créer** dans la barre du haut, ou Toutes les commandes → Home → Data |
| Créer les activités d’une pièce | Schedule → Activity → **Add Parts Activities**, ou tout d’un coup avec un Phase Template |
| Dater une activité | tapez la date dans sa cellule d’un Schedule |
| Fermer une activité | tapez `Completed` dans sa cellule |
| Saisir un montant | tapez dans une cellule modifiable du Budget |
| Annuler le dernier changement | **Ctrl+Z**, ou l’historique de la barre du haut |
| Trouver une commande | **Ctrl+K**, ou **Alt+M** pour le menu complet |

#### Ce qui surprend le plus

1. **Un projet seul n’apparaît pas dans le PN Level Schedule.** Cette vue montre des PN Levels : il faut une pièce et un PN Level pour qu’une ligne existe. Le projet seul est déjà dans le Project Schedule.
2. **Les dates ne sont jamais recalculées dans votre dos.** Update Line et Update All s’exécutent quand vous le demandez, après un aperçu. Tout le reste suit vos changements aussitôt : il n’y a plus de bouton Refresh à ne pas oublier.
3. **Une cellule qui refuse la saisie dit pourquoi.** Le refus nomme la règle. Voir [Questions et réponses](#questions-et-réponses).
4. **Une baseline approuvée n’est jamais modifiée** : on la révise, ce qui crée la version suivante.
5. **Delete masque, il n’efface jamais.** Un projet, une pièce, un PN Level, une activité ou une tâche supprimés quittent les vues avec ce qui en dépend, et leur numéro reste pris ; **Restore Deleted** les ramène.

#### Où aller ensuite

- Vous débutez : [Premiers pas](#premiers-pas).
- Vous venez du complément Excel : [Ce qui a changé depuis Excel](#ce-qui-a-changé-depuis-excel).
- Vous cherchez un geste : [Je veux…](#je-veux).
- Un mot inconnu : [Glossaire](#glossaire).

### Ce qui a changé depuis Excel

Cette application fait ce que faisait le complément Excel, avec les mêmes mots, les mêmes règles et les mêmes messages. Voici ce qui fonctionne autrement parce que ce n’est plus un classeur.

#### Ce que vous ne faites plus

| Dans Excel | Ici |
| --- | --- |
| Installer le complément, autoriser les macros, ouvrir le classeur de données | Ouvrir un fichier dans le navigateur. Rien à installer, aucun réseau nécessaire. |
| Enregistrer avec Ctrl+S, AutoSave coupé | Chaque changement est enregistré quand vous le faites ; la barre du haut dit **Enregistré**. Ctrl+S enregistre une copie de l’espace de travail dans un fichier. |
| Cliquer **Refresh** après un import ou un changement fait ailleurs | Les vues suivent les données d’elles-mêmes. Seuls les calculs de dates (Update Line, Update All) restent manuels. |
| Rebuild Workbook, Show / Hide Data Sheets | **Verify** et **Rebuild** existent toujours (Setup → Tracker) ; les tables stockées se lisent dans les outils du développeur, jamais modifiées à la main. |
| Choisir un Document Root sur SharePoint | Les fichiers joints sont gardés dans la bibliothèque de cet appareil ; rien à régler. |
| Garder une zone libre de cellules à côté de chaque table | Utilisez les notes d’une vue, les commentaires d’un enregistrement ou un champ personnalisé (Configuration). Les formules libres ne sont pas offertes. |

#### Ce qui est mieux

- **L’annulation couvre tout**, avec rétablir, et l’historique est gardé avec l’espace de travail : il n’est plus limité aux 10 derniers changements de la session.
- **Les vues nommées existent sur chaque écran**, personnelles ou partagées, avec leurs filtres, leur tri et leurs colonnes épinglées.
- **Les formulaires ne bloquent plus la page.** Un enregistrement s’ouvre dans un panneau latéral ; la grille reste lisible derrière.
- **Les imports montrent ce qu’ils vont faire** avant d’écrire, et sont une seule entrée de l’historique : ils s’annulent.
- **La palette de commandes** (Ctrl+K) trouve toute commande, tout projet, tout enregistrement ; **Toutes les commandes** (Alt+M) est rangé comme l’ancien ruban, onglet par onglet.
- **Cette aide** se cherche, s’ouvre sur la rubrique de la vue où vous êtes, et se réécrit pour votre équipe.

#### Ce qui est pareil

Les six vues, les listes de Home → Data, le guide Getting Started, les menus du clic droit, la frappe et le collage dans les grilles, la touche Delete, l’import WATS, l’archive des projets clos, Restore Deleted, les réglages : mêmes noms, même ordre, mêmes règles.

> Note : une seule personne écrit à la fois. Une seconde fenêtre sur le même espace de travail s’ouvre en lecture seule et le dit.

### Premiers pas

D’un espace de travail vide à votre première ligne dans le Schedule.

#### Le guide Getting Started

Le plus rapide est le guide Getting Started : il vous mène pas à pas et écrit dans le tracker au fur et à mesure. Il reste ouvert à côté de la page et suit ce que vous faites ailleurs.

1. **Source** : partir d’un rapport WATS, ou à la main.
2. **Projects** : une ligne par projet. Le Project Number est unique et reste pris même après une suppression.
3. **Parts** : une par une, ou **Paste a list...** : une pièce par ligne, le numéro puis sa description, séparés par une tabulation, un point-virgule ou une virgule. Les pièces déjà connues sont sautées, et c’est dit.
4. **PN Levels** : cochez les pièces de chaque projet. Avec un seul projet, les PN Levels sont créés pour lui directement. **Set type** donne un Substantiation Type à plusieurs PN Levels.
5. **Suppliers** (facultatif) : **Set suppliers...** donne les fournisseurs actuels et futurs de plusieurs PN Levels en un geste.
6. **Templates** : choisissez le Phase Template (eSync est proposé) et créez les activités **pour ce projet** ou **pour tous les projets**. Seul ce qui manque est créé.
7. **ECE estimate** (facultatif) : chargez les coûts estimés.
8. **Dates** : ajustez les lead times d’un projet, puis **Set a start date** : l’activité d’ancrage (Gate A Completion est proposée) prend la date et le projet est calculé à partir d’elle.
9. **Ready** : un bilan, et un bouton vers le Schedule.

Chaque liste du guide a une recherche et une bascule **Show: New / All** (ce que vous avez créé dans cette session, ou tout).

#### À la main, dans l’ordre

Les objets dépendent les uns des autres ; créez-les dans cet ordre :

1. un **projet** (Créer → Project) ;
2. une **pièce** et, au besoin, un **fournisseur** (Home → Data) ;
3. un **PN Level** : la paire projet × pièce, unique ;
4. ses **activités** : Schedule → Activity → Add Parts Activities, ou un Phase Template ;
5. ouvrez le **PN Level Schedule** : la ligne est là.

#### La démonstration

Setup → Data Workbook → **Demo Workbook** charge un petit jeu de projets, pièces, PN Levels et activités pour essayer. Il se retire en un geste.

#### Si cela échoue

- *Le projet n’apparaît pas dans le PN Level Schedule* : il n’a pas encore de PN Level.
- *Une colonne manque* : une colonne apparaît dès qu’une activité de ce type existe.
- *Tout est grisé* : l’espace de travail est en lecture seule ; le bandeau du haut dit pourquoi.

### Je veux…

Chaque ligne mène à la page qui explique le geste.

#### Mettre en place le suivi d’un projet

- créer le projet, ses pièces et ses PN Levels → [Premiers pas](#premiers-pas)
- charger un rapport de transition WATS → [Imports](#imports)
- créer les activités des pièces, appliquer un Phase Template → [Activités](#activités-tâches-et-pn-levels)
- choisir les colonnes que je vois → [Le Schedule](#le-schedule)

#### Tenir le calendrier

- dater, fermer, annuler ou supprimer une activité → [Le Schedule](#le-schedule)
- recalculer les dates d’un projet → [Dates et calcul](#dates-et-calcul)
- voir ce qui suit quoi → [Gantt Chart](#gantt-chart)
- savoir par quoi commencer cette semaine → [Agenda](#agenda)
- savoir où en sont les approbations → [Milestones](#milestones)
- figer le calendrier et comparer plus tard → [Dates et calcul](#dates-et-calcul)

#### Travailler le budget

- saisir ce qui a été dépensé, clore un mois → [Budget](#budget)
- changer la prévision d’une activité, ajuster un total → [Budget](#budget)
- prendre ou réviser la baseline → [Baseline du budget](#baseline-du-budget)
- lire où l’on en est par rapport à la baseline → [Budget Variance](#budget-variance)
- tenir les purchase orders et les événements du projet → [Budget Variance](#budget-variance)

#### Charger et classer

- importer une estimation ECE → [Imports](#imports)
- classer un document, une quote fournisseur → [Documents et quotes](#documents-et-quotes)
- archiver un projet clos, en ramener un → [Réglages et entretien](#réglages-et-entretien)

#### Configurer

- types d’activité, stages, Milestone et Phase Templates, listes de valeurs → [Données de référence](#données-de-référence)
- réglages, couleurs, devises → [Réglages et entretien](#réglages-et-entretien)

#### Quand quelque chose ne va pas

- un refus que je ne comprends pas → [Questions et réponses](#questions-et-réponses)
- une règle qui me surprend → [Les règles qui surprennent](#les-règles-qui-surprennent)
- j’ai supprimé par erreur → Ctrl+Z, ou **Restore Deleted** ([Réglages et entretien](#réglages-et-entretien))

## Calendrier et suivi

### Le Schedule

Deux vues, une même grille. Le **Project Schedule** a une ligne par projet et porte les étapes sans pièce ; le **PN Level Schedule** a une ligne par PN Level (une pièce qui change de fournisseur). À gauche, les **colonnes fixes** que vous avez choisies ; à droite, **une colonne par type d’activité**, regroupées sous des **stages** colorés. Une colonne apparaît dès qu’une activité de son type existe.

#### Lire une cellule

Une cellule montre la **Forecasted Completion Date** de l’activité, ou un état : `Completed`, `Cancelled`, ou `Missing` quand une date était attendue et n’y est pas. Une cellule vide n’a pas d’activité.

| Couleur | Sens |
| --- | --- |
| rouge | la date est passée |
| jaune | elle tombe dans les quatorze jours |

**Current Step** (colonne calculée) nomme la première étape ouverte de la ligne, sous la forme *stage - type*.

#### Cinq façons de lire la grille

**View** change ce que les cellules montrent et acceptent : **Dates**, **Next Deadline** (la tâche ouverte la plus proche, sinon la fin de l’activité), **Comments**, **Lead Time**, **Forecasted Cost** (avec un total par ligne). **Tasks** ajoute une colonne par tâche sous chaque activité. Les commandes de dates sont fermées hors des vues Dates et Next Deadline.

#### Taper dans une cellule

- une **date** date l’activité (`2027-03-15` ; rien avant 2000) ;
- un **statut** (`Open`, `In Progress`, `Blocked`, `Completed`, `Cancelled`) change son état. Un statut fermant met *Completed On* à aujourd’hui et ferme les tâches ouvertes ;
- sur une cellule vide, l’un ou l’autre **crée** l’activité ;
- toute autre saisie est refusée et rien n’est écrit.

Une date tapée sur une activité fermée la rouvre. Annuler demande une **justification**.

#### La touche Delete

| La cellule montre | Delete |
| --- | --- |
| une date | efface la date ; l’activité reste |
| un état | supprime l’activité, après confirmation |
| une sélection mixte | demande : activités et dates, dates seules, ou rien |

Un compte rendu suit dès qu’une activité a été supprimée. Supprimer masque : **Restore Deleted** ramène une activité avec ses tâches et son budget. Une activité **requise par un Milestone** ne se supprime pas.

#### Colonnes fixes, stages et vues

- **Columns...** choisit et ordonne les colonnes fixes ; les colonnes clés restent. Un clic droit sur un en-tête **masque** une colonne ou tout un **stage**.
- Les colonnes fixes se saisissent sur place comme dans un formulaire : les listes fermées acceptent leurs valeurs quelle que soit la casse, les dates et les nombres sont contrôlés, un refus nomme la cellule. Les colonnes calculées et importées sont en lecture seule.
- Enregistrez ce que vous voyez (colonnes, mode, stages masqués, filtres) comme **vue nommée**. *Standard* est la vue livrée ; *(modified)* dit que vous avez changé quelque chose depuis.
- Le menu d’en-tête offre aussi **Add Activity...**, **Add Task...**, **Change Stage...** et **Change Color...** pour le type de la colonne.

#### Plusieurs lignes à la fois

Collez un bloc : les valeurs seules, une entrée d’historique, les refus listés ensemble. **Mass Update...** écrit un champ sur les cellules sélectionnées (dates, statut, lead time, commentaires remplacés ou ajoutés avec la date), crée les activités manquantes si vous le demandez, et montre le décompte avant d’écrire.

Voir aussi : [Dates et calcul](#dates-et-calcul), [Activités](#activités-tâches-et-pn-levels).

### Dates et calcul

#### Début, fin et lead time

Une activité a une **Forecasted Completion Date** et un **Lead Time** en jours calendaires (le sien, sinon celui de son type). Sa **Start Date** en découle : début = fin − lead time. Une activité du 1er au 10 janvier a un lead time de 9.

Dans le formulaire, tapez deux valeurs et la troisième suit ; taper le début change le lead time ou la fin, jamais le début seul. Trois valeurs en désaccord, ou un début après la fin, sont refusés. Une activité fermée garde sa Start Date.

#### Recalculer

Six commandes sous Schedule → Dates, aussi dans le menu du clic droit :

| Commande | Elle date |
| --- | --- |
| **Update Line → From Selected Date...** | tout le projet de la ligne, depuis la date de la cellule |
| **Update Line → From First Date...** | tout le projet, vers l’avant depuis sa première date |
| **Update Line → From Last Date...** | les mêmes dates, décalées pour finir sur sa dernière date |
| **Update All → ...** | la même chose, pour tous les projets |

Chacune montre un **aperçu** (« N forecast date(s) will be replaced… ») et demande avant d’écrire. Elles écrivent la Forecasted Completion Date et rien d’autre. Elles ne s’exécutent jamais d’elles-mêmes.

#### Comment les dates se suivent

- Vers l’avant, une étape finit son lead time après la fin **la plus tardive** de ses prédécesseurs. Exemple : A → B → (C 30 j, D 10 j) ; si B finit le jour J, C finit à J+30 et D à J+10.
- Vers l’arrière, chaque étape en amont finit quand commence la première étape qui la suit.
- Une étape **manquante** (absente, annulée, de type inactif, terminée sans date) est traversée. Une étape **terminée** et datée reste où elle est.
- Une **étape de projet** datée compte dans chaque PN Level du projet ; les étapes de projet qui suivent les PN Levels suivent le plus tardif.
- Une activité **sans prédécesseur** suit la première activité du projet.
- Les lignes non calculables (une boucle, un lead time manquant) sont nommées dans l’aperçu et laissées telles quelles.

#### Dependencies

**Dependencies...** montre ce qui précède et ce qui suit une activité, d’où vient chaque lien (ses propres prédécesseurs, son type, une étape de projet, l’ordre des colonnes), sa marge et si elle est sur le chemin critique. En lecture seule.

#### La baseline du Schedule

**Take Schedule Baseline...** fige les dates et les statuts d’un projet dans une version numérotée, avec qui l’a approuvée et pourquoi. Une version n’est jamais changée ; la liste dit **Intact**, ou **Altered** si son contenu ne correspond plus à son empreinte. **Compare Baselines...** met deux versions côte à côte : activités en retard, plus grand glissement, écart de date de fin, activités ajoutées ou retirées.

### Activités, tâches et PN Levels

#### Créer des activités

| Voie | Quand |
| --- | --- |
| **Add Parts Activities** | la voie normale : choisir des PN Levels, des types, des valeurs communes, revoir ligne à ligne (*New*, *Exists: skipped*, *Refused*), créer |
| un **Phase Template** | tout d’un coup pour un projet et ses PN Levels ; seul ce qui manque est créé, et un nouveau PN Level reçoit les activités du template de son projet |
| **Create Here** | une activité, depuis une cellule vide |
| **Add Project Activity** | une étape de projet dont la colonne n’existe pas encore |

Le niveau vient du type : un type *Project* vit sur la ligne du projet, un type *PN Level* sur les lignes des PN Levels. Une activité par type et par ligne.

#### Le formulaire d’activité

Ouvrez-le par un double-clic ou **Edit Activity**. Il porte le statut, les trois dates, les commentaires, le prochain suivi, et une section **Budget** : Estimated Cost (venu d’un import ECE), Forecasted Cost, l’écart entre les deux, la devise, l’Expense Category, le Budget Type et le **Spread** (Start, End, Even, Manual). **Spread...** répartit le Forecasted Cost mois par mois, en montants ou en pourcentages ; le total égale toujours les mois plus le non alloué.

**Close Activity** la met Completed aujourd’hui et ferme ses tâches ouvertes. Une activité annulée demande une justification, gardée avec son auteur et sa date.

#### Les tâches

La checklist d’une activité : un titre unique dans l’activité, un statut, une date prévue, une date de fin, un commentaire. Un seul niveau. La Next Deadline de l’activité est sa tâche ouverte la plus proche, sinon sa propre fin. Une tâche bloquée montre `[BLOCKED]` dans l’Agenda.

Les tâches sont listées sous leur activité dans l’onglet **Activity Tree**, et en colonnes du Schedule en mode Tasks.

#### Les PN Levels et leurs fournisseurs

Un PN Level est la paire projet × pièce, unique même après une suppression. Son formulaire porte son statut, son Substantiation Type, son équipe et ses champs de transition. **Suppliers...** liste ses lignes de sourcing : rôle (*Current* ou *Future*), fournisseur, quota de 0 à 100, coût unitaire, NRE, devise, et la quote d’où vient le prix (*Valid*, *Expired*, *No expiry*).

**Delete PN Level** le masque avec ses activités, ses tâches et ses lignes de budget.

#### Le découpage

**Activity Tree** montre projet → PN Levels → activités → tâches en arbre où l’on saisit ; **WBS** dessine la même chose en diagramme.

### Agenda

L’Agenda répond à *par quoi je commence ?* Il liste les activités et les tâches ouvertes et datées, classées par urgence : un bloc **Overdue** d’abord, puis un bloc par semaine.

#### Lire la page

Chaque activité vient avec ses tâches ouvertes. **Due date** est l’échéance, **Start by** l’échéance moins le lead time, **Next action** la date de suivi quand vous en avez reporté un. La colonne **Flag** dit ce qui demande attention : *No task*, *Lead time missing*, *No date*, *Postponed*, *Postponed past due*. Rouge : passé ; jaune : dans les quatorze jours.

Les éléments fermés ou annulés, ceux sans date et ceux au-delà de la fenêtre sont laissés de côté.

#### Semaines montrées

**Agenda Filters...** règle le nombre de semaines : de 1 à 26, 4 par défaut. Le bloc Overdue est toujours montré.

#### Agir depuis l’Agenda

- tapez dans la cellule **Comments** : c’est le commentaire de l’activité ou de la tâche ;
- double-cliquez une ligne pour ouvrir son formulaire ;
- **Show in Schedule** ouvre le Schedule du projet de la ligne ;
- **Postpone Follow-up...** fixe la date à laquelle vous y reviendrez. Aucune date de planification ne bouge : l’échéance reste, la ligne se classe simplement à sa date de suivi d’ici là.

> Note : dans le complément Excel, l’Agenda devait être rafraîchi ; ici il suit les données.

### Gantt Chart

Le Gantt Chart répond à *qu’est-ce qui suit quoi, et qu’est-ce qui glisse ?* On le lit, on n’y saisit pas.

#### Ce qui est dessiné

- une **barre** de fin − lead time à fin pour chaque activité datée ; un **losange** quand elle n’a pas de lead time ;
- des lignes de synthèse pour les projets, les pièces et les stages ; les tâches sous leur activité si vous le demandez ;
- les **marques de Milestones** à leurs dates, colorées selon l’état ;
- le **chemin critique** : les activités sans marge ;
- la **baseline** choisie, en ligne sous les barres, pour voir le glissement ;
- une ligne pour aujourd’hui.

#### Réglages

**Gantt Settings...** choisit la portée (ce projet ou tous), l’échelle de temps (de la semaine à l’année), les lignes montrées (projet, pièce, activité, tâche, stage, Milestones), si les activités fermées et le chemin critique sont montrés. **Baseline...** choisit la version dessinée sous les barres.

#### Agir sur une ligne

Cliquez ou double-cliquez une ligne pour ouvrir son enregistrement ; le menu du clic droit offre de modifier, fermer ou supprimer l’activité, d’ajouter une tâche, et les commandes de dates.

### Milestones

Un Milestone est une approbation Qualité. Il **informe, il ne bloque rien** : son état est calculé à partir des activités qu’il requiert, et rien n’est refusé parce qu’un Milestone est en retard.

#### Les états

Chaque Milestone du template d’un projet a des types d’activité requis et une **Closing Activity** qui lui donne sa date. Son état est *Done*, *Late*, *Due Soon* (dans les 28 jours), *Open*, *Undated* ou *No Closing Activity*. Les colonnes disent combien d’activités requises sont fermées (x / y), lesquelles manquent, et lesquelles ont été annulées sans justification.

#### Filtres et détail

Filtrez par état avec **Show** (tous, en retard, bientôt dus, manquants, non justifiés, terminés). **Milestone Detail...** liste les activités requises d’un Milestone avec l’état de chacune. **Add Missing Activities...** crée les activités requises qui n’existent pas encore, pour les types actifs du niveau.

#### Les templates

Le **Milestone Template** d’un projet se choisit dans son formulaire ; **Check Milestone Template...** dit combien d’activités requises manquent à un projet. Les templates se modifient dans les [Données de référence](#données-de-référence). Celui qui est livré, *Default (from catalogue)*, a sept Milestones, de *Initiating* à *Post-Gate C - Project Closing*.

### Aperçu et tableaux de bord

L’onglet **Overview** d’un projet rassemble des widgets : des décomptes, ce qui est en retard, les prochaines échéances, le budget en un coup d’œil. La page **Tableau de bord** fait de même pour tous les projets, avec vos favoris et vos projets épinglés.

Les widgets s’ajoutent, se déplacent et se retirent sur place ; la disposition est la vôtre (gardée avec votre profil). L’étoile et la punaise de l’en-tête d’un projet le mettent sur votre tableau de bord.

## Budget

### Budget

Le Budget répond à *combien cela coûte ?* C’est une matrice de mois pour un projet, dans une seule devise : la **Budget Currency** du projet.

#### Trois types d’écriture

| Type | Ce que c’est | Qui l’alimente |
| --- | --- | --- |
| **BASELINE** | l’enveloppe approuvée, versionnée | une révision que vous appliquez |
| **FORECAST** | ce que les activités devraient coûter | calculé depuis les activités, jamais stocké à la main |
| **ACTUAL** | ce qui a réellement été dépensé | vous, mois par mois |

#### Lire la matrice

Les lignes sont hiérarchiques : projet → **PN Level** → **Budget Type** → **Expense Category** → **activité** ; chaque ligne additionne ce qui est dessous. Le niveau projet vient d’abord, puis les PN Levels dans l’ordre du Schedule, puis les lignes **ADJUSTMENT**. **Level** replie la table à la profondeur voulue.

Les colonnes sont des mois, puis des totaux annuels pour les mois plus lointains. **Before**, **After** et **Not dated** apparaissent quand ils portent un montant, pour que rien ne sorte du **Total**. Une cellule vide veut dire pas d’écriture ; zéro est un montant.

**Budget Filters...** règle la vue (un type ou les trois ensemble), le Budget Type, la période, la version de baseline, le niveau, la devise d’affichage, les types et statuts d’activité, et deux options : *Show the project total* et *Show totals by Budget Type and Expense Category*.

#### D’où vient la prévision

Chaque activité non annulée donne son **Forecasted Cost**, réparti sur les mois par son **Spread** : *Start* (tout au premier mois), *End*, *Even* (pondéré par les jours de chaque mois : 1 000,00 du 15 janvier au 8 avril donne 194,80, 355,23, 355,23 et 94,74) ou *Manual*. Une activité sans date va dans *Not dated*. Une activité dans une autre devise est convertie au taux du tracker ; sans taux elle n’est **pas comptée** et elle est nommée au-dessus de la table.

- **Taper un mois de la prévision d’une activité** : l’activité devient *Manual*, en montants, et son Forecasted Cost suit les mois.
- **Forecast of the Cell** liste les activités derrière une cellule.
- **Taper le total FORECAST d’un mois** : la différence est gardée comme **ADJUSTMENT** avec une raison. Si le total calculé bouge ensuite, l’ajustement est signalé *off target*.
- **Ajuster un sous-total** ou un total du projet de la même façon : la différence va sur une ligne Adjustment (sous *Unknown PN Level* pour un total de projet).

#### Saisir les réels

Tapez dans une cellule d’une ligne **ACTUAL**, ou utilisez **Add Entry** pour une ligne qui n’existe pas encore (PN Level, Budget Type, Expense Category, mois, montant, purchase order). Les montants sont gardés au centime. Un seul niveau par mois, Budget Type et type d’écriture : un montant saisi sur une catégorie entière ne coexiste pas avec des montants sur ses activités.

Coller un bloc est un seul geste, tout ou rien sur les lignes ACTUAL. **Delete Line** retire les écritures d’une ligne.

#### Mois ouverts et mois clos

Au plus deux mois sont ouverts pour les réels. **Close Month...** clôt le plus ancien, **Reopen Month...** rouvre le dernier clos ; à partir du 20, l’application propose de clore le mois précédent. Taper dans un mois clos est une **correction** : elle demande une raison et s’écrit au journal des corrections (ancien montant, nouveau montant, qui, quand). Les mois à venir refusent les réels.

#### Une autre devise

Choisissez une **Currency** d’affichage dans les filtres pour lire le Budget converti. Un Budget converti est en lecture seule.

### Baseline du budget

La baseline est l’enveloppe **approuvée**. Une version approuvée n’est jamais modifiée : on la révise, ce qui crée la suivante.

#### Le cycle de révision

1. **Start Revision** ouvre un brouillon : un instantané de la prévision (ses ajustements et ses montants *Not dated* compris), ou un brouillon vierge.
2. Dans le brouillon, les mois des lignes de baseline se saisissent ; **Update Draft from Forecast** reprend l’instantané.
3. **Apply Revision** demande qui approuve et pourquoi : le brouillon devient la version **CURRENT**, la précédente devient **SUPERSEDED**.
4. **Discard Revision** abandonne le brouillon et ne change rien.

Un seul brouillon à la fois. Les taux utilisés par une version sont figés avec elle.

#### Les versions passées

Choisissez une **Baseline Version** dans Budget Filters pour consulter une version passée. **Compare Versions** met deux versions côte à côte, ligne par ligne, avec la différence.

#### Ce que la baseline ne fait pas

Elle ne suit pas la prévision d’elle-même, et elle ne bloque rien : c’est la référence à laquelle le [Budget Variance](#budget-variance) mesure.

### Budget Variance

Le Budget Variance répond à *où en est-on par rapport à l’approuvé ?* C’est un rapport pour un projet, en lecture seule, toujours à jour.

#### Le tableau

| Colonne | Sens |
| --- | --- |
| **BAC** | budget à l’achèvement : la baseline |
| **EAC** | estimation à l’achèvement : la prévision (plus les réels des activités annulées) |
| **AC** | coût réel à ce jour |
| **VAC** | BAC − EAC |
| **ETC** | EAC − AC |

#### Les sections

- **Cost indicators** : les mêmes mesures pour tout le projet, avec des notes quand une mesure ne peut pas être calculée.
- **Commitments and budget changes** : engagements ouverts, disponible, reste à engager, budget d’origine, changements approuvés et nombre de révisions.
- **Earned value** au **Status Month** : l’avancement est estimé par le temps écoulé dans chaque activité, puis PV, EV, AC, CV, SV, CPI, SPI et TCPI. Les indices défavorables sont mis en évidence.
- **Committed vs invoiced** : une ligne par purchase order, avec un statut déduit de ce qui a été facturé.
- **Monthly variance** : prévision contre réel, mois par mois. Un mois est signalé quand son écart dépasse l’**alert amount** (30 000 par défaut) *ou* l’**alert % of forecast** (10 %) ; un écart exactement au seuil n’est pas signalé, et un seuil vide ou à 0 est coupé. Seul un mois passé, ou le mois courant dès qu’il a un réel, est jugé.

**Variance Filters...** choisit la version de baseline, le Status Month et si le total du projet est montré. **Comment Variance...** garde un commentaire sur un mois comme événement du projet.

#### Purchase orders et événements

Les **Purchase Orders** (Home → Data) portent un fournisseur, un statut, une devise et une ligne par PN Level ; *Committed* est la somme des lignes, *Invoiced* les réels qui citent la commande. **Check Orders** liste ce qui ne concorde pas. Saisir un réel sous une commande ouverte demande confirmation.

**Project Events...** est un journal daté : date, mois de budget, PN Level, catégorie, description.

## Charger et classer

### Imports

Deux imports chargent des données depuis des fichiers Excel. Tous deux montrent ce qu’ils vont faire avant d’écrire, écrivent tout ou rien, finissent par un compte rendu que l’on peut copier, et sont une seule entrée de l’historique.

#### From WATS

Le rapport de transition crée et remplit projets, pièces, fournisseurs et PN Levels. Huit colonnes sont obligatoires ; seize colonnes facultatives sont prises si elles sont là. Quatre options indépendantes :

| Option | Effet |
| --- | --- |
| **Create the records missing from the workbook** | nouveaux projets, pièces, fournisseurs, PN Levels |
| **Fill the blank fields with the file values** | n’écrase jamais ce que vous avez saisi |
| **Replace existing values with the file values** | le fichier l’emporte |
| **Clear the fields the file leaves blank** | seulement les champs effaçables |

Le fournisseur d’un PN Level existant n’est jamais écrit. Une valeur hors d’une liste fermée est refusée et nommée, jamais remplacée. *TQE Name* affecte le rôle TQE, *Volume (Yearly)* la demande annuelle de la pièce, et les dates Gate A et IPT alimentent les étapes de projet correspondantes.

#### ECE Estimate

L’import ECE charge des coûts estimés : chaque colonne de coût est rattachée à un type d’activité, chaque ligne à une pièce, et l’**Estimated Cost** des activités est recalculé. Le **Forecasted Cost** suit l’estimation tant que vous ne l’avez pas changé.

> Note : dans cette version, l’import ECE lit un fichier à plat de lignes d’estimation (profil *From ECE*). L’assistant en cinq étapes qui lit directement la mise en page de la feuille ECE n’est pas encore disponible.

#### Vos propres imports

Ouvrez l’import pour charger un fichier CSV ou Excel avec un profil : les colonnes sont rapprochées des champs, le rapprochement est mémorisé, et les profils se modifient dans l’application.

### Documents et quotes

#### Les références externes

L’onglet **Documents** liste les documents d’un projet et de ses PN Levels : un type (ERF, Form 5012, NNPO… 28 sont livrés), un numéro, un statut (*Draft*, *Submitted*, *Approved*, *Rejected*, *Cancelled*), une date d’approbation, un responsable, et au plus un fichier. Un type appartient au projet ou au PN Level.

#### Joindre un fichier

Joignez, remplacez, détachez ou ouvrez le fichier d’un document depuis sa ligne. Les fichiers sont gardés dans la bibliothèque de cet appareil ; la colonne **Doc** dit si un fichier est joint et retrouvé. Certaines extensions (programmes, scripts) ne sont jamais acceptées.

> Note : il n’y a plus de Document Root à choisir. **Document Root...** ouvre la bibliothèque : les fichiers gardés et leurs limites.

#### Les quotes fournisseur

L’onglet **Quotes** liste les quotes d’un PN Level : fournisseur, numéro, dates, prix unitaire, NRE, devise. Une quote est *Valid*, *Expired* ou *No expiry*. Une ligne de sourcing peut désigner la quote d’où vient son prix ; supprimer une quote désignée est refusé.

#### Les types de documents

Setup → Documents → **Document Types...** modifie le catalogue ; **Restore Default Document Types** ramène les types livrés sans toucher aux vôtres.

## Configurer et entretenir

### Données de référence

Tout ce dont les vues sont faites est une liste modifiable : Home → Data, ou les pages **Référentiels** et **Templates**.

#### Les listes

Chaque liste a une recherche, une sélection multiple et **Add / Edit / Delete**. Fournisseurs, employés et rôles ne se suppriment jamais : on les **désactive**. Un élément inactif n’est plus proposé mais reste sur les enregistrements qui le portent. Une pièce ne se supprime pas tant qu’un PN Level l’utilise.

#### Activity Types

Le catalogue des étapes : 76 sont livrées en cinq stages. Un type a un nom (unique), un **code** formé depuis le nom (*Pilot Run* donne `PILOT_RUN` ; un code déjà pris reçoit `_2`) qui ne change plus ensuite, un stage, un **niveau** (Project ou PN Level), un lead time et un statut par défaut, ses **prédécesseurs** (sans boucle) et des défauts de budget. On les ordonne avec les flèches ; on désactive plutôt que supprimer.

**Change of level** demande quoi faire des activités existantes : *Convert* (fusionner les activités des PN Levels en une étape de projet, ou partager une étape de projet entre les PN Levels, au centime), *Delete*, *Leave*.

#### Stages

Cinq livrés : Sourcing Strategy, Project Launch, Development, Substantiation, Project Take over. Un stage a une couleur, un rang et *On Transitions* (montré sur le PN Level Schedule). Son identifiant n’est jamais réutilisé.

#### Milestone Templates

Un template est une liste de Milestones : pour chacun un niveau, des types d’activité requis et une Closing Activity. **Assign To Projects** donne un template à plusieurs projets.

#### Phase Templates

Un Phase Template est une liste d’activités à créer : type, Substantiation Types concernés (vide = tous), lead time, prédécesseurs, tâches. Le template livré **eSync** a des activités de projet communes et trois variantes (CR, CRAM / MD-CRAM, QS). Affecter un template à un projet ne crée rien ; **Apply To Project** crée, et seulement ce qui manque.

#### Listes de valeurs, rôles, devises

- **Value Lists...** : Project Types, Substantiation Types. Une valeur utilisée est désactivée, jamais retirée.
- **Roles...** et **Role Assignments...** : qui tient quel rôle sur un projet ou un PN Level.
- **Currencies...** : un taux par devise vers la devise par défaut, sans historique. USD et CAD sont livrées.

Les champs, formulaires, listes et libellés eux-mêmes se changent dans **Configuration**.

### Réglages et entretien

#### Réglages

Setup → Settings → **Settings...** porte les réglages du tracker (seuils d’alerte, devise par défaut, semaines de l’Agenda…) ; **Schedule Colors...** la couleur d’en-tête de chaque famille de colonnes fixes. Vos choix personnels (langue, thème, format de date, raccourcis) sont dans **Préférences**.

#### Enregistrement et copies

Chaque changement est enregistré quand vous le faites. **Ctrl+S** écrit une copie de tout l’espace de travail dans un fichier ; un point de restauration par jour est gardé automatiquement. Ouvrez l’historique (barre du haut) pour annuler, rétablir ou revenir à un état antérieur.

#### Éléments supprimés

**Restore Deleted...** liste ce qui a été supprimé, par lot : restaurer un projet ramène ses PN Levels, activités et tâches supprimés avec lui. Une restauration est refusée quand le numéro a été repris.

#### Archive

**Archive Projects...** écrit les projets clos dans un fichier d’archive et les retire de l’espace de travail ; **Import Archive...** en ramène un avec ses identifiants. Le fichier est vérifié avant que quoi que ce soit ne soit effacé.

#### Entretien

- Verify Installation contrôle les tables, les clés et les références, et propose de réparer.
- **Rebuild Workbook** rejoue les mises à jour livrées et recalcule ce qui est dérivé.
- **Open Log** montre le journal d’activité ; **About** la version.
- **Reset Workbook Data...** vide les tables de travail après un point de restauration.

#### Mises à jour des données livrées

Quand une version plus récente livre de nouvelles données par défaut (types, templates, listes), elle ajoute une seule fois ce qui manque et ne change jamais ce que votre équipe a modifié.

#### Lecture seule

Une seconde fenêtre sur le même espace de travail, ou un espace écrit par une version plus récente, s’ouvre en lecture seule : un bandeau dit pourquoi, et chaque commande qui écrit est grisée avec la raison.

## Références

### Les règles qui surprennent

#### Étapes de projet et étapes de pièce

Le **niveau** appartient au type d’activité. Un type *Project* est une étape de la ligne du projet ; un type *PN Level* est une étape de chaque pièce. Une activité n’est jamais les deux, et son niveau est imposé à sa création.

#### La Next Deadline Date est calculée, pas saisie

C’est la tâche ouverte la plus proche de l’activité, sinon la fin de l’activité ; une date passée compte quand même ; sans aucune date elle affiche `Missing`.

#### La Start Date suit la fin

Début = Forecasted Completion Date − lead time. On ne la fixe jamais seule : taper un début change le lead time ou la fin. Une fin tapée seule sur une activité qui avait un début change son lead time.

#### Fermer une activité ferme ses tâches

Un statut fermant (*Completed*, *Cancelled*) pose *Completed On* et ferme les tâches encore ouvertes. Une date prévue tapée ensuite rouvre l’activité.

#### Un élément supprimé est masqué, pas effacé

Il quitte toutes les vues avec ce qui en dépend ; son numéro ou sa clé reste pris ; **Restore Deleted** ramène le lot. Ce qui est réellement effacé : un projet archivé (il est dans son fichier d’archive), et une rubrique ou une vue que vous retirez vous-même.

#### Une valeur hors liste est refusée, jamais remplacée

Tapée, collée ou importée, une valeur qu’une liste fermée ne contient pas est refusée et nommée. La casse, les espaces et les tirets sont pardonnés (`md cram` se lit *MD-CRAM*).

#### Un Milestone informe, il ne bloque rien

Son état est calculé ; aucune saisie n’est refusée parce qu’un Milestone est en retard. Le Milestone Template d’un projet est celui qu’il avait à sa création, jusqu’à ce que vous le changiez.

#### La prévision est calculée, les ajustements sont des différences

Le FORECAST n’est jamais stocké à la main : il est recalculé depuis les activités. Un total que vous tapez est gardé comme la **différence** avec le total calculé, avec sa raison ; quand le total calculé bouge, l’ajustement est *off target* et le dit.

#### Les totaux ne se saisissent jamais directement

Une ligne de total additionne ce qui est dessous. Taper un nouveau total crée un ajustement, sans jamais changer les lignes du dessous. Un mois qui a des réels ne verrouille rien : la prévision de ce mois reste calculée.

#### Un seul niveau par mois

Pour un Budget Type, un type d’écriture et un mois, les montants vivent à un seul niveau (projet, catégorie, PN Level ou activité). C’est ce qui empêche les totaux de compter deux fois.

#### Une seule personne écrit à la fois

La première fenêtre écrit ; les autres lisent. L’auteur et la date sont gardés sur les suppressions, les annulations, les ajustements, les corrections et les baselines.

### Questions et réponses

#### Le Schedule

**Mon projet n’est pas dans le PN Level Schedule.** Il n’a pas de PN Level. Créez une pièce, puis le PN Level.

**Une colonne attendue manque.** Aucune activité de ce type n’existe encore, son stage est masqué, ou le type est inactif. Regardez la vue : *(modified)* dit que quelque chose diffère de la vue enregistrée.

**La cellule refuse ce que je tape.** Elle accepte une date (année, mois, jour ; rien avant 2000) ou un statut. En vue Comments, Lead Time ou Forecasted Cost, elle accepte un texte, un nombre entier de jours ou un montant.

**Je ne peux pas supprimer cette activité.** Un Milestone la requiert. Annulez-la avec une justification.

**La création de l’activité est refusée : elle a été supprimée.** Son type reste pris sur cette ligne. Restaurez-la avec **Restore Deleted**.

**Update Line n’a rien changé sur une ligne.** L’aperçu l’a nommée : une boucle entre prédécesseurs, ou un lead time manquant.

#### Le Budget

**La cellule n’accepte pas la saisie.** Les lignes FORECAST sont calculées ; les lignes BASELINE ne se saisissent que dans une révision ouverte ; un Budget converti (autre devise d’affichage) est en lecture seule ; les lignes de total ne prennent un total que là où un ajustement est possible. Le refus dit lequel.

**Mon réel est refusé.** Le mois est à venir, ou un montant existe déjà à un autre niveau pour ce mois et ce Budget Type, ou le montant n’est pas un nombre au centime.

**Le mois est clos.** Tapez quand même : c’est une correction, elle demande une raison. Ou **Reopen Month...** si c’est le dernier mois clos.

**Une activité est « not counted ».** Sa devise n’a pas de taux. Donnez-en un dans **Currencies...**.

**ADJUSTMENT OFF TARGET.** Le total calculé a bougé depuis que l’ajustement a été tapé. Ouvrez l’ajustement : gardez la différence, ou retapez le total.

#### Les imports

**Une ligne du fichier WATS est refusée.** Le compte rendu nomme la ligne et la valeur : un Project Type ou une Decision hors de sa liste, ou une colonne obligatoire laissée vide.

#### En général

**Tout est grisé.** L’espace de travail est en lecture seule : une autre fenêtre le tient, ou il a été écrit par une version plus récente. Le bandeau dit lequel.

**J’ai fait une erreur.** Ctrl+Z. L’historique (barre du haut) liste chaque geste et vous ramène à n’importe lequel.

**Je ne trouve pas une commande.** Ctrl+K et tapez son nom, ou Alt+M pour le menu complet.

### Glossaire

| Mot | Sens |
| --- | --- |
| **Activity** | une étape du transfert : une colonne d’un Schedule, au plus une par type et par ligne. Sa clé est projet, pièce et type. |
| **Activity Type** | une entrée du catalogue des étapes ; il porte le stage, le niveau, le lead time par défaut et les prédécesseurs. |
| **ACTUAL** | le type d’écriture de ce qui a réellement été dépensé. |
| **Adjustment** | la différence qui amène un total au montant que vous avez tapé, avec sa raison. |
| **Baseline (budget)** | l’enveloppe approuvée, versionnée : draft, CURRENT, SUPERSEDED. |
| **Baseline (schedule)** | un instantané numéroté et immuable des dates et statuts d’un projet. |
| **Budget Type** | MANAGED ou CAPITAL ; UNKNOWN pour les ajustements d’un projet entier. |
| **Chemin critique** | les activités dont la marge est nulle ou négative. |
| **Current Step** | la première étape ouverte d’une ligne, montrée sous la forme *stage - type*. |
| **Espace de travail** | ce que le complément Excel appelait le classeur de données : toutes les données de l’équipe, gardées par cette application. |
| **Expense Category** | Substantiation, Quality, Travel Expenses, Tooling, Raw Materials, Engineering, Other ; ADJUSTMENT est réservée. |
| **FORECAST** | le type d’écriture calculé depuis le Forecasted Cost des activités. |
| **Lead time** | la durée d’une activité en jours calendaires. |
| **Marge (float)** | de combien de jours une activité peut glisser sans déplacer la fin de son PN Level. |
| **Milestone** | une approbation Qualité, calculée depuis les activités qu’elle requiert. |
| **Missing** | une date qui était attendue et n’y est pas. |
| **Phase Template** | une liste d’activités à créer pour un projet et ses PN Levels. |
| **PN Level** | une pièce qui change de fournisseur dans un projet : une ligne du PN Level Schedule. Autrefois « transition ». |
| **Project row** | la ligne d’un projet dans le Project Schedule : elle porte les étapes sans pièce. |
| **Révision** | la façon de changer une baseline de budget : un brouillon, appliqué comme version suivante. |
| **Sourcing line** | un fournisseur d’un PN Level dans un rôle, *Current* ou *Future*. |
| **Spread** | comment un Forecasted Cost se répartit sur les mois : Start, End, Even, Manual. |
| **Stage** | un groupe coloré de types d’activité ; les colonnes sont ordonnées par stage. |
| **Statut fermant** | *Completed* ou *Cancelled*. |
| **Substantiation Type** | comment une pièce est justifiée (CR, CRAM, MD-CRAM, QS…) ; il choisit la variante d’un Phase Template. |
| **Task** | un élément de checklist sous une activité. |

### Clavier et aide

| Touche | Effet |
| --- | --- |
| **F1** | ouvre cette aide sur la rubrique de la vue où vous êtes |
| **Ctrl+K** | chercher ou lancer n’importe quelle commande |
| **Alt+M** | toutes les commandes, onglet par onglet |
| **Ctrl+Z** / **Ctrl+Y** | annuler, rétablir |
| **Ctrl+Shift+H** | l’historique |
| **Ctrl+S** | enregistrer une copie de l’espace de travail |
| **Alt+N** | nouveau projet |
| **F2**, **Entrée** | modifier la cellule |
| **Delete** | vider les cellules, ou supprimer ce qu’elles représentent |
| **Shift+F10** | le menu du clic droit |
| **Échap** | fermer le panneau de devant |

La liste complète, avec les raccourcis que vous avez changés, est dans Raccourcis clavier.

#### À propos de cette aide

Cherchez avec la boîte du haut : chaque mot doit être trouvé, accents et casse mis à part. Le **?** à côté des onglets d’un projet ouvre la rubrique de la vue montrée.

Une rubrique se réécrit pour votre équipe (le crayon), dans la langue affichée, et une rubrique à vous s’ajoute (le plus). **Rétablir le texte livré** revient à l’original. Ces changements font partie de l’espace de travail et de son historique.
