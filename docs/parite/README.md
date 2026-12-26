# Parité avec le Tracker v2

Ce dossier suit, entrée par entrée, ce que l'application reprend de l'inventaire du Tracker v2
(`docs/tracker-v2/inventaire/`). Voir l'architecture, § 8 et § 8 bis A, et le résumé du `README.md` à la racine.

| Fichier | Contenu |
|---|---|
| `matrice.csv` | Une ligne par entrée d'inventaire : `id`, `kind`, `area`, `title`, `status`, `module`, `test`, `note` |
| `remplacements.md` | Comportements propres à Excel et ce qui les remplace ou les améliore dans l'application, par sous-système |

`kind` vaut `F` (fonctionnalité), `R` (règle) ou `C` (configuration) ; `area` est le sous-système (`MAN`, `DAT`,
`SMX`, `SCH`, `PLN`, `BUD`, `VAR`, `IMP`, `CFG`, `APP`, et `GAP` pour les compléments de l'inventaire 11).
Le fichier est en UTF-8, séparé par des virgules.

## État à la clôture du projet

2 260 entrées : aucune `à faire`, 1 `partiel`.

| Sous-système | à faire | partiel | fait | amélioré | remplacé | sans objet | total |
|---|---:|---:|---:|---:|---:|---:|---:|
| `MAN` Manuel utilisateur | 0 | 0 | 458 | 5 | 15 | 3 | 481 |
| `DAT` Données et réglages | 0 | 0 | 205 | 4 | 23 | 8 | 240 |
| `SMX` Schedule : matrice et vues | 0 | 0 | 166 | 33 | 21 | 1 | 221 |
| `SCH` Schedule : métier | 0 | 0 | 218 | 0 | 17 | 5 | 240 |
| `PLN` Planification, Gantt, gates, agenda | 0 | 0 | 170 | 15 | 18 | 0 | 203 |
| `BUD` Budget | 0 | 1 | 181 | 5 | 16 | 3 | 206 |
| `VAR` Écarts, valeur acquise, devises | 0 | 0 | 136 | 2 | 9 | 0 | 147 |
| `IMP` Imports, documents, ECE, eSync | 0 | 0 | 160 | 1 | 15 | 1 | 177 |
| `CFG` Référentiels et assistant | 0 | 0 | 135 | 1 | 8 | 2 | 146 |
| `APP` Coquille, commandes, maintenance | 0 | 0 | 104 | 17 | 44 | 18 | 183 |
| `GAP` Compléments de complétude | 0 | 0 | 11 | 0 | 3 | 2 | 16 |
| **Total** | **0** | **1** | **1 944** | **83** | **189** | **43** | **2 260** |

| Nature | à faire | partiel | fait | amélioré | remplacé | sans objet | total |
|---|---:|---:|---:|---:|---:|---:|---:|
| `F` fonctionnalités | 0 | 0 | 417 | 19 | 43 | 4 | 483 |
| `R` règles | 0 | 0 | 858 | 33 | 68 | 16 | 975 |
| `C` configurations | 0 | 1 | 669 | 31 | 78 | 23 | 802 |

`npm run parity` réaffiche ce décompte à tout moment.

### L'entrée partielle

| Entrée | Titre | Ce qui manque |
|---|---|---|
| `C-BUD-58` | Textes de messages, titres, boutons du budget | `tools/wording-audit.mjs` trouve encore 150 littéraux du budget sans équivalent mot pour mot sur 974 (compte rendu de collage, notes des filtres, bons de commande, fenêtre Spread, journal des événements) ; la note de la matrice les énumère |

Le même audit, lancé sur les autres domaines (`--all`), liste des littéraux absents qui ne sont **pas triés** : schedule 628 sur 1 902, planning 120 sur 438, variance 26 sur 155, imports 246 sur 1 050, référentiels 117 sur 456, configuration 343 sur 892, coquille 632 sur 1 300. Une part est propre à Excel ou au journal du classeur ; la part restante n'est pas connue tant que le tri n'est pas fait.

### Ce que le décompte dit, et ce qu'il ne dit pas

- Un `fait` a **toujours** au moins un test qui cite l'identifiant (colonne `test`). Ce test peut porter sur la
  règle, sur le cas d'usage, sur l'écran, ou — pour beaucoup d'entrées `C` — sur la donnée livrée par le pack.
- La colonne `module` nomme les fichiers de `src/` dont un commentaire cite l'identifiant. Elle est vide pour
  378 entrées `fait` hors manuel : celles dont seule une donnée de pack ou un comportement générique
  réalise l'entrée, vérifiée par son test sans qu'aucune ligne de code ne lui soit propre.
- Les 481 entrées `MAN` redisent des entrées des autres sous-systèmes : leur statut est **déduit** de celles-ci
  (voir plus bas), pas décidé à part.
- `amélioré`, `remplacé` et `sans objet` (315 entrées) sont des décisions : chacune est expliquée dans
  `remplacements.md` ou dans la note de la ligne.
- Trois entrées ne vivent que par des fonctions sans écran (`F-PLN-09`, `F-PLN-48`, fonctions d'interrogation ; la règle de recouvrement de `R-PLN-47`) : leur note le dit.
- La matrice suit des citations ; elle ne remplace pas une recette par un utilisateur du Tracker.

## Statuts

| Statut | Sens | Posé par |
|---|---|---|
| `à faire` | Pas encore repris | `extract` (valeur de départ) |
| `partiel` | Cité dans le code mais sans test (note `sans test`), ou repris en partie (note écrite à la main, qui dit ce qui manque) | `mark` ou `set` |
| `fait` | Repris et couvert par un test qui cite l'identifiant | `mark` ou `set` |
| `amélioré` | Limite d'Excel levée : l'application fait mieux (décrit dans `remplacements.md`) | `set` |
| `remplacé` | Comportement propre à Excel remplacé par son équivalent web (décrit dans `remplacements.md`) | `set` |
| `sans objet` | Rien à reprendre dans une application web | `set` |

`amélioré`, `remplacé` et `sans objet` sont des décisions : `mark` ne les modifie jamais. Il ne rétrograde pas
non plus un `fait`, ni un `partiel` dont la note a été écrite à la main ; il signale seulement l'écart.

## Commandes

```
node tools/parity.mjs extract                         # inventaire -> matrice
npm run parity                                        # = node tools/parity.mjs check
npm run parity:mark                                   # = node tools/parity.mjs mark
node tools/parity.mjs set <statut> <ids> [--note "…"] # une décision écrite à la main
node tools/manual-crosswalk.mjs [--check]             # entrées du manuel (MAN)
```

- **extract** relit l'inventaire (titres `### F-XXX-NN — titre`, `### R-XXX-NN — titre`, lignes de tableau
  commençant par `C-XXX-NN`) et fusionne dans `matrice.csv`. Une ligne existante garde `status`, `module`, `test`
  et `note` ; son titre est rafraîchi. Un identifiant disparu de l'inventaire est signalé et sa ligne est gardée
  en fin de fichier. La commande affiche le nombre d'entrées par sous-système et par nature, les identifiants
  définis deux fois et les lignes qu'elle n'a pas su lire.
- **check** vérifie que chaque identifiant cité dans `src/**` ou `tests/**` existe dans la matrice, affiche le
  décompte par sous-système et par statut, et sort en erreur (code 1) s'il trouve un identifiant inconnu.
- **mark** remplit `module` (fichiers de `src/` qui citent l'identifiant) et `test` (fichiers de test), puis pose
  `fait` quand un test le cite, `partiel` + note `sans test` quand seul `src/` le cite.
- **set** pose un statut et, avec `--note`, la note des identifiants donnés : `R-APP-20..27,F-SMX-37` (une plage
  est développée). C'est la seule façon d'écrire `amélioré`, `remplacé`, `sans objet`, ou un `partiel` expliqué.
- **manual-crosswalk** déduit le statut de chaque entrée `MAN` de celles qu'elle redit
  (`tests/manual/crosswalk-{f,r,c}.ts` dit lesquelles, ou la décision prise) : `fait` quand toutes sont closes,
  `partiel` avec le nom de ce qui reste sinon. Il n'écrit que les lignes `MAN`, la liste des entrées vérifiées de
  `tests/manual/crosswalk.test.ts` et le § 01 de `remplacements.md`. À relancer après chaque `mark`.

L'ordre, après un changement de code : `mark`, puis `manual-crosswalk`, puis `check`.

## Citer un identifiant dans le code

Dans un commentaire ou un titre de test : `// R-DAT-04`, `// R-PLN-06, R-PLN-08`, `// R-APP-13..17`
(plage : chaque entrée de 13 à 17 est comptée). La forme abrégée `R-PLN-06, 08` n'est pas reconnue : seul le
premier identifiant serait compté. `R-DAT-4` et `R-DAT-04` désignent la même entrée.

Un fichier qui contient `parity:ignore-file` n'est pas lu (identifiants fictifs des tests de l'outil).
