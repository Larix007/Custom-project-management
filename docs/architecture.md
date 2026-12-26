# Architecture — Jalons

Application générique de gestion de projet, pilotée par la configuration. Elle doit
offrir **toutes** les fonctionnalités, règles et configurations du Tracker v2
(Excel/VBA), sans rien coder de propre au Tracker dans le moteur : ce qui est
propre au Tracker est livré comme **pack de configuration**.

Sources des exigences :

- `docs/tracker-v2/inventaire/` — inventaire détaillé (entrées `F-*`, `R-*`, `C-*`) ; **fait foi** sur le comportement attendu. Quand l'inventaire est incomplet ou incertain, le code VBA du dépôt `tracker-v2` (et ses tests `src/tests`) fait foi.
- `docs/tracker-v2/condenses/` — résumé par sous-système, lisible en une fois.
- Maquettes : canevas « Maquettes – Gestion de projet (POC) » (langage visuel repris au § 7).

Documents voisins : `README.md` (ouvrir, construire, tester, état de la parité), `docs/etendre.md` (recettes pas à pas), `docs/parite/` (matrice et remplacements), `docs/guide-utilisateur.md` (aide intégrée du pack Tracker, produite par `tools/guide.mjs`).

## 1. Contraintes

| Contrainte | Conséquence |
|---|---|
| POC autoporté dans **un seul fichier HTML**, ouvert en local (`file://`) | Build qui inline JS et CSS ; aucune requête réseau (politique de sécurité du contenu `default-src 'none'` posée par le build, contrôlée par `tools/smoke-offline.mjs`) ; stockage IndexedDB + export/import de fichier |
| Extensible vers un serveur | Toute persistance passe par des ports (`StorageGateway` / `StorageAdapter`, `RestorePointStorage`, `DocumentGateway`) ; le cœur ne connaît ni le DOM ni IndexedDB |
| Ajout de fonctionnalités facile, maintenance simple | Un dossier par fonctionnalité ; règles en fonctions pures testées ; registre de commandes ; aucune dépendance entre fonctionnalités hors des dossiers partagés du noyau |
| Tout configurable et « templatable » | Schéma, listes, types, gabarits, règles, vues, libellés et seuils sont des **données** (pack + réglages), éditables dans l'application |

## 2. Pile technique

- **TypeScript** strict, modules ES. **Preact** pour l'interface. **esbuild** pour le bundle. **Vitest** pour les tests. **Playwright** pour les parcours de bout en bout sur le fichier construit (`tools/smoke*.mjs`).
- Dépendances d'exécution limitées à : `preact`, `fflate` (lecture/écriture de `.xlsx` et archives). Rien d'autre sans décision notée au § 9.
- Commandes :

| Commande | Effet |
|---|---|
| `npm run build` | `dist/jalons.html`, fichier unique (`tools/build.mjs`) |
| `npm test` | tous les tests Vitest (`tests/`) |
| `npm run check` | `tsc --noEmit` + tests + build |
| `npm run smoke` | les parcours Playwright sur `dist/jalons.html` ouvert en `file://`, dont `tools/smoke-offline.mjs` (deux packs, deux langues, aucune requête, aucune erreur de console) |
| `npm run parity` | contrôle de la matrice de parité (`tools/parity.mjs check`) |
| `npm run parity:mark`, `node tools/manual-crosswalk.mjs` | statuts de la matrice d'après les citations ; entrées du manuel d'après celles qui les portent |
| `node tools/guide.mjs` | `docs/guide-utilisateur.md` depuis les rubriques d'aide du pack Tracker |

## 3. Arborescence

Quatre anneaux (§ 8 bis C), dépendances vers l'intérieur seulement. Les dossiers ci-dessous sont ceux qui existent ; une nouvelle fonctionnalité ajoute sa tranche `domain/<x>`, `application/<x>`, `ui/views/<x>`.

```
src/
  domain/               règles pures ; ne dépend de rien (ni DOM, ni horloge, ni hasard, ni bibliothèque)
    model/              types : schéma, pack, enregistrements, lecture (Reader, Table, ListLookup), règles de store, entités du noyau, préférences
    util/               dates, nombres, décimal exact, argent (cents entiers), texte, identifiants, conditions
    data/               contraintes, vérification d'undo, règles de l'historique (conflits, fusion, groupes, compaction), suppression douce et restauration, valeur effective, index du schéma
    lists/              listes de valeurs, rôles sémantiques
    records/            lecture d'une saisie, validation, tri et arbre, références, politique d'une liste
    config/             pack effectif (pack livré + personnalisations), agencement des formulaires, fenêtres d'enregistrement (`form-windows`), libellés renommables, fichier de configuration, usage d'un champ
    personal/           ce que chaque utilisateur arrange (§ 8 bis D) : vues enregistrées, profils, disposition d'un tableau de bord, formats, onglets et favoris, données des widgets livrés
    work/               work items, types, lignes et niveaux, dépendances (`deps/`), sous-tâches, gabarits, sourcing, événements, lot de création
    planning/           calcul des dates (avant, arrière), marges, calendrier, baselines du planning
    checkpoints/        jalons dérivés et gates d'approbation
    budget/             grand livre mensuel, prévision et répartition au cent, périodes, devises, bons de commande, pivot
    documents/          fichiers, liens et quotes attachés aux enregistrements
    workspace/          format et compatibilité d'un instantané
    <fonctionnalité>/   agenda, archive, budget-adjust, budget-versions, comments, gantt, guide, help, imports, maintenance, matrix, outline, overview, projects, referentials, templates, variance
  application/          cas d'usage et ports ; dépend de domain
    ports/              interfaces : Store, stockage, points de restauration, horloge, identifiants, mémoire de l'appareil, fichiers, documents, hôte, tableaux, notifications, services du noyau, Environment
    commands/           registre de commandes, raccourcis
    plugins/            registres de greffons, parties de formulaire et de liste
    config/  lists/  records/  i18n/     services de configuration, de listes, gestes sur les enregistrements (dont l'écriture des cellules d'un geste de grille), textes
    tables/             export d'un tableau affiché : CSV, enregistrement d'un fichier XLSX ou CSV
    personal/           cas d'usage de la personnalisation : profils, vues enregistrées, préférences, éditeur de raccourcis, tableaux de bord
    work/  planning/  checkpoints/  budget/  documents/   tranches partagées : leurs règles sont installées sur le store à l'ouverture (`install*`), leurs cas d'usage servent plusieurs écrans
    history/            annuler / rétablir en commandes ; modèle du panneau d'historique (lignes, détail, filtres)
    workspace/          ouverture d'un workspace, session (démarrage, export, import, remise à zéro), sauvegarde, instantané, points de restauration, mise à niveau du schéma
    <fonctionnalité>/   agenda, archive, budget-adjust, budget-versions, comments, gantt, guide, help, imports, maintenance, matrix, outline, overview, projects, referentials, templates, variance
  infrastructure/       adaptateurs des ports ; dépend de application et domain
    store/              moteur en mémoire : transactions, journal (historique, fusion, groupes, point de contrôle), pas d'annulation, suppression douce, versions
    storage/            adaptateurs mémoire, IndexedDB, fichier ; codec `.jalons.json` ; stockage local de l'appareil ; points de restauration
    system/             horloge système, UUID
    browser/            mémoire de l'appareil (localStorage), fichiers (téléchargement, sélection), hôte (version du build, place restante, impression)
    documents/          fichiers joints (IndexedDB), archives `.zip`, lecture des tables d'un classeur
    xlsx/               lecture et écriture d'un classeur XLSX (fflate)
  ui/                   présentation (Preact) ; dépend de application et domain, jamais de infrastructure
    kit/                composants génériques (grille `grid/`, formulaire généré `form/`, tiroir, menu, sélecteur de vues, réglages générés…) ; ne connaît aucun écran
    shell/              coquille : rail, barre, onglets, palette, panneau d'historique, points de restauration, premier lancement ; ne connaît aucune vue
    views/<vue>/        une vue = un dossier avec son `register.ts` (27 dossiers : agenda, archive, budget, budget-adjust, budget-versions, checkpoints, comments, configuration, dashboard, documents, gantt, guide, help, imports, maintenance, matrix, outline, overview, planning, preferences, projects, records, referentials, settings, templates, variance, work)
  packs/                données de configuration ; n'importent que les types de domain
    generic/            pack par défaut (français) : projets, phases, tâches récursives, gates d'approbation, budget, documents
    tracker/            pack Tracker v2 (anglais) : `entities/`, `lists.ts`, `settings.ts`, `seeds/`, `features/`, `help/`, `labels.ts`
  main.tsx              racine de composition : seul fichier qui assemble adaptateurs, greffons, packs et interface
tests/                  même arborescence que src (domain, application, infrastructure, ui, packs, tools) ; `manual/` = correspondance du manuel ; `support/` = jeux d'essai
tools/                  build.mjs, parity.mjs, manual-crosswalk.mjs, guide.mjs, smoke*.mjs (parcours Playwright ; smoke-kit.mjs = ce qu'ils partagent)
```

