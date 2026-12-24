# Architecture — Jalons

Application générique de gestion de projet, pilotée par la configuration. Elle doit
offrir **toutes** les fonctionnalités, règles et configurations du Tracker v2
(Excel/VBA), sans rien coder de propre au Tracker dans le moteur : ce qui est
propre au Tracker est livré comme **pack de configuration**.

Sources des exigences :

- `docs/tracker-v2/inventaire/` — inventaire détaillé (entrées `F-*`, `R-*`, `C-*`) ; **fait foi** sur le comportement attendu. Quand l'inventaire est incomplet ou incertain, le code VBA du dépôt `tracker-v2` (et ses tests `src/tests`) fait foi.
- `docs/tracker-v2/condenses/` — résumé par sous-système, lisible en une fois.
- Maquettes : canevas « Maquettes – Gestion de projet (POC) » (langage visuel repris au § 7).

## 1. Contraintes

| Contrainte | Conséquence |
|---|---|
| POC autoporté dans **un seul fichier HTML**, ouvert en local (`file://`) | Build qui inline JS et CSS ; aucune requête réseau ; stockage IndexedDB + export/import de fichier |
| Extensible vers un serveur | Toute persistance passe par l'interface `StorageAdapter` ; le cœur ne connaît ni le DOM ni IndexedDB |
| Ajout de fonctionnalités facile, maintenance simple | Un dossier par fonctionnalité ; règles en fonctions pures testées ; registre de commandes ; aucune dépendance entre fonctionnalités hors des interfaces du cœur |
| Tout configurable et « templatable » | Schéma, listes, types, gabarits, règles, vues, libellés et seuils sont des **données** (pack + réglages), éditables dans l'application |

## 2. Pile technique

- **TypeScript** strict, modules ES. **Preact** pour l'interface. **esbuild** pour le bundle. **Vitest** pour les tests du cœur. Playwright (déjà installé) pour un test de fumée de l'interface.
- Dépendances d'exécution limitées à : `preact`, `fflate` (lecture/écriture de `.xlsx` et archives). Rien d'autre sans décision notée au § 9.
- `npm run build` → `dist/jalons.html` (fichier unique). `npm test` → tests du cœur. `npm run check` → `tsc --noEmit` + tests + build.

## 3. Arborescence

```
src/
  core/                 aucun accès au DOM ; tout est testable sous Node
    model/              types du schéma, des enregistrements et du pack
    store/              base en mémoire, transactions, undo, suppression douce, versions
    storage/            StorageAdapter + adaptateurs (mémoire, IndexedDB, fichier)
    config/             chargement du pack, semis, migrations de pack, réglages
    util/               dates, nombres, argent (cents entiers), texte, identifiants
    lists/              listes de valeurs, statuts à rôle sémantique
    commands/           registre de commandes, prédicats d'activation, lecture seule
    planning/           réseau de dépendances, calcul des dates, marges, baselines
    budget/             prévision, répartition, grand livre, ajustements, périodes, écarts
    gates/              jalons dérivés et gates d'approbation
    agenda/             classement « par quoi je commence ? »
    io/                 profils d'import, archive de projet, contrat d'export
  ui/
    kit/                composants génériques (grille, formulaire généré, tiroir, menu, palette…)
    shell/              coquille : rail, barre, onglets de vues, palette de commandes
    views/<vue>/        une vue = un dossier (schedule, tasks, gantt, wbs, gates, agenda, budget, variance, documents, referentials, templates, settings, imports, admin)
  packs/
    generic/            pack par défaut : phases, tâches récursives, gates d'approbation
    tracker/            pack Tracker v2 : entités, 76 types, listes, gabarits, profils d'import, libellés
  app.tsx               point d'entrée
tests/                  tests Vitest, même arborescence que src/core
tools/build.mjs         produit dist/jalons.html
```

