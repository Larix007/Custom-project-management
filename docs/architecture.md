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

Quatre anneaux (§ 8 bis C), dépendances vers l'intérieur seulement. Les dossiers ci-dessous sont ceux qui existent ; une nouvelle fonctionnalité ajoute sa tranche `domain/<x>`, `application/<x>`, `ui/views/<x>`.

```
src/
  domain/               règles pures ; ne dépend de rien (ni DOM, ni horloge, ni hasard, ni bibliothèque)
    model/              types : schéma, pack, enregistrements, lecture (Reader, Table, ListLookup), règles de store
    util/               dates, nombres, décimal exact, argent (cents entiers), texte, identifiants, conditions
    data/               contraintes, vérification d'undo, règles de l'historique (conflits, fusion, groupes, compaction), suppression douce et restauration, valeur effective, index du schéma
    lists/              listes de valeurs, rôles sémantiques
    records/            lecture d'une saisie, validation, tri et arbre, références, politique d'une liste
    config/             pack effectif (pack livré + personnalisations), agencement des formulaires, libellés renommables, fichier de configuration, usage d'un champ
    personal/           ce que chaque utilisateur arrange (§ 8 bis D) : vues enregistrées, profils, disposition d'un tableau de bord, formats, onglets et favoris, données des widgets livrés
    workspace/          format et compatibilité d'un instantané
  application/          cas d'usage et ports ; dépend de domain
    ports/              interfaces : Store, stockage, horloge, identifiants, mémoire de l'appareil, fichiers, notifications, Environment
    commands/           registre de commandes, raccourcis
    personal/           cas d'usage de la personnalisation : profils, vues enregistrées, préférences, éditeur de raccourcis, tableaux de bord
    plugins/            registres de greffons
    config/  lists/  records/  i18n/     services de configuration, de listes, gestes sur les enregistrements (dont l'écriture des cellules d'un geste de grille), textes
    tables/             export d'un tableau affiché : CSV, enregistrement d'un fichier XLSX ou CSV
    history/            annuler / rétablir en commandes ; modèle du panneau d'historique (lignes, détail, filtres)
    workspace/          ouverture d'un workspace, session (démarrage, export, import, remise à zéro), sauvegarde, instantané, points de restauration
  infrastructure/       adaptateurs des ports ; dépend de application et domain
    store/              moteur en mémoire : transactions, journal (historique, fusion, groupes, point de contrôle), pas d'annulation, suppression douce, versions
    storage/            mémoire, IndexedDB, fichier ; codec `.jalons.json` ; stockage local de l'appareil ; points de restauration
    system/             horloge système, UUID
    browser/            mémoire de l'appareil (localStorage), fichiers (téléchargement, sélection)
    xlsx/               écriture d'un classeur XLSX (fflate)
  ui/                   présentation (Preact) ; dépend de application et domain, jamais de infrastructure
    kit/                composants génériques (grille, formulaire généré, tiroir, menu…) ; ne connaît aucun écran
    shell/              coquille : rail, barre, onglets, palette ; ne connaît aucune vue
    views/<vue>/        une vue = un dossier avec son `register.ts` (projects, records, templates, settings, dashboard, preferences, configuration)
  packs/                données de configuration ; n'importent que les types de domain
    generic/            pack par défaut
    tracker/            pack Tracker v2
  main.tsx              racine de composition : seul fichier qui assemble adaptateurs, greffons, packs et interface
tests/                  même arborescence que src (domain, application, infrastructure, ui, packs, tools) ; support/ = jeux d'essai
tools/build.mjs         produit dist/jalons.html ; tools/smoke.mjs, tools/parity.mjs
```

Règles de dépendance, vérifiées par **un seul test** (`tests/architecture.test.ts`) qui lit les imports de tous les fichiers de `src/` :