Règles de dépendance, vérifiées par **un seul test** (`tests/architecture.test.ts`) qui lit les imports de tous les fichiers de `src/` :

- Sens des anneaux : `domain` → rien ; `application` → `domain` ; `infrastructure` → `application`, `domain` ; `ui` → `application`, `domain` ; `packs` → types de `domain` (`import type`) ; `main.tsx` → tout, et personne n'importe `main.tsx`.
- Une fonctionnalité n'importe pas une autre fonctionnalité. Seuls les dossiers **partagés** (le noyau), listés dans le test, sont importables par tous : `domain/{model,util,data,lists,records,config,personal,work,planning,checkpoints,budget,documents}`, `application/{ports,commands,i18n,lists,records,config,plugins,tables,personal,work,planning,checkpoints,budget,documents}`, `ui/kit`, `ui/shell`, `ui/views/records` (liste et tiroir génériques). Les dossiers partagés ont eux-mêmes un ordre (ex. `model` ← `util` ← `data` ← `records` ← `work` ← `planning`), écrit dans le test (`KERNEL`). `workspace` et `history` sont des fonctionnalités ; seule la coquille (`ui/shell`), qui héberge l'application, appelle leurs cas d'usage.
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
| **Entité** (`EntityDef`) | table d'enregistrements à champs déclarés, clé métier, politique de retrait | `project`, `part`, `supplier`, `employee`, `transition`, `activity`, `task`, `budgetEntry`… (37 tables) | `project`, `phase`, `workItem`, `gate`, `person`… (15 tables) |
| **Niveau** (`LevelDef`) | étage de conteneurs qui portent des work items | `PROJECT`, `TRANSITION` (« PN Level ») | `project` |
| **Ligne** | un conteneur d'un niveau (projet, PN Level) | Project ; Project × Part | Project |
| **Type de work item** | entrée de catalogue : niveau, phase, défauts, prédécesseurs, gabarit de sous-tâches | 76 Activity Types | optionnel (tâches libres) |
| **Phase** (`stage`) | groupe coloré et ordonné de types ; peut porter des dates et un gate de sortie | 5 Stages | phases du cycle de vie |
| **Work item** | tâche typée ou libre, datée par sa fin, durée = lead time ; surcharge les défauts de son type | Activity | tâche |
| **Sous-tâche** | enfant d'un work item ; profondeur maximale configurable | Task (profondeur 1) | récursif |
| **Jalon / Gate** | point de contrôle : `derived` (état calculé depuis des types requis) ou `approval` (critères, approbateurs, décision) | Milestones (dérivés) | gates d'approbation |
| **Gabarit** | modèle de jalons, modèle de génération de work items (avec variantes), gabarit de projet | Milestone Template, Phase Template | modèles de phase et de projet |
| **Liste de valeurs** | choix à valeurs actives/inactives, chaque valeur porte des **rôles sémantiques** | statuts, types de projet… (35 listes) | idem (13 listes) |
| **Scénario budgétaire** | nature d'écriture mensuelle | BASELINE, FORECAST, ACTUAL | plan, prévision, réel |
| **Vue** | grille, arbre, matrice, Gantt, pivot, rapport… : définie par configuration, avec vues enregistrées | Project Schedule, PN Level Schedule, Budget… (12 vues) | Tâches, Gantt, WBS… (14 vues) |
| **Profil d'import** | lecture d'un fichier tabulaire vers des entités, avec aperçu de plan | WATS, devis ECE (assistant) ; le classeur Tracker (v1, v2) se reprend par l'archive | tâches, écritures de budget (CSV, XLSX, collage, JSON) |

Principes :

1. **Références par identifiant** (UUID). Les clés naturelles du Tracker (`PROJECT|PART||TYPE`, type par nom) sont résolues à l'import et recalculées à l'export.
2. **Rôles sémantiques** au lieu de valeurs en dur : une règle teste `hasRole(status, 'closed')`, jamais `status === 'COMPLETED'`. Rôles de base : `open`, `closed`, `done`, `cancelled`, `blocked`, `reopen-target`, `default`, `archivable`, `out-of-budget`, `reserved`.
3. **« Vide = suit le défaut »** : la valeur stockée et la valeur effective sont distinctes (`effective(record, field)` remonte work item → élément de gabarit → type → réglage).
4. **Vide ≠ zéro** pour les montants : `null` et `0` sont deux valeurs.
5. **Argent en cents entiers** ; taux de change en décimal exact (BigInt à 10 décimales). Aucun flottant dans un calcul de montant.
6. **Un geste = une entrée d'historique**, annulable et rétablissable ; un cas d'usage fait de plusieurs transactions les regroupe (`store.group`). Seul un geste qui détruit une ressource externe est non annulable : sa commande le déclare (`irreversible`) et le dit avant de s'exécuter.
7. **Suppression douce** en cascade sous un identifiant de lot ; restauration par lot ; unicité « parmi les vivants » ou « supprimés compris » selon l'entité.
8. **Lecture seule transversale** : toute commande déclare `writes` ; le motif de lecture seule est affiché.
9. **Les messages du Tracker sont repris tels quels** (anglais) dans le pack Tracker ; l'interface générique est en français et en anglais (`t(key)`), le pack choisit la langue de départ, l'utilisateur la sienne (préférence `ui.language`), et le pack peut surcharger tout libellé.

## 5. Contrats du cœur

Les signatures exactes vivent dans `src/domain/model/` (types) et `src/application/ports/` (ports) ; voici ce qu'elles garantissent.

### 5.1 Schéma et pack (`domain/model/schema.ts`, `pack.ts`)

```ts
type FieldKind = 'text'|'longtext'|'code'|'integer'|'number'|'money'|'percent'|'date'|'month'|'bool'|'list'|'multilist'|'ref'|'multiref'|'color'|'timestamp'|'user'|'json';
interface FieldDef { key: string; label: string; kind: FieldKind; list?: string; ref?: string; required?: boolean;
  unique?: 'live'|'all'; normalize?: 'code'|'number'|'listKey'|'text'|'none'; default?: unknown; emptyMeans?: unknown;
  inherit?: InheritStep[] /* d'où vient la valeur effective d'un champ vide */; readOnly?: boolean;
  derived?: string /* nom d'un calcul enregistré */; group?: string; custom?: boolean; help?: string; min?: number; max?: number;
  onTargetRemoved?: 'restrict'|'clear'|'cascade'; export?: { column: string; type: string } /* contrat d'export */;
  options?: Record<string, unknown> /* lu par une fonctionnalité ou une vue */ }
interface EntityDef { key: string; label: string; labelPlural: string; fields: FieldDef[]; businessKey?: string[];
  uniques?: UniqueConstraint[]; parent?: ParentLink | ParentLink[]; removal: 'soft'|'deactivate'|'hard'; undo: boolean;
  idSpec?: IdSpec; class?: 'work'|'reference'|'system'; titleField?: string; archiveScope?: string; exportTable?: string;
  options?: Record<string, unknown> }
interface ViewDef { id: string; label: string; kind: string /* une sorte de vue enregistrée : 'grid', 'tree', 'gantt'… */;
  scope?: 'project'|'workspace'; entity?: string; level?: string; columns?: ViewColumn[]; filters?: Condition[]; sort?: SortSpec[];
  groupBy?: string[]; toolbar?: string[]; contextMenu?: string[] /* identifiants de commandes */; order?: number; options?: Record<string, unknown> }
interface ConfigPack { id: string; version: number; locale: 'fr'|'en'; labels: Record<string,string>;
  entities: EntityDef[]; levels: LevelDef[]; lists: ListDef[]; settings: SettingDef[]; seeds: Record<string, unknown[]>;
  views: ViewDef[]; commands?: CommandOverride[]; importProfiles: ImportProfile[]; updates: PackUpdate[];
  features: Record<string, unknown> /* options par fonctionnalité : work, planning, budget, matrix, forms, imports, shell, help… */;
  translations?: Partial<Record<'fr'|'en', PackTranslation>> /* les libellés du pack dans l'autre langue */ }
```

