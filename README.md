# Jalons

Jalons est une application de gestion de projet **générique et pilotée par la configuration**. Elle tient dans **un seul fichier HTML** qui s'ouvre en local, sans serveur ni réseau : les données restent dans le navigateur du poste et s'échangent par fichier.

Elle a été construite pour offrir tout ce que fait le *Project Tracker v2* (un classeur Excel/VBA) sans en garder les limites, et sans que rien de propre au Tracker ne soit codé dans le moteur : ce qui est propre au Tracker est un **pack de configuration**, à côté d'un pack générique.

Ce qu'on y trouve :

- des **projets**, leurs phases, leurs tâches et sous-tâches, leurs jalons et gates d'approbation ;
- des **vues** par projet : listes, arbre de tâches et WBS, matrices de planning, Gantt, agenda, jalons, budget en pivot, rapport d'écarts et de valeur acquise, documents, vue d'ensemble ;
- un **calcul de dates** (avant, arrière, marges, calendrier, baselines), un **budget** mensuel au cent (plan, prévision, réel, devises, bons de commande, versions), des **imports** avec aperçu du plan, des **archives** de projet ;
- une **grille** unique pour tous les tableaux : sélection de plages, poignée de recopie, copier-coller avec Excel, tri, filtres, regroupement, sous-totaux, export XLSX/CSV, des dizaines de milliers de lignes ;
- **annuler / rétablir** pour tout geste, sans plafond, avec un historique lisible qui survit au rechargement ; des points de restauration avant les gestes qui remplacent l'espace ;
- une **personnalisation** par utilisateur : vues enregistrées, tableau de bord, raccourcis, thème, langue (français / anglais), formats ;
- une **configuration** modifiable dans l'application : listes de valeurs, champs personnalisés, formulaires, libellés, options, profils d'import.

## Ouvrir l'application

`dist/jalons.html` n'est pas versionné : il se construit.

```
npm install
npm run build        # écrit dist/jalons.html (environ 2,7 Mo, tout compris)
```

Puis ouvrir `dist/jalons.html` dans un navigateur (double-clic, ou `file:///…/dist/jalons.html`). Aucun serveur n'est nécessaire et le fichier ne fait aucune requête : il peut être copié tel quel sur un autre poste.

Au premier lancement :

1. donner son nom (le profil local qui signe les gestes) ;
2. choisir le point de départ : **Projet générique** ou **Tracker v2** (ou importer un fichier `.jalons.json` exporté d'un autre poste) ;
3. charger la **démonstration** si l'on veut des données d'essai (elle se retire en un geste).

Bon à savoir :

- les données vivent dans le stockage du navigateur (IndexedDB), attaché à ce navigateur **et à l'emplacement du fichier** : déplacer `jalons.html` ou changer de navigateur, c'est repartir d'un espace vide. Pour transporter ou sauvegarder un espace : **Exporter** (fichier `.jalons.json`, avec la configuration et l'historique), puis **Importer** ;
- `F1` ouvre l'aide, `Ctrl K` la palette de commandes, `Ctrl Z` / `Ctrl Y` annulent et rétablissent ;
- la langue de l'interface se choisit dans Préférences ; les libellés d'un pack restent dans la langue du pack (voir plus bas).

## Construire et tester

Node 22 (la version utilisée pour le développement).

| Commande | Effet |
|---|---|
| `npm run build` | construit `dist/jalons.html` |
| `npm test` | les tests Vitest (295 fichiers, 2 899 tests) |
| `npm run check` | typage strict + tests + construction |
| `npm run smoke` | vingt parcours Playwright sur le fichier construit, ouvert en `file://` |
| `npm run parity` | contrôle de la matrice de parité avec le Tracker |

La vérification complète est `npm run check && npm run smoke && npm run parity`.

- Les parcours `smoke` ont besoin du paquet `playwright` et de son Chromium, qui ne sont **pas** des dépendances déclarées du projet : `npm install --no-save playwright && npx playwright install chromium`.
- Les tests de performance (`tests/application/planning`, `npm run smoke:grid`) et le parcours de l'aide mesurent des durées : sur une machine chargée, ils peuvent échouer une fois ; les relancer seuls.
- `node tools/smoke-offline.mjs` (dernier maillon de `npm run smoke`) ouvre le fichier sur les deux packs, en français et en anglais, parcourt toutes les pages et toutes les vues d'un projet, et échoue à la moindre requête ou erreur de console. Il affiche la taille du fichier.

## Les deux packs

