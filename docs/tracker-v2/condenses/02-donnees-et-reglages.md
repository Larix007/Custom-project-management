# Condensé 02 — Données et réglages (DAT)

Source : `inventaire/02-donnees-et-reglages.md` (F-DAT-01..27, R-DAT-01..100, C-DAT-01..113, §4 : 37 tables, schéma 23).

## 1. Concepts et entités

Forme : **concept Tracker** — attributs et relations → *concept générique*.

- **Project** (`tb_projects`, 37 col.) — `Project Number` unique parmi les vivants, `Project Status`, `Project Phase`, `Project Type`, `Budget Currency`, `Milestone Template`, `Phase Template`, ~20 champs client (`eCAR #`, `MAM #`…) → *conteneur racine à champs personnalisés, soft delete, archivable*.
- **Part**, **Supplier**, **Employee** — numéro unique, nom, `Status` Active/Inactive → *référentiels partagés entre projets, hors archive ; Employee désactivé, jamais supprimé*.
- **PN Level / Transition** (`tb_transition`, 69 col.) — Project × Part unique, `Status`, `Substantiation Type`, ~25 champs client `PN …`, 14 colonnes façade fournisseur, 6 ECE, 8 héritées vides (C-DAT-112) → *work item de type configurable, enfant du projet, lié à un référentiel et à deux fournisseurs via Sourcing*.
- **Sourcing** (rôle `CURRENT`/`FUTURE`, coûts, `Currency`, `Quote ID`, N lignes par rôle) et **Quote** (prix, NRE, validité, document) → *sous-enregistrements à rôle et devise*.
- **Activity** (`tb_activities`, 32 col.) — type (lié par NOM), `Status`, `Forecasted Completion Date`, `Lead Time`, `Start Date` dérivée, `Forecasted Total Cost`, `Currency`, `Spread Mode`, `Expense Category`, `Budget Type`, `Predecessors`, justification d'annulation ; sans `Part ID` = activité de projet ; une par type et par PN Level/projet → *tâche typée de catalogue, à deux niveaux, avec dates, coût, dépendances*.
- **Task** — titre unique dans l'activité, date, statut → *sous-tâche*.
- **Activity Type** (76) — code immuable, nom unique, `Level`, `Stage`, défauts (statut, lead time, catégorie, budget type), `Task Template`, `Predecessors`, `Reference Type` → *catalogue de types avec défauts et gabarit*.
- **Project Stage** — id séquentiel, nom, couleur, `On Transitions`, ordre → *regroupement configurable des types*.
- **Milestone Template** — par Milestone : `Level`, Closing Activity, `Required Type Codes` → *jalons calculés depuis l'état de tâches typées*.
- **Phase Template** — items : type, tâches, lead time, prédécesseurs, filtre `Substantiation Types` → *création de tâches en lot, conditionnée par un attribut*.
- **Budget Entry** — `Entry Type` BASELINE/FORECAST/ACTUAL, `Budget Type`, `Expense Category`, mois, montant, `Source Type`, niveau dérivé (R-DAT-95) → *grand livre mensuel multi-natures à provenance*.
- **Baseline Version** (budget) — `Version`, DRAFT/CURRENT/SUPERSEDED, approbateur (R-DAT-96) → *instantané versionné avec approbation*.
- **Schedule Baseline** + dates — ajout seul, `Fingerprint`, raison (R-DAT-100) → *instantané immuable à contrôle d'intégrité*.
- **Activity Spread** — mois, `Amount` ou `Percent` → *répartition manuelle d'un montant*.
- **Actual Correction** — ancien/nouveau montant, raison, auteur, `Gesture ID`, ajout seul (R-DAT-82) → *journal d'audit des périodes closes*.
- **Project Event** — date, mois de budget, catégorie, description, soft delete propre → *note datée expliquant un écart*.
- **Purchase Order** + lignes (une par PN Level) → *engagement lié au projet et aux work items*.
- **External Ref** / **Reference Type** (26, `Scope` PROJECT/TRANSITION) → *document typé attaché à un niveau*.
- **Role** (23) / **Assignment** (`Is Primary`) → *affectation personne × rôle × niveau*.
- **Part Demand** (Part × année) → *série annuelle d'un référentiel*.
- **ECE** + **ECE Activity Map** → *lignes d'import brutes et table de mapping vers les types*.
- **Currency**, **Value List**, **Schedule View**, **Settings / Meta / Log** → *devise à taux pivot, liste de choix, saved view partagée, paramètres / version / journal*.

