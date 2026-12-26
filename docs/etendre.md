# Étendre Jalons — recettes pas à pas

Ce document dit, geste par geste, quels fichiers toucher pour ajouter quelque chose à l'application. Le cadre (les quatre anneaux, les registres, les ports) est décrit dans `docs/architecture.md` ; ses règles sont vérifiées par `tests/architecture.test.ts`, qui refuse un import dans le mauvais sens.

Trois questions tranchent presque toujours où va un changement :

1. **Est-ce une donnée ?** Un champ, une entité, une liste, une vue, un libellé, un réglage, un profil d'import, un gabarit : c'est dans un **pack** (`src/packs/<pack>/`), et souvent faisable sans code, dans l'application (Configuration de l'espace).
2. **Est-ce une règle ou un geste nouveau ?** C'est une **fonctionnalité** : `src/domain/<x>` (règles pures), `src/application/<x>` (cas d'usage), `src/ui/views/<x>` (écran et commandes).
3. **Est-ce un autre support technique ?** (serveur, autre format de fichier) : c'est un **adaptateur** dans `src/infrastructure/`, branché dans `src/main.tsx`.

Rien de propre à un métier ne s'écrit dans `src/domain`, `src/application` ou `src/ui` : le moteur lit des définitions, des rôles de liste et des options de pack, jamais un nom d'entité ou une valeur de statut.

Après tout changement :

```
npm run check      # typage, tests, construction de dist/jalons.html
npm run smoke      # parcours Playwright sur le fichier construit
npm run parity     # la matrice de parité reste cohérente
```

---

## 1. Ajouter un champ

### Sans code, dans l'application

Menu du profil > **Configuration de l'espace** > **Champs personnalisés** : choisir l'entité, « Ajouter un champ », donner le libellé, le type et, pour une liste, la liste de valeurs. Le champ est rangé dans les personnalisations de l'espace (`WorkspaceOverrides`), apparaît dans le formulaire, dans la liste (panneau des colonnes) et dans les imports ; le geste est annulable. L'agencement du formulaire se règle dans **Formulaires**.

### Dans un pack

1. Ouvrir la définition de l'entité (`src/packs/generic/entities.ts`, ou `src/packs/tracker/entities/<fichier>.ts`) et ajouter une ligne à `fields` :

   ```ts
   { key: 'riskLevel', label: 'Niveau de risque', kind: 'list', list: 'RISK_LEVEL', group: 'Suivi' },
   ```

   Les types livrés : `text`, `longtext`, `code`, `integer`, `number`, `money`, `percent`, `date`, `month`, `bool`, `list`, `multilist`, `ref`, `multiref`, `color`, `timestamp`, `user`, `json`. Les autres propriétés utiles : `required`, `unique` (`'live'` parmi les vivants, `'all'` supprimés compris), `default`, `min` / `max`, `readOnly`, `help`, `inherit` (d'où vient la valeur d'un champ laissé vide), `onTargetRemoved` pour une référence (`restrict`, `clear`, `cascade`), `export` (colonne et type dans un classeur exporté).
