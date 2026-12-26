// Le guide utilisateur du Tracker, en français : premiers chapitres. Les
// noms des vues, des commandes et des champs sont ceux que l'interface
// montre en français (tests/packs/help.test.ts). Mêmes rubriques que en-start.ts.
import type { HelpTexts } from './types';

export const FR_START: HelpTexts = {
  'at-a-glance': {
    title: 'En un coup d’œil',
    body: `Le **Project Tracker** suit des **pièces qui passent d’un fournisseur à un autre** : qui fait quoi, pour quand, et combien cela coûte. Si vous ne lisez qu’une page, lisez celle-ci.

## Les six vues

| Vue | Elle répond à | Vous |
| --- | --- | --- |
| **Planning des projets** | où en est chaque projet ? | **saisissez** dates et statuts |
| **Planning des niveaux PN** | où en est chaque pièce ? | **saisissez** dates et statuts |
| **Agenda** | par quoi je commence ? | **lisez** un classement par urgence, commentez |
| **Diagramme de Gantt** | qu’est-ce qui suit quoi, qu’est-ce qui glisse ? | **lisez** les activités sur un axe de temps |
| **Budget** | combien cela coûte ? | **saisissez** des montants |
| **Écarts de budget** | où en est-on par rapport à l’approuvé ? | **lisez** |

Ouvrez un projet, puis choisissez une vue dans ses onglets. L’onglet **Jalons** montre l’état des approbations Qualité, **Arbre des activités** et **WBS** le découpage du projet, **Documents** et **Devis** ce qui est classé. Chaque onglet a un **?** qui ouvre son aide ; **F1** fait de même partout.

## Les gestes qui couvrent l’essentiel

| Geste | Où |
| --- | --- |
| Créer un projet, une pièce, un fournisseur, un niveau PN | **Créer** dans la barre du haut, ou [Toutes les commandes](cmd:shell.menu) → Accueil → Données |
| Créer les activités d’une pièce | Planning → Activité → **Ajouter les activités des pièces**, ou tout d’un coup avec un modèle de phases |
| Dater une activité | tapez la date dans sa cellule d’un planning |
| Fermer une activité | tapez \`Completed\` dans sa cellule |
| Saisir un montant | tapez dans une cellule modifiable du Budget |
| Annuler le dernier changement | **Ctrl+Z**, ou l’historique de la barre du haut |
| Trouver une commande | **Ctrl+K**, ou **Alt+M** pour le menu complet |

## Ce qui surprend le plus

1. **Un projet seul n’apparaît pas dans le planning des niveaux PN.** Cette vue montre des niveaux PN : il faut une pièce et un niveau PN pour qu’une ligne existe. Le projet seul est déjà dans le planning des projets.
2. **Les dates ne sont jamais recalculées dans votre dos.** Mettre à jour la ligne et Tout mettre à jour s’exécutent quand vous le demandez, après un aperçu. Tout le reste suit vos changements aussitôt : il n’y a plus de bouton **Rafraîchir** à ne pas oublier.
3. **Une cellule qui refuse la saisie dit pourquoi.** Le refus nomme la règle. Voir [Questions et réponses](help:troubleshooting).
4. **Une référence approuvée n’est jamais modifiée** : on la révise, ce qui crée la version suivante.
5. **Delete masque, il n’efface jamais.** Un projet, une pièce, un niveau PN, une activité ou une tâche supprimés quittent les vues avec ce qui en dépend, et leur numéro reste pris ; **Restaurer les éléments supprimés** les ramène.

## Où aller ensuite

- Vous débutez : [Premiers pas](help:getting-started).
- Vous venez du complément Excel : [Ce qui a changé depuis Excel](help:excel-changes).
- Vous cherchez un geste : [Je veux…](help:use-cases).
- Un mot inconnu : [Glossaire](help:glossary).`,
  },
  'excel-changes': {
    title: 'Ce qui a changé depuis Excel',
    body: `Cette application fait ce que faisait le complément Excel, avec les mêmes règles et les mêmes messages ; en anglais, les mots sont exactement les siens, et le [Glossaire](help:glossary) donne les deux noms. Voici ce qui fonctionne autrement parce que ce n’est plus un classeur.

## Ce que vous ne faites plus

| Dans Excel | Ici |
| --- | --- |
| Installer le complément, autoriser les macros, ouvrir le classeur de données | Ouvrir un fichier dans le navigateur. Rien à installer, aucun réseau nécessaire. |
| Enregistrer avec Ctrl+S, AutoSave coupé | Chaque changement est enregistré quand vous le faites ; la barre du haut dit **Enregistré**. Ctrl+S enregistre une copie de l’espace de travail dans un fichier. |
| Cliquer **Rafraîchir** après un import ou un changement fait ailleurs | Les vues suivent les données d’elles-mêmes. Seuls les calculs de dates (Mettre à jour la ligne, Tout mettre à jour) restent manuels. |
| Reconstruire le classeur, montrer ou masquer les feuilles de données | **Vérifier l’installation** et **Reconstruire le classeur** existent toujours (Configuration → Tracker) ; les tables stockées se lisent dans les outils du développeur, jamais modifiées à la main. |
| Choisir une racine des documents sur SharePoint | Les fichiers joints sont gardés dans la bibliothèque de cet appareil ; rien à régler. |
| Garder une zone libre de cellules à côté de chaque table | Utilisez les notes d’une vue, les commentaires d’un enregistrement ou un champ personnalisé (Configuration). Les formules libres ne sont pas offertes. |

## Ce qui est mieux

- **L’annulation couvre tout**, avec rétablir, et l’historique est gardé avec l’espace de travail : il n’est plus limité aux 10 derniers changements de la session.
- **Les vues nommées existent sur chaque écran**, personnelles ou partagées, avec leurs filtres, leur tri et leurs colonnes épinglées.
- **Les formulaires ne bloquent plus la page.** Un enregistrement s’ouvre dans un panneau latéral ; la grille reste lisible derrière.
- **Les imports montrent ce qu’ils vont faire** avant d’écrire, et sont une seule entrée de l’historique : ils s’annulent.
- **La palette de commandes** (Ctrl+K) trouve toute commande, tout projet, tout enregistrement ; **Toutes les commandes** (Alt+M) est rangé comme l’ancien ruban, onglet par onglet.
- **La langue** de l’interface se choisit : l’application se lit en anglais, avec les mots du classeur, ou en français.
- **Tout se configure dans l’application** : entités, champs, formulaires, vues, options, libellés. Voir [Configuration](help:configuration).
- **Cette aide** se cherche, s’ouvre sur la rubrique de la vue où vous êtes, et se réécrit pour votre équipe.

## Ce qui est pareil

Les six vues, les listes d’Accueil → Données, le guide Getting Started, les menus du clic droit, la frappe et le collage dans les grilles, la touche Delete, l’import WATS, l’archive des projets clos, Restaurer les éléments supprimés, les réglages : mêmes gestes, même ordre, mêmes règles.

> Note : une seule personne écrit à la fois. Une seconde fenêtre sur le même espace de travail s’ouvre en lecture seule et le dit.`,
  },
  'getting-started': {
    title: 'Premiers pas',
    body: `D’un espace de travail vide à votre première ligne dans le planning.

## Le guide Getting Started

Le plus rapide est le [guide Getting Started](cmd:guide.open) : il vous mène pas à pas et écrit dans le tracker au fur et à mesure. Il reste ouvert à côté de la page et suit ce que vous faites ailleurs.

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

## À la main, dans l’ordre

Les objets dépendent les uns des autres ; créez-les dans cet ordre :

1. un **projet** (Créer → Projet) ;
2. une **pièce** et, au besoin, un **fournisseur** (Accueil → Données) ;
3. un **niveau PN** : la paire projet × pièce, unique ;
4. ses **activités** : Planning → Activité → Ajouter les activités des pièces, ou un modèle de phases ;
5. ouvrez le **planning des niveaux PN** : la ligne est là.

## La démonstration

Configuration → Classeur de données → **Classeur de démonstration** charge un petit jeu de projets, pièces, niveaux PN et activités pour essayer. Il se retire en un geste.

## Si cela échoue

- *Le projet n’apparaît pas dans le planning des niveaux PN* : il n’a pas encore de niveau PN.
- *Une colonne manque* : une colonne apparaît dès qu’une activité de ce type existe.
- *Tout est grisé* : l’espace de travail est en lecture seule ; le bandeau du haut dit pourquoi.`,
  },
  'use-cases': {
    title: 'Je veux…',
    body: `Chaque ligne mène à la page qui explique le geste.

## Mettre en place le suivi d’un projet

- créer le projet, ses pièces et ses niveaux PN → [Premiers pas](help:getting-started)
- charger un rapport de transition WATS → [Imports](help:imports)
- créer les activités des pièces, appliquer un modèle de phases → [Activités](help:activities)
- choisir les colonnes que je vois → [Le planning](help:schedule)

## Tenir le calendrier

- dater, fermer, annuler ou supprimer une activité → [Le planning](help:schedule)
- recalculer les dates d’un projet → [Dates et calcul](help:schedule-dates)
- voir ce qui suit quoi → [Diagramme de Gantt](help:gantt)
- savoir par quoi commencer cette semaine → [Agenda](help:agenda)
- savoir où en sont les approbations → [Jalons](help:milestones)
- figer le calendrier et comparer plus tard → [Dates et calcul](help:schedule-dates)

## Travailler le budget

- saisir ce qui a été dépensé, clore un mois → [Budget](help:budget)
- changer la prévision d’une activité, ajuster un total → [Budget](help:budget)
- prendre ou réviser la référence → [Référence du budget](help:budget-baseline)
- lire où l’on en est par rapport à la référence → [Écarts de budget](help:variance)
- tenir les commandes d’achat et les événements du projet → [Écarts de budget](help:variance)

## Charger et classer

- importer une estimation ECE → [Imports](help:imports)
- classer un document, un devis fournisseur → [Documents et devis](help:documents)
- archiver un projet clos, en ramener un → [Réglages et entretien](help:settings-maintenance)

## Configurer

- types d’activité, étapes, modèles de jalons et de phases, listes de valeurs → [Données de référence](help:reference-data)
- une entité, un champ, une vue, une option, un libellé → [Configuration](help:configuration)
- réglages, couleurs, devises → [Réglages et entretien](help:settings-maintenance)

## Quand quelque chose ne va pas

- un refus que je ne comprends pas → [Questions et réponses](help:troubleshooting)
- une règle qui me surprend → [Les règles qui surprennent](help:rules)
- j’ai supprimé par erreur → Ctrl+Z, ou **Restaurer les éléments supprimés** ([Réglages et entretien](help:settings-maintenance))`,
  },
};