Relations : §4.9. Cascade : Project → PN Level → Activity → Task. Liens fragiles à remplacer par des identifiants : Activity→PN Level par numéros, Activity→Type par nom, Assignment→Project par numéro, Budget Entry→Baseline par numéro de version, `PO Number` lâche (§5.4).

## 2. Capacités que le moteur générique doit offrir

1. **Schéma déclaratif d'entités et de champs.** Types `text`, `number`, `date`, `bool`, `id`, plus lectures Code / List / Amount / Integer / Timestamp ; champs personnalisés par entité ; valeur par défaut d'une cellule vide par champ ; montant vide ≠ 0. (R-DAT-02, 06, 08 ; §4 ; C-DAT-99)
2. **Identifiants.** UUID v4 minuscules, séquences à préfixe (`S`, `TPL-`, `PTPL-`, `VW-`), dérivés `<parent>-NN`, codes saisis ; jamais renumérotés ni réutilisés. (R-DAT-03..05 ; C-DAT-70, 71)
3. **Clés métier et contraintes d'unicité** parmi les vivants, avec normalisation de comparaison paramétrable par champ. (R-DAT-07, 08, 38, 94)
4. **Liens par identifiant avec repli par clé métier** (ligne vivante prioritaire). (R-DAT-09, 50)
5. **Listes de choix** : désactivation au lieu de suppression, « (inactive) » conservée, dernière valeur active protégée, réactivation proposée, ordre renuméroté, semis sur liste vide seulement. Chaque valeur doit porter un **rôle sémantique** (clos, hors budget, archivable). (R-DAT-98 ; C-DAT-80..98)
6. **Soft delete en cascade, restauration par lot, refus motivés**, masquage des lignes dépendantes sans marque. (F-DAT-08, 09 ; R-DAT-35..43 ; C-DAT-66, 67, 100)
7. **Archive / réimport d'un projet** dans un fichier JSON autonome, périmètre déclaré par table et par lien. (F-DAT-10, 11 ; R-DAT-44..50 ; C-DAT-62..65)
8. **Versionnage du modèle et migrations** : numéro de schéma, version minimale d'écriture, renommages déclarés, étapes idempotentes et reprenables, point de reprise avant conversion, lecture tolérante. (F-DAT-03..06 ; R-DAT-10..24 ; C-DAT-53..56)
9. **Transactions, undo par geste, rollback** ; entités exclues de l'undo ; gestes non annulables (suppression, archive). (F-DAT-21 ; R-DAT-29, 31, 43 ; C-DAT-68)
10. **Concurrence** : aujourd'hui écrivain unique ; à remplacer par verrou optimiste et contraintes. (F-DAT-05 ; R-DAT-25..28 ; §5.3)
11. **Paramètres clé-valeur à deux portées** (espace de travail / utilisateur), lecture avec défaut, écriture immédiate hors transaction. (F-DAT-12 ; R-DAT-32 ; C-DAT-01..52)
12. **Saved views partagées** et état d'affichage par écran (filtres, colonnes, modes, périmètre, échelle). (C-DAT-03, 09..11, 20..26, 98 ; `tb_schedule_views`)
13. **Multi-devises** : liste, taux pivot, devise par projet et par enregistrement, changement de pivot, signalement « (no rate) ». (F-DAT-13 ; R-DAT-51..57 ; C-DAT-76..79)
14. **Champs dérivés matérialisés** (Start Date, forecast, façade fournisseur, copies de nom), recalculés à l'écriture. (F-DAT-14, 15, 19, 20 ; R-DAT-58..75, 85, 86, 97)
15. **Grand livre budgétaire** : entrées par nature, ajustements tracés (raison, auteur, total visé), baselines versionnées, clôture mensuelle, journal des corrections. (F-DAT-16..18 ; R-DAT-68, 79..84, 95, 96 ; C-DAT-48)
16. **Instantanés immuables avec empreinte.** (R-DAT-100)
17. **Modèles** : jalons, création de tâches en lot, gabarits de sous-tâches, chaînes de prédécesseurs. (C-DAT-105..108 ; §4.6)
18. **Traçabilité et journal** : `Created/Updated/Deleted/Corrected/Taken/Cancelled By/On`, journal technique. Introduire l'identité utilisateur. (F-DAT-07, 22 ; R-DAT-22, 33)
19. **Contrat d'export** stable pour le reporting : types, clés, défauts, ordre de chargement, exclusion des supprimés. (F-DAT-24 ; R-DAT-87..93)
20. **Imports hérités** : tracker v1 (28 tables), archives anciennes, ECE. (F-DAT-26 ; R-DAT-48)
21. **Amorçage du pack de configuration** : contenu livré écrit une seule fois dans une table vide ; mises à jour de données numérotées. (F-DAT-27 ; C-DAT-56, 103..111)
22. **Messages avec listes plafonnées** (5, 15, 4 cas). (C-DAT-73, 74)