Règles de dépendance : `ui` → `core` ; `core/<domaine>` → `core/{model,store,util,lists,config}` ; jamais l'inverse ; un domaine n'importe pas un autre domaine sauf par les interfaces déclarées dans `core/model/services.ts`. Un fichier dépasse rarement 400 lignes.

## 4. Modèle générique

Le moteur ne connaît que ces concepts ; le pack leur donne un nom, des champs et des règles.

| Concept générique | Rôle | Dans le pack Tracker | Dans le pack générique |
|---|---|---|---|
| **Entité** (`EntityDef`) | table d'enregistrements à champs déclarés, clé métier, politique de retrait | `project`, `part`, `supplier`, `employee`, `transition`, `activity`, `task`, `budgetEntry`… (37 tables) | `project`, `workItem`, `task`, `gate`… |
| **Niveau** (`LevelDef`) | étage de conteneurs qui portent des work items | `PROJECT`, `TRANSITION` (« PN Level ») | `PROJECT` |
| **Ligne** | un conteneur d'un niveau (projet, PN Level) | Project ; Project × Part | Project |
| **Type de work item** | entrée de catalogue : niveau, phase, défauts, prédécesseurs, gabarit de sous-tâches | 76 Activity Types | optionnel (tâches libres) |
| **Phase** (`stage`) | groupe coloré et ordonné de types ; peut porter des dates et un gate de sortie | 5 Stages | phases du cycle de vie |
| **Work item** | tâche typée ou libre, datée par sa fin, durée = lead time ; surcharge les défauts de son type | Activity | tâche |
| **Sous-tâche** | enfant d'un work item ; profondeur maximale configurable | Task (profondeur 1) | récursif |
| **Jalon / Gate** | point de contrôle : `derived` (état calculé depuis des types requis) ou `approval` (critères, approbateurs, décision) | Milestones (dérivés) | gates d'approbation |
| **Gabarit** | modèle de jalons, modèle de génération de work items (avec variantes), gabarit de projet | Milestone Template, Phase Template | modèles de projet |
| **Liste de valeurs** | choix à valeurs actives/inactives, chaque valeur porte des **rôles sémantiques** | statuts, types de projet… | idem |
| **Scénario budgétaire** | nature d'écriture mensuelle | BASELINE, FORECAST, ACTUAL | idem |
| **Vue** | grille, arbre, Gantt, rapport : définie par configuration, avec vues enregistrées | Project Schedule, PN Level Schedule, Budget… | Tâches, Gantt, WBS… |
| **Profil d'import** | lecture d'un fichier tabulaire vers des entités, avec aperçu de plan | WATS, ECE, Tracker v1, classeur Tracker | CSV/XLSX générique |

Principes :

1. **Références par identifiant** (UUID). Les clés naturelles du Tracker (`PROJECT|PART||TYPE`, type par nom) sont résolues à l'import et recalculées à l'export.
2. **Rôles sémantiques** au lieu de valeurs en dur : une règle teste `hasRole(status, 'closed')`, jamais `status === 'COMPLETED'`. Rôles de base : `open`, `closed`, `done`, `cancelled`, `blocked`, `reopen-target`, `default`, `archivable`, `out-of-budget`, `reserved`.
3. **« Vide = suit le défaut »** : la valeur stockée et la valeur effective sont distinctes (`effective(record, field)` remonte work item → élément de gabarit → type → réglage).
4. **Vide ≠ zéro** pour les montants : `null` et `0` sont deux valeurs.
5. **Argent en cents entiers** ; taux de change en décimal exact (BigInt à 10 décimales). Aucun flottant dans un calcul de montant.
6. **Un geste = une transaction = une entrée d'undo**. Les gestes non annulables le déclarent.
7. **Suppression douce** en cascade sous un identifiant de lot ; restauration par lot ; unicité « parmi les vivants » ou « supprimés compris » selon l'entité.
8. **Lecture seule transversale** : toute commande déclare `writes` ; le motif de lecture seule est affiché.
9. **Les messages du Tracker sont repris tels quels** (anglais) dans le pack Tracker ; l'interface générique est en français et en anglais (`t(key)`), le pack choisit la langue et peut surcharger tout libellé.