- Sens des anneaux : `domain` → rien ; `application` → `domain` ; `infrastructure` → `application`, `domain` ; `ui` → `application`, `domain` ; `packs` → types de `domain` (`import type`) ; `main.tsx` → tout, et personne n'importe `main.tsx`.
- Une fonctionnalité n'importe pas une autre fonctionnalité. Seuls les dossiers **partagés**, listés dans le test, sont importables par tous : `domain/{model,util,data,lists,records,config,personal}`, `application/{ports,commands,i18n,lists,records,config,plugins,tables,personal}`, `ui/kit`, `ui/shell`, `ui/views/records` (liste et tiroir génériques). Les dossiers partagés ont eux-mêmes un ordre (ex. `model` ← `util` ← `data` ← `records`). `workspace` et `history` sont des fonctionnalités ; seule la coquille (`ui/shell`), qui héberge l'application, appelle leurs cas d'usage.
- `ui/kit` ← `ui/shell` ← `ui/views` ; un dossier de vue non partagé n'est nommé que par `main.tsx`.
- Paquets : aucun dans `domain`, `application`, `packs` ; `preact` dans `ui` ; `fflate` dans `infrastructure`.
- Pas de DOM, de navigateur ni de réseau dans `domain`, `application`, `packs` ; pas d'horloge, de hasard ni de minuterie dans `domain` ; pas de réseau nulle part.
- Dans `application`, l'instant et le hasard ne viennent que des ports (`Clock`, `IdGenerator`) : ni `Date.now()`, ni `new Date()`, ni `Math.random`, ni `crypto`.
- L'interface n'écrit que par des cas d'usage : aucun fichier de `ui/` n'ouvre une transaction ni ne supprime ou restaure par le port du store (`tx`, `tryTx`, `group`, `softDelete`, `restore`, `setMeta`). Annuler, rétablir et le verrou de lecture seule, qui sont l'historique lui-même, restent demandés par la coquille.
- Tout import s'écrit de la façon que le test sait lire (chemin littéral entre apostrophes) : ni guillemets doubles, ni chemin calculé, ni `require()`.
- Aucun fichier au-delà de 450 lignes (cible : 400). Les identifiants d'inventaire cités sont bien formés.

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
6. **Un geste = une entrée d'historique**, annulable et rétablissable ; un cas d'usage fait de plusieurs transactions les regroupe (`store.group`). Seul un geste qui détruit une ressource externe est non annulable : sa commande le déclare (`irreversible`) et le dit avant de s'exécuter.
7. **Suppression douce** en cascade sous un identifiant de lot ; restauration par lot ; unicité « parmi les vivants » ou « supprimés compris » selon l'entité.
8. **Lecture seule transversale** : toute commande déclare `writes` ; le motif de lecture seule est affiché.
9. **Les messages du Tracker sont repris tels quels** (anglais) dans le pack Tracker ; l'interface générique est en français et en anglais (`t(key)`), le pack choisit la langue et peut surcharger tout libellé.

## 5. Contrats du cœur

Les signatures exactes vivent dans `src/domain/model/` (types) et `src/application/ports/` (ports) ; voici ce qu'elles garantissent.

### 5.1 Schéma et pack (`domain/model/schema.ts`, `pack.ts`)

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

### 5.2 Store (port `application/ports/store.ts`, moteur `infrastructure/store/`)

```ts
interface Store {
  table<T extends Rec>(entity: string): Table<T>;          // lecture : get(id), all({ includeDeleted }), where(pred), byKey(...)
  tx<R>(gesture: GestureInfo, fn: (w: Writer) => R): R;     // atomique ; rollback complet si fn lève ; une entrée d'undo
  group<R>(gesture: GestureInfo, fn: () => R): R;           // plusieurs transactions (même asynchrones) = une entrée d'historique
  undo(): UndoResult; redo(): UndoResult; undoStack(): GestureInfo[]; redoStack(): GestureInfo[];
  undoTo(id: string, o?: { inclusive?: boolean }): UndoResult;   // « annuler jusqu'ici » / « revenir à ce point », atomique
  undoOnly(id: string, o?: { cascade?: boolean }): UndoResult;   // une entrée isolée ; refus nommant les gestes en conflit
  redoOnly(id: string, o?: { cascade?: boolean }): UndoResult;
  exportHistory(): History; loadHistory(h?: History): void;      // enregistré avec le workspace
  softDelete(entity: string, ids: string[], gesture: GestureInfo): DeleteReport;   // cascade, lot
  restore(batchId: string | { entity: string; id: string }): RestoreReport;
  readOnly(): { on: boolean; reason?: string };
  subscribe(fn: (change: ChangeSet) => void): () => void;   // invalidation des vues et des caches
  version(entity: string, id: string): number;              // verrou optimiste
}
interface Rec { id: string; _v: number; _deletedBatch?: string; _deletedOn?: string; _deletedBy?: string;
  createdOn?: string; createdBy?: string; updatedOn?: string; updatedBy?: string; [k: string]: unknown }
```