## 3. Algorithmes à coder

1. **Normalisation et clés naturelles** (R-DAT-07, 08). Entrée : segments. Majuscules, tous les espaces retirés ; `Transition Key` = `PROJECT|PART` ; `Activity Key` = `PROJECT|PART||TYPE` (TYPE = nom du type) ; l'ancienne forme à 4 segments se lit ; nombre et texte identiques. Listes : casse, espaces, tirets, soulignés ignorés.
2. **Génération d'identifiants** (R-DAT-04, 05). UUID v4 vérifié unique, 20 essais puis erreur. Séquence = max + 1 au format `00`. Stages : max calculé aussi sur les stages cités par les types, plancher `S07`, `S03` jamais redonné.
3. **Code d'un type d'activité** (R-DAT-99). Depuis le nom : majuscules, sans accents, autres caractères → `_`, 30 caractères, suffixe `_2`…, préfixe `TYPE_` si le résultat commence par `CUSTOM_`. Immuable. `Sort Order` : bas du stage, échange `Move Up`/`Move Down`, ex æquo renumérotés 10, 20, 30.
4. **Verdict de compatibilité** (R-DAT-13). Entrées `stored`, `minAddin`, `addin` → `TOO_OLD` (lecture seule) / `NEWER` (écriture, avis unique) / `MIGRATE` / `CURRENT`, dans cet ordre.
5. **Séquence de migration** (R-DAT-14..16, 20, 21, 23). Refus préalables, contrôle des conflits de renommage et du registre, une sauvegarde si renommage ou étape, `min` relevé avant, renommages, ajouts, étapes ordonnées avec `migration_step_done`, version écrite en dernier. Échec : lecture seule, reprise à l'étape suivante.
6. **Étape 17 — coût initial** (R-DAT-18, 60). `Forecasted Total Cost` non numérique := `Estimated Cost` arrondi au cent, 0 si négatif ou absent ; valeur existante intouchée. Lecture équivalente tant que l'étape n'a pas tourné.
7. **Étape 19 — traduction des Start Date** (R-DAT-19 ; C-DAT-73). Sept issues : `NONE`, `SAME`, `LEAD` (lead := fin − début), `CONFLICT` (lead propre gardé), `NO_END`, `REFUSED` (début > fin ou > 36500 jours), `TEXT`. S'applique aussi aux archives < 19 et au v1.
8. **Start Date dérivée** (R-DAT-86). Activité ouverte avec fin : fin − lead effectif (propre, sinon défaut du type, sinon 0), jours calendaires sans +1. Sans fin, lead illisible, close ou supprimée : valeur figée. Saisir un début modifie le lead ou la fin. Cinq validations.
9. **Cascade de suppression** (R-DAT-36). Un seul lot pour la ligne et ses descendants vivants ; un descendant déjà supprimé garde sa marque ; Part supprimable seulement sans PN Level vivant ; renvoie le nombre de lignes marquées.
10. **Masquage des dépendants** (R-DAT-37, 81, 90). Est caché tout enregistrement dont un ancêtre est supprimé, par identifiant puis par clé ; les Schedule Baselines jamais ; les ajustements cachés comptent encore pour l'unicité.
11. **Restauration** (R-DAT-39..41). Candidats = supprimés dont le parent est vivant. Restaure la ligne et les descendants du même lot (aujourd'hui < 0,5 s d'écart). Refus ordonnés : plus supprimé, parent supprimé ou disparu, Part d'un PN Level entraîné supprimée, jumeau vivant (activité de même type, tâche de même titre). Réaligne les copies de nom.
12. **Refus « numéro tenu par un supprimé »** (R-DAT-38).
13. **Archive : collecte et effacement** (R-DAT-44..46). Candidats COMPLETED / CANCELLED / supprimés avec numéro. Appartenance par liens P, N, K, T, A, O, B sur 18 tables, parents d'abord ; effacement seulement après écriture et vérification des fichiers ; refus si une ligne appartient à deux projets du geste.
14. **Import d'archive** (R-DAT-47..50, 84). Identifiants conservés ; cinq refus par table ; traduction des renommages ; conversions < 17 et < 19 ; noms eSync courants ; pièces absentes listées, pièce supprimée = refus ; recalage de 8 colonnes de référentiel par numéro (existe → reste ; sinon vivant de même numéro ; sinon vidé) avec décompte.
15. **Conversion de devises** (R-DAT-51..57). Devise effective : activité → projet → défaut (projet à devise vide = `USD` en dur). Facteur = 1 si même code, sinon `Rate(A)/Rate(B)`, impossible sans taux, jamais 1 supposé. Validation du code et du taux. Rebasage à 10 décimales lors de *Set as Default*.
16. **Forecast calculé** (R-DAT-58..67). Par projet : activités non cachées, non `CANCELLED`, avec montant. Montant retenu = `Forecasted Total Cost` (négatif → 0). Catégorie et Budget Type : activité → type → suggestion par le nom → `OTHER` / `MANAGED`. Fenêtre = fin − lead … fin. Modes `START`, `END`, `EQUAL` (parts au cent, reste sur le dernier mois), `MANUAL`. Sans fin : tout « not dated » (mois 0). Répartition dans la devise de l'activité, puis conversion et arrondi (écart sur le dernier mois, sans négatif). Activités sans taux exclues et nommées (15 max). Le détail du premier mois (`FIRST_MONTH_COUNTS_REMAINING_DAYS`) est dans l'inventaire Budget.
17. **Spread MANUAL** (R-DAT-63, 69, 76..78). `Amount` prime sur `Percent` ; même mois additionné ; cents restants au dernier mois quand 100 % ; « not dated » = retenu − mois ≥ 0 ; si les mois dépassent, le total = somme des mois ; négatif → 0 ; « à revoir » si > 100 % ou négatif.
18. **Total d'une activité** (R-DAT-67) : `retained`, `spreadTotal`, `notDated`.
19. **Matérialisation du forecast** (R-DAT-71..75). Plan par diff : rapprochement des lignes `DERIVED` par (`Activity ID`, mois) ; mise à jour, ajout, retrait, recyclage ; BASELINE, ACTUAL et ADJUSTMENT jamais touchés ; mois à 0 non écrits ; un échec ne bloque jamais.
20. **Classification et lecture des ajustements** (R-DAT-68, 79..81). Trois sortes (total FORECAST, sous-total, total projet `#TOTAL`) reconnues par combinaison de champs ; unicité par clé ; alerte « ADJUSTMENT OFF TARGET: » (4 max).
21. **Niveau d'une entrée de budget** (R-DAT-95) : activité > transition > catégorie > Budget Type.
22. **Baseline budgétaire** (R-DAT-96) : un seul DRAFT, un seul CURRENT, versions appliquées immuables, composition des lignes.
23. **Clôture mensuelle et alertes de variance** (C-DAT-48..50). Clôture effective = max(réglage, avant-dernier mois) ; `Close Month...` / `Reopen Month...` ; proposition à partir du 20 ; mois futur sans nouvel ACTUAL ; mois clos → raison obligatoire et ligne de journal (R-DAT-82). Alerte si l'écart dépasse strictement 30000 ou 10 %.
24. **Suivi des clés du journal des corrections** (R-DAT-83) : toute réécriture d'`Activity Key` est répercutée, dans la même transaction.
25. **Propagation des renommages** (R-DAT-85) : deux propriétaires, cinq copies, lignes vivantes seulement.
26. **Façade fournisseur** (R-DAT-97) : première ligne `CURRENT` et première `FUTURE` → 14 colonnes ; montants en USD seulement.
27. **Empreinte de baseline** (R-DAT-100) : `F1-` + FNV-1a 32 bits du texte canonique de chaque ligne (séparateur caractère 31), somme modulo 2³² ; recalculée à la lecture, « Altered » si écart.
28. **Filtre d'un Phase Template par Substantiation Type** et unicité par recouvrement (§4.6 `tb_phase_template_items`).
29. **Coût d'une ligne ECE** par `Cost Category` et sa valeur par défaut (§4.6 `tb_ece`).
30. **Invalidation du cache du forecast** par sources (R-DAT-70 ; C-DAT-102).
31. **Lecture tolérante des types** (R-DAT-88) : booléens, dates en trois formes, schéma à 9 chiffres (R-DAT-23).

