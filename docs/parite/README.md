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

2 260 entrées : aucune `à faire`, 10 `partiel`.

| Sous-système | à faire | partiel | fait | amélioré | remplacé | sans objet | total |
|---|---:|---:|---:|---:|---:|---:|---:|
| `MAN` Manuel utilisateur | 0 | 4 | 454 | 5 | 15 | 3 | 481 |
| `DAT` Données et réglages | 0 | 0 | 206 | 4 | 22 | 8 | 240 |
| `SMX` Schedule : matrice et vues | 0 | 0 | 165 | 33 | 21 | 2 | 221 |
| `SCH` Schedule : métier | 0 | 0 | 218 | 0 | 17 | 5 | 240 |
| `PLN` Planification, Gantt, gates, agenda | 0 | 0 | 170 | 15 | 18 | 0 | 203 |
| `BUD` Budget | 0 | 1 | 181 | 5 | 16 | 3 | 206 |
| `VAR` Écarts, valeur acquise, devises | 0 | 0 | 136 | 2 | 9 | 0 | 147 |
| `IMP` Imports, documents, ECE, eSync | 0 | 2 | 158 | 1 | 15 | 1 | 177 |
| `CFG` Référentiels et assistant | 0 | 3 | 132 | 1 | 8 | 2 | 146 |
| `APP` Coquille, commandes, maintenance | 0 | 0 | 104 | 17 | 44 | 18 | 183 |
| `GAP` Compléments de complétude | 0 | 0 | 12 | 0 | 2 | 2 | 16 |
| **Total** | **0** | **10** | **1 936** | **83** | **187** | **44** | **2 260** |

| Nature | à faire | partiel | fait | amélioré | remplacé | sans objet | total |
|---|---:|---:|---:|---:|---:|---:|---:|
| `F` fonctionnalités | 0 | 5 | 412 | 19 | 43 | 4 | 483 |
| `R` règles | 0 | 3 | 857 | 33 | 66 | 16 | 975 |
| `C` configurations | 0 | 2 | 667 | 31 | 78 | 24 | 802 |

`npm run parity` réaffiche ce décompte à tout moment.

### Les dix entrées partielles

| Entrée | Titre | Ce qui manque |
|---|---|---|
| `F-IMP-07` | ECE, « Step 2 - Activity mapping » | la fiche du catalogue préremplie n'est pas ouverte avant la création d'un type ; « Edit type... » n'est pas offert depuis l'assistant |
| `R-IMP-94` | Import Tracker v1 : réglages et post-traitements | les migrations v1 ne sont pas rejouées une à une (la lecture applique les renommages du pack) ; les data updates s'appliquent à la réouverture |
| `F-CFG-21` | Template Activities | la fenêtre Add Activities à sélection multiple et sa copie de travail (les items s'ajoutent un par un) |
| `R-CFG-45` | Assistant : ECE | la ligne par fichier importé (lignes, coût, date) et le bouton Edit ECE... dans l'étape du guide |
| `C-CFG-51` | Plafonds de texte | 12 lignes fournisseurs, 90 caractères du formulaire Lead time, 3 projets de Create for all, 2 fichiers ECE, 8 parts d'une fusion, non vérifiés un par un |
| `C-BUD-58` | Textes de messages, titres, boutons du budget | quelques phrases non reprises mot pour mot (compte rendu de collage, note de répartition, Edit Annual Total, refus des bons de commande) ; la note de la matrice les énumère |
| `F-MAN-113` | Import ECE Estimate (manuel) | suit `F-IMP-07` |
| `F-MAN-125` | Template Activities (manuel) | suit `F-CFG-21` |
| `F-MAN-18`, `R-MAN-13` | Guide : étape ECE (manuel) | suivent `R-CFG-45` |

### Ce que le décompte dit, et ce qu'il ne dit pas

- Un `fait` a **toujours** au moins un test qui cite l'identifiant (colonne `test`). Ce test peut porter sur la
  règle, sur le cas d'usage, sur l'écran, ou — pour beaucoup d'entrées `C` — sur la donnée livrée par le pack.
- La colonne `module` nomme les fichiers de `src/` dont un commentaire cite l'identifiant. Elle est vide pour
  385 entrées `fait` hors manuel : celles dont seule une donnée de pack ou un comportement générique
  réalise l'entrée, vérifiée par son test sans qu'aucune ligne de code ne lui soit propre.
- Les 481 entrées `MAN` redisent des entrées des autres sous-systèmes : leur statut est **déduit** de celles-ci
  (voir plus bas), pas décidé à part.
- `amélioré`, `remplacé` et `sans objet` (314 entrées) sont des décisions : chacune est expliquée dans
  `remplacements.md` ou dans la note de la ligne.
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