## 5. Contrats du cœur

Les signatures exactes vivent dans `src/core/model/` ; voici ce qu'elles garantissent.

### 5.1 Schéma et pack (`core/model/schema.ts`, `pack.ts`)

```ts
type FieldKind = 'text'|'longtext'|'code'|'integer'|'number'|'money'|'percent'|'date'|'month'|'bool'|'list'|'multilist'|'ref'|'multiref'|'color'|'timestamp'|'user'|'json';
interface FieldDef { key: string; label: string; kind: FieldKind; list?: string; ref?: string; required?: boolean;
  unique?: 'live'|'all'; normalize?: 'code'|'listKey'|'none'; default?: unknown; emptyMeans?: unknown;
  readOnly?: boolean; derived?: string /* nom d'un calcul enregistré */; group?: string; custom?: boolean;
  export?: { column: string; type: string } /* contrat d'export */ }
interface EntityDef { key: string; label: string; labelPlural: string; fields: FieldDef[]; businessKey?: string[];
  parent?: { entity: string; field: string }; removal: 'soft'|'deactivate'|'hard'; undo: boolean; archiveScope?: string;
  exportTable?: string }
interface ConfigPack { id: string; version: number; locale: 'fr'|'en'; labels: Record<string,string>;
  entities: EntityDef[]; levels: LevelDef[]; lists: ListDef[]; settings: SettingDef[]; seeds: Record<string, unknown[]>;
  views: ViewDef[]; commands?: CommandOverride[]; importProfiles: ImportProfile[]; updates: PackUpdate[];
  features: Record<string, unknown> /* options par fonctionnalité : planning, budget, gates… */ }
```

Le pack est une **donnée sérialisable** (JSON). L'utilisateur le modifie dans l'application (champs personnalisés, listes, types, gabarits, règles, vues) ; les modifications sont stockées dans le workspace et priment sur le pack livré. Une mise à jour de pack n'écrase jamais une valeur modifiée par l'utilisateur (règle du Tracker, R-APP-57..61).

### 5.2 Store (`core/store/`)

```ts
interface Store {
  table<T extends Rec>(entity: string): Table<T>;          // lecture : get(id), all({ includeDeleted }), where(pred), byKey(...)
  tx<R>(gesture: GestureInfo, fn: (w: Writer) => R): R;     // atomique ; rollback complet si fn lève ; une entrée d'undo
  undo(): UndoResult; redo(): UndoResult; undoStack(): GestureInfo[];
  softDelete(entity: string, ids: string[], gesture: GestureInfo): DeleteReport;   // cascade, lot
  restore(batchId: string | { entity: string; id: string }): RestoreReport;
  readOnly(): { on: boolean; reason?: string };
  subscribe(fn: (change: ChangeSet) => void): () => void;   // invalidation des vues et des caches
  version(entity: string, id: string): number;              // verrou optimiste
}
interface Rec { id: string; _v: number; _deletedBatch?: string; _deletedOn?: string; _deletedBy?: string;
  createdOn?: string; createdBy?: string; updatedOn?: string; updatedBy?: string; [k: string]: unknown }
```

- Les contraintes (unicité, requis, références) sont vérifiées **dans la transaction** ; un refus est une `Refusal` (message + code), pas une exception technique.
- L'undo est refusé si un enregistrement touché a changé depuis (R-APP-24) ; taille de pile configurable (10 par défaut).
- `StorageAdapter { load(): Promise<Snapshot|null>; save(s: Snapshot, changes: ChangeSet): Promise<void>; }` ; adaptateurs : mémoire (tests), IndexedDB (local), fichier `.jalons.json` (export/import, File System Access quand disponible). Un adaptateur HTTP se branchera ici.

### 5.3 Commandes (`core/commands/`)