## 4. Dimensions de configuration

- **Entités et champs** : 33 tables métier et 4 techniques (§4). Champs client de Project et PN Level à livrer comme champs personnalisés. Règles de nommage : R-DAT-06.
- **Statuts et vocabulaires, avec rôle sémantique** (C-DAT-80..98) : `Project Status` (4, vide → `ACTIVE`) ; `Project Phase` (6) ; `GWT Gate Status` (4) ; statut work item/activité/tâche (5 : `OPEN`, `IN PROGRESS`, `BLOCKED`, `COMPLETED`, `CANCELLED` ; anciennes graphies lues) ; PO (5) ; baseline (3) ; référence externe (5) ; `Entry Type` (3) ; `Budget Type` (`MANAGED`, `CAPITAL`, réservé `UNKNOWN`) ; `Expense Category` (7, réservé `ADJUSTMENT`) ; `Spread Mode` (4, libellé « Even ») ; `Sourcing Role` (2) ; `Level` / `Scope` ; `ECE Scope` (3) ; `Cost Category` (5) ; provenance (18 valeurs, jamais rejetée, C-DAT-96).
- **Listes livrées** : `PROJECT_TYPE` 12 valeurs (`TRANSFER`, `RESOURCING`, `INSOURCING`… C-DAT-103) ; `SUBSTANTIATION_TYPE` 8 (`CR`, `CRAM`, `QS`… C-DAT-104).
- **Stages** : 5 (S01 *Sourcing Strategy*, S02 *Project Launch*, S04 *Development*, S05, S06), couleurs hex, `On Transitions` (C-DAT-105).
- **Types d'activité** : 76 livrés (`LAUNCH_BC`, `DEV_PPAP`, `INIT_QUOTE_RECEIVED`…), 37 eSync, 5 renommages livrés (C-DAT-108 ; liste dans l'inventaire Catalogue).
- **Modèle de Milestones `DEFAULT`** : 7 jalons (*Initiating*, *Gate A*, *Gate C*…) avec Closing Activity et types requis (C-DAT-106). **Phase Templates** : aucun livré, « eSync » construit (C-DAT-107).
- **Rôles** : 23 (`PROJECT_LEADER`, `STO_PE`… C-DAT-109). **Types de documents** : 26 (`CRAM`, `NNPO`, `ECE`… C-DAT-110). **Mapping ECE → type** : C-DAT-111.
- **Devises** : `USD` taux 1, `CAD` sans taux ; défaut `USD` ; précision 10 (C-DAT-28, 76..78).
- **Seuils et paramètres d'espace** : `Tracker_ActualsClosedThrough`, alertes 30000 / 10 %, statuts archivables (C-DAT-48..50, 63).
- **Préférences d'affichage** (aujourd'hui partagées, à passer par utilisateur) : Schedule — colonnes fixes, stages masqués, 5 modes avec priorités, vue active, 5 couleurs de famille `#305496` (C-DAT-03..11, 20..26) ; Gantt — périmètre, échelle `WEEKS`…`YEARS`, niveaux, chemin critique, baseline (C-DAT-12..16, 27) ; Budget — projet, vue, bornes, niveau, détail, totaux, filtres (C-DAT-29..42) ; Variance (C-DAT-43, 44) ; Agenda 4 semaines (C-DAT-45) ; Milestones (C-DAT-46, 47) ; racine documentaire (C-DAT-02).
- **Arbre de cascade, entités soft-delete, périmètre d'archive, liens recalés, copies de nom, entités hors undo, sources du forecast** (C-DAT-64..68, 101, 102).
- **Formats d'identifiants et préfixes** (C-DAT-71) ; **libellés et messages**, en anglais, citant les chemins de menu (C-DAT-79, 97, 100) ; **plafonds de listes** (C-DAT-74).
- **Mappings d'import** : contrat v1 (28 tables), renommages déclarés par schéma (R-DAT-24), ECE.
- **Booléens vides par table** : à uniformiser (C-DAT-99).

