// Le guide utilisateur du Tracker, en français : le budget (matrice,
// baseline, écarts). Mêmes rubriques que en-budget.ts.
import type { HelpTexts } from './types';

export const FR_BUDGET: HelpTexts = {
  budget: {
    title: 'Budget',
    body: `Le Budget répond à *combien cela coûte ?* C’est une matrice de mois pour un projet, dans une seule devise : la **Budget Currency** du projet.

## Trois types d’écriture

| Type | Ce que c’est | Qui l’alimente |
| --- | --- | --- |
| **BASELINE** | l’enveloppe approuvée, versionnée | une révision que vous appliquez |
| **FORECAST** | ce que les activités devraient coûter | calculé depuis les activités, jamais stocké à la main |
| **ACTUAL** | ce qui a réellement été dépensé | vous, mois par mois |

## Lire la matrice

Les lignes sont hiérarchiques : projet → **PN Level** → **Budget Type** → **Expense Category** → **activité** ; chaque ligne additionne ce qui est dessous. Le niveau projet vient d’abord, puis les PN Levels dans l’ordre du Schedule, puis les lignes **ADJUSTMENT**. **Level** replie la table à la profondeur voulue.

Les colonnes sont des mois, puis des totaux annuels pour les mois plus lointains. **Before**, **After** et **Not dated** apparaissent quand ils portent un montant, pour que rien ne sorte du **Total**. Une cellule vide veut dire pas d’écriture ; zéro est un montant.

**Budget Filters...** règle la vue (un type ou les trois ensemble), le Budget Type, la période, la version de baseline, le niveau, la devise d’affichage, les types et statuts d’activité, et deux options : *Show the project total* et *Show totals by Budget Type and Expense Category*.

## D’où vient la prévision

Chaque activité non annulée donne son **Forecasted Cost**, réparti sur les mois par son **Spread** : *Start* (tout au premier mois), *End*, *Even* (pondéré par les jours de chaque mois : 1 000,00 du 15 janvier au 8 avril donne 194,80, 355,23, 355,23 et 94,74) ou *Manual*. Une activité sans date va dans *Not dated*. Une activité dans une autre devise est convertie au taux du tracker ; sans taux elle n’est **pas comptée** et elle est nommée au-dessus de la table.

- **Taper un mois de la prévision d’une activité** : l’activité devient *Manual*, en montants, et son Forecasted Cost suit les mois.
- **Forecast of the Cell** liste les activités derrière une cellule.
- **Taper le total FORECAST d’un mois** : la différence est gardée comme **ADJUSTMENT** avec une raison. Si le total calculé bouge ensuite, l’ajustement est signalé *off target*.
- **Ajuster un sous-total** ou un total du projet de la même façon : la différence va sur une ligne Adjustment (sous *Unknown PN Level* pour un total de projet).

## Saisir les réels

Tapez dans une cellule d’une ligne **ACTUAL**, ou utilisez **Add Entry** pour une ligne qui n’existe pas encore (PN Level, Budget Type, Expense Category, mois, montant, purchase order). Les montants sont gardés au centime. Un seul niveau par mois, Budget Type et type d’écriture : un montant saisi sur une catégorie entière ne coexiste pas avec des montants sur ses activités.

Coller un bloc est un seul geste, tout ou rien sur les lignes ACTUAL. **Delete Line** retire les écritures d’une ligne.

## Mois ouverts et mois clos

Au plus deux mois sont ouverts pour les réels. **Close Month...** clôt le plus ancien, **Reopen Month...** rouvre le dernier clos ; à partir du 20, l’application propose de clore le mois précédent. Taper dans un mois clos est une **correction** : elle demande une raison et s’écrit au journal des corrections (ancien montant, nouveau montant, qui, quand). Les mois à venir refusent les réels.

## Une autre devise

Choisissez une **Currency** d’affichage dans les filtres pour lire le Budget converti. Un Budget converti est en lecture seule.`,
  },
  'budget-baseline': {
    title: 'Baseline du budget',
    body: `La baseline est l’enveloppe **approuvée**. Une version approuvée n’est jamais modifiée : on la révise, ce qui crée la suivante.

## Le cycle de révision

1. **Start Revision** ouvre un brouillon : un instantané de la prévision (ses ajustements et ses montants *Not dated* compris), ou un brouillon vierge.
2. Dans le brouillon, les mois des lignes de baseline se saisissent ; **Update Draft from Forecast** reprend l’instantané.
3. **Apply Revision** demande qui approuve et pourquoi : le brouillon devient la version **CURRENT**, la précédente devient **SUPERSEDED**.
4. **Discard Revision** abandonne le brouillon et ne change rien.

Un seul brouillon à la fois. Les taux utilisés par une version sont figés avec elle.

## Les versions passées

Choisissez une **Baseline Version** dans Budget Filters pour consulter une version passée. **Compare Versions** met deux versions côte à côte, ligne par ligne, avec la différence.

## Ce que la baseline ne fait pas

Elle ne suit pas la prévision d’elle-même, et elle ne bloque rien : c’est la référence à laquelle le [Budget Variance](help:variance) mesure.`,
  },
  variance: {
    title: 'Budget Variance',
    body: `Le Budget Variance répond à *où en est-on par rapport à l’approuvé ?* C’est un rapport pour un projet, en lecture seule, toujours à jour.

## Le tableau

| Colonne | Sens |
| --- | --- |
| **BAC** | budget à l’achèvement : la baseline |
| **EAC** | estimation à l’achèvement : la prévision (plus les réels des activités annulées) |
| **AC** | coût réel à ce jour |
| **VAC** | BAC − EAC |
| **ETC** | EAC − AC |

## Les sections

- **Cost indicators** : les mêmes mesures pour tout le projet, avec des notes quand une mesure ne peut pas être calculée.
- **Commitments and budget changes** : engagements ouverts, disponible, reste à engager, budget d’origine, changements approuvés et nombre de révisions.
- **Earned value** au **Status Month** : l’avancement est estimé par le temps écoulé dans chaque activité, puis PV, EV, AC, CV, SV, CPI, SPI et TCPI. Les indices défavorables sont mis en évidence.
- **Committed vs invoiced** : une ligne par purchase order, avec un statut déduit de ce qui a été facturé.
- **Monthly variance** : prévision contre réel, mois par mois. Un mois est signalé quand son écart dépasse l’**alert amount** (30 000 par défaut) *ou* l’**alert % of forecast** (10 %) ; un écart exactement au seuil n’est pas signalé, et un seuil vide ou à 0 est coupé. Seul un mois passé, ou le mois courant dès qu’il a un réel, est jugé.

**Variance Filters...** choisit la version de baseline, le Status Month et si le total du projet est montré. **Comment Variance...** garde un commentaire sur un mois comme événement du projet.

## Purchase orders et événements

Les **Purchase Orders** (Home → Data) portent un fournisseur, un statut, une devise et une ligne par PN Level ; *Committed* est la somme des lignes, *Invoiced* les réels qui citent la commande. **Check Orders** liste ce qui ne concorde pas. Saisir un réel sous une commande ouverte demande confirmation.

**Project Events...** est un journal daté : date, mois de budget, PN Level, catégorie, description.`,
  },
};