Le pack est une **donnée sérialisable** (JSON). L'utilisateur le modifie dans l'application (entités, champs personnalisés, listes et enchaînement de leurs valeurs, types, gabarits, vues et onglets, libellés, agencement des formulaires, options des fonctionnalités) ; les modifications sont stockées dans le workspace (`WorkspaceOverrides`, appliquées par `domain/config/effective-pack.ts`) et priment sur le pack livré. Une mise à jour de pack (`PackUpdate`, opérations déclaratives idempotentes) n'écrase jamais une valeur modifiée par l'utilisateur (règle du Tracker, R-APP-57..61).

Chaque fonctionnalité lit ses options sous **son** nom dans `features` et les valide à la lecture (`read…Options`, `domain/<x>/options.ts`) ; le schéma de ces options, quand elle le déclare (`domain/<x>/option-schema.ts`), sert à générer leur éditeur. Un pack qui ne déclare pas une fonctionnalité ne l'a pas, et ses commandes ne sont offertes nulle part (§ 5.2, « commandes sans objet »). Les profils d'import vivent dans `features.imports.profiles` (`domain/imports/profile.ts`, modifiables dans l'application) ; le champ `importProfiles` du pack, hérité de la première version du contrat, est laissé vide par les deux packs livrés.

### 5.2 Store (port `application/ports/store.ts`, moteur `infrastructure/store/`)

```ts
interface Store {
  table<T extends Rec>(entity: string): Table<T>;          // lecture : get(id), all({ includeDeleted }), where(pred), byKey(...)
  tx<R>(gesture: GestureInfo, fn: (w: Writer) => R): R;     // atomique ; rollback complet si fn lève ; une entrée d'undo
  tryTx<R>(gesture: GestureInfo, fn: (w: Writer) => R): Result<R>;   // le refus métier est rendu comme une valeur
  probe(fn: (w: Writer) => void): Refusal | null;            // à blanc : les mêmes règles, rien d'écrit, rien dans l'historique ; le refus, sinon null
  group<R>(gesture: GestureInfo, fn: () => R): R;           // plusieurs transactions (même asynchrones) = une entrée d'historique
  undo(): UndoResult; redo(): UndoResult; undoStack(): GestureInfo[]; redoStack(): GestureInfo[];
  undoTo(id: string, o?: { inclusive?: boolean }): UndoResult;   // « annuler jusqu'ici » / « revenir à ce point », atomique
  undoOnly(id: string, o?: { cascade?: boolean }): UndoResult;   // une entrée isolée ; refus nommant les gestes en conflit
  redoOnly(id: string, o?: { cascade?: boolean }): UndoResult;
  exportHistory(): History; loadHistory(h?: History): void;      // enregistré avec le workspace
  softDelete(entity: string, ids: string[], gesture: GestureInfo): DeleteReport;   // cascade, lot
  restore(target: string | { entity: string; id: string }, gesture?: GestureInfo): RestoreReport;
  readOnly(): { on: boolean; reason?: string };
  subscribe(fn: (change: ChangeSet) => void): () => void;   // invalidation des vues et des caches
  version(entity: string, id: string): number;              // verrou optimiste
  addRule(rule: StoreRule): () => void;                     // règle métier d'une tranche, exécutée dans chaque transaction
  registerDerivation(name: string, fn: Derivation): void;   // calcul d'un champ `derived`
}
interface Rec { id: string; _v: number; _deletedBatch?: string; _deletedOn?: string; _deletedBy?: string;
  createdOn?: string; createdBy?: string; updatedOn?: string; updatedBy?: string; [k: string]: unknown }
```

- Le reste de l'application ne connaît que le port `Store` ; le moteur en mémoire est créé par la `StoreFactory` que fournit `main.tsx`.
- Les contraintes (unicité, requis, références) sont vérifiées **dans la transaction** ; un refus est une `Refusal` (message + code), pas une exception technique. Les règles elles-mêmes (contraintes, vérification d'undo, suppression douce, restauration) sont des fonctions pures de `domain/data/`, que le moteur appelle à travers une interface étroite (`ConstraintHost`, `RuleHost`).
- **Règles des tranches** : à l'ouverture d'un workspace (`application/workspace/open.ts`), les tranches partagées posent leurs règles sur le store (`installWork`, `installPlanning`, `installCheckpoints`, `installBudget`, `installDocuments`, et les gardes du noyau `installInUseGuard`, `installPlacement`, `installStoredForm`) par `store.addRule` et `store.registerDerivation`. Une règle court dans **chaque** transaction : le formulaire, la grille, un collage et un import passent donc par la même fonction (§ 8 bis C).
- **Historique** (§ 8 bis A) : sans limite de nombre de gestes par défaut (le réglage `history.limit` en fixe une), mais borné en **taille** : au-delà de `history.maxChanges` modifications d'enregistrements gardées (20 000 par défaut, `0` = sans limite), les gestes les plus anciens sont compactés en un point de contrôle, jusqu'aux quatre cinquièmes de la taille (règle pure `compactedToWeight` de `domain/data/history.ts`) ; le geste le plus récent reste toujours annulable et les données ne bougent pas. Sans cette borne, l'instantané enregistré grossirait à chaque geste. Il est enregistré dans l'instantané et retrouvé au rechargement. Toute écriture y entre : enregistrements de toutes les entités (`undo: false` est réservé aux tables techniques qu'aucun geste n'écrit), métadonnées de configuration écrites dans une transaction (`Writer.setMeta` : surcharges du pack, champs personnalisés), amorçage et mises à jour de pack (entrées `system`, que Ctrl+Z enjambe). Les éditions rapides d'une même cellule fusionnent (`history.coalesceSeconds`).
- **Gestes d'affichage** (§ 8 bis A) : l'arrangement d'un tableau (tri, filtre, colonnes masquées, déplacées, redimensionnées ou figées, regroupement, vue enregistrée appliquée) n'est pas une donnée de l'espace et n'entre pas dans l'historique du magasin ; `ui/shell/view-history.ts` le garde par écran affiché et le place parmi les gestes de données par une ancre (le dernier geste de données au moment de l'arrangement) : Ctrl+Z annule d'abord ce qui a été fait en dernier, donnée ou arrangement, Ctrl+Y le refait dans le même ordre. Un écran quitté emporte ses arrangements.
- **Commandes sans objet** : une commande déclare `available()` quand elle porte sur quelque chose que le pack peut ne pas avoir (devises, bons de commande, guide, modèles) ; tant que c'est faux, elle n'est offerte nulle part (menus, palette, raccourcis, touches). `enabled()` reste réservé à ce que l'utilisateur peut débloquer, et sa raison dit quoi faire d'abord, jamais le libellé de la commande.
- L'undo est refusé si un enregistrement touché a changé depuis (R-APP-24). Hors ordre (`undoOnly`), il est en plus refusé quand un geste postérieur a écrit les mêmes champs du même enregistrement, l'a créé, supprimé ou restauré, ou pointe vers un enregistrement que le geste a créé : les gestes en conflit sont rendus (`blockers`) et `cascade` les annule avec lui, en une transaction. Ces règles sont les fonctions pures de `domain/data/history.ts`.
- **Points de restauration** (`application/workspace/restore-points.ts`, port `RestorePointStorage`) : importer un fichier par-dessus le workspace, en démarrer un autre, en restaurer un, remettre les données à zéro ou convertir le workspace à un schéma plus récent met d'abord le workspace entier de côté ; s'y ajoute la sauvegarde automatique du jour. La liste « Points de restauration » le ramène (réglage `history.restorePoints`).
- `StorageAdapter { load(): Promise<Snapshot|null>; save(s: Snapshot, changes: ChangeSet): Promise<void>; clear(): Promise<void> }` (`application/ports/storage.ts`) ; adaptateurs dans `infrastructure/storage/adapters.ts` : mémoire (tests, repli), IndexedDB (local), fichier `.jalons.json`. Le `StorageGateway` l'ouvre : `open(): Promise<{ storage: WorkspaceStorage; stored: Snapshot | null }>`, où `storage = { adapter, durable }` dit où est gardé le workspace de l'appareil et s'il est durable, et `stored` est l'instantané déjà lu (`null` : rien d'enregistré). Un enregistrement refusé par l'adaptateur n'est pas perdu : `application/workspace/persist.ts` le retente seul (5 s, puis le double à chaque échec, 1 min au plus) avec ce qui a été fait depuis, la barre du haut dit « Non enregistré » avec la raison rendue par l'adaptateur et enregistre au clic, une note le dit une fois, et quitter la page pendant qu'un travail n'est pas enregistré est demandé d'abord ; un chargement refusé offre « Réessayer ». Aucun code ne teste la classe d'un adaptateur : tout passe par le port. Un adaptateur HTTP se branche ici (§ 10.4).

### 5.3 Commandes (`application/commands/`)

```ts
interface Command { id: string; label: string | ((ctx: Ctx) => string); writes: boolean; undoable?: boolean;
  irreversible?(ctx: Ctx): string /* ce qui sera perdu, dit et confirmé avant */;
  shortcut?: string; group?: string; views?: string[]; hidden?: boolean; overDialog?: boolean;
  available?(): boolean /* faux : offerte nulle part */; enabled?(ctx: Ctx): true | string /* raison du grisé */;
  run(ctx: Ctx): void | Promise<void> }
interface Ctx { services: Services; view?: string; project?: string; selection?: { entity: string; ids: string[] }; args?: Record<string, unknown> }
```

Barres d'outils, menus contextuels, palette (`Ctrl K`), « Toutes les commandes » et raccourcis lisent le même registre. Une vue déclare ses menus par des listes d'identifiants de commandes (`ViewDef.toolbar`, `contextMenu`) ; le pack dessine sa **surface de commandes** (les onglets et groupes du ruban du Tracker, un petit menu pour le pack générique) dans `features.shell.surface` (`domain/maintenance/surface.ts`) : chaque contrôle nomme une commande, une vue ou une liste. Un test (`tests/packs/shell-surface.test.ts`) refuse un contrôle qui ne mène nulle part.

### 5.4 Règles et cas d'usage

Chaque fonctionnalité exporte des **fonctions pures** dans `domain/<x>` (entrées → sorties, sans store) pour les calculs, et des **cas d'usage** minces dans `application/<x>` qui lisent le store par son port, appellent les fonctions pures et écrivent dans une transaction. Les fonctions pures portent en commentaire les identifiants d'inventaire qu'elles réalisent (`// R-PLN-06, R-PLN-08`), ce qui permet la traçabilité (§ 8).

Les textes du moteur sont en anglais et en français (`application/<x>/texts.ts`, enregistrés dans le service `i18n` du workspace) ; un refus porte un code et ses paramètres, et le pack peut le redire dans ses mots (`labels`, messages d'une fonctionnalité) : c'est ainsi que le pack Tracker reprend le libellé exact du Tracker sans qu'aucune phrase du Tracker ne soit dans le moteur.

### 5.5 Ports et racine de composition

```ts
interface Environment { clock: Clock; newId: IdGenerator; createStore: StoreFactory; storage: StorageGateway;
  restorePoints: RestorePointStorage; snapshots: SnapshotCodec; files: FileGateway; sheets: SheetWriter; memory: DeviceMemory;
  host?: HostGateway /* version du build, place restante, minuterie, impression */;
  documents?: DocumentGateway /* fichiers joints, archives, classeurs lus */ }
```

| Port (`application/ports/`) | Ce qu'il abstrait | Adaptateur livré (`infrastructure/`) |
|---|---|---|
| `Store`, `StoreFactory` (`store.ts`) | dépôt des enregistrements, transactions, historique | `store/store.ts` (`createStore`, moteur en mémoire) |
| `StorageGateway`, `StorageAdapter`, `SnapshotCodec` (`storage.ts`) | où l'instantané du workspace est lu et écrit ; texte d'un fichier d'espace | `storage/local-storage.ts` (IndexedDB, repli mémoire), `storage/adapters.ts`, `storage/snapshot-codec.ts` |
| `RestorePointStorage` (`storage.ts`) | les points de restauration, à côté du workspace | `storage/restore-points.ts` |
| `Clock`, `IdGenerator`, `UserProvider`, `DeviceMemory` (`system.ts`) | l'instant, les identifiants, ce que le poste retient (profil en cours, vue affichée) | `system/clock.ts`, `system/uuid.ts`, `browser/device-memory.ts` |
| `FileGateway` (`files.ts`) | enregistrer un texte ou des octets, choisir un fichier | `browser/files.ts` |
| `SheetWriter` (`tables.ts`) | écrire un tableau affiché en classeur | `xlsx/writer.ts` |
| `DocumentGateway`, `AttachmentStorage`, `BundleCodec` (`attachments.ts`) | fichiers joints, archives de projet, tables d'un classeur lu | `documents/gateway.ts`, `attachment-storage.ts`, `bundles.ts`, `workbook-tables.ts` |
| `HostGateway` (`host.ts`) | version et date du build, place restante du stockage, minuterie, impression | `browser/host.ts` |
| `Notifications` (`notifications.ts`) | les messages à l'utilisateur | le notifieur du kit (`ui/kit/notify.tsx`) |
| `KernelServices`, `ConfigService`, `SettingsService`, `ListService`, `I18n` (`services.ts`) | les services du noyau tels que les cas d'usage les voient | `application/config`, `lists`, `i18n` |

`src/main.tsx` construit l'`Environment` avec les adaptateurs du navigateur et le passe à l'interface ; les cas d'usage de `application/workspace/` (`bootWorkspace`, `exportWorkspace`, `readWorkspaceFile`, `replaceWorkspace`, `forgetWorkspace`) le reçoivent en paramètre. Les tests passent un environnement en mémoire (`tests/support/workspace.ts`). Le lecteur de classeurs est un adaptateur : `main.tsx` le branche dans le registre `importReaders` sous `xlsx`.

### 5.6 Greffons (`application/plugins/`)

```ts
interface Registry<T> { register(id: string, item: T): () => void; get(id: string): T | undefined; has(id: string): boolean;
  ids(): string[]; entries(): [string, T][]; values(): T[] }
```

Un jeu de registres par application (aucun état global), créé par `createPlugins()` ; un identifiant enregistré deux fois est une erreur de programmation.

| Registre | Clé | Ce qu'on y branche |
|---|---|---|
| `views` | `ViewDef.kind` | ce qui dessine une sorte de vue. Livrées : `grid`, `tree`, `matrix`, `gantt`, `agenda`, `checkpoints`, `gates`, `wbs`, `dashboard`, `pivot`, `report`, `documents` |
| `pages` | page de la coquille | `projects`, `dashboard`, `templates`, `settings`, `preferences`, `configuration`, `referentials`, `dev` |
| `overlays` | libre | ce qui se dessine au-dessus de toute page : tiroir d'enregistrement, fenêtres d'une fonctionnalité, aide, historique, menu « Toutes les commandes » |
| `projectStrips` | libre | bandeaux sous l'en-tête d'un projet (cycle de vie, gates) |
| `commands` | fonctionnalité | source de commandes `(app) => Command[]`, relue à chaque ouverture d'un workspace |
| `widgets` | type de widget | widgets du tableau de bord (titre, composant, taille de départ, portée accueil / projet) |
| `recordPanels` | libre | onglets ajoutés au tiroir d'un enregistrement (dépendances, budget, fichier, commentaires, historique) ; chacun dit à quels enregistrements il s'applique et ce qu'il compte |
| `formParts`, `listParts` | nom cité par `features.forms` | ce qu'une fonctionnalité branche dans la fenêtre d'un enregistrement et dans ses listes : recalcul à la sortie d'un champ, choix offerts, verrous, lignes calculées, enregistrement arbitré ; texte d'une colonne calculée |
| `deletionWarnings` | fonctionnalité | phrases ajoutées à la confirmation d'une suppression, quel que soit l'écran (R-SCH-62) |
| `fieldLocks` | fonctionnalité | champs qu'une fonctionnalité calcule elle-même : verrouillés avec leur raison partout où l'enregistrement s'édite (R-BUD-87) |
| `saveReports` | fonctionnalité | ce qui est dit après l'écriture d'un geste, quel que soit l'écran (R-BUD-88) |
| `writeQuestions` | fonctionnalité | la question qu'une fonctionnalité pose AVANT l'écriture d'un enregistrement, quel que soit l'écran qui écrit : formulaire, cellule de la grille, bloc collé (R-BUD-87) ; la même question sur le même enregistrement n'est posée qu'une fois |
| `writeTakeovers` | fonctionnalité | les écritures qu'une fonctionnalité enregistre elle-même après la réponse de l'utilisateur, au lieu de l'écriture ordinaire (changement de niveau d'un type et sort de ses activités) |
| `listSources` | nom cité par `list.source` d'une étape du guide | liste dérivée des enregistrements d'une fonctionnalité, demandée par son nom par un autre écran (R-CFG-45 : les fichiers ECE déjà importés) |
| `demoSteps` | nom cité par la démonstration du pack | ce qu'une fonctionnalité fait une fois la démonstration chargée, dans le même geste |
| `optionSchemas` | clé de `features` | le schéma des options d'une fonctionnalité, dont l'éditeur de Configuration > Options est généré |
| `importReaders` | `handler` d'un profil, sinon format | lecture d'un fichier source en tables : `csv`, `tsv`, `paste`, `json` (textes), `xlsx` (adaptateur) |
| `fieldKinds` | `FieldDef.kind` | lecture et écriture d'un type de champ ajouté ; les dix-huit types livrés sont dans le noyau (`domain/records/entry.ts`) |
| `derivations` | `FieldDef.derived` | calcul d'un champ dérivé apporté par un greffon ; ceux des tranches partagées sont posés par leur `install*` |
| `updateHandlers` | opération `custom` d'un `PackUpdate` | procédure d'une mise à jour de pack |

La **fenêtre d'un enregistrement** est UN moteur (le tiroir et le formulaire généré) que le pack configure dans `features.forms` (`src/domain/config/form-windows.ts`) : par entité, les titres selon le mode, les cadres et les vues du formulaire, les champs verrouillés (à la création depuis une cellule, à la modification, selon les saisies), les sections ajoutées entre les cadres (lignes d'une *form part*, liste de ce que l'enregistrement contient, boutons de commandes), la création « un enregistrement par valeur cochée », les libellés des gestes dans l'historique ; et les **fenêtres de liste** (`windows`) : la liste des enregistrements d'un parent, onglet du tiroir de ce parent, ouverte par la commande générée `window.<id>`. Sans `features.forms`, chaque fenêtre est le formulaire que l'entité décrit (pack générique).

Chaque dossier de vue exporte `register(plugins)` dans son `register.ts` ; `main.tsx` l'importe et l'ajoute à la liste `FEATURES`. La coquille ne nomme aucune vue : elle lit les registres, et une page ou une vue absente affiche « page non disponible ». **Retirer une vue** = supprimer son dossier et ses deux lignes dans `main.tsx` ; `tests/ui/views/removable.test.ts` le prouve en construisant réellement l'application sans chaque dossier (les 26 dossiers de vue hors `records`, qui est partagé).

## 6. Persistance et multi-utilisateur

- Local : un workspace = un instantané dans IndexedDB, sauvegardé après chaque transaction (anti-rebond), plus export/import `.jalons.json`. Les fichiers joints et les points de restauration sont gardés à côté, dans des bases IndexedDB distinctes. L'identité est un **profil local** (nom, initiales, couleur) choisi au premier lancement ; plusieurs profils partagent l'espace d'un poste (§ 9.2).
- Serveur (plus tard) : même `Store`, adaptateurs HTTP des ports de stockage, verrou optimiste par `_v`, contraintes d'unicité côté serveur, identité authentifiée, droits de clôture et d'approbation. La marche à suivre est au § 10.4 et dans `docs/etendre.md`.

## 7. Interface

Reprend les maquettes : rail (Projets, Tableau de bord, Modèles, Réglages), barre supérieure (sélecteur de projet, champ « Rechercher ou lancer une action » `Ctrl K`, état d'enregistrement, annuler / rétablir, historique, « Toutes les commandes », aide, « Créer », profil), onglets de vues par projet, bandeau du cycle de vie. Édition en place, ligne d'ajout en fin de liste, actions sur la ligne, détail en tiroir latéral, palette de commandes. Préférences, Configuration de l'espace et Référentiels sont des pages atteintes par le menu du profil, les réglages et la palette.

Jetons : police Inter (repli système) 13 px ; encre `#111318`, texte secondaire `#3F4550`, atténué `#636A76` ; fond `#F7F7F8`, surfaces `#FFFFFF`, filets `#E6E7EA` / `#F0F1F3`, bordure forte `#D3D6DB`, remplissage neutre `#EDEEF0` ; accent indigo `#4338CA` (foncé `#3730A3`, teinte `#EEF0FE`) ; vert `#17794A` (`#115C38`, `#E4F3EA`) ; orange `#B4530A` (`#8F3F06`, `#FCEFE2`) ; rayon 10 px (cartes), 6-8 px (contrôles) ; ombre seulement sur les couches flottantes. Les couleurs de phase et d'état viennent du pack. Thème clair et thème sombre par variables CSS (`ui/kit/tokens.css`), au choix de l'utilisateur.

Accessibilité : vrais éléments (`button`, `a`, `input`, `table`), navigation clavier dans les grilles, contraste 4,5:1, un état n'est jamais porté par la couleur seule.

## 8. Traçabilité et parité

- `docs/parite/matrice.csv` : une ligne par entrée d'inventaire (`id`, `kind`, `area`, `title`, `status` = `à faire` | `partiel` | `fait` | `amélioré` | `remplacé` | `sans objet`, `module`, `test`, `note`). Elle est tenue à jour par chaque lot de construction et contrôlée par `tools/parity.mjs` (qui vérifie aussi que chaque identifiant cité dans le code existe dans l'inventaire). Un `fait` a toujours un test qui cite l'identifiant ; une entrée ouverte dit dans sa note ce qui manque. Voir `docs/parite/README.md`.
- Les entrées du manuel (`MAN`) redisent celles des autres inventaires : `tests/manual/crosswalk-{f,r,c}.ts` dit lesquelles, `tools/manual-crosswalk.mjs` en déduit leur statut.
- Les tests VBA du Tracker (`tracker-v2/src/tests`) servent d'oracles : leurs cas sont portés en Vitest pour les calculs (dates, répartition, conversion, ajustements, écarts).
- « Remplacé » = comportement propre à Excel remplacé par son équivalent web ; « amélioré » = limite d'Excel levée (§ 8 bis A). Les deux sont décrits dans `docs/parite/remplacements.md`.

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

**Configuration maximale, depuis l'application** (tout est un geste annulable, écrit dans les surcharges de l'espace, exporté et importé avec le fichier de configuration) :

- **Entités** (`domain/config/design`, `application/config/design`, Configuration > Entités) : une entité se crée avec son champ titre et son lien au parent (`overrides.customEntities`), se renomme, se retire. Rattachée aux projets elle reçoit son onglet sur la grille partagée dans le même geste ; elle est une entité comme une autre pour les champs, les formulaires, les imports, les références. La retirer ne purge rien : ses fiches restent stockées et reviennent avec Annuler (le store refuse d'annuler un geste dont la table a disparu) ; une entité citée ailleurs ou qui porte des fiches se refuse en clair.
- **Vues et onglets** (Configuration > Vues et onglets) : une vue de toute sorte enregistrée par un greffon (`plugins.views`) se crée, se renomme dans la table, se déplace, se retire ; une vue livrée retirée ou changée revient telle que livrée ; ses options sont des valeurs typées.
- **Options des fonctions** : chaque fonction **déclare le schéma de ses options** (`domain/<fonction>/option-schema.ts`, enregistré dans `plugins.optionSchemas`) : types, bornes, choix, libellé et aide en français et en anglais (`domain/config/option-schema`). L'éditeur (Configuration > Options) est **généré** de ce schéma : nom et aide dans la langue de l'utilisateur, valeur refusée en clair hors bornes (saisie, collage et recopie passent par la même règle), listes dont on ajoute, déplace, retire les éléments (`domain/config/option-edit`), câblage du pack masqué par défaut. Le texte libre (JSON) n'existe que comme repli « avancé », soumis aux mêmes contrôles. `tests/domain/config/option-schema.test.ts` vérifie que les valeurs livrées des deux packs respectent les schémas et que chaque option déclarée existe.
- **Enchaînement des statuts** (`domain/lists/workflow`) : une liste de valeurs porte, en option, quelles valeurs peuvent suivre chaque valeur (`options.transitions`) ; la règle est appliquée par le store à toute écriture (formulaire, grille, collage, import). Rôles et couleurs se modifient dans la même table ; le dernier rôle sémantique d'une valeur **utilisée** par des fiches ne se retire pas, et la table montre combien de fiches portent chaque valeur.
- **Libellés bilingues des packs** (`domain/config/pack-labels`) : un pack est écrit dans UNE langue — sa formulation de référence, celle que ses tests vérifient (l'anglais exact du Tracker) — et porte la traduction de ses libellés (`ConfigPack.translations` : par texte source, ou par clé de libellé). `ConfigService.setLanguage` donne le pack tel que l'utilisateur le lit ; rien n'est stocké, les noms donnés par l'espace ne sont jamais traduits, les valeurs de liste stockées dans la formulation de référence se lisent dans la langue de l'utilisateur, et une colonne de fichier garde son libellé de référence parmi ses en-têtes. Un texte du moteur que le pack surcharge sans le traduire laisse la place au texte du moteur dans cette langue. `tests/packs/bilingual.test.ts` parcourt **chaque clé de libellé** des deux packs dans les deux langues.
- **Vocabulaire neutre** : aucune phrase du moteur ne porte un nom du Tracker ; les noms viennent des libellés d'entités, la formulation exacte du Tracker est une donnée du pack (`tests/architecture-vocabulary.test.ts`, liste de vocabulaire interdit).
- **Profil** : tout ce qui est personnel voyage avec le profil (`application/personal/profile-file`) — dupliquer, exporter, importer un profil, rétablir toutes ses préférences : un geste chacun. Les arrangements qu'une grille garde sans vue enregistrée restent sur le poste, sous le profil ; le fichier de profil les emporte.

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
| 10 | Historique : listes annuler / rétablir linéaires, sans plafond de gestes, bornées en taille par compaction (§ 5.2), enregistrées avec le workspace ; annulation hors ordre par détection de conflits (enregistrement + champ) ; pas d'option de pack « parité stricte Tracker » | § 8 bis A : le comportement amélioré est le comportement ; les règles du Tracker remplacées (10 gestes, tables et gestes exclus) sont consignées dans `docs/parite/remplacements.md` |
| 11 | Import, nouvel espace, restauration, remise à zéro et conversion de schéma protégés par des points de restauration (copie entière du workspace, hors de celui-ci), non par le journal des gestes | ces gestes remplacent le journal lui-même ; seule la suppression définitive d'un point est irréversible, et sa commande le dit avant |
| 12 | Personnalisation par utilisateur (§ 8 bis D) : profils locaux, vues enregistrées, préférences, tableaux de bord (§ 9.2) | chaque utilisateur organise l'application sans toucher à ce que voient les autres ; tout passe par des cas d'usage, écrit dans l'historique |
| 13 | Les règles d'une tranche partagée sont des règles du store (`addRule`, `registerDerivation`), posées à l'ouverture du workspace | une seule fonction sert le formulaire, la grille, le collage et l'import (§ 8 bis C) ; aucun écran ne peut l'oublier |
| 14 | La fenêtre d'un enregistrement est un seul moteur configuré par `features.forms`, complété par des *form parts* | les fenêtres de saisie du Tracker deviennent des données de pack ; le moteur ne connaît aucune entité métier |
| 15 | Les options d'une fonctionnalité vivent sous son nom dans `features` et sont validées à la lecture ; une fonctionnalité que le pack ne déclare pas est absente (commandes `available()` fausses) | un pack n'active que ce qu'il décrit ; le pack générique et le pack Tracker partagent le même moteur sans condition sur l'identité du pack |
| 16 | Les phrases exactes du Tracker sont des messages du pack (par code de refus ou clé de texte) ; le moteur dit les siennes en français et en anglais | reprise mot pour mot sans phrase du Tracker dans le moteur |
| 17 | L'archive de projet (`.zip`) et la reprise d'un classeur Tracker passent par le port `DocumentGateway` ; le classeur (v1, v2) est lu par ses tables nommées d'après `exportTable` et les renommages du pack | l'échange avec le Tracker reste possible dans les deux sens sans que le cœur connaisse XLSX |
| 18 | Aucune requête réseau : politique de sécurité du contenu `default-src 'none'` dans le fichier construit, vérifiée par un parcours Playwright sur les deux packs et les deux langues | contrainte « fichier unique hors ligne » ; un serveur s'ajoutera par un adaptateur, pas par un appel dans le code |
| 19 | L'aide intégrée est une donnée du pack (`features.help`), et le guide utilisateur du dépôt en est la copie produite par `tools/guide.mjs` (un test refuse une copie périmée) | une seule source pour l'aide en ligne et le guide |
| 20 | Un pack est écrit dans une langue de référence et porte la traduction de ses libellés (`translations`) ; l'aide française du Tracker nomme les vues, les commandes et les champs comme l'interface française les montre (`tests/packs/help.test.ts`), et son glossaire donne le nom anglais | l'interface se lit dans une seule langue à la fois, sans perdre la formulation exacte du Tracker |
| 21 | Entités, vues et options se créent et se modifient dans l'application, en données (`WorkspaceOverrides`) ; chacune passe par les mêmes contrôles que le pack livré | « tout configurable » sans code ni fichier à éditer |
| 22 | Un seul composant de tableau partout, réglages et fenêtres compris (`embedded`) ; `tests/ui/kit/grid/one-shared-grid.test.ts` refuse un `<table>` écrit à la main | tri, filtre, copie, collage et rangement des colonnes acquis sur chaque écran |
| 23 | Les prédécesseurs propres qu'une application de gabarit crée sont acceptés ENSEMBLE (`acceptOwn`) : dans une boucle, le dernier proposé est refusé, et un refus est levé quand la boucle n'existe plus sans lui | règle du Tracker (R-SCH-37), la même pour l'application, l'ajout de lignes et l'import |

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

Conclusion : aucune ne couvre la liste ; les plus proches (RevoGrid, Tabulator) possèdent leurs données et écrivent cellule par cellule, ce qui contredit « une transaction et une entrée d'historique par geste », et leurs manques (multi-plages, séries, XLSX, ARIA) devraient être réécrits autour d'elles. Le composant maison est gardé et complété ; il n'ajoute aucune dépendance. À la clôture du projet, le fichier unique complet (moteur, grille, toutes les vues, les deux packs et l'aide du pack Tracker) pèse environ 3,2 Mo, non compressé ; `tools/build.mjs` et `tools/smoke-offline.mjs` affichent la taille à chaque passage.

Contrat du composant (`src/ui/kit/grid`, API dans `index.ts` et `types.ts`) :

- **Colonnes décrites par l'appelant** (`GridColumn` : genre, valeur, texte, lecture d'une saisie, cellule modifiable ou raison du refus, bande d'en-tête, choix, agrégat, éditeur ou rendu propre). La grille ne connaît ni entité ni store.
- **Écriture** : la grille n'écrit jamais. Chaque geste (saisie, collage de N cellules, recopie, effacement, couper, case cochée) émet **un** `EditBatch` vers `onEdit` ; la vue qui l'héberge l'envoie à un cas d'usage (`application/records/cell-edits.ts` : une transaction, une entrée d'historique) et répond par les cellules refusées avec leur raison. La grille affiche un compte rendu groupé (« N cellules : raison »), sans plafond (R-SMX-60..62 sans leurs limites).
- **État de vue contrôlé** : `GridViewState` (ordre, largeur, masquage et figeage des colonnes, tri, filtres, regroupement, groupes repliés, sous-totaux, lignes figées, densité, mise en forme conditionnelle) est une valeur JSON passée en propriété et rendue par `onViewStateChange` ; `sanitizeViewState` rend sûr un état enregistré (colonnes inconnues retirées et signalées). Les vues enregistrées (§ 8 bis D) s'appuient dessus.
- **Commandes** : les gestes de la grille sont des commandes du registre (`grid.copy`, `grid.paste`, `grid.fillDown`, `grid.exportXlsx`…) qui agissent sur la grille active ; le menu contextuel et la palette les lisent là.
- **Export** : la grille remet le tableau affiché (`SheetTable` : colonnes typées, lignes de groupe et sous-totaux, colonnes et lignes figées) ; `application/tables` l'écrit en CSV (RFC 4180, séparateur de la langue) ou le confie au port `SheetWriter`, réalisé par `infrastructure/xlsx` (classeur minimal : texte en ligne, dates en numéros de série, styles, volets figés, filtre automatique, plan).
- **Modules purs** (testés sous Node) : `selection`, `keyboard`, `clipboard`, `clipboard-html`, `fill`, `fill-plan`, `sort`, `filter`, `find`, `grouping`, `aggregate`, `layout`, `view-state`, `format-rules`, `edits`, `report`, `export`.
- **Tous les tableaux** de l'application sont ce composant (§ 8 bis B, à la lettre) : listes et référentiels, matrices du planning, tâches et WBS, Gantt (volet de gauche), agenda, jalons, pivot du budget, feuilles des versions de budget, sections du rapport d'écarts, aperçus du calcul de dates — et aussi les tableaux des fenêtres et des réglages : aperçu et correspondance des imports, profils d'import, assistant d'estimation, libellés, options, valeurs de listes, champs ajoutés, raccourcis clavier, répartition mensuelle, devises, lignes d'une cellule du pivot, ajustements, versions, dépendances, lignes de base, historique d'un enregistrement, inspecteur du développeur, tableaux des pages d'aide. `tests/ui/kit/grid/one-shared-grid.test.ts` échoue si un `<table>` (ou un `tr`/`td`/`th`, un `display: table`, un `createElement('table')`) apparaît dans `src/ui` hors de `kit/grid/DataGrid.tsx`, `GridBody.tsx`, `GridHeader.tsx` et du HTML du presse-papiers (`clipboard-html.ts`). N'est pas un tableau de données, et reste une liste de définitions (`<dl class="figures">`) : les quelques chiffres nommés d'un seul enregistrement (volet « budget » d'un élément) ; les formulaires clé / valeur et les calendriers n'en sont pas non plus.
- **Ce que toute grille reçoit sans le demander** (`KitEnv`, fourni par la coquille dans `ui/shell/grid-defaults.ts`) : l'export XLSX / CSV de ce qu'elle affiche (`exportTable`), un menu contextuel par défaut (`default-menu.ts` : copier, coller, recopier, effacer, chercher, colonnes, export) et, si elle donne un `stateKey`, la mémoire de son arrangement pour le profil en cours (`gridStates` : mémoire de l'appareil `jalons.grid.<profil>.<clé>`, chaque changement étant un geste que Ctrl+Z défait). Les écrans à vues enregistrées (`useGridViews`) retiennent de la même façon l'arrangement sur lequel l'utilisateur les a quittés : la page rechargée montre la liste telle qu'il l'a laissée, « (modifiée) » compris.
- **Mode intégré** (`embedded`, pour les fenêtres et les réglages) : hauteur selon le contenu jusqu'à `maxRows` lignes (10 par défaut) puis défilement, largeur contenue par son conteneur (`contain: inline-size` : un tableau large ne pousse pas la fenêtre hors de l'écran), barre d'état seulement quand elle a quelque chose à dire (`status: true`, un filtre posé, plusieurs cellules sélectionnées) ; sélection, copie, tri, filtre, recherche, colonnes et export restent ceux de toute grille.
- **Tableaux à plan** (`outline: { depth, pinned }` — arbre des tâches, Gantt, pivot, feuilles de versions, sections du rapport d'écarts) : le tri classe les frères sous leur parent, un filtre garde une ligne avec ses ancêtres, les lignes épinglées (total) restent en tête ou en pied (`outline.ts`). Le regroupement, quand il est demandé, remplace le plan.
- **Aides pour les colonnes courantes** (`choice-column.ts`) : `choiceColumn` (liste de choix : libellé affiché, valeur ou libellé accepté à la saisie, au collage et à la recopie, libellé inconnu ou ambigu refusé avec sa raison) et `checkColumn` (case à cocher : oui / non, vrai / faux, 1 / 0, x). Autres propriétés ajoutées : `rowAttributes` (attributs posés sur la ligne — repères des scripts, états), `rowActionsShown: 'always'`, `rowActionsWidth`, `wrap` (texte sur plusieurs lignes, avec `rowHeight`).
- **Liste de contrôle jouée sur les vues** : `tools/smoke-grid-views.mjs` (branche de `npm run smoke:grid`) joue sur douze vues du pack générique et treize du pack Tracker la sélection multi-plages, les agrégats de la barre d'état, le clavier, la copie TSV + HTML, le tri, les filtres par valeurs et par condition, la recherche, le masquage / figeage / déplacement / redimensionnement des colonnes, le regroupement là où il est offert, une règle de mise en forme, l'export XLSX et CSV, l'arrangement retrouvé au retour et après rechargement et, là où les cellules s'écrivent, le collage d'une cellule sur plusieurs, le pavage d'un bloc et la poignée de recopie en série, chacun défait par Ctrl+Z.

Mesure (Playwright, `npm run smoke:grid`, Chromium sans carte graphique, 1440 × 900) sur 50 000 lignes × 200 colonnes : affichage en 35 à 50 ms ; environ 550 à 720 cellules dans le DOM quel que soit le défilement ; défilement vertical de 15 lignes par image : image médiane 18 à 20 ms, 95ᵉ centile 26 à 33 ms ; défilement horizontal de 180 px par image : médiane 21 à 22 ms, 95ᵉ centile 31 à 35 ms ; Ctrl+Fin en 60 à 80 ms ; deux tris de 50 000 lignes en 0,25 à 0,35 s. Banc d'essai : `#/dev/grid`.

### 9.2 Décision 12 — personnalisation par utilisateur

- **Profil** (`_user`, entité du noyau) : nom, initiales, couleur. Il est demandé au premier lancement et se modifie dans Préférences > Profil. Le poste retient quel profil il utilise (`jalons.profile`) ; le menu du profil, dans la barre du haut, en change : l'espace est rouvert pour l'autre profil. C'est le remplaçant local des comptes qu'un serveur fournira. Les tampons d'audit portent le **nom** du profil, les données personnelles sont rangées sous son **identifiant** (réglages `u:<id>:<clé>`, propriétaire d'une vue).
- **Vues enregistrées** (`_savedView`, entité du noyau) : propriétaire, portée `personal` / `shared`, clé de l'écran (`grid:<entité>@<champ parent>`), nom, **état opaque** que l'écran sérialise lui-même (la grille y met son `GridViewState` ; un rapport ou un Gantt y mettent le leur), drapeau « défaut de l'équipe ». Le défaut personnel est un réglage de l'utilisateur (`views.defaults`). La vue affichée est gardée par écran et par profil sur le poste, hors historique ; l'état en cours de modification vit en mémoire, comparé à la vue appliquée pour afficher « (modifié) ». Règles pures dans `domain/personal/saved-views`, cas d'usage dans `application/personal/saved-views`, composant `ui/kit/ViewSwitcher` (menu + fenêtre de gestion), branché dans la liste générique par `ui/views/records/GridViews`.
- **Préférences** : ce sont des `SettingDef` de portée `user` déclarés par le noyau (`domain/model/preferences`), ajoutés à ceux du pack. L'écran Préférences et l'écran Réglages de l'espace sont **générés** par le même composant (`ui/kit/SettingsForm` : groupes, recherche, éditeur selon le type, « Rétablir le défaut »). La coquille applique les préférences à chaque changement (thème, densité, notes, raccourcis ; la langue rouvre l'espace). Les formats de date et de nombre arrivent aux composants par le contexte du kit ; la saisie accepte toujours l'ISO.
- **Raccourcis** : `application/personal/shortcuts` pose sur le registre de commandes les raccourcis du pack puis ceux de l'utilisateur ; un raccourci déjà pris est signalé avec la commande qui le porte, « l'attribuer » le lui retire.
- **Tableau de bord** : un type de widget est un greffon (`plugins.widgets`) ; une disposition est une liste ordonnée de widgets (largeur sur 12 colonnes, hauteur en rangées) placée en flux sur une grille CSS. Disposition de l'utilisateur (réglage), sinon celle que l'espace livre (surcharge du pack, « En faire le défaut de tous »), sinon celle du noyau. Les widgets livrés lisent les définitions (statut = liste à rôles, échéance = champ date, responsable = référence vers une personne) : aucun nom d'entité métier.
- **Configuration de l'espace** : listes de valeurs, champs personnalisés (avec le nombre d'enregistrements touchés), agencement des formulaires (`overrides.entities[e].formLayout`, et par utilisateur si le réglage `forms.userLayouts` l'autorise), libellés, et **fichier de configuration** (`jalons-config` v1 : surcharges du pack, valeurs de listes, réglages de l'espace, sans aucune donnée) à charger dans un autre espace du même pack ; le chargement est un seul geste annulable.