```ts
interface Command { id: string; label: string | ((ctx: Ctx) => string); writes: boolean; undoable?: boolean;
  shortcut?: string; group?: string; enabled?(ctx: Ctx): true | string /* raison du grisé */; run(ctx: Ctx): void | Promise<void> }
```

Barres d'outils, menus contextuels, palette (`Ctrl K`) et raccourcis lisent le même registre. Une vue déclare ses menus par des listes d'identifiants de commandes.

### 5.4 Services de domaine

Chaque domaine exporte des **fonctions pures** (entrées → sorties, sans store) pour les calculs, et un **service** mince qui lit le store, appelle les fonctions pures et écrit dans une transaction. Les fonctions pures portent en commentaire les identifiants d'inventaire qu'elles réalisent (`// R-PLN-06, R-PLN-08`), ce qui permet la traçabilité (§ 8).

## 6. Persistance et multi-utilisateur

- Local : un workspace = un instantané dans IndexedDB, sauvegardé après chaque transaction (anti-rebond), plus export/import `.jalons.json`. Un seul utilisateur ; l'identité est un nom saisi dans les réglages.
- Serveur (plus tard) : même `Store`, adaptateur HTTP, verrou optimiste par `_v`, contraintes d'unicité côté serveur, identité authentifiée, droits de clôture et d'approbation.

## 7. Interface

Reprend les maquettes : rail de trois entrées (Projets, Modèles, Réglages), barre supérieure (sélecteur de projet, champ « Rechercher ou lancer une action » `Ctrl K`, état d'enregistrement, « Créer »), onglets de vues par projet, bandeau du cycle de vie. Édition en place, ligne d'ajout en fin de liste, actions sur la ligne, détail en tiroir latéral, palette de commandes.

Jetons : police Inter (repli système) 13 px ; encre `#111318`, texte secondaire `#3F4550`, atténué `#636A76` ; fond `#F7F7F8`, surfaces `#FFFFFF`, filets `#E6E7EA` / `#F0F1F3`, bordure forte `#D3D6DB`, remplissage neutre `#EDEEF0` ; accent indigo `#4338CA` (foncé `#3730A3`, teinte `#EEF0FE`) ; vert `#17794A` (`#115C38`, `#E4F3EA`) ; orange `#B4530A` (`#8F3F06`, `#FCEFE2`) ; rayon 10 px (cartes), 6-8 px (contrôles) ; ombre seulement sur les couches flottantes. Les couleurs de phase et d'état viennent du pack. Thème sombre prévu par variables CSS.

Accessibilité : vrais éléments (`button`, `a`, `input`, `table`), navigation clavier dans les grilles, contraste 4,5:1, un état n'est jamais porté par la couleur seule.

## 8. Traçabilité et parité

- `docs/parite/matrice.csv` : une ligne par entrée d'inventaire (`id`, résumé, `statut` = `fait` | `partiel` | `remplacé` | `sans objet` | `à faire`, module, test, note). Elle est tenue à jour par chaque lot de construction et contrôlée par `tools/parity.mjs` (qui vérifie aussi que chaque identifiant cité dans le code existe dans l'inventaire).
- Les tests VBA du Tracker (`tracker-v2/src/tests`) servent d'oracles : leurs cas sont portés en Vitest pour les calculs (dates, répartition, conversion, ajustements, écarts).
- « Remplacé » = comportement propre à Excel remplacé par son équivalent web, décrit dans `docs/parite/remplacements.md`.

## 8 bis. Principes directeurs ajoutés (priment sur le reste du document)

Demandés par le propriétaire du produit après la première version de ce document.

### A. Mêmes fonctionnalités, mais sans les limites d'Excel

