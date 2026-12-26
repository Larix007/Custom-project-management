# Guide utilisateur

Ce guide est le texte de l’aide intégrée de l’application (touche F1) pour le pack Tracker, en français. Il est produit à partir des rubriques du pack (`src/packs/tracker/help`) : pour le changer, modifiez les rubriques puis lancez `node tools/guide.mjs`. Les noms des vues, des commandes et des champs sont ceux que l’application affiche.

## Pour commencer

### En un coup d’œil

Le **Project Tracker** suit des **pièces qui passent d’un fournisseur à un autre** : qui fait quoi, pour quand, et combien cela coûte. Si vous ne lisez qu’une page, lisez celle-ci.

#### Les six vues

| Vue | Elle répond à | Vous |
| --- | --- | --- |
| **Planning des projets** | où en est chaque projet ? | **saisissez** dates et statuts |
| **Planning des niveaux PN** | où en est chaque pièce ? | **saisissez** dates et statuts |
| **Agenda** | par quoi je commence ? | **lisez** un classement par urgence, commentez |
| **Diagramme de Gantt** | qu’est-ce qui suit quoi, qu’est-ce qui glisse ? | **lisez** les activités sur un axe de temps |
| **Budget** | combien cela coûte ? | **saisissez** des montants |
| **Écarts de budget** | où en est-on par rapport à l’approuvé ? | **lisez** |

Ouvrez un projet, puis choisissez une vue dans ses onglets. L’onglet **Jalons** montre l’état des approbations Qualité, **Arbre des activités** et **WBS** le découpage du projet, **Documents** et **Devis** ce qui est classé. Chaque onglet a un **?** qui ouvre son aide ; **F1** fait de même partout.

#### Les gestes qui couvrent l’essentiel

| Geste | Où |
| --- | --- |
| Créer un projet, une pièce, un fournisseur, un niveau PN | **Créer** dans la barre du haut, ou Toutes les commandes → Accueil → Données |
| Créer les activités d’une pièce | Planning → Activité → **Ajouter les activités des pièces**, ou tout d’un coup avec un modèle de phases |
| Dater une activité | tapez la date dans sa cellule d’un planning |
| Fermer une activité | tapez `Completed` dans sa cellule |
| Saisir un montant | tapez dans une cellule modifiable du Budget |
| Annuler le dernier changement | **Ctrl+Z**, ou l’historique de la barre du haut |
| Trouver une commande | **Ctrl+K**, ou **Alt+M** pour le menu complet |

#### Ce qui surprend le plus