## 10. Étendre l'application

Les recettes détaillées, avec les fichiers à toucher un par un, sont dans `docs/etendre.md`. Ce qui suit fixe le cadre : où va chaque chose, et ce qui la vérifie.

### 10.1 Ajouter une fonctionnalité

1. **Les règles** dans `src/domain/<x>/` : des fonctions pures (entrées → sorties), les options que le pack donnera (`options.ts`, avec un lecteur `read…Options` qui valide et complète), les messages par défaut. Chaque règle cite ses identifiants d'inventaire.
2. **Les cas d'usage** dans `src/application/<x>/` : ils reçoivent les services du noyau (`KernelServices` : store, config, listes, i18n, horloge), lisent par le port, appellent les règles, écrivent dans **une** transaction nommée (`store.tx(gesture, …)`, ou `store.group` pour plusieurs). Les textes sont dans `texts.ts`, en anglais et en français.
3. **L'écran** dans `src/ui/views/<x>/` : composants Preact, `commands.ts` (les commandes de la fonctionnalité), `register.ts` qui branche le tout dans les registres (§ 5.6).
4. **Deux lignes** dans `src/main.tsx` : l'import de `register` et son entrée dans `FEATURES`.
5. **Le pack** active la fonctionnalité en déclarant `features.<x>` (et ses entités, listes, réglages, vues).
6. **Les tests** dans `tests/domain/<x>`, `tests/application/<x>`, `tests/ui/views/<x>` ; un parcours `tools/smoke-<x>.mjs` si l'écran a des gestes que seul un navigateur montre.