## 5. Propre à Excel

- **Classeur `.xlsx`, marqueur `Tracker_Data`, feuilles très cachées, liaison par en-tête** (F-DAT-01, 02, 23 ; R-DAT-01, 87) → espace de données par équipe ; vue d'administration des données brutes ; export respectant le contrat.
- **Format `@`, dates en numéro de série, `_x000D_`, `Lead Time` vu comme date** (R-DAT-02, 88) → codes en chaîne, dates ISO ; lectures tolérantes gardées pour l'import.
- **Garde de fraîcheur, état « à moitié écrit », écriture table par table** (R-DAT-28..30) → transactions atomiques.
- **Écrivain unique, co-éditeurs** (R-DAT-25..27) → local : un utilisateur ; serveur : verrou optimiste, invariants en contraintes.
- **Sauvegarde `_sauvegardes`, consigne de redémarrer Excel** (F-DAT-04 ; R-DAT-21) → point de reprise automatique avant migration destructive.
- **Traitements à l'enregistrement** : Start Date, copie du forecast, nettoyage (R-DAT-34, 71) → calcul à l'écriture ; forme des lignes `DERIVED` gardée à l'export.
- **Lignes « vidées » du spread** (R-DAT-77, 78) → suppression transactionnelle annulable.
- **Tolérance 0,5 s** (C-DAT-67) → identifiant de lot de suppression.
- **`tb_log` 500 lignes, `Tracker-log.txt`** (F-DAT-22) → journal applicatif.
- **Couleurs en entier RGB, `Tracker_DocumentRoot` à ancre `ONEDRIVE`/`PROFILE`** (C-DAT-02, 04..08) → couleurs hex ; pièces jointes ou URL.
- **Reprise des feuilles de vues, « Home »** (F-DAT-25 ; C-DAT-75) → sans objet.
- **Nom d'utilisateur Office, heure locale** (R-DAT-22) → identité de compte, UTC.
- **`Tracker_ScheduleToday`, `Tracker_PredecessorsSeeded`, `Tracker_FormEngine`** (C-DAT-17, 18, 51) → état technique interne ; clé retirée ignorée.
- **Clés naturelles, copies de noms, façade fournisseur** (R-DAT-07, 85, 97) → identifiants et jointures ; colonnes recalculées à l'export seulement.