| | Projet générique (`src/packs/generic/`) | Tracker v2 (`src/packs/tracker/`) |
|---|---|---|
| Langue des libellés | français | anglais, mots exacts du Tracker |
| Entités | 15 : projet, phase, tâche (récursive), gate et ses critères, approbateurs et décisions, personne, modèles de phase et de projet, budget, baseline, document | 37 : projets, pièces, fournisseurs, employés, PN Levels, activités, tâches, types d'activité, stages, jalons, budget, bons de commande, devises, documents, devis… |
| Vues | 14, dont 13 onglets de projet : Tâches, WBS, Vue d'ensemble, Phases, Gates, Cycle de vie, Agenda, Gantt, Budget, Écritures, Écarts, Documents, Portefeuille | 12 : Project Schedule, PN Level Schedule, Gantt, Agenda, Milestones, Activity Tree, WBS, Overview, Budget, Budget Variance, Documents, Quotes |
| Données livrées | listes, modèles de phase, une démonstration | 35 listes, 76 types d'activité, 5 stages, 28 types de référence, 23 rôles, le Phase Template eSync, les jalons |
| Imports | tâches, écritures de budget (CSV, XLSX, collage, JSON), archives de projet | WATS, devis ECE (assistant), classeur Tracker v1 / v2, archives de projet |
| Aide | rubriques courtes | le manuel du Tracker (`docs/guide-utilisateur.md`) |

Les deux packs tournent sur le **même moteur** : aucune condition sur l'identité du pack dans `src/domain`, `src/application` ou `src/ui`. Ce qu'un pack ne déclare pas (une fonctionnalité, une vue, une commande) n'est simplement pas offert.

## Où vit la configuration

| Quoi | Où |
|---|---|
| Ce qu'un pack livre : entités, champs, listes, réglages, vues, données de départ, options des fonctionnalités, libellés | `src/packs/<pack>/` — des données, typées par `src/domain/model/pack.ts` |
| Ce que l'équipe change dans un espace : valeurs de listes, champs personnalisés, formulaires, libellés, options, profils d'import, réglages | dans l'espace lui-même (personnalisations appliquées par-dessus le pack) ; écran **Configuration de l'espace** et **Réglages** ; transportable par un **fichier de configuration** |
| Ce que chaque utilisateur arrange : vues enregistrées, tableau de bord, raccourcis, thème, langue, formats | dans l'espace, sous son profil ; écran **Préférences** |
| Ce que le poste retient : profil en cours, vue affichée | stockage local du navigateur |

Une mise à jour d'un pack n'écrase jamais ce que l'équipe a modifié.

## Étendre