Une fonctionnalité n'importe que les dossiers partagés (§ 3). Si deux fonctionnalités ont besoin de la même règle, la règle descend dans un dossier partagé (et son nom s'ajoute à `SHARED` et à `KERNEL` dans `tests/architecture.test.ts`, à sa place dans l'ordre) : c'est une décision à noter ici, pas un contournement.

### 10.2 Ajouter une sorte de vue

Une sorte de vue est un composant enregistré sous un nom : `plugins.views.register('<sorte>', MaVue)` dans le `register.ts` d'un dossier de vue. Le composant reçoit la `ViewDef` et le projet (`ViewProps`, `ui/shell/plugins.ts`) ; il lit ce que le pack a mis dans `ViewDef.options` et dans `features.<x>`. Un pack l'utilise par `{ id, label, kind: '<sorte>', scope: 'project', … }` dans `views`. Pour un tableau, la vue décrit ses colonnes (`GridColumn`) et confie les écritures à un cas d'usage : elle hérite de tout le § 8 bis B (tri, filtres, recopie, collage, export, vues enregistrées) sans rien réécrire.

### 10.3 Ajouter un pack

Un pack est un module de données de `src/packs/<nom>/` qui exporte un `ConfigPack` (§ 5.1) et n'importe que des types de `domain`. `src/main.tsx` l'ajoute à la liste `packs` ; l'écran de premier lancement l'offre. `tests/packs/` vérifie chaque pack livré de la même façon : schéma cohérent (références, listes, vues, commandes de la surface), ouverture d'un espace, démonstration chargée et retirée.