## 6. Risques et points durs

1. **Vocabulaires codés en dur porteurs de règles.** Seules deux listes sont configurables ; rendre statuts, catégories et types configurables exige un rôle sémantique par valeur et des valeurs réservées (`UNKNOWN`, `ADJUSTMENT`, `#TOTAL`). (§5.4)
2. **Liens par nom et par numéro.** Activity→Type par nom, Activity→PN Level par numéros, `Activity Key` contenant le nom du type : tout renommage se propage (R-DAT-83, 85). Passer aux identifiants tout en sachant relire et réexporter les clés naturelles (imports v1, archives, Power BI).
3. **Forecast : algorithmes incomplets dans cet inventaire.** Répartition mensuelle exacte, arrondis, plan de copie, format JSON d'archive : modules `Dom_*` seulement sondés (§6 « Non couvert »). À recouper avec l'inventaire Budget avant de coder.
4. **Trois sortes d'ajustement dans une même table**, distinguées par combinaison de champs (R-DAT-79). Modéliser un type explicite, garder la traduction à l'import et à l'export.
5. **Sens variable du vide** : montant vide ≠ 0 sauf Budget Entry et PO ; `Is Active` vide = vrai ou faux selon la table ; devise vide = `USD` et non la devise par défaut. Normalisations de comparaison différentes selon le champ. (§5.4 ; C-DAT-99)
6. **Migrations et imports historiques** : 22 changements de schéma, 3 étapes de conversion, v1, archives anciennes (R-DAT-24). Reprendre au minimum l'import d'un classeur au schéma 23 et d'une archive.
7. **Invariants garantis par l'écrivain unique** : numérotation max + 1, un seul DRAFT, un ajustement par clé. À transformer en contraintes. (§5.3)
8. **Soft delete et unicité parmi les vivants**, avec restauration par lot et jumeaux ; l'undo est rompu par suppression et archive (R-DAT-31, 38, 41, 43).
9. **Réglages partagés à scinder** entre utilisateur et espace, sans changer les défauts ni les priorités entre modes d'affichage (C-DAT-09..11, 23, 24 ; §5.3).
10. **Écarts doc/code et contenus non énumérés** : nombres de colonnes, modèle `DEFAULT`, multi-`FUTURE`, `tb_ece.Value` (§4.10) ; les 76 types, 23 rôles, 26 types de documents, la liste eSync, les data updates 1 à 8 et les textes de sept messages de migration ne figurent pas dans cet inventaire (§6).