Le code est en quatre anneaux — `src/domain` (règles pures), `src/application` (cas d'usage et ports), `src/infrastructure` (adaptateurs), `src/ui` (Preact) — assemblés par `src/main.tsx` ; un test (`tests/architecture.test.ts`) refuse tout import dans le mauvais sens.

- **`docs/etendre.md`** — recettes pas à pas : ajouter un champ, une entité, une vue, une commande, un profil d'import, un pack ; porter le stockage sur un serveur par les ports.
- **`docs/architecture.md`** — le modèle générique, les contrats (store, commandes, greffons, ports), les décisions.

En bref : une donnée va dans un pack ; une règle ou un geste nouveau est une fonctionnalité (`domain/<x>`, `application/<x>`, `ui/views/<x>`, deux lignes dans `main.tsx`) ; un autre support technique est un adaptateur branché dans `main.tsx`.

## État de la parité avec le Tracker v2

L'inventaire du Tracker (`docs/tracker-v2/inventaire/`) compte **2 260 entrées** : fonctionnalités (`F`), règles (`R`), configurations (`C`). `docs/parite/matrice.csv` suit chacune ; `docs/parite/remplacements.md` décrit chaque différence voulue.

| Sous-système | Entrées | Fait | Amélioré | Remplacé | Sans objet | Partiel | À faire |
|---|---:|---:|---:|---:|---:|---:|---:|
| `MAN` Manuel utilisateur | 481 | 454 | 5 | 15 | 3 | 4 | 0 |
| `DAT` Données et réglages | 240 | 206 | 4 | 22 | 8 | 0 | 0 |
| `SMX` Schedule : matrice et vues | 221 | 165 | 33 | 21 | 2 | 0 | 0 |
| `SCH` Schedule : métier | 240 | 218 | 0 | 17 | 5 | 0 | 0 |
| `PLN` Planification, Gantt, gates, agenda | 203 | 170 | 15 | 18 | 0 | 0 | 0 |
| `BUD` Budget | 206 | 181 | 5 | 16 | 3 | 1 | 0 |
| `VAR` Écarts, valeur acquise, devises | 147 | 136 | 2 | 9 | 0 | 0 | 0 |
| `IMP` Imports, documents, ECE, eSync | 177 | 158 | 1 | 15 | 1 | 2 | 0 |
| `CFG` Référentiels et assistant de configuration | 146 | 132 | 1 | 8 | 2 | 3 | 0 |
| `APP` Coquille, commandes, maintenance | 183 | 104 | 17 | 44 | 18 | 0 | 0 |
| `GAP` Compléments de complétude | 16 | 12 | 0 | 2 | 2 | 0 | 0 |
| **Total** | **2 260** | **1 936** | **83** | **187** | **44** | **10** | **0** |

Comment lire ces colonnes :

- **fait** : repris, et au moins un test cite l'identifiant ;
- **amélioré** : une limite d'Excel est levée (annulation sans plafond, vues réactives, plafonds techniques supprimés) ;
- **remplacé** : un comportement propre à Excel a son équivalent web (ruban → surface de commandes et palette, feuilles → vues, fenêtres VBA → tiroir et formulaire générés, protection de feuille → lecture seule…) ;
- **sans objet** : rien à reprendre dans une application web (macros, compatibilité de versions d'Excel…) ;
- **partiel** : repris en partie ; la note de la matrice dit ce qui manque.

### Ce qui n'est pas fait

Dix entrées restent **partielles** :

| Entrée | Ce qui manque |
|---|---|
| `F-IMP-07` ECE, étape 2 (mapping des activités) | la fiche du catalogue préremplie n'est pas ouverte avant la création d'un type (il est créé avec ses valeurs de départ, puis modifiable au catalogue) ; « Edit type... » n'est pas offert depuis l'assistant |
| `F-MAN-113` Import ECE Estimate (manuel) | même manque que `F-IMP-07` |
| `R-IMP-94` Import d'un Tracker v1 | les migrations v1 ne sont pas rejouées une à une (la lecture applique les renommages du pack) ; les mises à jour de données s'appliquent à la réouverture |
| `F-CFG-21` Template Activities | la fenêtre « Add Activities » à sélection multiple et sa copie de travail : les items s'ajoutent un par un, chacun enregistré et annulable |
| `F-MAN-125` Template Activities (manuel) | même manque que `F-CFG-21` |
| `R-CFG-45` Assistant de configuration, étape ECE | la ligne par fichier importé (lignes, coût, date) et le bouton « Edit ECE... » dans l'étape du guide |
| `F-MAN-18`, `R-MAN-13` Guide, étape ECE (manuel) | même manque que `R-CFG-45` |
| `C-CFG-51` Plafonds de texte | cinq lieux nommés et les 30 000 caractères des commentaires sont portés ; 12 lignes fournisseurs, 90 caractères du formulaire Lead time, 3 projets de « Create for all », 2 fichiers ECE, 8 parts d'une fusion ne sont pas vérifiés un par un (fenêtres remplacées par les écrans génériques) |
| `C-BUD-58` Textes du budget | l'audit des messages du budget est fait et corrigé pour l'essentiel ; ne sont pas repris mot pour mot : deux lignes du compte rendu de collage, la note « Amount spread over N month(s). », « Corrections (read only) », la note des types d'activité et la liste Past Months des filtres, deux refus de valeur invalide, les phrases de « Edit Annual Total », quelques refus des bons de commande |

Et, au-delà de la matrice :

- **Mono-poste.** Pas de serveur, pas de comptes, pas de droits, pas de travail simultané : les profils sont locaux. Les ports de stockage sont prêts pour un serveur (`docs/etendre.md`, § 7), l'adaptateur n'est pas écrit.
- **Les données dépendent du navigateur.** Vider les données du site, changer de navigateur ou déplacer le fichier fait perdre l'accès à l'espace : exporter régulièrement. Une sauvegarde automatique du jour est gardée, mais au même endroit.
- **Seul Chromium est essayé** par les parcours automatiques. Firefox et Safari ne sont pas vérifiés, en particulier leur stockage pour un fichier ouvert en `file://`.
- **« Fait » veut dire « cité par un test »**, pas « démontré équivalent » : la matrice suit les citations d'identifiants. Pour une partie des entrées (surtout des configurations livrées), le test vérifie la donnée du pack plutôt qu'un parcours d'écran.
- **Du code porté n'est pas branché à un écran** : des fonctions reprises du VBA comme oracles (libellés de synthèse, quelques refus de saisie du budget et du sourcing) ne sont appelées que par leurs tests, l'écran passant par une règle équivalente du moteur.
- **Le mot pour mot du Tracker** est tenu pour les messages audités (planning, matrices, budget, imports, coquille) ; des écarts de formulation peuvent subsister ailleurs, là où une fenêtre VBA est remplacée par un écran générique.
- **Échanges avec Excel.** L'export écrit un classeur simple (valeurs, styles, volets figés, filtre) : ni formules, ni macros. La reprise d'un classeur Tracker lit ses tables ; elle ne rejoue pas ses macros de migration.
- **Poids.** Le fichier fait environ 2,7 Mo non compressé, les deux packs compris ; il n'y a pas de chargement à la demande.
- **Langue des packs.** L'interface du moteur est en français et en anglais ; les libellés d'un pack n'existent que dans sa langue (pack générique en français, pack Tracker en anglais).

## Organisation du dépôt

```
src/domain/          règles pures
src/application/     cas d'usage, ports, registres
src/infrastructure/  store en mémoire, IndexedDB, fichiers, XLSX
src/ui/              kit (grille, formulaire…), coquille, vues
src/packs/           generic, tracker
src/main.tsx         racine de composition
tests/               même arborescence que src
tools/               build, parité, guide, parcours Playwright
docs/                architecture, recettes, parité, guide utilisateur, inventaire du Tracker
```