### 10.4 Porter le stockage sur un serveur

Rien d'autre que la racine de composition ne change : `src/main.tsx` construit l'`Environment` avec d'autres adaptateurs.

| Port | Adaptateur serveur à écrire | Remarque |
|---|---|---|
| `StorageGateway.open()` → `{ storage: { adapter, durable }, stored }` | un `StorageAdapter` HTTP : `load()` lit l'instantané, `save(snapshot, changes)` envoie le `ChangeSet` du geste (ou l'instantané), `clear()` ; `open()` rend l'adaptateur et l'instantané qu'il vient de lire (`stored`, `null` si le serveur n'a rien) | `changes` porte les enregistrements écrits et leurs versions `_v` : c'est le lot à envoyer et la base du verrou optimiste. Un `save` qui rejette (réseau, 5xx) est retenté par le client avec le lot cumulé ; le message de l'erreur rejetée est ce que l'utilisateur lit |
| `RestorePointStorage` | `list`, `save`, `load`, `remove` côté serveur | même forme qu'en local |
| `DocumentGateway` (`AttachmentStorage`) | dépôt de fichiers du serveur | les archives et la lecture des classeurs restent côté navigateur |
| `UserProvider`, `DeviceMemory` | identité authentifiée à la place du profil local | les tampons d'audit et la portée `user` des réglages ne changent pas |
| `HostGateway` | version servie, quota | facultatif |

Ce qu'on attend d'un adaptateur est écrit en tests (`tests/infrastructure/storage/adapters.test.ts` : rendre ce qui a été enregistré, en copie ; ne rien rendre après `clear` ; échouer clairement quand le support manque) : un adaptateur HTTP y ajoute ses cas. Le multi-utilisateur réel (fusion de gestes concurrents, droits) est le travail du serveur : le client lui donne déjà des identifiants stables, des versions par enregistrement et un lot par geste.