1. **Un projet seul n’apparaît pas dans le planning des niveaux PN.** Cette vue montre des niveaux PN : il faut une pièce et un niveau PN pour qu’une ligne existe. Le projet seul est déjà dans le planning des projets.
2. **Les dates ne sont jamais recalculées dans votre dos.** Mettre à jour la ligne et Tout mettre à jour s’exécutent quand vous le demandez, après un aperçu. Tout le reste suit vos changements aussitôt : il n’y a plus de bouton **Rafraîchir** à ne pas oublier.
3. **Une cellule qui refuse la saisie dit pourquoi.** Le refus nomme la règle. Voir [Questions et réponses](#questions-et-réponses).
4. **Une référence approuvée n’est jamais modifiée** : on la révise, ce qui crée la version suivante.
5. **Delete masque, il n’efface jamais.** Un projet, une pièce, un niveau PN, une activité ou une tâche supprimés quittent les vues avec ce qui en dépend, et leur numéro reste pris ; **Restaurer les éléments supprimés** les ramène.

#### Où aller ensuite

- Vous débutez : [Premiers pas](#premiers-pas).
- Vous venez du complément Excel : [Ce qui a changé depuis Excel](#ce-qui-a-changé-depuis-excel).
- Vous cherchez un geste : [Je veux…](#je-veux).
- Un mot inconnu : [Glossaire](#glossaire).

### Ce qui a changé depuis Excel

Cette application fait ce que faisait le complément Excel, avec les mêmes règles et les mêmes messages ; en anglais, les mots sont exactement les siens, et le [Glossaire](#glossaire) donne les deux noms. Voici ce qui fonctionne autrement parce que ce n’est plus un classeur.

#### Ce que vous ne faites plus

| Dans Excel | Ici |
| --- | --- |
| Installer le complément, autoriser les macros, ouvrir le classeur de données | Ouvrir un fichier dans le navigateur. Rien à installer, aucun réseau nécessaire. |
| Enregistrer avec Ctrl+S, AutoSave coupé | Chaque changement est enregistré quand vous le faites ; la barre du haut dit **Enregistré**. Ctrl+S enregistre une copie de l’espace de travail dans un fichier. |
| Cliquer **Rafraîchir** après un import ou un changement fait ailleurs | Les vues suivent les données d’elles-mêmes. Seuls les calculs de dates (Mettre à jour la ligne, Tout mettre à jour) restent manuels. |
| Reconstruire le classeur, montrer ou masquer les feuilles de données | **Vérifier l’installation** et **Reconstruire le classeur** existent toujours (Configuration → Tracker) ; les tables stockées se lisent dans les outils du développeur, jamais modifiées à la main. |
| Choisir une racine des documents sur SharePoint | Les fichiers joints sont gardés dans la bibliothèque de cet appareil ; rien à régler. |
| Garder une zone libre de cellules à côté de chaque table | Utilisez les notes d’une vue, les commentaires d’un enregistrement ou un champ personnalisé (Configuration). Les formules libres ne sont pas offertes. |

#### Ce qui est mieux

- **L’annulation couvre tout**, avec rétablir, et l’historique est gardé avec l’espace de travail : il n’est plus limité aux 10 derniers changements de la session.
- **Les vues nommées existent sur chaque écran**, personnelles ou partagées, avec leurs filtres, leur tri et leurs colonnes épinglées.
- **Les formulaires ne bloquent plus la page.** Un enregistrement s’ouvre dans un panneau latéral ; la grille reste lisible derrière.
- **Les imports montrent ce qu’ils vont faire** avant d’écrire, et sont une seule entrée de l’historique : ils s’annulent.
- **La palette de commandes** (Ctrl+K) trouve toute commande, tout projet, tout enregistrement ; **Toutes les commandes** (Alt+M) est rangé comme l’ancien ruban, onglet par onglet.
- **La langue** de l’interface se choisit : l’application se lit en anglais, avec les mots du classeur, ou en français.
- **Tout se configure dans l’application** : entités, champs, formulaires, vues, options, libellés. Voir [Configuration](#configuration).
- **Cette aide** se cherche, s’ouvre sur la rubrique de la vue où vous êtes, et se réécrit pour votre équipe.

#### Ce qui est pareil

Les six vues, les listes d’Accueil → Données, le guide Getting Started, les menus du clic droit, la frappe et le collage dans les grilles, la touche Delete, l’import WATS, l’archive des projets clos, Restaurer les éléments supprimés, les réglages : mêmes gestes, même ordre, mêmes règles.

> Note : une seule personne écrit à la fois. Une seconde fenêtre sur le même espace de travail s’ouvre en lecture seule et le dit.

### Premiers pas

D’un espace de travail vide à votre première ligne dans le planning.

#### Le guide Getting Started

Le plus rapide est le guide Getting Started : il vous mène pas à pas et écrit dans le tracker au fur et à mesure. Il reste ouvert à côté de la page et suit ce que vous faites ailleurs.

1. **Source** : partir d’un rapport WATS, ou à la main.
2. **Projets** : une ligne par projet. Le numéro de projet est unique et reste pris même après une suppression.
3. **Pièces** : une par une, ou **Coller une liste...** : une pièce par ligne, le numéro puis sa description, séparés par une tabulation, un point-virgule ou une virgule. Les pièces déjà connues sont sautées, et c’est dit.
4. **Niveaux PN** : cochez les pièces de chaque projet. Avec un seul projet, les niveaux PN sont créés pour lui directement. **Définir le type...** donne un type de substantiation à plusieurs niveaux PN.
5. **Fournisseurs** (facultatif) : **Définir les fournisseurs...** donne les fournisseurs actuels et futurs de plusieurs niveaux PN en un geste.
6. **Modèles** : choisissez le modèle de phases (eSync est proposé) et créez les activités **pour ce projet** ou **pour tous les projets**. Seul ce qui manque est créé.
7. **Estimation ECE** (facultatif) : chargez les coûts estimés.
8. **Dates** : ajustez les délais d’un projet, puis **Donner une date de début...** : l’activité d’ancrage (Gate A Completion est proposée) prend la date et le projet est calculé à partir d’elle.
9. **Prêt** : un bilan, et un bouton vers le planning.

Chaque liste du guide a une recherche et une bascule **Afficher : Nouveaux / Tous** (ce que vous avez créé dans cette session, ou tout).

#### À la main, dans l’ordre

Les objets dépendent les uns des autres ; créez-les dans cet ordre :

1. un **projet** (Créer → Projet) ;
2. une **pièce** et, au besoin, un **fournisseur** (Accueil → Données) ;
3. un **niveau PN** : la paire projet × pièce, unique ;
4. ses **activités** : Planning → Activité → Ajouter les activités des pièces, ou un modèle de phases ;
5. ouvrez le **planning des niveaux PN** : la ligne est là.

#### La démonstration

Configuration → Classeur de données → **Classeur de démonstration** charge un petit jeu de projets, pièces, niveaux PN et activités pour essayer. Il se retire en un geste.

#### Si cela échoue

- *Le projet n’apparaît pas dans le planning des niveaux PN* : il n’a pas encore de niveau PN.
- *Une colonne manque* : une colonne apparaît dès qu’une activité de ce type existe.
- *Tout est grisé* : l’espace de travail est en lecture seule ; le bandeau du haut dit pourquoi.

### Je veux…

Chaque ligne mène à la page qui explique le geste.

#### Mettre en place le suivi d’un projet

- créer le projet, ses pièces et ses niveaux PN → [Premiers pas](#premiers-pas)
- charger un rapport de transition WATS → [Imports](#imports)
- créer les activités des pièces, appliquer un modèle de phases → [Activités](#activités-tâches-et-niveaux-pn)
- choisir les colonnes que je vois → [Le planning](#le-planning)

#### Tenir le calendrier

- dater, fermer, annuler ou supprimer une activité → [Le planning](#le-planning)
- recalculer les dates d’un projet → [Dates et calcul](#dates-et-calcul)
- voir ce qui suit quoi → [Diagramme de Gantt](#diagramme-de-gantt)
- savoir par quoi commencer cette semaine → [Agenda](#agenda)
- savoir où en sont les approbations → [Jalons](#jalons)
- figer le calendrier et comparer plus tard → [Dates et calcul](#dates-et-calcul)

#### Travailler le budget

- saisir ce qui a été dépensé, clore un mois → [Budget](#budget)
- changer la prévision d’une activité, ajuster un total → [Budget](#budget)
- prendre ou réviser la référence → [Référence du budget](#référence-du-budget)
- lire où l’on en est par rapport à la référence → [Écarts de budget](#écarts-de-budget)
- tenir les commandes d’achat et les événements du projet → [Écarts de budget](#écarts-de-budget)

#### Charger et classer

- importer une estimation ECE → [Imports](#imports)
- classer un document, un devis fournisseur → [Documents et devis](#documents-et-devis)
- archiver un projet clos, en ramener un → [Réglages et entretien](#réglages-et-entretien)

#### Configurer

- types d’activité, étapes, modèles de jalons et de phases, listes de valeurs → [Données de référence](#données-de-référence)
- une entité, un champ, une vue, une option, un libellé → [Configuration](#configuration)
- réglages, couleurs, devises → [Réglages et entretien](#réglages-et-entretien)

#### Quand quelque chose ne va pas

- un refus que je ne comprends pas → [Questions et réponses](#questions-et-réponses)
- une règle qui me surprend → [Les règles qui surprennent](#les-règles-qui-surprennent)
- j’ai supprimé par erreur → Ctrl+Z, ou **Restaurer les éléments supprimés** ([Réglages et entretien](#réglages-et-entretien))

## Calendrier et suivi

### Le planning

Deux vues, une même grille. Le **planning des projets** a une ligne par projet et porte les étapes sans pièce ; le **planning des niveaux PN** a une ligne par niveau PN (une pièce qui change de fournisseur). À gauche, les **colonnes fixes** que vous avez choisies ; à droite, **une colonne par type d’activité**, regroupées sous des **étapes** colorées. Une colonne apparaît dès qu’une activité de son type existe.

#### Lire une cellule

Une cellule montre la **Date de fin prévue** de l’activité, ou un état : `Completed`, `Cancelled`, ou *Manquant* quand une date était attendue et n’y est pas. Une cellule vide n’a pas d’activité.

| Couleur | Sens |
| --- | --- |
| rouge | la date est passée |
| jaune | elle tombe dans les quatorze jours |

**Étape en cours** (colonne calculée) nomme la première étape ouverte de la ligne, sous la forme *étape - type*.

#### Cinq façons de lire la grille

**Vue** change ce que les cellules montrent et acceptent : **Dates**, **Prochaine échéance** (la tâche ouverte la plus proche, sinon la fin de l’activité), **Commentaires**, **Délai**, **Coût prévu** (avec un total par ligne). **Tâches** ajoute une colonne par tâche sous chaque activité. Les commandes de dates sont fermées hors des vues Dates et Prochaine échéance.

#### Taper dans une cellule

- une **date** date l’activité (`2027-03-15` ; rien avant 2000) ;
- un **statut** (`Open`, `In Progress`, `Blocked`, `Completed`, `Cancelled`) change son état. Un statut fermant met *Terminée le* à aujourd’hui et ferme les tâches ouvertes ;
- sur une cellule vide, l’un ou l’autre **crée** l’activité ;
- toute autre saisie est refusée et rien n’est écrit.

Une date tapée sur une activité fermée la rouvre. Annuler demande une **justification**.

#### La touche Delete

| La cellule montre | Delete |
| --- | --- |
| une date | efface la date ; l’activité reste |
| un état | supprime l’activité, après confirmation |
| une sélection mixte | demande : activités et dates, dates seules, ou rien |

Un compte rendu suit dès qu’une activité a été supprimée. Supprimer masque : **Restaurer les éléments supprimés** ramène une activité avec ses tâches et son budget. Une activité **requise par un jalon** ne se supprime pas.

#### Colonnes fixes, étapes et vues

- **Colonnes** choisit et ordonne les colonnes fixes ; les colonnes clés restent. Un clic droit sur un en-tête **masque** une colonne ou toute une **étape**.
- Les colonnes fixes se saisissent sur place comme dans un formulaire : les listes fermées acceptent leurs valeurs quelle que soit la casse, les dates et les nombres sont contrôlés, un refus nomme la cellule. Les colonnes calculées et importées sont en lecture seule.
- Enregistrez ce que vous voyez (colonnes, mode, étapes masquées, filtres) comme **vue nommée**. *Standard* est la vue livrée ; *(modifiée)* dit que vous avez changé quelque chose depuis.
- Le menu d’en-tête offre aussi **Ajouter une activité…**, **Ajouter une tâche...**, **Changer d’étape…** et **Changer la couleur…** pour le type de la colonne.

#### Plusieurs lignes à la fois

Collez un bloc : les valeurs seules, une entrée d’historique, les refus listés ensemble. **Mise à jour en masse...** écrit un champ sur les cellules sélectionnées (dates, statut, délai, commentaires remplacés ou ajoutés avec la date), crée les activités manquantes si vous le demandez, et montre le décompte avant d’écrire.

Voir aussi : [Dates et calcul](#dates-et-calcul), [Activités](#activités-tâches-et-niveaux-pn).

### Dates et calcul

#### Début, fin et délai

Une activité a une **Date de fin prévue** et un **Délai** en jours calendaires (le sien, sinon celui de son type). Sa **Date de début** en découle : début = fin − délai. Une activité du 1er au 10 janvier a un délai de 9.

Dans le formulaire, tapez deux valeurs et la troisième suit ; taper le début change le délai ou la fin, jamais le début seul. Trois valeurs en désaccord, ou un début après la fin, sont refusés. Une activité fermée garde sa date de début.

#### Recalculer

Six commandes sous Planning → Dates, aussi dans le menu du clic droit :

| Commande | Elle date |
| --- | --- |
| **Mettre à jour la ligne : depuis la date choisie...** | tout le projet de la ligne, depuis la date de la cellule |
| **Mettre à jour la ligne : depuis la première date...** | tout le projet, vers l’avant depuis sa première date |
| **Mettre à jour la ligne : depuis la dernière date...** | les mêmes dates, décalées pour finir sur sa dernière date |
| **Tout mettre à jour : ...** | la même chose, pour tous les projets |

Chacune montre un **aperçu** (« N date(s) prévue(s) seront remplacées… ») et demande avant d’écrire. Elles écrivent la date de fin prévue et rien d’autre. Elles ne s’exécutent jamais d’elles-mêmes.

#### Comment les dates se suivent

- Vers l’avant, une étape finit son délai après la fin **la plus tardive** de ses prédécesseurs. Exemple : A → B → (C 30 j, D 10 j) ; si B finit le jour J, C finit à J+30 et D à J+10.
- Vers l’arrière, chaque étape en amont finit quand commence la première étape qui la suit.
- Une étape **manquante** (absente, annulée, de type inactif, terminée sans date) est traversée. Une étape **terminée** et datée reste où elle est.
- Une **étape de projet** datée compte dans chaque niveau PN du projet ; les étapes de projet qui suivent les niveaux PN suivent le plus tardif.
- Une activité **sans prédécesseur** suit la première activité du projet.
- Les lignes non calculables (une boucle, un délai manquant) sont nommées dans l’aperçu et laissées telles quelles.

#### Dépendances

**Dépendances...** montre ce qui précède et ce qui suit une activité, d’où vient chaque lien (ses propres prédécesseurs, son type, une étape de projet, l’ordre des colonnes), sa marge et si elle est sur le chemin critique. En lecture seule.

#### La référence du planning

**Prendre une référence…** fige les dates et les statuts d’un projet dans une version numérotée, avec qui l’a approuvée et pourquoi. Une version n’est jamais changée ; la liste dit **Intacte**, ou **Altérée** si son contenu ne correspond plus à son empreinte. **Comparer deux références…** met deux versions côte à côte : activités en retard, plus grand glissement, écart de date de fin, activités ajoutées ou retirées.

### Activités, tâches et niveaux PN

#### Créer des activités

| Voie | Quand |
| --- | --- |
| **Ajouter les activités des pièces** | la voie normale : choisir des niveaux PN, des types, des valeurs communes, revoir ligne à ligne (*Nouveau*, *Existe : ignoré*, *Refusé*), créer |
| un **Modèle de phases** | tout d’un coup pour un projet et ses niveaux PN ; seul ce qui manque est créé, et un nouveau niveau PN reçoit les activités du modèle de son projet |
| **Créer ici** | une activité, depuis une cellule vide |
| **Ajouter une activité de projet** | une étape de projet dont la colonne n’existe pas encore |

Le niveau vient du type : un type *Projet* vit sur la ligne du projet, un type *Niveau PN* sur les lignes des niveaux PN. Une activité par type et par ligne.

#### Le formulaire d’activité

Ouvrez-le par un double-clic ou **Modifier l’activité**. Il porte le statut, les trois dates, les commentaires, le prochain suivi, et une section **Budget** : coût estimé (venu d’un import ECE), coût prévu, l’écart entre les deux, la devise, la catégorie de dépense, le type de budget et la **Répartition** (Début, Fin, Égale, Manuelle). **Répartition...** répartit le coût prévu mois par mois, en montants ou en pourcentages ; le total égale toujours les mois plus le non alloué.

**Clore l’activité** la termine à la date d’aujourd’hui et ferme ses tâches ouvertes. Une activité annulée demande une justification, gardée avec son auteur et sa date.

#### Les tâches

La checklist d’une activité : un titre unique dans l’activité, un statut, une date prévue, une date de fin, un commentaire. Un seul niveau. La prochaine échéance de l’activité est sa tâche ouverte la plus proche, sinon sa propre fin. Une tâche bloquée montre `[BLOCKED]` dans l’Agenda.

Les tâches sont listées sous leur activité dans l’onglet **Arbre des activités**, et en colonnes du planning en mode Tâches.

#### Les niveaux PN et leurs fournisseurs

Un niveau PN est la paire projet × pièce, unique même après une suppression. Son formulaire porte son statut, son type de substantiation, son équipe et ses champs de transition. **Fournisseurs...** liste ses lignes d’approvisionnement : rôle (*Current* ou *Future*), fournisseur, quota de 0 à 100, coût unitaire, NRE, devise, et le devis d’où vient le prix (*Valide*, *Expiré*, *Sans échéance*).

**Supprimer le niveau PN** le masque avec ses activités, ses tâches et ses lignes de budget.

#### Le découpage

**Arbre des activités** montre projet → niveaux PN → activités → tâches en arbre où l’on saisit ; **WBS** dessine la même chose en diagramme.

### Agenda

L’Agenda répond à *par quoi je commence ?* Il liste les activités et les tâches ouvertes et datées, classées par urgence : un bloc **En retard** d’abord, puis un bloc par semaine.

#### Lire la page

Chaque activité vient avec ses tâches ouvertes. **Échéance** est l’échéance, **À commencer le** l’échéance moins le délai, **Prochaine action** la date de suivi quand vous l’avez reportée. La colonne **Signal** dit ce qui demande attention : *Sans tâche*, *Délai manquant*, *Sans date*, *Relance reportée*, *Reportée après l’échéance*. Rouge : passé ; jaune : dans les quatorze jours.

Les éléments fermés ou annulés, ceux sans date et ceux au-delà de la fenêtre sont laissés de côté.

#### Semaines montrées

**Filtres de l’agenda...** règle le nombre de semaines : de 1 à 26, 4 par défaut. Le bloc En retard est toujours montré.

#### Agir depuis l’Agenda

- tapez dans la cellule **Commentaires** : c’est le commentaire de l’activité ou de la tâche ;
- double-cliquez une ligne pour ouvrir son formulaire ;
- **Voir dans le planning** ouvre le planning du projet de la ligne ;
- **Reporter la relance…** fixe la date à laquelle vous y reviendrez. Aucune date de planification ne bouge : l’échéance reste, la ligne se classe simplement à sa date de suivi d’ici là.

> Note : dans le complément Excel, l’Agenda devait être rafraîchi ; ici il suit les données.

### Diagramme de Gantt

Le diagramme de Gantt répond à *qu’est-ce qui suit quoi, et qu’est-ce qui glisse ?* On le lit, on n’y saisit pas.

#### Ce qui est dessiné

- une **barre** de fin − délai à fin pour chaque activité datée ; un **losange** quand elle n’a pas de délai ;
- des lignes de synthèse pour les projets, les pièces et les étapes ; les tâches sous leur activité si vous le demandez ;
- les **marques de jalons** à leurs dates, colorées selon l’état ;
- le **chemin critique** : les activités sans marge ;
- la **référence** choisie, en ligne sous les barres, pour voir le glissement ;
- une ligne pour aujourd’hui.

#### Réglages

**Réglages du Gantt...** choisit la portée (ce projet ou tous), l’échelle de temps (de la semaine à l’année), les lignes montrées (projet, pièce, activité, tâche, étape, jalons), si les activités fermées et le chemin critique sont montrés. **Référence...** choisit la version dessinée sous les barres.

#### Agir sur une ligne

Cliquez ou double-cliquez une ligne pour ouvrir son enregistrement ; le menu du clic droit offre de modifier, fermer ou supprimer l’activité, d’ajouter une tâche, et les commandes de dates.

### Jalons

Un jalon est une approbation Qualité. Il **informe, il ne bloque rien** : son état est calculé à partir des activités qu’il requiert, et rien n’est refusé parce qu’un jalon est en retard.

#### Les états

Chaque jalon du modèle d’un projet a des types d’activité requis et une **Activité de clôture** qui lui donne sa date. Son état est *Atteint*, *En retard*, *Bientôt dû* (dans les 28 jours), *Ouvert*, *Sans date* ou *Sans élément de clôture*. Les colonnes disent combien d’activités requises sont fermées (x / y), lesquelles manquent, et lesquelles ont été annulées sans justification.

#### Filtres et détail

Filtrez par état avec **Afficher** (tous, en retard, bientôt dus, manquants, non justifiés, terminés). **Détail du jalon** liste les activités requises d’un jalon avec l’état de chacune. **Ajouter les éléments manquants…** crée les activités requises qui n’existent pas encore, pour les types actifs du niveau.

#### Les modèles

Le **Modèle de jalons** d’un projet se choisit dans son formulaire ; **Vérifier le modèle de jalons...** dit combien d’activités requises manquent à un projet. Les modèles se modifient dans les [Données de référence](#données-de-référence). Celui qui est livré, *Default (from catalogue)*, a sept jalons, de *Initiating* à *Post-Gate C - Project Closing*.

### Aperçu et tableaux de bord

L’onglet **Aperçu** d’un projet rassemble des widgets : des décomptes, ce qui est en retard, les prochaines échéances, le budget en un coup d’œil. La page **Tableau de bord** fait de même pour tous les projets, avec vos favoris et vos projets épinglés.

Les widgets s’ajoutent, se déplacent et se retirent sur place ; la disposition est la vôtre (gardée avec votre profil). L’étoile et la punaise de l’en-tête d’un projet le mettent sur votre tableau de bord.

## Budget

### Budget

Le Budget répond à *combien cela coûte ?* C’est une matrice de mois pour un projet, dans une seule devise : la **Devise du budget** du projet.

#### Trois types d’écriture

| Type | Ce que c’est | Qui l’alimente |
| --- | --- | --- |
| **Référence** (BASELINE) | l’enveloppe approuvée, versionnée | une révision que vous appliquez |
| **Prévision** (FORECAST) | ce que les activités devraient coûter | calculé depuis les activités, jamais stocké à la main |
| **Réel** (ACTUAL) | ce qui a réellement été dépensé | vous, mois par mois |

#### Lire la matrice

Les lignes sont hiérarchiques : projet → **Niveau PN** → **Type de budget** → **Catégorie de dépense** → **activité** ; chaque ligne additionne ce qui est dessous. Le niveau projet vient d’abord, puis les niveaux PN dans l’ordre du planning, puis les lignes **Ajustement**. **Niveau** replie la table à la profondeur voulue.

Les colonnes sont des mois, puis des totaux annuels pour les mois plus lointains. **Avant**, **Après** et **Non daté** apparaissent quand ils portent un montant, pour que rien ne sorte du **Total**. Une cellule vide veut dire pas d’écriture ; zéro est un montant.

**Filtres du budget...** règle la vue (un type ou les trois ensemble), le type de budget, la période, la version de référence, le niveau, la devise d’affichage, les types et statuts d’activité, et deux options : *Montrer le total du projet* et *Montrer les totaux par type de budget et catégorie de dépense*.

#### D’où vient la prévision

Chaque activité non annulée donne son **Coût prévu**, réparti sur les mois par sa **Répartition** : *Début* (tout au premier mois), *Fin*, *Égale* (pondérée par les jours de chaque mois : 1 000,00 du 15 janvier au 8 avril donne 194,80, 355,23, 355,23 et 94,74) ou *Manuelle*. Une activité sans date va dans *Non daté*. Une activité dans une autre devise est convertie au taux du tracker ; sans taux elle n’est **pas comptée** et elle est nommée au-dessus de la table.

- **Taper un mois de la prévision d’une activité** : l’activité devient *Manuelle*, en montants, et son coût prévu suit les mois.
- **Montants de la cellule** liste les activités derrière une cellule.
- **Taper le total FORECAST d’un mois** : la différence est gardée comme **Ajustement** avec une raison. Si le total calculé bouge ensuite, l’ajustement est signalé *hors cible*.
- **Ajuster un sous-total** ou un total du projet de la même façon : la différence va sur une ligne Ajustement (sous *Niveau PN inconnu* pour un total de projet).

#### Saisir les réels

Tapez dans une cellule d’une ligne **ACTUAL**, ou utilisez **Ajouter une écriture** pour une ligne qui n’existe pas encore (niveau PN, type de budget, catégorie de dépense, mois, montant, commande d’achat). Les montants sont gardés au centime. Un seul niveau par mois, type de budget et type d’écriture : un montant saisi sur une catégorie entière ne coexiste pas avec des montants sur ses activités.

Coller un bloc est un seul geste, tout ou rien sur les lignes ACTUAL. **Supprimer la ligne** retire les écritures d’une ligne.

#### Mois ouverts et mois clos

Au plus deux mois sont ouverts pour les réels. **Clore le mois...** clôt le plus ancien, **Rouvrir le mois...** rouvre le dernier clos ; à partir du 20, l’application propose de clore le mois précédent. Taper dans un mois clos est une **correction** : elle demande une raison et s’écrit au journal des corrections (ancien montant, nouveau montant, qui, quand). Les mois à venir refusent les réels.

#### Une autre devise

Choisissez une **Devise** d’affichage dans les filtres pour lire le Budget converti. Un Budget converti est en lecture seule.

### Référence du budget

La référence est l’enveloppe **approuvée**. Une version approuvée n’est jamais modifiée : on la révise, ce qui crée la suivante.

#### Le cycle de révision

1. **Commencer une révision** ouvre un brouillon : un instantané de la prévision (ses ajustements et ses montants *Non daté* compris), ou un brouillon vierge.
2. Dans le brouillon, les mois des lignes de référence se saisissent ; **Mettre à jour le brouillon depuis la prévision** reprend l’instantané.
3. **Appliquer la révision** demande qui approuve et pourquoi : le brouillon devient la version **courante** (CURRENT), la précédente devient **remplacée** (SUPERSEDED).
4. **Abandonner la révision** abandonne le brouillon et ne change rien.

Un seul brouillon à la fois. Les taux utilisés par une version sont figés avec elle.

#### Les versions passées

Choisissez une **Version de référence** dans les filtres du budget pour consulter une version passée. **Comparer les versions** met deux versions côte à côte, ligne par ligne, avec la différence.

#### Ce que la référence ne fait pas

Elle ne suit pas la prévision d’elle-même, et elle ne bloque rien : c’est ce à quoi les [Écarts de budget](#écarts-de-budget) mesurent.

### Écarts de budget

Le rapport Écarts de budget répond à *où en est-on par rapport à l’approuvé ?* C’est un rapport pour un projet, en lecture seule, toujours à jour.

#### Le tableau

| Colonne | Sens |
| --- | --- |
| **BAC** | budget à l’achèvement : la référence |
| **EAC** | estimation à l’achèvement : la prévision (plus les réels des activités annulées) |
| **AC** | coût réel à ce jour |
| **VAC** | BAC − EAC |
| **ETC** | EAC − AC |

#### Les sections

- **Indicateurs de coût** : les mêmes mesures pour tout le projet, avec des notes quand une mesure ne peut pas être calculée.
- **Engagements et évolutions du budget** : engagements ouverts, disponible, reste à engager, budget d’origine, changements approuvés et nombre de révisions.
- **Valeur acquise** au **Mois d’avancement** : l’avancement est estimé par le temps écoulé dans chaque activité, puis PV, EV, AC, CV, SV, CPI, SPI et TCPI. Les indices défavorables sont mis en évidence.
- **Engagé et facturé** : une ligne par commande d’achat, avec un statut déduit de ce qui a été facturé.
- **Écart mensuel** : prévision contre réel, mois par mois. Un mois est signalé quand son écart dépasse le **montant d’alerte** (30 000 par défaut) *ou* le **pourcentage d’alerte de la prévision** (10 %) ; un écart exactement au seuil n’est pas signalé, et un seuil vide ou à 0 est coupé. Seul un mois passé, ou le mois courant dès qu’il a un réel, est jugé.

**Filtres des écarts** choisit la version de référence, le mois d’avancement et si le total du projet est montré. **Commenter l’écart...** garde un commentaire sur un mois comme événement du projet.

#### Commandes d’achat et événements

Les **Commandes d’achat** (Accueil → Données) portent un fournisseur, un statut, une devise et une ligne par niveau PN ; *Engagé* est la somme des lignes, *Facturé* les réels qui citent la commande. **Vérifier les commandes** liste ce qui ne concorde pas. Saisir un réel sous une commande ouverte demande confirmation.

**Événements du projet...** est un journal daté : date, mois de budget, niveau PN, catégorie, description.

## Charger et classer

### Imports

Deux imports chargent des données depuis des fichiers Excel. Tous deux montrent ce qu’ils vont faire avant d’écrire, finissent par un compte rendu, et sont une seule entrée de l’historique.

#### Depuis WATS

Le rapport de transition crée et remplit projets, pièces, fournisseurs et niveaux PN. Huit colonnes sont obligatoires ; seize colonnes facultatives sont prises si elles sont là. Quatre options indépendantes :

| Option | Effet |
| --- | --- |
| **Créer les nouveaux enregistrements** | nouveaux projets, pièces, fournisseurs, niveaux PN |
| **Remplir les cases vides** | n’écrase jamais ce que vous avez saisi |
| **Remplacer les valeurs différentes** | le fichier l’emporte |
| **Vider ce que le fichier laisse vide** | seulement les champs effaçables |

Le fournisseur d’un niveau PN existant n’est jamais écrit. Une valeur hors d’une liste fermée est refusée et nommée, jamais remplacée. *TQE Name* affecte le rôle TQE, *Volume (Yearly)* la demande annuelle de la pièce, et les dates Gate A et IPT alimentent les étapes de projet correspondantes.

#### Estimation ECE

L’import ECE charge les coûts estimés d’un projet depuis le fichier ECE lui-même, en cinq étapes que l’on peut remonter :

1. **Source** : le fichier et son projet ; un second fichier du même projet **met à jour** un dossier déjà importé ou en ajoute un.
2. **Correspondance des colonnes** : chaque colonne de coût va à un type d’activité. Un nouveau type s’ouvre dans la fiche du catalogue, préremplie depuis la colonne ; le type choisi se modifie de la même façon.
3. **Correspondance des pièces** : les lignes que le fichier nomme autrement que vos pièces.
4. **Étapes du projet** : où vont les coûts sans pièce.
5. **Étape d’import** : ce qui sera ajouté, complété, remplacé ou vidé, puis le compte rendu.

Le **Coût estimé** des activités est recalculé ; le **Coût prévu** suit l’estimation tant que vous ne l’avez pas changé. Dans le guide de démarrage, **Modifier l’ECE...** rouvre un fichier déjà importé, sans le fichier Excel.

#### Vos propres imports

Ouvrez l’import pour charger un fichier CSV, Excel ou JSON, ou un tableau collé, avec un profil : les colonnes sont rapprochées des champs, et l’aperçu dit ce que chaque ligne fera. **Profils d’import…** crée, duplique et modifie les profils.

#### Le compte rendu

Chaque import finit par son journal : ce qui a été créé, modifié et laissé, puis une ligne par valeur refusée, avec sa ligne du fichier et la raison. **Copier** et **Exporter le rapport…** le gardent. Une ligne refusée n’arrête pas les autres ; l’import entier est une seule entrée de l’historique et s’annule en un geste.

### Documents et devis

#### Les références externes

L’onglet **Documents** liste les documents d’un projet et de ses niveaux PN : un type (ERF, Form 5012, NNPO… 28 sont livrés), un numéro, un statut (*Draft*, *Submitted*, *Approved*, *Rejected*, *Cancelled*), une date d’approbation, un responsable, et au plus un fichier. Un type appartient au projet ou au niveau PN.

#### Joindre un fichier

Joignez, remplacez, détachez ou ouvrez le fichier d’un document depuis sa ligne. Les fichiers sont gardés dans la bibliothèque de cet appareil ; la colonne **Doc** dit si un fichier est joint et retrouvé. Certaines extensions (programmes, scripts) ne sont jamais acceptées.

> Note : il n’y a plus de racine des documents à choisir. **Racine des documents...** ouvre la bibliothèque : les fichiers gardés et leurs limites.

#### Les devis fournisseur

L’onglet **Devis** liste les devis d’un niveau PN : fournisseur, numéro, dates, prix unitaire, NRE, devise. Un devis est *Valide*, *Expiré* ou *Sans échéance*. Une ligne d’approvisionnement peut désigner le devis d’où vient son prix ; supprimer un devis désigné est refusé.

#### Les types de documents

Configuration → Documents → **Types de document...** modifie le catalogue ; **Restaurer les types de document par défaut** ramène les types livrés sans toucher aux vôtres.

## Configurer et entretenir

### Données de référence

Tout ce dont les vues sont faites est une liste modifiable : Accueil → Données, ou les pages **Référentiels** et **Modèles**.

#### Les listes

Chaque liste a une recherche, une sélection multiple et **Ajouter / Modifier / Supprimer**. Fournisseurs, employés et rôles ne se suppriment jamais : on les **désactive**. Un élément inactif n’est plus proposé mais reste sur les enregistrements qui le portent. Une pièce ne se supprime pas tant qu’un niveau PN l’utilise.

#### Types d’activité

Le catalogue des étapes : 76 types sont livrés, rangés en cinq étapes. Un type a un nom (unique), un **code** formé depuis le nom (*Pilot Run* donne `PILOT_RUN` ; un code déjà pris reçoit `_2`) qui ne change plus ensuite, une étape, un **niveau** (Projet ou Niveau PN), un délai et un statut par défaut, ses **prédécesseurs** (sans boucle) et des défauts de budget. On les ordonne avec les flèches ; on désactive plutôt que supprimer.

**Changement de niveau** demande quoi faire des activités existantes : *Convertir* (fusionner les activités des niveaux PN en une étape de projet, ou partager une étape de projet entre les niveaux PN, au centime), *Supprimer*, *Laisser*.

#### Étapes

Cinq livrées : Sourcing Strategy, Project Launch, Development, Substantiation, Project Take over. Une étape a une couleur, un rang et *Sur les transitions* (montrée sur le planning des niveaux PN). Son identifiant n’est jamais réutilisé.

#### Modèles de jalons

Un modèle est une liste de jalons : pour chacun un niveau, des types d’activité requis et une activité de clôture. **Assign To Projects** donne un modèle à plusieurs projets.

#### Modèles de phases

Un modèle de phases est une liste d’activités à créer : type, types de substantiation concernés (vide = tous), délai, prédécesseurs, tâches. Le modèle livré **eSync** a des activités de projet communes et trois variantes (CR, CRAM / MD-CRAM, QS). Affecter un modèle à un projet ne crée rien ; **Apply To Project** crée, et seulement ce qui manque.

#### Listes de valeurs, rôles, devises

- **Listes de valeurs...** : types de projet, types de substantiation. Une valeur utilisée est désactivée, jamais retirée.
- **Rôles...** et **Affectations de rôles...** : qui tient quel rôle sur un projet ou un niveau PN.
- **Devises...** : un taux par devise vers la devise par défaut, sans historique. USD et CAD sont livrées.

Les entités, les champs, les formulaires, les vues et les libellés eux-mêmes se changent dans [Configuration](#configuration).

### Configuration

Tout ce dont le tracker est fait se change dans l’application, sur la page **Configuration** (menu de votre profil). Chaque changement est une entrée de l’historique et s’annule comme les autres. Une mise à jour de l’application n’écrase jamais ce que votre équipe a modifié.

#### Les onglets

| Onglet | On y change |
| --- | --- |
| **Listes de valeurs** | les valeurs proposées, leur couleur, leur rôle, et ce que chacune peut devenir |
| **Entités** | ce que l’espace conserve : ajouter une entité à vous, en renommer une |
| **Champs personnalisés** | les champs ajoutés à une entité |
| **Formulaires** | l’ordre et les groupes des champs d’un formulaire |
| **Vues et onglets** | les onglets d’un projet et les vues de l’espace de travail |
| **Libellés** | tout mot de l’interface |
| **Options** | les options de chaque fonction : seuils, choix, listes |
| **Fichier de configuration** | l’ensemble, écrit dans un fichier ou repris d’un fichier |

#### Ajouter une entité

Donnez son nom, son pluriel, le nom de son champ titre et, au besoin, ce dont elle **dépend**. L’entité reçoit sa table ; sous les projets, elle reçoit aussi son onglet, sur la même grille que les autres listes. Ajoutez-lui des champs dans **Champs personnalisés** : ils sont alors dans son formulaire, sa grille et ses imports. Une entité désignée par une autre ne se retire pas ; celle qui contient des fiches demande d’abord, et Annuler la ramène avec elles.

#### Ajouter ou ranger une vue

Choisissez où elle va, sa sorte (une grille, un diagramme de Gantt, un agenda…) et ce qu’elle montre. Les vues se renomment dans la table, se déplacent, se retirent ; une vue livrée retirée ou modifiée revient telle que livrée en un clic.

#### Ce qu’un statut peut devenir

Dans une liste de valeurs, **Peut devenir** dit quelles valeurs peuvent suivre chacune. La règle vaut partout où la valeur s’écrit : formulaire, grille, collage, import. Rien de coché veut dire toute valeur.

#### Les options

Chaque option a son nom, son aide et ses bornes ; une valeur hors des bornes est refusée avec la raison. Le câblage du pack est masqué tant que vous ne le demandez pas.

#### Les grilles des réglages

Les tableaux de ces pages sont la grille des autres vues : trier, filtrer, copier, coller un bloc, ranger les colonnes.

#### Vos choix

**Préférences** porte ce qui est à vous : langue, thème, formats, raccourcis, ordre des onglets. La langue change aussi les noms du tracker (vues, champs, commandes) ; les noms donnés par votre équipe ne sont jamais traduits. Un profil se duplique, s’exporte dans un fichier et s’importe sur un autre poste.

### Réglages et entretien

#### Réglages

Configuration → Réglages → **Réglages...** porte les réglages du tracker (seuils d’alerte, devise par défaut, semaines de l’Agenda…) ; **Couleurs du planning...** la couleur d’en-tête de chaque famille de colonnes fixes. Vos choix personnels (langue, thème, format de date, raccourcis) sont dans **Préférences**.

#### Enregistrement et copies

Chaque changement est enregistré quand vous le faites. **Ctrl+S** écrit une copie de tout l’espace de travail dans un fichier ; un point de restauration par jour est gardé automatiquement. Ouvrez l’historique (barre du haut) pour annuler, rétablir ou revenir à un état antérieur.

#### Éléments supprimés

**Restaurer les éléments supprimés...** liste ce qui a été supprimé, par lot : restaurer un projet ramène ses niveaux PN, activités et tâches supprimés avec lui. Une restauration est refusée quand le numéro a été repris.

#### Archive

**Archiver des projets...** écrit les projets clos dans un fichier d’archive et les retire de l’espace de travail ; **Importer une archive...** en ramène un avec ses identifiants. Le fichier est vérifié avant que quoi que ce soit ne soit effacé.

#### Entretien

- Vérifier l’installation contrôle les tables, les clés et les références, et propose de réparer.
- **Reconstruire le classeur** rejoue les mises à jour livrées et recalcule ce qui est dérivé.
- **Ouvrir le journal** montre le journal d’activité ; **À propos** la version.
- **Réinitialiser les données du classeur...** vide les tables de travail après un point de restauration.

#### Mises à jour des données livrées

Quand une version plus récente livre de nouvelles données par défaut (types, modèles, listes), elle ajoute une seule fois ce qui manque et ne change jamais ce que votre équipe a modifié.

#### Lecture seule

Une seconde fenêtre sur le même espace de travail, ou un espace écrit par une version plus récente, s’ouvre en lecture seule : un bandeau dit pourquoi, et chaque commande qui écrit est grisée avec la raison.

## Références

### Les règles qui surprennent

#### Étapes de projet et étapes de pièce

Le **niveau** appartient au type d’activité. Un type *Projet* est une étape de la ligne du projet ; un type *Niveau PN* est une étape de chaque pièce. Une activité n’est jamais les deux, et son niveau est imposé à sa création.

#### La date de prochaine échéance est calculée, pas saisie

C’est la tâche ouverte la plus proche de l’activité, sinon la fin de l’activité ; une date passée compte quand même ; sans aucune date elle affiche *Manquant*.

#### La date de début suit la fin

Début = date de fin prévue − délai. On ne la fixe jamais seule : taper un début change le délai ou la fin. Une fin tapée seule sur une activité qui avait un début change son délai.

#### Fermer une activité ferme ses tâches

Un statut fermant (*Completed*, *Cancelled*) pose *Terminée le* et ferme les tâches encore ouvertes. Une date prévue tapée ensuite rouvre l’activité.

#### Un élément supprimé est masqué, pas effacé

Il quitte toutes les vues avec ce qui en dépend ; son numéro ou sa clé reste pris ; **Restaurer les éléments supprimés** ramène le lot. Ce qui est réellement effacé : un projet archivé (il est dans son fichier d’archive), et une rubrique ou une vue que vous retirez vous-même.

#### Une valeur hors liste est refusée, jamais remplacée

Tapée, collée ou importée, une valeur qu’une liste fermée ne contient pas est refusée et nommée. La casse, les espaces et les tirets sont pardonnés (`md cram` se lit *MD-CRAM*).

#### Un jalon informe, il ne bloque rien

Son état est calculé ; aucune saisie n’est refusée parce qu’un jalon est en retard. Le modèle de jalons d’un projet est celui qu’il avait à sa création, jusqu’à ce que vous le changiez.

#### La prévision est calculée, les ajustements sont des différences

La prévision n’est jamais stockée à la main : elle est recalculée depuis les activités. Un total que vous tapez est gardé comme la **différence** avec le total calculé, avec sa raison ; quand le total calculé bouge, l’ajustement est *hors cible* et le dit.

#### Les totaux ne se saisissent jamais directement

Une ligne de total additionne ce qui est dessous. Taper un nouveau total crée un ajustement, sans jamais changer les lignes du dessous. Un mois qui a des réels ne verrouille rien : la prévision de ce mois reste calculée.

#### Un seul niveau par mois

Pour un type de budget, un type d’écriture et un mois, les montants vivent à un seul niveau (projet, catégorie, niveau PN ou activité). C’est ce qui empêche les totaux de compter deux fois.

#### Une seule personne écrit à la fois

La première fenêtre écrit ; les autres lisent. L’auteur et la date sont gardés sur les suppressions, les annulations, les ajustements, les corrections et les références.

### Questions et réponses

#### Le planning

**Mon projet n’est pas dans le planning des niveaux PN.** Il n’a pas de niveau PN. Créez une pièce, puis le niveau PN.

**Une colonne attendue manque.** Aucune activité de ce type n’existe encore, son étape est masquée, ou le type est inactif. Regardez la vue : *(modifiée)* dit que quelque chose diffère de la vue enregistrée.

**La cellule refuse ce que je tape.** Elle accepte une date (année, mois, jour ; rien avant 2000) ou un statut. En vue Commentaires, Délai ou Coût prévu, elle accepte un texte, un nombre entier de jours ou un montant.

**Je ne peux pas supprimer cette activité.** Un jalon la requiert. Annulez-la avec une justification.

**La création de l’activité est refusée : elle a été supprimée.** Son type reste pris sur cette ligne. Restaurez-la avec **Restaurer les éléments supprimés**.

**Mettre à jour la ligne n’a rien changé sur une ligne.** L’aperçu l’a nommée : une boucle entre prédécesseurs, ou un délai manquant.

#### Le Budget

**La cellule n’accepte pas la saisie.** Les lignes de prévision sont calculées ; les lignes de référence ne se saisissent que dans une révision ouverte ; un Budget converti (autre devise d’affichage) est en lecture seule ; les lignes de total ne prennent un total que là où un ajustement est possible. Le refus dit lequel.

**Mon réel est refusé.** Le mois est à venir, ou un montant existe déjà à un autre niveau pour ce mois et ce type de budget, ou le montant n’est pas un nombre au centime.

**Le mois est clos.** Tapez quand même : c’est une correction, elle demande une raison. Ou **Rouvrir le mois...** si c’est le dernier mois clos.

**Une activité est « non comptée ».** Sa devise n’a pas de taux. Donnez-en un dans **Devises...**.

**Un ajustement est hors cible.** Le total calculé a bougé depuis que l’ajustement a été tapé. Ouvrez l’ajustement : gardez la différence, ou retapez le total.

#### Les imports

**Une ligne du fichier WATS est refusée.** Le compte rendu nomme la ligne et la valeur : un type de projet ou une décision hors de sa liste, ou une colonne obligatoire laissée vide.

#### En général

**Tout est grisé.** L’espace de travail est en lecture seule : une autre fenêtre le tient, ou il a été écrit par une version plus récente. Le bandeau dit lequel.

**J’ai fait une erreur.** Ctrl+Z. L’historique (barre du haut) liste chaque geste et vous ramène à n’importe lequel.

**Je ne trouve pas une commande.** Ctrl+K et tapez son nom, ou Alt+M pour le menu complet.

### Glossaire

| Mot | Sens |
| --- | --- |
| **Activité** (Activity) | une étape du transfert : une colonne d’un planning, au plus une par type et par ligne. Sa clé est projet, pièce et type. |
| **Type d’activité** (Activity Type) | une entrée du catalogue des étapes ; il porte l’étape, le niveau, le délai par défaut et les prédécesseurs. |
| **Réel** (ACTUAL) | le type d’écriture de ce qui a réellement été dépensé. |
| **Ajustement** (Adjustment) | la différence qui amène un total au montant que vous avez tapé, avec sa raison. |
| **Référence du budget** (Baseline) | l’enveloppe approuvée, versionnée : brouillon, courante (CURRENT), remplacée (SUPERSEDED). |
| **Référence du planning** (Schedule Baseline) | un instantané numéroté et immuable des dates et statuts d’un projet. |
| **Type de budget** (Budget Type) | MANAGED ou CAPITAL ; UNKNOWN pour les ajustements d’un projet entier. |
| **Chemin critique** (Critical path) | les activités dont la marge est nulle ou négative. |
| **Étape en cours** (Current Step) | la première étape ouverte d’une ligne, montrée sous la forme *étape - type*. |
| **Espace de travail** (Workspace) | ce que le complément Excel appelait le classeur de données : toutes les données de l’équipe, gardées par cette application. |
| **Catégorie de dépense** (Expense Category) | Substantiation, Quality, Travel Expenses, Tooling, Raw Materials, Engineering, Other ; ADJUSTMENT est réservée. |
| **Prévision** (FORECAST) | le type d’écriture calculé depuis le coût prévu des activités. |
| **Délai** (Lead time) | la durée d’une activité en jours calendaires. |
| **Marge** (Float) | de combien de jours une activité peut glisser sans déplacer la fin de son niveau PN. |
| **Jalon** (Milestone) | une approbation Qualité, calculée depuis les activités qu’elle requiert. |
| **Manquant** (Missing) | une date qui était attendue et n’y est pas. |
| **Modèle de phases** (Phase Template) | une liste d’activités à créer pour un projet et ses niveaux PN. |
| **Niveau PN** (PN Level) | une pièce qui change de fournisseur dans un projet : une ligne du planning des niveaux PN. Autrefois « transition ». |
| **Ligne de projet** (Project row) | la ligne d’un projet dans le planning des projets : elle porte les étapes sans pièce. |
| **Révision** (Revision) | la façon de changer une référence de budget : un brouillon, appliqué comme version suivante. |
| **Ligne d’approvisionnement** (Sourcing line) | un fournisseur d’un niveau PN dans un rôle, *Current* ou *Future*. |
| **Répartition** (Spread) | comment un coût prévu se répartit sur les mois : Début, Fin, Égale, Manuelle. |
| **Étape** (Stage) | un groupe coloré de types d’activité ; les colonnes sont ordonnées par étape. |
| **Statut fermant** (Closing status) | *Completed* ou *Cancelled*. |
| **Type de substantiation** (Substantiation Type) | comment une pièce est justifiée (CR, CRAM, MD-CRAM, QS…) ; il choisit la variante d’un modèle de phases. |
| **Tâche** (Task) | un élément de checklist sous une activité. |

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