2. Si le champ lit une nouvelle liste, la déclarer dans `lists` du pack (`{ id: 'RISK_LEVEL', label: …, values: [{ value, label, roles?, color? }] }`). Une règle du moteur ne teste jamais une valeur : elle teste un **rôle** (`open`, `closed`, `done`, `default`…) ; donner les rôles aux valeurs suffit pour que les règles existantes s'appliquent.
3. Pour l'afficher d'office dans une liste, l'ajouter aux `columns` de la vue (`{ field: 'riskLevel', width: 140 }`). Sinon l'utilisateur l'ajoute par le panneau des colonnes.
4. Le schéma est relu du pack à chaque ouverture : un espace déjà enregistré reçoit le champ, vide. Pour lui donner une valeur dans les espaces existants, ajouter une mise à jour numérotée à `updates` (opérations `fixDelivered`, `addMissing`, `setSettingIfUnset`… ; elles ne réécrivent jamais ce que l'équipe a modifié).
5. Tests : les tests du pack (`tests/packs/`) vérifient que chaque champ `list` et `ref` nomme quelque chose qui existe ; ajouter un cas si le champ porte une règle (voir § 5).

### Un champ calculé

Déclarer `derived: '<nom>'` sur le champ, et enregistrer le calcul sous ce nom : `store.registerDerivation('<nom>', fn)` dans l'`install…` de la tranche (`src/application/<x>/install.ts`), ou `plugins.derivations.register('<nom>', fn)` depuis le `register.ts` d'une vue. Le calcul est une fonction pure de `domain`.

### Un nouveau type de champ

`plugins.fieldKinds.register('<type>', { parse, format, editText })` (`FieldKindRules`, `src/domain/records/entry.ts`) : lecture d'une saisie, texte affiché, texte placé dans l'éditeur. Les grilles, le tiroir et l'historique le lisent là.

---

## 2. Ajouter une entité

### Sans code, dans l'application

Configuration > Entités : un nom, un pluriel, le nom du champ titre et, au besoin, l'entité dont elle dépend. L'entité reçoit sa table, son champ titre et — sous les projets — son onglet sur la grille partagée ; on lui ajoute des champs dans Configuration > Champs personnalisés. Un geste, annulable, exporté avec le fichier de configuration.

### Dans un pack

1. Écrire sa définition dans le pack et l'ajouter à `entities` :

   ```ts
   export const RISK: EntityDef = {
     key: 'risk', label: 'Risque', labelPlural: 'Risques',
     removal: 'soft', undo: true, class: 'work',
     parent: { entity: 'project', field: 'project' },      // supprimé et restauré avec son projet
     businessKey: ['project', 'title'], titleField: 'title',
     idSpec: { kind: 'sequence', prefix: 'R', pad: 3 },     // facultatif : identifiant lisible
     fields: [
       { key: 'project', label: 'Projet', kind: 'ref', ref: 'project', required: true },
       { key: 'title', label: 'Titre', kind: 'text', required: true },
       { key: 'riskLevel', label: 'Niveau', kind: 'list', list: 'RISK_LEVEL' },
     ],
   };
   ```

   - `removal` : `soft` (corbeille et restauration par lot), `deactivate` (un drapeau actif / inactif, `activeField`), `hard`.
   - `class` : `work` (données de travail, vidées par « Réinitialiser les données »), `reference` (référentiel), `system`.
   - `businessKey` et `uniques` : unicité vérifiée dans la transaction, quel que soit l'écran.
2. Dire où elle se voit :
   - **dans un projet** : une vue `{ id: 'risks', label: 'Risques', kind: 'grid', scope: 'project', entity: 'risk', order: 12, columns: [...] }` dans `views` ;
   - **en référentiel** : `class: 'reference'` suffit pour qu'elle figure dans Réglages et dans Référentiels (les groupes de cette page se règlent dans `features.referentials.groups`) ;
   - **avec les modèles** : `options: { area: 'templates' }` ;
   - **créable de partout** : `options: { createAnywhere: true }` l'ajoute au menu Créer et à la palette, et une liste de choix qui la propose permet de créer la fiche dont on vient de taper le nom ;
   - **créée par un geste à elle** (un modèle fait à partir d'un projet) : `options: { addCommand: '<commande>' }` remplace la ligne d'ajout de sa liste par ce geste.
   La liste, le tiroir d'édition, la recherche de la palette, la corbeille, l'export et l'historique viennent du moteur générique (`src/ui/views/records`).
3. Données livrées : `seeds: { risk: [...] }` (écrites une fois, dans une table vide).
4. Fenêtre de saisie particulière (titres selon le mode, cadres, champs verrouillés, sections) : `features.forms` (`src/domain/config/form-windows.ts`). Sans cela, le formulaire est celui que l'entité décrit.
5. Tests : un cas dans `tests/packs/<pack>…` qui ouvre un espace (`tests/support/workspace.ts`, `openWorkspace({ pack })`), crée un enregistrement par le cas d'usage générique et vérifie la règle d'unicité ou de cascade attendue.

---

## 3. Ajouter une vue

### Sans code, dans l'application

Configuration > Vues et onglets : un nom, une sorte parmi celles que l'application connaît, l'entité montrée ; la vue se déplace, se renomme, se retire, et ses options sont des valeurs typées. Une vue livrée retirée se rétablit d'un clic.

### Une vue d'une sorte qui existe

Ajouter une `ViewDef` aux `views` du pack. Les sortes livrées : `grid` (liste), `tree` (arbre de tâches), `wbs`, `matrix` (une ligne par conteneur, une colonne par type), `gantt`, `agenda`, `checkpoints` (jalons dérivés), `gates` (gates d'approbation), `dashboard` (vue d'ensemble), `pivot` (budget), `report` (écarts), `documents`.

```ts
{ id: 'topRisks', label: 'Risques majeurs', kind: 'grid', scope: 'project', entity: 'risk', order: 13,
  filters: [{ field: 'riskLevel', op: 'in', value: ['HIGH', 'CRITICAL'] }],
  sort: [{ field: 'riskLevel', dir: 'desc' }],
  columns: [{ field: 'title', pinned: true, width: 260 }, { field: 'riskLevel' }],
  toolbar: ['record.add', '-', 'grid.exportXlsx'], contextMenu: ['record.edit', 'record.delete'] }
```

`options` porte ce que la sorte de vue lit en plus (la feuille d'une matrice, les bandes d'un Gantt…) ; les options d'une fonctionnalité entière sont sous `features.<x>`. Chaque utilisateur enregistre ensuite ses propres vues (colonnes, tri, filtres, regroupement, mise en forme) par le sélecteur de vues : ce n'est pas du ressort du pack.

### Une nouvelle sorte de vue

1. Créer `src/ui/views/<x>/` avec le composant et un `register.ts` :

   ```ts
   import type { Register } from '../../shell/plugins';
   import { RiskMapView } from './RiskMapView';
   import { riskCommands } from './commands';

   export const register: Register = (plugins) => {
     plugins.views.register('riskMap', RiskMapView);          // reçoit { view, projectId }
     plugins.commands.register('riskMap', riskCommands);
   };
   ```

2. Dans `src/main.tsx` : `import { register as registerRiskMap } from './ui/views/<x>/register';` et l'ajouter à `FEATURES`. C'est le seul endroit qui nomme le dossier ; `tests/ui/views/removable.test.ts` vérifie qu'on peut le retirer de la même façon.
3. Le composant lit par `useApp()` (services, traduction, navigation), calcule par des fonctions de `src/domain/<x>` et n'écrit que par des cas d'usage de `src/application/<x>`. Pour un tableau, utiliser `DataGrid` (`src/ui/kit/grid`) : décrire les colonnes (`GridColumn`), recevoir **un** `EditBatch` par geste dans `onEdit`, le confier à un cas d'usage. Tri, filtres, recopie, collage, export et vues enregistrées sont alors acquis. **Aucun `<table>` écrit à la main** : un test (`tests/ui/kit/grid/one-shared-grid.test.ts`) le refuse. Dans une fenêtre ou une page de réglages, passer `embedded` (hauteur selon le contenu, `maxRows`) et un `stateKey` (l'arrangement est retenu pour l'utilisateur) ; pour une liste de choix ou une case à cocher, `choiceColumn` / `checkColumn` ; pour un tableau hiérarchique, `outline` (tri et filtres gardent le plan) ; `rowAttributes` pose les repères (`data-testid`, états) sur les lignes.
4. Autres points de branchement du même `register.ts` : `pages` (page de la coquille), `overlays` (fenêtres), `widgets` (tableau de bord), `recordPanels` (onglet du tiroir), `projectStrips` (bandeau du projet), `formParts` et `listParts` (fenêtre d'un enregistrement), `deletionWarnings`, `fieldLocks`, `saveReports`.
5. Textes : `src/application/<x>/texts.ts` avec les deux langues, enregistrés auprès du service `i18n` ; l'écran n'écrit aucune phrase en dur.
6. Tests : règles dans `tests/domain/<x>`, cas d'usage dans `tests/application/<x>`, rendu dans `tests/ui/views/<x>` ; parcours `tools/smoke-<x>.mjs` ajouté au script `smoke` de `package.json` si le geste dépend du navigateur.

---

## 4. Ajouter une commande

Une commande est le seul moyen d'offrir un geste : barres d'outils, menus contextuels, palette (`Ctrl K`), « Toutes les commandes » et raccourcis lisent le même registre.

1. Dans `src/ui/views/<x>/commands.ts`, rendre la commande depuis la source de commandes de la fonctionnalité :

   ```ts
   export function riskCommands(app: App): Command[] {
     const { t } = app;
     return [{
       id: 'risk.close', label: () => t('risk.close'), writes: true, group: 'risk',
       shortcut: 'Alt+Shift+C',
       available: () => riskOptions(app.ws.config) !== undefined,   // faux : offerte nulle part (le pack n'a pas la fonctionnalité)
       enabled: (ctx) => (ctx.selection?.ids.length ? true : t('risk.selectFirst')),   // la raison du grisé dit quoi faire
       run(ctx) {
         const done = closeRisks(app.ws, ctx.selection!.ids, { label: t('risk.gesture.close') });
         if (!done.ok) app.notifier.note(app.say(done.refusal), { level: 'warning' });
       },
     }];
   }
   ```

   (`riskOptions` et `closeRisks` sont ceux de l'exemple : le lecteur d'options de `src/domain/<x>/options.ts` et le cas d'usage de `src/application/<x>/`.)

   - `writes: true` : la commande est grisée, avec le motif, quand l'espace est en lecture seule.
   - Le cas d'usage (`closeRisks`, dans `src/application/<x>/`) écrit dans **une** transaction nommée : une entrée d'historique par geste, annulable. Il rend un `Result` ; un refus métier est une valeur (`Refusal` : code, message, paramètres), pas une exception.
   - `irreversible(ctx)` : seulement si le geste détruit une ressource hors de l'espace ; le texte est montré et confirmé avant.
2. La source est enregistrée une fois : `plugins.commands.register('<x>', riskCommands)` dans `register.ts`.
3. L'offrir :
   - dans une vue : son identifiant dans `ViewDef.toolbar` ou `contextMenu` ;
   - dans la surface de commandes du pack : un contrôle `c('riskClose', 'Clore', { command: 'risk.close' })` dans `features.shell.surface` (`src/packs/<pack>/shell.ts`) ;
   - partout ailleurs elle est déjà dans la palette.
4. Le pack peut la renommer, changer son raccourci ou la masquer sans code : `commands: [{ id: 'risk.close', label: 'Close Risk', shortcut: 'Ctrl+Alt+C' }]`. L'utilisateur change le raccourci dans Préférences > Raccourcis.
5. Tests : le cas d'usage (résultat, refus, une seule entrée d'historique, annulation) ; `tests/packs/shell-surface.test.ts` refuse un contrôle de surface qui nomme une commande inconnue.

Une **règle** qui doit valoir pour le formulaire, la grille, le collage et l'import ne se met pas dans la commande : c'est une règle du store, posée par l'`install…` de la tranche (`store.addRule`), ou une contrainte déclarée sur l'entité.

---

## 5. Ajouter un profil d'import

### Sans code, dans l'application

Commande **Profils d'import…** (palette, ou la surface de commandes du pack) : dupliquer un profil livré ou en créer un, nommer les colonnes attendues et leurs en-têtes acceptés, les champs alimentés. Le profil est rangé dans les personnalisations de l'espace.

### Dans un pack

Ajouter un `ImportProfileSpec` à `features.imports.profiles` (`src/packs/<pack>/imports.ts` ; contrat dans `src/domain/imports/profile.ts`) :

```ts
{
  id: 'risks', label: 'Importer des risques',
  columns: [
    { key: 'project', label: 'Projet', headers: ['Project', 'Code projet'], required: true, read: 'code' },
    { key: 'title', label: 'Titre', headers: ['Title', 'Risque'], required: true, read: 'text' },
    { key: 'level', label: 'Niveau', headers: ['Level'] },
  ],
  targets: [
    { key: 'project', entity: 'project', label: 'Projet', labelPlural: 'Projets',
      match: [{ field: 'code', column: 'project' }], fields: [], create: false, required: true },
    { key: 'risk', entity: 'risk', label: 'Risque', labelPlural: 'Risques',
      match: [{ field: 'project', target: 'project' }, { field: 'title', column: 'title' }],
      fields: [{ field: 'riskLevel', column: 'level', list: {} }] },
  ],
  offered: ['create', 'fill', 'replace', 'clear'],
}
```

- `columns` : ce qui est lu dans la source (CSV, TSV, tableau collé, JSON, classeur XLSX) ; la ligne d'en-têtes est cherchée dans les premières lignes.
- `targets` : dans l'ordre, les enregistrements trouvés (`match`) ou créés, et les champs écrits. Une cible peut en citer une autre (`target: 'project'`).
- Relire un tableau exporté d'ici (R-IMP-24) : `also: ['name']` dans `match` (le projet reconnu à son nom), `single: 'project'` sur une colonne (absente du fichier, l'assistant demande une fois pour toutes les lignes ; le projet ouvert d'abord), `numbering` (le code WBS dit sous quelle ligne chacune se range), et dans `fields` : `target` (la fiche qu'une autre cible de la ligne désigne, par exemple la phase), `names: 'one' | 'many'` (d'autres lignes du fichier ou fiches du même projet : tâche parente, prédécesseurs) ; `repeats: true` quand plusieurs lignes de même clé sont plusieurs fiches.
- `offered` / `choices` : ce que l'assistant propose (créer, compléter les vides, remplacer, vider).
- `messages`, `choiceNames`, `gesture`, `summary` : les mots du pack pour le compte rendu et l'historique.
- Le **journal** du compte rendu n'est pas à écrire : le moteur (`src/domain/imports/finish.ts`) nomme chaque valeur refusée avec sa ligne et sa raison, l'écran le copie ou l'exporte dans un fichier.

L'assistant montre le **plan** (créations, modifications, lignes refusées et leur raison) avant d'écrire ; l'écriture passe par les mêmes validations et les mêmes règles de store que la saisie, en un geste annulable.

### Un format ou une lecture particulière

- Un **format** de plus : un lecteur `(source, profile) => Result<SourceTable[]>` enregistré par `plugins.importReaders.register('<format>', reader)`. Les lecteurs de texte sont dans `src/application/imports/readers.ts` ; celui des classeurs est l'adaptateur `src/infrastructure/xlsx/reader.ts`, branché par `src/main.tsx`.
- Une **feuille structurée** (lue par sa disposition, importée étape par étape, comme le devis ECE du pack Tracker) : la décrire sous `features.imports` (`estimates`), le moteur est `src/domain/imports/estimate-*.ts`.

Tests : `tests/application/imports/` (plan, refus, compte rendu) et un test de pack qui lit un fichier d'exemple.

---

## 5 bis. Déclarer les options d'une fonction

Une fonction qui lit des options du pack (`features.<fonction>`) déclare leur schéma dans `src/domain/<fonction>/option-schema.ts` et l'enregistre dans son `register` (`plugins.optionSchemas.register('<fonction>', X_OPTION_SCHEMA)`) :

```ts
export const X_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    'alerts.percent': { type: 'number', min: 0, max: 100, label: both('Alert threshold (%)', 'Seuil d’alerte (%)'), help: both('…', '…') },
    'levels.*': { type: 'choice', choices: choices('category', 'item'), label: both('Level', 'Niveau') },
    'modes': { type: 'items', minItems: 1, unique: true, label: both('Modes', 'Modes') },
  },
};
```

Un chemin est relatif à la fonction ; `*` vaut pour un élément de liste ou une clé. Une option non déclarée reste éditable : son type est déduit de sa valeur (`…Entity`, `…List`, couleur `#rrggbb`…). L'éditeur de Configuration > Options est généré de ce schéma ; `tests/domain/config/option-schema.test.ts` refuse un schéma que les valeurs livrées ne respectent pas.

## 6. Ajouter un pack

Un pack est écrit dans une langue (`locale`) ; pour qu'il se lise dans l'autre, il porte `translations: { en: { texts: { 'Tâche': 'Task', … }, keys: { 'views.gantt.label': '…' } } }` — par texte source, ou par clé de libellé quand un endroit veut ses propres mots. `tests/packs/bilingual.test.ts` échoue tant qu'un libellé n'a pas de mots dans les deux langues, et quand une traduction ne garde pas les `{paramètres}` de sa source.

1. Créer `src/packs/<nom>/index.ts` qui exporte un `ConfigPack` (`src/domain/model/pack.ts`). Un pack n'importe que des **types** de `src/domain` : c'est une donnée.

   ```ts
   export const MY_PACK: ConfigPack = {
     id: 'mon-pack', version: 1, locale: 'fr',
     labels: { 'app.name': 'Mon suivi' },          // tout libellé du moteur peut être redit ici
     entities: [...], levels: [...], lists: [...], settings: [...],
     seeds: {}, views: [...], importProfiles: [], updates: [],
     features: { work: {...}, planning: {...}, shell: {...}, imports: {...} },
   };
   ```

2. Partir du pack générique (`src/packs/generic/`, quinze entités, court) plutôt que du pack Tracker (trente-sept entités, tout le vocabulaire du Tracker).
3. `features` active les fonctionnalités : une clé absente = une fonctionnalité absente (ses commandes ne sont offertes nulle part). Les options de chacune sont décrites dans `src/domain/<x>/options.ts` : `work`, `planning`, `gantt`, `matrix`, `outline`, `overview`, `dashboard`, `checkpoints`, `agenda`, `budget`, `variance`, `documents`, `archive`, `imports`, `referentials`, `guide`, `help`, `forms`, `shell`.
4. Dans `src/main.tsx`, ajouter le pack à la liste `packs` : l'écran de premier lancement le propose.
5. Les phrases exactes d'un outil repris (messages, titres, refus) sont des données du pack : `labels` pour les clés de texte, `messages` d'une fonctionnalité pour les codes de refus. `node tools/wording-audit.mjs --area <domaine>` (ou `--all`, `--modules "<globs>"`) extrait les littéraux des modules VBA du Tracker et liste ceux que les textes de l'application ne portent pas ; ce qui n'a pas d'équivalent voulu se range, avec sa raison, dans `tools/wording-accepted.json`.
6. L'aide du pack (`features.help`) : une rubrique par vue et par page, dans les deux langues, même structure ; les noms en gras sont ceux que l'interface montre dans la langue de la rubrique. Après un changement de l'aide du Tracker : `node tools/guide.mjs`.
7. Tests, dans `tests/packs/<nom>/` : cohérence du schéma (chaque `ref`, `list`, vue, commande de surface nomme quelque chose qui existe), ouverture d'un espace neuf, chargement de la démonstration. S'inspirer de `tests/packs/generic/`.
8. Faire évoluer un pack livré : nouvelle entité ou nouveau champ = le schéma suit à l'ouverture ; nouvelle donnée livrée ou correction = une entrée de plus dans `updates`, numérotée sans trou, jamais modifiée après livraison.
9. Reprendre les fichiers d'une version antérieure de l'outil : `features.archive.workbook.repairs` liste, dans l'ordre, les réparations rejouées sur les lignes LUES du fichier avant la résolution des liens (`src/domain/archive/repairs.ts` : `fill` une colonne vide, `lostZeros` un numéro dont le fichier a perdu les zéros de tête et les clés qui le citent, `sideLines` / `sideColumns` des colonnes à plat devenues des lignes) ; chacune dit ce qu'elle a fait dans le compte rendu de la reprise (`labels` : `workbook.repair.<id>`), et ne dit rien sur un fichier courant.

---

## 7. Porter le stockage sur un serveur

Le cœur ne connaît que des ports (`src/application/ports/`). Passer d'IndexedDB à un serveur consiste à écrire des adaptateurs et à changer **`src/main.tsx`**, qui construit l'`Environment` :

```ts
const env: Environment = {
  clock: systemClock, newId: systemUuid, createStore,
  storage: httpWorkspaceStorage(baseUrl),        // au lieu de localWorkspaceStorage()
  restorePoints: httpRestorePoints(baseUrl),      // au lieu de localRestorePoints()
  snapshots: snapshotCodec, files: browserFiles, sheets: xlsxWriter, memory: browserMemory, host: browserHost,
  documents: httpDocuments(baseUrl),              // au lieu de browserDocuments()
};
```

1. **L'instantané de l'espace** — `StorageGateway` (`src/application/ports/storage.ts`) :

   ```ts
   interface StorageAdapter {
     load(): Promise<Snapshot | null>;
     save(snapshot: Snapshot, changes: ChangeSet): Promise<void>;
     clear(): Promise<void>;
   }
   interface WorkspaceStorage { adapter: StorageAdapter; durable: boolean }
   interface StorageGateway { open(): Promise<{ storage: WorkspaceStorage; stored: Snapshot | null }> }
   ```

   `open()` rend l'adaptateur (`storage.adapter`), dit s'il garde durablement (`storage.durable`) et rend l'instantané qu'il vient de lire (`stored`, `null` quand rien n'est encore enregistré) : c'est lui qui nomme le pack de l'espace. Un adaptateur HTTP minimal :

   ```ts
   export function httpWorkspaceStorage(baseUrl: string): StorageGateway {
     const adapter: StorageAdapter = { load, save, clear };      // trois requêtes
     return { open: async () => ({ storage: { adapter, durable: true }, stored: await adapter.load() }) };
   }
   ```

   Un `save` qui rejette n'est pas perdu : le client le retente seul (5 s, puis le double, 1 min au plus ; `retryMs` de `attachPersistence`) avec tout ce qui a été fait depuis, affiche « Non enregistré » avec le **message de l'erreur rejetée** (le rédiger pour l'utilisateur), et demande avant de quitter la page tant que tout n'est pas enregistré. Un `open()` qui rejette affiche son message avec « Réessayer ».

   Créer `src/infrastructure/storage/http.ts`. `save` est appelé après chaque geste (avec anti-rebond) et reçoit, en plus de l'instantané, le `ChangeSet` du geste : pour chaque enregistrement écrit, son état avant et après (avec sa version `_v`), et le geste (libellé, auteur, instant). Un serveur n'a donc pas à recevoir tout l'espace : il applique le lot, compare les versions (verrou optimiste) et répond par un refus si un enregistrement a changé entre-temps. Modèle à suivre : `IndexedDbAdapter` dans `src/infrastructure/storage/adapters.ts`.
2. **Les points de restauration** — `RestorePointStorage` (`list`, `save`, `load`, `remove`) : modèle `src/infrastructure/storage/restore-points.ts`.
3. **Les fichiers joints** — `AttachmentStorage`, à l'intérieur du `DocumentGateway` (`src/application/ports/attachments.ts`) : modèle `src/infrastructure/documents/attachment-storage.ts`. Les archives `.zip` et la lecture des classeurs restent dans le navigateur.
4. **L'identité** — `UserProvider` et le profil : aujourd'hui un profil local retenu par le poste (`DeviceMemory`) ; avec un serveur, le nom vient de la session authentifiée. Les tampons d'audit et la portée `user` des réglages ne changent pas.
5. **La politique de sécurité du contenu** du fichier construit interdit toute requête (`default-src 'none'`, `tools/build.mjs`) et `tests/architecture.test.ts` refuse `fetch`, `XMLHttpRequest` et `WebSocket` partout : une version servie ajoute `connect-src` pour son origine et limite l'exception du test au dossier de l'adaptateur. C'est une décision à inscrire au § 9 de `docs/architecture.md`.
6. **Tests** : reprendre les cas de `tests/infrastructure/storage/adapters.test.ts` pour l'adaptateur HTTP (rend ce qui a été enregistré, copie indépendante, `clear`, échec clair sans réseau) contre un serveur simulé ; les tests des cas d'usage, eux, ne changent pas, puisqu'ils passent un environnement en mémoire (`tests/support/workspace.ts`).

Ce que le serveur doit apporter lui-même : l'authentification et les droits (clôture d'un mois, approbation d'un gate), les contraintes d'unicité entre utilisateurs, la fusion ou le refus des gestes concurrents, la diffusion des changements aux autres postes (les vues se réaffichent déjà sur tout `ChangeSet` du store ; il reste à écrire l'entrée dans le store des changements reçus d'un autre poste).

---

## 8. Tenir la parité à jour

Quand un changement réalise une entrée de l'inventaire du Tracker :

1. citer son identifiant dans le commentaire de la règle (`// R-SCH-12`) et dans le titre du test (`it('R-SCH-12 …')`) ;
2. `node tools/parity.mjs mark` puis `node tools/manual-crosswalk.mjs` ;
3. si le comportement diffère volontairement de celui d'Excel, le décrire dans `docs/parite/remplacements.md` et fixer le statut : `node tools/parity.mjs set remplacé R-SCH-12 --note "…"` ;
4. `node tools/parity.mjs check` (= `npm run parity`).

Détails dans `docs/parite/README.md`.
