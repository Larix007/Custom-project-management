# Parité avec le Tracker v2

Ce dossier suit, entrée par entrée, ce que l'application reprend de l'inventaire du Tracker v2
(`docs/tracker-v2/inventaire/`). Voir l'architecture, § 8 et § 8 bis A.

| Fichier | Contenu |
|---|---|
| `matrice.csv` | Une ligne par entrée d'inventaire : `id`, `kind`, `area`, `title`, `status`, `module`, `test`, `note` |
| `remplacements.md` | Comportements propres à Excel et ce qui les remplace dans l'application |

`kind` vaut `F` (fonctionnalité), `R` (règle) ou `C` (configuration) ; `area` est le sous-système (`MAN`, `DAT`,
`SMX`, `SCH`, `PLN`, `BUD`, `VAR`, `IMP`, `CFG`, `APP`, et `GAP` pour les compléments de l'inventaire 11).
Le fichier est en UTF-8, séparé par des virgules.

## Statuts

| Statut | Sens | Posé par |
|---|---|---|
| `à faire` | Pas encore repris | `extract` (valeur de départ) |
| `partiel` | Cité dans le code mais sans test (note `sans test`), ou repris en partie (note écrite à la main) | `mark` ou à la main |
| `fait` | Repris et couvert par un test qui cite l'identifiant | `mark` ou à la main |
| `amélioré` | Limite d'Excel levée : l'application fait mieux (décrit dans `remplacements.md`) | à la main |
| `remplacé` | Comportement propre à Excel remplacé par son équivalent web (décrit dans `remplacements.md`) | à la main |
| `sans objet` | Rien à reprendre dans une application web | à la main |

`amélioré`, `remplacé` et `sans objet` sont des décisions : l'outil ne les modifie jamais. Il ne rétrograde pas
non plus un `fait`, ni un `partiel` dont la note a été écrite à la main ; il signale seulement l'écart.

## Commandes

```
node tools/parity.mjs extract    # inventaire -> matrice
npm run parity                   # = node tools/parity.mjs check
npm run parity:mark              # = node tools/parity.mjs mark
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

## Citer un identifiant dans le code

Dans un commentaire ou un titre de test : `// R-DAT-04`, `// R-PLN-06, R-PLN-08`, `// R-APP-13..17`
(plage : chaque entrée de 13 à 17 est comptée). La forme abrégée `R-PLN-06, 08` n'est pas reconnue : seul le
premier identifiant serait compté. `R-DAT-4` et `R-DAT-04` désignent la même entrée.

Un fichier qui contient `parity:ignore-file` n'est pas lu (identifiants fictifs des tests de l'outil).