La parité porte sur **ce que l'utilisateur peut faire et sur les règles métier**, pas sur les contournements imposés par Excel. Chaque fois que le Tracker a une limite due à Excel, l'application fait mieux, et la matrice de parité le note (`statut = amélioré`, avec la limite d'origine et ce qui la remplace dans `docs/parite/remplacements.md`). Exemples obligatoires :

- **Annulation** : tout geste est annulable — y compris suppression, restauration, import, archive, calcul de dates, écriture en lot, changement de configuration. Pile non plafonnée à 10, **rétablir** (redo), historique persistant après rechargement, panneau d'historique lisible (qui, quand, quoi, combien d'enregistrements) permettant de revenir à un point donné. Un geste ne devient « non annulable » que s'il détruit réellement une ressource externe (fichier joint supprimé), et il le dit avant.
- **Vues dérivées** (Gantt, Milestones, Agenda, Budget, Variance, rapports) : réactives, recalculées dès que la donnée change, sans « Refresh » ; défilement et zoom fluides, axe du temps virtualisé sans plafond de colonnes, liens de dépendance dessinés, glisser-déposer pour replanifier quand la règle métier le permet, export (image, PDF par impression, XLSX/CSV).
- **Concurrence, fraîcheur, enregistrement** : plus de « rafraîchi, refaites le geste », plus d'état « à moitié écrit » ; transactions atomiques et enregistrement automatique.
- **Plafonds techniques** (500 cellules, 520 colonnes, 60 lignes, 900 caractères…) : supprimés quand ils ne sont pas une règle métier.

### B. Tableaux : tout ce qu'Excel offre, en mieux

Toute grille de l'application (Schedule, Budget, listes, référentiels, rapports) passe par **un seul composant de grille** qui offre au minimum :

sélection de plages à la souris et au clavier (Maj+flèches, Ctrl+clic multi-plages, ligne/colonne entière, Ctrl+A) ; **poignée de recopie** (glisser le coin d'une cellule, recopie de valeurs et de séries simples, double-clic pour recopier vers le bas) ; copier/couper/coller compatible Excel dans les deux sens (TSV + HTML), **collage d'une valeur ou d'un bloc sur plusieurs cellules ou plages** (répétition du motif) ; effacement d'une plage ; édition au clavier comme Excel (taper pour remplacer, F2, Entrée/Tab et leur sens, Échap, Ctrl+Entrée pour remplir la sélection, Ctrl+D / Ctrl+R) ; **tri par colonne** (multi-colonnes) ; **filtre par colonne** (liste de valeurs à cocher avec recherche, conditions texte/nombre/date, filtre par couleur/état, indicateur et effacement) ; recherche (Ctrl+F) ; redimensionner, réordonner, masquer, figer colonnes et lignes ; regroupement de lignes pliable et sous-totaux ; barre d'état (somme, moyenne, nombre de la sélection) ; menu contextuel ; export XLSX/CSV de ce qui est affiché ; virtualisation (dizaines de milliers de lignes) ; accessibilité clavier et lecteurs d'écran. Chaque écriture de la grille passe par les mêmes cas d'usage que les formulaires (mêmes validations, une transaction et une entrée d'historique par geste, y compris un collage de 1 000 cellules).

Choix de l'outil : une **bibliothèque libre et gratuite** (licence MIT, Apache-2.0, BSD) si elle couvre la liste, se laisse inclure dans le fichier HTML unique hors ligne et reste pilotable par notre modèle ; sinon **composant maison**. Aucune bibliothèque payante ou à licence restrictive (pas de Handsontable, pas d'AG Grid Enterprise). La décision et sa justification sont notées au § 9.

### C. Clean Architecture, Clean Code, découplage maximal

Quatre anneaux, dépendances **vers l'intérieur seulement**, vérifiées par un test automatique des imports :

```
src/domain/          entités, objets-valeur, règles pures ; ne dépend de rien (ni store, ni DOM, ni bibliothèque)
src/application/     cas d'usage (un par geste utilisateur), ports (interfaces : dépôt, horloge, identité, stockage, fichiers, notifications), registre de commandes, historique ; dépend de domain
src/infrastructure/  adaptateurs des ports : store en mémoire, IndexedDB, fichier, XLSX, horloge système… ; dépend de application et domain
src/ui/              présentation (Preact) ; n'appelle que des cas d'usage et des requêtes ; ne lit jamais un adaptateur
src/packs/           données de configuration ; ne dépend que des types de domain
src/main.tsx         racine de composition : seul endroit où l'on assemble adaptateurs, cas d'usage et interface
```

