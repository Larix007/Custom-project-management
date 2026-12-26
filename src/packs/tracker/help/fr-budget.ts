// Le guide utilisateur du Tracker, en français : le budget (matrice,
// baseline, écarts). Mêmes rubriques que en-budget.ts.
import type { HelpTexts } from './types';

export const FR_BUDGET: HelpTexts = {
  budget: {
    title: 'Budget',
    body: `Le Budget répond à *combien cela coûte ?* C’est une matrice de mois pour un projet, dans une seule devise : la **Devise du budget** du projet.

## Trois types d’écriture

| Type | Ce que c’est | Qui l’alimente |
| --- | --- | --- |
| **Référence** (BASELINE) | l’enveloppe approuvée, versionnée | une révision que vous appliquez |
| **Prévision** (FORECAST) | ce que les activités devraient coûter | calculé depuis les activités, jamais stocké à la main |
| **Réel** (ACTUAL) | ce qui a réellement été dépensé | vous, mois par mois |

## Lire la matrice

Les lignes sont hiérarchiques : projet → **Niveau PN** → **Type de budget** → **Catégorie de dépense** → **activité** ; chaque ligne additionne ce qui est dessous. Le niveau projet vient d’abord, puis les niveaux PN dans l’ordre du planning, puis les lignes **Ajustement**. **Niveau** replie la table à la profondeur voulue.

Les colonnes sont des mois, puis des totaux annuels pour les mois plus lointains. **Avant**, **Après** et **Non daté** apparaissent quand ils portent un montant, pour que rien ne sorte du **Total**. Une cellule vide veut dire pas d’écriture ; zéro est un montant.

**Filtres du budget...** règle la vue (un type ou les trois ensemble), le type de budget, la période, la version de référence, le niveau, la devise d’affichage, les types et statuts d’activité, et deux options : *Montrer le total du projet* et *Montrer les totaux par type de budget et catégorie de dépense*.

## D’où vient la prévision

Chaque activité non annulée donne son **Coût prévu**, réparti sur les mois par sa **Répartition** : *Début* (tout au premier mois), *Fin*, *Égale* (pondérée par les jours de chaque mois : 1 000,00 du 15 janvier au 8 avril donne 194,80, 355,23, 355,23 et 94,74) ou *Manuelle*. Une activité sans date va dans *Non daté*. Une activité dans une autre devise est convertie au taux du tracker ; sans taux elle n’est **pas comptée** et elle est nommée au-dessus de la table.

- **Taper un mois de la prévision d’une activité** : l’activité devient *Manuelle*, en montants, et son coût prévu suit les mois.
- **Montants de la cellule** liste les activités derrière une cellule.
- **Taper le total FORECAST d’un mois** : la différence est gardée comme **Ajustement** avec une raison. Si le total calculé bouge ensuite, l’ajustement est signalé *hors cible*.
- **Ajuster un sous-total** ou un total du projet de la même façon : la différence va sur une ligne Ajustement (sous *Niveau PN inconnu* pour un total de projet).

## Saisir les réels

Tapez dans une cellule d’une ligne **ACTUAL**, ou utilisez **Ajouter une écriture** pour une ligne qui n’existe pas encore (niveau PN, type de budget, catégorie de dépense, mois, montant, commande d’achat). Les montants sont gardés au centime. Un seul niveau par mois, type de budget et type d’écriture : un montant saisi sur une catégorie entière ne coexiste pas avec des montants sur ses activités.

Coller un bloc est un seul geste, tout ou rien sur les lignes ACTUAL. **Supprimer la ligne** retire les écritures d’une ligne.

## Mois ouverts et mois clos

Au plus deux mois sont ouverts pour les réels. **Clore le mois...** clôt le plus ancien, **Rouvrir le mois...** rouvre le dernier clos ; à partir du 20, l’application propose de clore le mois précédent. Taper dans un mois clos est une **correction** : elle demande une raison et s’écrit au journal des corrections (ancien montant, nouveau montant, qui, quand). Les mois à venir refusent les réels.

## Une autre devise

Choisissez une **Devise** d’affichage dans les filtres pour lire le Budget converti. Un Budget converti est en lecture seule.`,
  },
  'budget-baseline': {
    title: 'Référence du budget',
    body: `La référence est l’enveloppe **approuvée**. Une version approuvée n’est jamais modifiée : on la révise, ce qui crée la suivante.

## Le cycle de révision

1. **Commencer une révision** ouvre un brouillon : un instantané de la prévision (ses ajustements et ses montants *Non daté* compris), ou un brouillon vierge.
2. Dans le brouillon, les mois des lignes de référence se saisissent ; **Mettre à jour le brouillon depuis la prévision** reprend l’instantané.
3. **Appliquer la révision** demande qui approuve et pourquoi : le brouillon devient la version **courante** (CURRENT), la précédente devient **remplacée** (SUPERSEDED).
4. **Abandonner la révision** abandonne le brouillon et ne change rien.

Un seul brouillon à la fois. Les taux utilisés par une version sont figés avec elle.

## Les versions passées

Choisissez une **Version de référence** dans les filtres du budget pour consulter une version passée. **Comparer les versions** met deux versions côte à côte, ligne par ligne, avec la différence.

## Ce que la référence ne fait pas

Elle ne suit pas la prévision d’elle-même, et elle ne bloque rien : c’est ce à quoi les [Écarts de budget](help:variance) mesurent.`,
  },
  variance: {
    title: 'Écarts de budget',
    body: `Le rapport Écarts de budget répond à *où en est-on par rapport à l’approuvé ?* C’est un rapport pour un projet, en lecture seule, toujours à jour.

## Le tableau

| Colonne | Sens |
| --- | --- |
| **BAC** | budget à l’achèvement : la référence |
| **EAC** | estimation à l’achèvement : la prévision (plus les réels des activités annulées) |
| **AC** | coût réel à ce jour |
| **VAC** | BAC − EAC |
| **ETC** | EAC − AC |

## Les sections

- **Indicateurs de coût** : les mêmes mesures pour tout le projet, avec des notes quand une mesure ne peut pas être calculée.
- **Engagements et évolutions du budget** : engagements ouverts, disponible, reste à engager, budget d’origine, changements approuvés et nombre de révisions.
- **Valeur acquise** au **Mois d’avancement** : l’avancement est estimé par le temps écoulé dans chaque activité, puis PV, EV, AC, CV, SV, CPI, SPI et TCPI. Les indices défavorables sont mis en évidence.
- **Engagé et facturé** : une ligne par commande d’achat, avec un statut déduit de ce qui a été facturé.
- **Écart mensuel** : prévision contre réel, mois par mois. Un mois est signalé quand son écart dépasse le **montant d’alerte** (30 000 par défaut) *ou* le **pourcentage d’alerte de la prévision** (10 %) ; un écart exactement au seuil n’est pas signalé, et un seuil vide ou à 0 est coupé. Seul un mois passé, ou le mois courant dès qu’il a un réel, est jugé.

**Filtres des écarts** choisit la version de référence, le mois d’avancement et si le total du projet est montré. **Commenter l’écart...** garde un commentaire sur un mois comme événement du projet.

## Commandes d’achat et événements

Les **Commandes d’achat** (Accueil → Données) portent un fournisseur, un statut, une devise et une ligne par niveau PN ; *Engagé* est la somme des lignes, *Facturé* les réels qui citent la commande. **Vérifier les commandes** liste ce qui ne concorde pas. Saisir un réel sous une commande ouverte demande confirmation.

**Événements du projet...** est un journal daté : date, mois de budget, niveau PN, catégorie, description.`,
  },
};