- Le reste de l'application ne connaît que le port `Store` ; le moteur en mémoire est créé par la `StoreFactory` que fournit `main.tsx`.
- Les contraintes (unicité, requis, références) sont vérifiées **dans la transaction** ; un refus est une `Refusal` (message + code), pas une exception technique. Les règles elles-mêmes (contraintes, vérification d'undo, suppression douce, restauration) sont des fonctions pures de `domain/data/`, que le moteur appelle à travers une interface étroite (`ConstraintHost`, `RuleHost`).
- **Historique** (§ 8 bis A) : illimité par défaut ; le réglage `history.limit` le plafonne, les entrées les plus anciennes étant alors compactées en un point de contrôle. Il est enregistré dans l'instantané et retrouvé au rechargement. Toute écriture y entre : enregistrements de toutes les entités (`undo: false` est réservé aux tables techniques qu'aucun geste n'écrit), métadonnées de configuration écrites dans une transaction (`Writer.setMeta` : surcharges du pack, champs personnalisés), amorçage et mises à jour de pack (entrées `system`, que Ctrl+Z enjambe). Les éditions rapides d'une même cellule fusionnent (`history.coalesceSeconds`).
- L'undo est refusé si un enregistrement touché a changé depuis (R-APP-24). Hors ordre (`undoOnly`), il est en plus refusé quand un geste postérieur a écrit les mêmes champs du même enregistrement, l'a créé, supprimé ou restauré, ou pointe vers un enregistrement que le geste a créé : les gestes en conflit sont rendus (`blockers`) et `cascade` les annule avec lui, en une transaction. Ces règles sont les fonctions pures de `domain/data/history.ts`.
- **Points de restauration** (`application/workspace/restore-points.ts`, port `RestorePointStorage`) : importer un fichier par-dessus le workspace, en démarrer un autre ou en restaurer un met d'abord le workspace entier de côté ; la liste « Points de restauration » le ramène (réglage `history.restorePoints`).
- `StorageAdapter { load(): Promise<Snapshot|null>; save(s: Snapshot, changes: ChangeSet): Promise<void>; clear(): Promise<void> }` (`application/ports/storage.ts`) ; adaptateurs dans `infrastructure/storage/` : mémoire (tests, repli), IndexedDB (local), fichier `.jalons.json`. Aucun code ne teste la classe d'un adaptateur : tout passe par le port. Un adaptateur HTTP se branchera ici.

### 5.3 Commandes (`application/commands/`)

```ts
interface Command { id: string; label: string | ((ctx: Ctx) => string); writes: boolean; irreversible?(ctx: Ctx): string /* ce qui sera perdu, dit et confirmé avant */;
  shortcut?: string; group?: string; enabled?(ctx: Ctx): true | string /* raison du grisé */; run(ctx: Ctx): void | Promise<void> }
```

Barres d'outils, menus contextuels, palette (`Ctrl K`) et raccourcis lisent le même registre. Une vue déclare ses menus par des listes d'identifiants de commandes.

### 5.4 Règles et cas d'usage

Chaque fonctionnalité exporte des **fonctions pures** dans `domain/<x>` (entrées → sorties, sans store) pour les calculs, et des **cas d'usage** minces dans `application/<x>` qui lisent le store par son port, appellent les fonctions pures et écrivent dans une transaction. Les fonctions pures portent en commentaire les identifiants d'inventaire qu'elles réalisent (`// R-PLN-06, R-PLN-08`), ce qui permet la traçabilité (§ 8).

### 5.5 Ports et racine de composition

```ts
interface Environment { clock: Clock; newId: IdGenerator; createStore: StoreFactory; storage: StorageGateway;
  snapshots: SnapshotCodec; files: FileGateway; memory: DeviceMemory; sheets: SheetWriter }
```

`src/main.tsx` construit l'`Environment` avec les adaptateurs du navigateur et le passe à l'interface ; les cas d'usage de `application/workspace/` (`bootWorkspace`, `exportWorkspace`, `readWorkspaceFile`, `replaceWorkspace`, `forgetWorkspace`) le reçoivent en paramètre. Les tests passent un environnement en mémoire (`tests/support/workspace.ts`). Les messages à l'utilisateur passent par le port `Notifications`, que le notifieur du kit réalise.

### 5.6 Greffons (`application/plugins/`)

```ts
interface Registry<T> { register(id: string, item: T): () => void; get(id: string): T | undefined; has(id: string): boolean;
  ids(): string[]; entries(): [string, T][]; values(): T[] }
```

Un jeu de registres par application (aucun état global) : `views` (par `ViewDef.kind`), `pages`, `overlays`, `projectStrips`, `commands` (sources de commandes par fonctionnalité), `fieldKinds` (lecture et écriture d'un type de champ), `derivations` (par `FieldDef.derived`), `importReaders` (par `ImportProfile.handler`, sinon `format`), `updateHandlers`, `widgets` (tableau de bord), `recordPanels` (onglets ajoutés au tiroir d'un enregistrement, après les listes de ce qu'il contient : dépendances, commentaires, historique ; chacun dit à quels enregistrements il s'applique et ce qu'il compte). Un identifiant enregistré deux fois est une erreur de programmation.

Chaque dossier de vue exporte `register(plugins)` dans son `register.ts` ; `main.tsx` l'importe et l'ajoute à la liste `FEATURES`. La coquille ne nomme aucune vue : elle lit les registres, et une page ou une vue absente affiche « page non disponible ». **Retirer une vue** = supprimer son dossier et ses deux lignes dans `main.tsx` ; `tests/ui/views/removable.test.ts` le prouve en construisant réellement l'application sans chaque dossier (`projects`, `templates`, `settings`, `dashboard`, `preferences`, `configuration`).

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
| 9 | Grille : composant maison (`src/ui/kit/grid`), aucune bibliothèque de grille ; `fflate` (déjà présent) pour l'export XLSX | six bibliothèques libres évaluées (§ 9.1) : aucune ne couvre la liste du § 8 bis B tout en restant pilotée par notre modèle dans le fichier unique. Le composant maison couvre la liste entière ; ses règles sont des modules purs testés sous Node ; il n'écrit jamais lui-même (un lot de modifications par geste, remis à un cas d'usage) et son état de vue est une valeur sérialisable (`GridViewState`) |
| 10 | Historique : listes annuler / rétablir linéaires, illimitées, enregistrées avec le workspace ; annulation hors ordre par détection de conflits (enregistrement + champ) ; pas d'option de pack « parité stricte Tracker » | § 8 bis A : le comportement amélioré est le comportement ; les règles du Tracker remplacées (10 gestes, tables et gestes exclus) sont consignées dans `docs/parite/remplacements.md` |
| 11 | Import, nouvel espace et restauration protégés par des points de restauration (copie entière du workspace, hors de celui-ci), non par le journal des gestes | ces gestes remplacent le journal lui-même ; seule la suppression définitive d'un point est irréversible, et sa commande le dit avant |
| 12 | Personnalisation par utilisateur (§ 8 bis D) : profils locaux, vues enregistrées, préférences, tableaux de bord (§ 9.2) | chaque utilisateur organise l'application sans toucher à ce que voient les autres ; tout passe par des cas d'usage, écrit dans l'historique |

### 9.1 Décision 9 — la grille : bibliothèques évaluées et contrat retenu

Évaluation faite sur les paquets npm publiés (métadonnées, déclarations de types, sources distribuées), face à la liste du § 8 bis B et aux contraintes du § 1 (fichier HTML unique hors ligne, Preact, aucune écriture hors de nos cas d'usage). Handsontable et AG Grid Enterprise sont exclus par leur licence.

| Bibliothèque (version, licence) | Preact / fichier unique | Poids du paquet | Couvre du § 8 bis B | Manque ou bloque |
|---|---|---|---|---|
| RevoGrid `@revolist/revogrid` 4.35 (MIT) | composant web Stencil : s'intègre, mais chargement paresseux de morceaux à adapter au fichier unique | 8,0 Mo | virtualisation lignes et colonnes, colonnes figées, tri, filtre, copier-coller texte, poignée de recopie simple | une seule plage sélectionnée (pas de multi-plages), séries de recopie, regroupement avancé, export Excel et plusieurs filtres réservés à l'édition « Pro » payante, export CSV seulement, pas de rôles ARIA de grille |
| Glide Data Grid `@glideapps/glide-data-grid` 6.0 (MIT) | React seulement (pairs : react, react-dom, lodash, marked, react-responsive-carousel) ; via `preact/compat`, quatre dépendances de plus | 3,7 Mo | virtualisation (canvas), multi-plages, poignée de recopie, copier-coller | dessin sur canvas : aucune cellule dans le DOM (lecteurs d'écran, tests, styles par jetons) ; ni tri, ni filtre, ni regroupement, ni export, ni presse-papiers HTML |
| TanStack Table `@tanstack/table-core` 9.3 (MIT) | cœur sans rendu, pas d'adaptateur Preact | 1,0 Mo | modèles de tri, filtre, regroupement, ordre / visibilité / épinglage des colonnes | aucun rendu : sélection de plages, clavier, édition, presse-papiers, recopie, virtualisation, export et accessibilité restent à écrire — c'est-à-dire la grille elle-même |
| Tabulator `tabulator-tables` 6.7 (MIT) | JavaScript pur ; possède son DOM et ses données | 29,9 Mo (455 ko minifié) | tri, filtres d'en-tête, regroupement, colonnes figées, virtualisation des lignes, plages et presse-papiers | écrit dans son propre tableau de données (une modification par cellule, pas un lot par geste) ; XLSX par SheetJS externe ; pas de poignée de recopie par séries ; virtualisation horizontale partielle |
| Jspreadsheet CE `jspreadsheet-ce` 5.0 (MIT) | JavaScript pur ; possède un tableau 2D de valeurs | 0,3 Mo | sélection, poignée de recopie, copier-coller, tri, filtres simples | modèle « feuille » (cellules adressées A1) sans enregistrements ni types ; pas de vraie virtualisation, ni regroupement, ni lignes figées, ni XLSX ; peu d'ARIA |
| react-datasheet-grid 4.11 (MIT) | React seulement | 0,6 Mo | édition, copier-coller, recopie vers le bas, virtualisation des lignes | une plage, ni tri, ni filtre, ni regroupement, ni colonnes réordonnables, ni export, ni ARIA |

Conclusion : aucune ne couvre la liste ; les plus proches (RevoGrid, Tabulator) possèdent leurs données et écrivent cellule par cellule, ce qui contredit « une transaction et une entrée d'historique par geste », et leurs manques (multi-plages, séries, XLSX, ARIA) devraient être réécrits autour d'elles. Le composant maison est gardé et complété ; il n'ajoute aucune dépendance (le fichier unique pèse environ 490 ko, grille comprise).

Contrat du composant (`src/ui/kit/grid`, API dans `index.ts` et `types.ts`) :

- **Colonnes décrites par l'appelant** (`GridColumn` : genre, valeur, texte, lecture d'une saisie, cellule modifiable ou raison du refus, bande d'en-tête, choix, agrégat, éditeur ou rendu propre). La grille ne connaît ni entité ni store.
- **Écriture** : la grille n'écrit jamais. Chaque geste (saisie, collage de N cellules, recopie, effacement, couper, case cochée) émet **un** `EditBatch` vers `onEdit` ; la vue qui l'héberge l'envoie à un cas d'usage (`application/records/cell-edits.ts` : une transaction, une entrée d'historique) et répond par les cellules refusées avec leur raison. La grille affiche un compte rendu groupé (« N cellules : raison »), sans plafond (R-SMX-60..62 sans leurs limites).
- **État de vue contrôlé** : `GridViewState` (ordre, largeur, masquage et figeage des colonnes, tri, filtres, regroupement, groupes repliés, sous-totaux, lignes figées, densité) est une valeur JSON passée en propriété et rendue par `onViewStateChange` ; `sanitizeViewState` rend sûr un état enregistré (colonnes inconnues retirées et signalées). Les vues enregistrées (§ 8 bis D) s'appuient dessus.
- **Commandes** : les gestes de la grille sont des commandes du registre (`grid.copy`, `grid.paste`, `grid.fillDown`, `grid.exportXlsx`…) qui agissent sur la grille active ; le menu contextuel et la palette les lisent là.
- **Export** : la grille remet le tableau affiché (`SheetTable` : colonnes typées, lignes de groupe et sous-totaux, colonnes et lignes figées) ; `application/tables` l'écrit en CSV (RFC 4180, séparateur de la langue) ou le confie au port `SheetWriter`, réalisé par `infrastructure/xlsx` (classeur minimal : texte en ligne, dates en numéros de série, styles, volets figés, filtre automatique, plan).
- **Modules purs** (testés sous Node) : `selection`, `keyboard`, `clipboard`, `clipboard-html`, `fill`, `fill-plan`, `sort`, `filter`, `find`, `grouping`, `aggregate`, `layout`, `view-state`, `edits`, `report`, `export`.

Mesure (Playwright, `npm run smoke:grid`, Chromium sans carte graphique, 1440 × 900) sur 50 000 lignes × 200 colonnes : affichage en 35 à 50 ms ; environ 550 à 720 cellules dans le DOM quel que soit le défilement ; défilement vertical de 15 lignes par image : image médiane 18 à 20 ms, 95ᵉ centile 26 à 33 ms ; défilement horizontal de 180 px par image : médiane 21 à 22 ms, 95ᵉ centile 31 à 35 ms ; Ctrl+Fin en 60 à 80 ms ; deux tris de 50 000 lignes en 0,25 à 0,35 s. Banc d'essai : `#/dev/grid`.

### 9.2 Décision 12 — personnalisation par utilisateur

- **Profil** (`_user`, entité du noyau) : nom, initiales, couleur. Il est demandé au premier lancement et se modifie dans Préférences > Profil. Le poste retient quel profil il utilise (`jalons.profile`) ; le menu du profil, dans la barre du haut, en change : l'espace est rouvert pour l'autre profil. C'est le remplaçant local des comptes qu'un serveur fournira. Les tampons d'audit portent le **nom** du profil, les données personnelles sont rangées sous son **identifiant** (réglages `u:<id>:<clé>`, propriétaire d'une vue).
- **Vues enregistrées** (`_savedView`, entité du noyau) : propriétaire, portée `personal` / `shared`, clé de l'écran (`grid:<entité>@<champ parent>`), nom, **état opaque** que l'écran sérialise lui-même (la grille y met son `GridViewState` ; un rapport ou un Gantt y mettront le leur), drapeau « défaut de l'équipe ». Le défaut personnel est un réglage de l'utilisateur (`views.defaults`). La vue affichée est gardée par écran et par profil sur le poste, hors historique ; l'état en cours de modification vit en mémoire, comparé à la vue appliquée pour afficher « (modifié) ». Règles pures dans `domain/personal/saved-views`, cas d'usage dans `application/personal/saved-views`, composant `ui/kit/ViewSwitcher` (menu + fenêtre de gestion), branché dans la liste générique par `ui/views/records/GridViews`.
- **Préférences** : ce sont des `SettingDef` de portée `user` déclarés par le noyau (`domain/model/preferences`), ajoutés à ceux du pack. L'écran Préférences et l'écran Réglages de l'espace sont **générés** par le même composant (`ui/kit/SettingsForm` : groupes, recherche, éditeur selon le type, « Rétablir le défaut »). La coquille applique les préférences à chaque changement (thème, densité, notes, raccourcis ; la langue rouvre l'espace). Les formats de date et de nombre arrivent aux composants par le contexte du kit ; la saisie accepte toujours l'ISO.
- **Raccourcis** : `application/personal/shortcuts` pose sur le registre de commandes les raccourcis du pack puis ceux de l'utilisateur ; un raccourci déjà pris est signalé avec la commande qui le porte, « l'attribuer » le lui retire.
- **Tableau de bord** : un type de widget est un greffon (`plugins.widgets`) ; une disposition est une liste ordonnée de widgets (largeur sur 12 colonnes, hauteur en rangées) placée en flux sur une grille CSS. Disposition de l'utilisateur (réglage), sinon celle que l'espace livre (surcharge du pack, « En faire le défaut de tous »), sinon celle du noyau. Les widgets livrés lisent les définitions (statut = liste à rôles, échéance = champ date, responsable = référence vers une personne) : aucun nom d'entité métier.
- **Configuration de l'espace** : listes de valeurs, champs personnalisés (avec le nombre d'enregistrements touchés), agencement des formulaires (`overrides.entities[e].formLayout`, et par utilisateur si le réglage `forms.userLayouts` l'autorise), libellés, et **fichier de configuration** (`jalons-config` v1 : surcharges du pack, valeurs de listes, réglages de l'espace, sans aucune donnée) à charger dans un autre espace du même pack ; le chargement est un seul geste annulable.