- Une **fonctionnalité** = une tranche verticale `domain/<x>`, `application/<x>`, `ui/views/<x>` ; deux fonctionnalités ne s'importent pas : elles communiquent par des ports, des événements de domaine (`ChangeSet`) et le registre de commandes. On peut retirer un dossier de vue sans casser le reste.
- **Greffons** : une vue, une commande, un type de champ, un profil d'import, un calcul dérivé s'enregistrent auprès de registres ; le pack choisit ce qui est actif.
- Code propre : noms explicites, fonctions courtes à une seule responsabilité, pas d'état global, pas de nombres magiques (constantes nommées ou réglages), erreurs métier typées (`Refusal`), tests lisibles en « étant donné / quand / alors », aucune duplication de règle entre formulaire, grille et import (une seule fonction partagée).

### D. Chaque utilisateur organise l'application à sa façon

En plus de la configuration d'espace (pack), chaque utilisateur dispose d'une **personnalisation** stockée à sa portée :

- vues enregistrées **personnelles ou partagées** pour toute grille et tout rapport (colonnes, ordre, largeurs, tri, filtres, regroupement, figeage, densité, mise en forme conditionnelle) ; vue par défaut par écran ;
- **tableau de bord** composable (widgets choisis, déplacés, redimensionnés) ; page d'accueil au choix ;
- navigation : onglets de vues affichés, leur ordre, favoris, épinglés ;
- raccourcis clavier reconfigurables, thème clair/sombre, densité, langue, formats de date et de nombre, premier jour de la semaine ;
- formulaires : champs affichés, ordre et groupes par utilisateur quand l'espace l'autorise ;
- tout réglage a une portée (`espace` / `utilisateur`), un défaut livré, et un bouton « rétablir le défaut ».

## 9. Décisions

| # | Décision | Raison |
|---|---|---|
| 1 | TypeScript + Preact + esbuild, sortie en un fichier | maintenance (typage des règles), poids faible, aucun serveur requis |
| 2 | Cœur sans DOM, règles en fonctions pures | tests sous Node, même code côté serveur plus tard |
| 3 | Pack de configuration JSON, modifiable dans l'application | « tout configurable » ; le Tracker devient un pack |
| 4 | Identifiants UUID, clés naturelles seulement à l'import/export | supprime la propagation des renommages |
| 5 | Cents entiers et décimal exact pour les taux | parité au cent avec le Tracker |
| 6 | Jalons `derived` et gates `approval` dans le même concept | parité Tracker + gates d'approbation demandés au départ |
| 7 | Sous-tâches récursives à profondeur configurable | parité (profondeur 1) + tâches récursives demandées |
| 8 | Interface du Tracker en anglais par le pack, interface générique bilingue | reprise des libellés et messages du Tracker |
| 9 | Grille : composant maison (`src/ui/kit/grid`), aucune bibliothèque | la pile autorisée (§ 2) ne contient aucune bibliothèque de grille et aucune n'a été évaluée ; un composant maison reste piloté par notre modèle (colonnes décrites par l'appelant, une transaction par geste) et n'ajoute aucune dépendance au fichier unique. Ses règles (sélection, clavier, presse-papiers, filtre, tri, disposition) sont des modules purs testés sous Node. La liste du § 8 bis B n'est pas encore couverte en entier : manquent la poignée de recopie, Ctrl+D / Ctrl+R / Ctrl+Entrée, le presse-papiers HTML, la recherche Ctrl+F, réordonner et masquer des colonnes, figer des lignes, le regroupement avec sous-totaux, les filtres par condition de nombre ou par couleur, et l'export XLSX/CSV |
