# Données et réglages — modèle de données, stockage et paramètres (DAT)

## 1. Fonctionnalités

### F-DAT-01 — Création d'un classeur de données
- **Déclencheur** : commande de ruban `New Data Workbook` (aussi `Demo Workbook`, `Rebuild Workbook` ; menus décrits dans le sous-système Setup).
- **Ce que fait l'utilisateur** : choisit l'emplacement du fichier `<Name>-Tracker.xlsx`.
- **Résultat** : un classeur sans macro contenant une feuille visible, une feuille très cachée par table (37 tables `tb_*`, en-têtes en ligne 1), le nom défini `Tracker_Data` (=1) et les clés de `tb_meta` (`schema_version`, `min_addin_schema`, `created_on`, `created_by`, `data_update_done` = "0").
- **Sources** : Dat_Install.bas, schema/tables.yaml.

### F-DAT-02 — Reconnaissance et rattachement d'un tracker
- **Déclencheur** : ouverture ou activation d'un classeur.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : le classeur est traité comme tracker seulement s'il porte le marqueur `Tracker_Data` ET la table `tb_projects` ; toutes les lectures et écritures passent alors par un magasin unique (cache des tables en mémoire).
- **Sources** : Dat_Store.bas, Dat_Install.bas.

### F-DAT-03 — Mise à niveau automatique du schéma à l'ouverture
- **Déclencheur** : ouverture en écriture d'un tracker dont `schema_version` est inférieur à celui de l'application (23).
- **Ce que fait l'utilisateur** : rien ; il lit l'avis de fin.
- **Résultat** : renommages de tables/colonnes, tables et colonnes manquantes ajoutées, étapes de conversion de données (16, 17, 19), puis `schema_version` et `min_addin_schema` relevés ; un enregistrement ; un avis demandant à chaque utilisateur de redémarrer Excel avec la nouvelle version.
- **Sources** : Dat_Migrations.bas, Dat_Steps.bas, Dat_StartDates.bas, Dat_Install.bas.

### F-DAT-04 — Copie de sauvegarde automatique avant conversion
- **Déclencheur** : mise à niveau qui renomme ou convertit des données.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : une copie du fichier dans `_sauvegardes` à côté du tracker (repli : dossier `Tracker backups` de l'utilisateur) ; sans copie possible, la mise à niveau n'a pas lieu.
- **Sources** : Dat_Backup.bas, Dat_Migrations.bas.

### F-DAT-05 — Ouverture en lecture seule (fichier verrouillé, version trop ancienne, autre utilisateur)
- **Déclencheur** : fichier ouvert en lecture seule, application plus ancienne que `min_addin_schema`, ou un autre utilisateur déjà présent dans le fichier.
- **Ce que fait l'utilisateur** : consulte ; toute modification est refusée avec un message expliquant quoi faire.
- **Résultat** : mode « Read-only tracker » : rien n'est écrit sauf les réglages en mémoire ; les lignes de journal sont abandonnées en silence.
- **Sources** : Dat_Store.bas, Dat_Editors.bas, Dat_Migrations.bas.

### F-DAT-06 — Avis « tracker plus récent que l'application »
- **Déclencheur** : `schema_version` du fichier supérieur à celui de l'application mais `min_addin_schema` compatible.
- **Ce que fait l'utilisateur** : lit l'avis « Newer tracker » (une fois par classeur et par session).
- **Résultat** : l'écriture reste permise (changements additifs seulement) ; une ligne WARN au journal.
- **Sources** : Dat_Store.bas, Dat_Migrations.bas.

### F-DAT-07 — Trace de la dernière ouverture
- **Déclencheur** : ouverture en écriture.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : `tb_meta` reçoit `last_opened_by_version`, `last_opened_by_user`, `last_opened_on`.
- **Sources** : Dat_Migrations.bas.

### F-DAT-08 — Suppression douce (marquer au lieu d'effacer)
- **Déclencheur** : toute commande Delete sur un projet, une pièce, un PN Level, une activité, une tâche (`Delete Activity`, `Delete PN Level`, etc.).
- **Ce que fait l'utilisateur** : confirme la suppression (le nombre de PN Levels, activités et tâches emportés est annoncé).
- **Résultat** : la ligne et ses descendants vivants reçoivent `Deleted On` (même horodatage) et `Deleted By` ; ils disparaissent de toutes les vues, du budget et du forecast, mais restent dans les tables.
- **Sources** : Dat_Deleted.bas, docs/dictionnaire-de-donnees.md, docs/integration-pipeline.md.

### F-DAT-09 — Restore Deleted...
- **Déclencheur** : `Setup > Restore Deleted...`.
- **Ce que fait l'utilisateur** : choisit un élément supprimé dans la liste (projets, pièces, PN Levels, activités, tâches dont le parent est vivant).
- **Résultat** : la marque est retirée de l'élément et des descendants supprimés avec lui (même horodatage) ; refus motivé si un parent est supprimé ou si un jumeau vivant occupe sa place.
- **Sources** : Dat_Deleted.bas, Dat_NameCopies.bas.

### F-DAT-10 — Archive Projects...
- **Déclencheur** : `Setup > Archive Projects...`.
- **Ce que fait l'utilisateur** : choisit des projets COMPLETED, CANCELLED ou supprimés.
- **Résultat** : un fichier JSON par projet (`archive\<Project Number>-<yyyy-mm-dd>.json` à côté du classeur) contenant toutes ses lignes dans 18 tables ; après écriture et vérification du fichier, ces lignes sont réellement effacées du tracker. Les référentiels restent.
- **Sources** : Dat_Archive.bas, docs/integration-pipeline.md.

### F-DAT-11 — Import Archive...
- **Déclencheur** : `Setup > Import Archive...`.
- **Ce que fait l'utilisateur** : choisit un fichier d'archive.
- **Résultat** : le projet revient avec les mêmes identifiants ; les liens vers pièces, fournisseurs et employés sont recalés par numéro ; une archive plus ancienne est convertie (noms de colonnes, Forecasted Cost, Start Date) ; refus si un identifiant est déjà utilisé.
- **Sources** : Dat_Archive.bas, Dat_ArchiveLinks.bas.

### F-DAT-12 — Réglages persistants du classeur
- **Déclencheur** : tout écran qui mémorise un choix (filtres Budget, Gantt Settings..., vues du Schedule, Schedule Colors..., Document Root..., Currencies...).
- **Ce que fait l'utilisateur** : règle l'écran ; rien d'autre.
- **Résultat** : une ligne `Key`/`Value` dans `tb_settings`, écrite immédiatement, partagée par tous les utilisateurs du fichier.
- **Sources** : Dat_Settings.bas, schema/settings.yaml.

### F-DAT-13 — Devises et taux de change
- **Déclencheur** : `Setup > Settings > Currencies...` (écriture : sous-système Setup) ; toute saisie de montant ; affichage du Budget.
- **Ce que fait l'utilisateur** : tient la liste des devises, un taux par devise vers la devise par défaut, choisit la devise par défaut (*Set as Default*).
- **Résultat** : les listes de choix de devise, la conversion des montants d'activité vers la devise du projet, le signalement « (no rate) » quand un taux manque.
- **Sources** : Dat_Currencies.bas, schema/settings.yaml (`Tracker_DefaultCurrency`), docs/integration-pipeline.md.

### F-DAT-14 — Forecast calculé à partir des activités
- **Déclencheur** : affichage de la feuille Budget, de la Budget Variance, du formulaire d'activité.
- **Ce que fait l'utilisateur** : saisit `Forecasted Cost`, `Spread Mode`, dates et `Lead Time` sur les activités ; ne saisit jamais le forecast mensuel.
- **Résultat** : une entrée FORECAST par activité et par mois (plus une part « not dated »), dans la devise du projet, identique sur les trois écrans ; les activités sans taux sont nommées à part.
- **Sources** : Dat_Forecast.bas, Dat_Spread.bas, Dat_Currencies.bas.

### F-DAT-15 — Copie du forecast dans `tb_budget_entries` à chaque enregistrement
- **Déclencheur** : enregistrement du classeur.
- **Ce que fait l'utilisateur** : enregistre.
- **Résultat** : les lignes FORECAST `DERIVED` de `tb_budget_entries` deviennent exactement le forecast calculé (pour Power BI, qui lit le fichier fermé) ; BASELINE, ACTUAL et ajustements ne sont jamais touchés.
- **Sources** : Dat_ForecastCopy.bas, docs/integration-pipeline.md.

### F-DAT-16 — Répartition manuelle par mois (Spread Mode MANUAL)
- **Déclencheur** : fenêtre *Spread...* du formulaire d'activité (sous-système Schedule/Budget).
- **Ce que fait l'utilisateur** : saisit par mois un montant OU un pourcentage.
- **Résultat** : une ligne par mois dans `tb_activity_spread`, relue par le forecast ; l'enregistrement du formulaire reste annulable.
- **Sources** : Dat_Spread.bas.

### F-DAT-17 — Ajustements de sous-totaux et de totaux du Budget (lecture)
- **Déclencheur** : affichage du Budget / de la Variance ; saisie d'un total dans une cellule de (sous-)total (écriture : sous-système Budget).
- **Ce que fait l'utilisateur** : tape un total et une raison.
- **Résultat** : une ligne `ADJUSTMENT` portant l'écart ; elle est relue comme une entrée du budget, jamais rattachée à une activité.
- **Sources** : Dat_Adjustments.bas, Dat_Forecast.bas (ProjectAdjustments).

### F-DAT-18 — Journal des corrections des ACTUAL : suivi des clés de ligne
- **Déclencheur** : renommage d'un type d'activité, mise à jour eSync, changement de niveau, Import Archive.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : la colonne `Activity Key` de `tb_actual_corrections` suit la ligne de budget renommée ; aucun montant, raison, auteur ni date n'est modifié.
- **Sources** : Dat_Corrections.bas.

### F-DAT-19 — Propagation d'un renommage de projet ou de fournisseur
- **Déclencheur** : modification de `Project Name` (tb_projects) ou `Supplier Name` (tb_suppliers).
- **Ce que fait l'utilisateur** : renomme dans le formulaire.
- **Résultat** : toutes les copies du nom dans les tables enfants (lignes vivantes portant le même numéro) sont réécrites dans la même transaction.
- **Sources** : Dat_NameCopies.bas.

### F-DAT-20 — Start Date dérivée écrite à l'enregistrement
- **Déclencheur** : enregistrement du classeur.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : pour chaque activité ouverte ayant une fin, `Start Date` = `Forecasted Completion Date` − lead time effectif, écrit seulement là où la valeur diffère.
- **Sources** : Dat_StartDates.bas.

### F-DAT-21 — Annulation (Undo) et retour arrière sur échec
- **Déclencheur** : commande `Undo` ; échec d'une écriture.
- **Ce que fait l'utilisateur** : annule son dernier geste.
- **Résultat** : le magasin journalise les changements d'un « geste » (hors tables techniques) pour pouvoir les défaire ; une écriture qui échoue remet les tables dans l'état lu.
- **Sources** : Dat_Store.bas, Dat_Table.cls (détail du journal : sous-système App).

### F-DAT-22 — Journal technique
- **Déclencheur** : tout événement notable (lecture seule, conversion, copie sautée, échec) ; commande `Open Log`.
- **Ce que fait l'utilisateur** : consulte le journal.
- **Résultat** : table `tb_log` (500 lignes au plus) dans le classeur, et fichier `Tracker-log.txt` dans `%TEMP%`.
- **Sources** : schema/tables.yaml, Dat_Store.bas.

### F-DAT-23 — Feuilles de données cachées
- **Déclencheur** : `Show Data Sheets` / `Hide Data Sheets`.
- **Ce que fait l'utilisateur** : affiche les tables brutes pour les inspecter ou les corriger à la main.
- **Résultat** : les feuilles dont le nom commence par `_` ou `tb_`, ou qui portent une table du schéma, sont les feuilles de données ; une cellule tapée à la main invalide le cache de la table (relue à la prochaine lecture).
- **Sources** : Dat_Install.bas (IsHiddenSheetName), Dat_Store.bas (Invalidate).

### F-DAT-24 — Contrat de lecture externe (Power BI / ETL)
- **Déclencheur** : extraction du fichier fermé par un pipeline.
- **Ce que fait l'utilisateur** : rien dans l'application.
- **Résultat** : 33 tables métier lisibles par nom de table et par en-tête, avec types, clés, valeurs permises, ordre de chargement, règles d'exclusion des lignes supprimées et contrôles recommandés.
- **Sources** : docs/integration-pipeline.md, schema/tables.yaml.

### F-DAT-25 — Reprise des feuilles de vues héritées
- **Déclencheur** : `Rebuild Workbook` / mise à niveau.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : feuilles de vues renommées (« Budget Matrix » → « Budget », « Part Level Schedule » → « PN Level Schedule », « Gates » → « Milestones », « Schedule » → « Project Schedule » + « PN Level Schedule ») ; une feuille de l'utilisateur portant un nom réservé devient « <nom> (user) », une ancienne vue avec contenu ajouté est gardée « <nom> (old) » ; la feuille « Home » héritée est retirée.
- **Sources** : Dat_Install.bas.

### F-DAT-26 — Reprise d'un tracker v1
- **Déclencheur** : `Import Tracker v1` (sous-système Import).
- **Ce que fait l'utilisateur** : désigne l'ancien classeur `.xlsm`.
- **Résultat** : les 28 tables v1 du contrat sont lues par leurs colonnes d'origine ; les colonnes v2 absentes restent vides ; `Budget Currency` = USD ; les Start Date sont traduites comme à l'étape 19.
- **Sources** : schema/v1_contract.json, schema/tables.yaml (`renamed_from`), docs/integration-pipeline.md.

### F-DAT-27 — Amorçage des référentiels livrés
- **Déclencheur** : création d'un tracker, ouverture en écriture (data updates), `Reset Workbook Data...`.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : listes de valeurs, stages, devises, modèle de Milestones `DEFAULT`, catalogue de types, rôles, types de documents sont écrits une seule fois, uniquement dans une table/liste vide.
- **Sources** : docs/dictionnaire-de-donnees.md, Dat_Currencies.bas (dépendance : Dom_Rules, Set_DataUpdates, Set_Catalog).

## 2. Règles et logique métier

### A. Modèle et schéma

### R-DAT-01 — Reconnaissance d'un classeur de données
Un classeur est un tracker si et seulement si (a) il porte le nom défini `Tracker_Data` et (b) il contient la table nommée `tb_projects`. Aucune donnée métier ne vit hors des tables nommées. Les réglages sont des lignes de `tb_settings`, sauf `Tracker_Data` (le marqueur).
**Sources** : Dat_Store.bas: IsDataWorkbook ; docs/integration-pipeline.md §1.

### R-DAT-02 — Types de colonnes et format de stockage
Cinq types : `text`, `number`, `date`, `bool`, `id`. Format appliqué à la création d'une colonne : `text` et `id` → format Texte (`@`, posé avant la valeur, pour garder les zéros de tête d'un numéro comme `0332417130`) ; `date` → `yyyy-mm-dd`, ou `yyyy-mm-dd hh:mm` quand l'en-tête se termine par « On » ou vaut « Timestamp » (horodatage, heure locale du poste, sans fuseau) ; sinon `General`. Un montant est un nombre ; cellule vide = « pas de montant » (jamais 0, sauf mention contraire). Les valeurs de réglage sont du texte invariant (point décimal, « True »/« False »).
**Sources** : Dat_Install.bas: ColumnFormat ; Dat_Table.cls (en-tête) ; docs/dictionnaire-de-donnees.md §1 (R6).

### R-DAT-03 — Formats d'identifiants
`uuid` (clé générée), `sequence` (préfixe + numéro), `derived` (identifiant du parent + rang), `code` (clé lisible saisie ou fournie), `none` (pas de clé : `tb_ece`, `tb_log` ; clé composite : `tb_ece_activity_map`, `tb_value_lists`). Un identifiant n'est jamais renuméroté ni réutilisé.
**Sources** : schema/tables.yaml ; Dat_Store.bas: NewId.

### R-DAT-04 — Génération d'un UUID
UUID version 4, 36 caractères, en minuscules. L'unicité est vérifiée dans la table ; jusqu'à `MAX_ID_ATTEMPTS = 20` essais, puis erreur « No unique id could be generated for <table>. ». Un nouvel identifiant est refusé en mode lecture seule.
**Sources** : Dat_Store.bas: NewUuid, NewId.

### R-DAT-05 — Identifiants séquentiels et dérivés
Séquence : préfixe + `Format(plus grand numéro existant + 1, "00")` (`TPL-01`, `PTPL-01`, `VW-01`, `S07`). Stages : le prochain identifiant est calculé sur les Stage ID existants ET sur les stages encore cités par les types d'activité ; jamais en dessous de `S07` (S01–S06 livrés, S03 retiré et jamais redonné). Dérivés : `<Template ID>-NN` (`DEFAULT-01`, `PTPL-01-01`) pour `tb_milestone_template_milestones` et `tb_phase_template_items` ; `<Baseline ID>-NNNN` pour `tb_schedule_baseline_dates`. Le modèle de Milestones livré a l'identifiant fixe `DEFAULT`.
**Sources** : Dat_Store.bas: NewId (DERIVED_KEY_TABLES) ; schema/tables.yaml (dépendance : Dom_Rules.NextStageId).

### R-DAT-06 — Les neuf règles de normalisation
R1 un nom canonique en anglais, Title Case, ASCII, motif `<Entity> <Attribute>` ; suffixes réservés `... ID` (clé de substitution), `... Number` (clé métier lisible), `... On` (date d'événement), `... Status` (domaine fermé). R2 un fait, un lieu : un libellé n'est pas stocké à côté de son code ; les noms/numéros recopiés dans les tables enfants sont des copies d'affichage, le lien qui fait foi est l'ID. R3 un groupe répétitif devient des lignes (jalons, rôles, références externes, demande annuelle). R4 ce qui se calcule ne se stocke pas (nombre de pièces = COUNT des transitions ; totaux de budget). R5 chaque attribut a une seule granularité (projet, pièce, projet × pièce). R6 tout montant porte sa devise et sa nature, et est stocké en nombre. R7 un statut est un vocabulaire fermé : une valeur hors liste est rejetée, jamais remplacée par un défaut ; casse, espaces, tirets et soulignés ne comptent pas à la comparaison. R8 la provenance est une donnée de ligne (`Source Type`), pas une colonne par champ. R9 la granularité est portée par la table, jamais par le nom. Exception actée (schéma 18) : les noms de colonnes demandés par le client (`PN ...`, `eCAR #`...) l'emportent sur R1 et R9.
**Sources** : docs/dictionnaire-de-donnees.md §1.

### R-DAT-07 — Clés naturelles normalisées
`Transition Key` = `PROJECT|PART` ; `Activity Key` = `PROJECT|PART||TYPE` (segment catégorie vide ; `PART` vide pour une activité de projet : `RSG20230159|||GATEACOMPLETION`). Normalisation de chaque segment : majuscules, TOUS les espaces retirés. `TYPE` est le NOM du type d'activité normalisé (pas son code). Une clé écrite à l'ancienne forme avec groupe (`P|PART|GROUP|TYPE`) se lit dans la nouvelle forme. Une `Transition Key` sans partie pièce désigne le projet. Deux activités du même type sur une même pièce sont interdites (la clé serait en double).
**Sources** : docs/integration-pipeline.md §2, §3.3 ; Dat_Deleted.bas: TransitionKeyHidden, ActivityKeyHidden (dépendance : Dom_Rules.ActivityKey, Dom_Cpm.GroupKey).

### R-DAT-08 — Comparaison des codes et valeurs par défaut des listes
Un code (numéro de projet, de pièce, de fournisseur, de PO, code de type) se lit toujours comme du texte ; clé de comparaison : majuscules, espaces retirés (`3017812` nombre et `"3017812"` texte sont la même pièce). Les colonnes sont résolues par en-tête, sans tenir compte de la casse, jamais par position. Une liste fermée se compare sans casse ; une cellule vide prend la valeur par défaut déclarée du champ (voir §4) ; à l'écriture, une valeur hors liste est refusée.
**Sources** : docs/integration-pipeline.md §2 ; Dat_Table.cls: Bind ; docs/dictionnaire-de-donnees.md (R7).

### R-DAT-09 — Liens par identifiant, repli par numéro
Les UUID sont les vraies clés primaires et étrangères. Partout où un lien est cherché, l'ordre est : identifiant d'abord, numéro/clé normalisé ensuite (projet : `Project ID` puis `Project Number` ; pièce : `Part ID` puis `Part Number` ; PN Level : `Transition ID` puis clé projet|pièce ; activité : `Activity ID` puis `Activity Key`). Quand un numéro est porté à la fois par une ligne vivante et une ligne supprimée, la ligne vivante gagne.
**Sources** : Dat_Deleted.bas: FoundRow, BuildLookups ; Dat_Currencies.bas: ProjectCurrency ; docs/integration-pipeline.md §3.

### R-DAT-10 — Évolution du schéma
Le schéma porte un numéro entier (`schema_version`, 23 aujourd'hui). Une colonne ne s'ajoute qu'en FIN de table ; un renommage se déclare (`renamed_from`, avec le schéma du renommage) ; une suppression se déclare (`removed_columns`) ; une colonne ne disparaît jamais autrement (les colonnes héritées vides restent). Une table peut être renommée de la même façon (feuille comprise). Le schéma gelé de la version courante est conservé pour comparaison (snapshot).
**Sources** : schema/tables.yaml (en-tête) ; Dat_Migrations.bas.

### R-DAT-11 — Lecture tolérante d'un classeur non converti
Un classeur ouvert en lecture seule ou en co-édition n'est pas converti. Dans ce cas : une colonne renommée par un schéma plus récent, encore sous son ancien en-tête, est lue et écrite sous son nom courant ; une colonne absente se lit vide ; une table absente (`tb_currencies`, `tb_activity_spread`, `tb_actual_corrections`) se lit comme vide (devises : les devises livrées USD, CAD) ; une table sans colonne `Deleted On` n'a aucune ligne supprimée ; sur un classeur d'avant le schéma 17, un `Forecasted Total Cost` sans nombre compte l'`Estimated Cost` (R-DAT-60).
**Sources** : Dat_Table.cls: Bind ; Dat_Currencies.bas ; Dat_Spread.bas: HasTable ; Dat_Deleted.bas: IsDeletedRow ; Dat_Forecast.bas: CostAt.

### B. Versions et migration

### R-DAT-12 — Méta-données de version (`tb_meta`)
Clés : `schema_version` (schéma des données), `min_addin_schema` (schéma minimal d'une application autorisée à écrire), `migration_step_done` (dernière étape de conversion réussie), `data_update_done` (dernière mise à jour de données appliquée ; « 0 » à la création), `created_on` (horodatage ISO), `created_by` (titre de l'application), `last_opened_by_version`, `last_opened_by_user`, `last_opened_on`. Une valeur n'est réécrite que si elle change.
**Sources** : Dat_Install.bas: CreateDataWorkbook, ReadMeta, WriteMetaIfChanged ; Dat_Migrations.bas.

### R-DAT-13 — Verdict de compatibilité
Entrées : `stored` (schema_version du fichier), `minAddin` (min_addin_schema du fichier), `addin` (schéma de l'application). Dans l'ordre : `minAddin > addin` → `TOO_OLD` (lecture seule, message invitant à mettre l'application à jour) ; `stored > addin` → `NEWER` (écriture permise, avis une fois) ; `stored < addin` → `MIGRATE` ; sinon `CURRENT`. Constante `MIN_ADDIN_SCHEMA = 23` : écrite dans le fichier à chaque mise à niveau.
**Sources** : Dat_Migrations.bas: Compatibility.

### R-DAT-14 — Séquence de mise à niveau
1) Refus préalables : fichier en lecture seule, magasin en lecture seule, verdict TOO_OLD ou NEWER, co-éditeurs présents → pas de mise à niveau. 2) Préparation : liste des renommages en attente et contrôle de conflit (R-DAT-15) ; contrôle du registre des étapes (R-DAT-16) ; UNE sauvegarde si renommages > 0 ou étapes > 0 (R-DAT-21) ; `min_addin_schema` relevé AVANT le premier changement. 3) Renommages (feuille, table, en-têtes). 4) Tables manquantes créées, colonnes manquantes ajoutées en fin avec leur format. 5) Étapes de conversion dans l'ordre, `migration_step_done` écrit après chacune. 6) `min_addin_schema` puis `schema_version` écrits en dernier. 7) Un enregistrement du fichier à l'ouverture. 8) Avis : les renommages (« Gates are now called Milestones. », « Request Date is now called Start Date. », « Some project, part and PN Level columns now carry the names of the requested field list (for example BCM Number is now Business Case #). »), ce qui a été converti ou non, et la consigne que chaque utilisateur redémarre Excel. Les ajouts purs (tables/colonnes) ne demandent ni sauvegarde ni étape.
**Sources** : Dat_Migrations.bas: Upgrade, PrepareChanges, ApplyRenames, ApplySteps.

### R-DAT-15 — Refus d'un renommage en conflit
Un renommage est refusé (rien n'est changé) quand : l'ancienne et la nouvelle table existent toutes deux ; la structure du classeur est protégée ; le nom de feuille cible est déjà pris ; l'ancienne et la nouvelle colonne existent toutes deux (message demandant de renommer ou retirer la colonne ajoutée à la main).
**Sources** : Dat_Migrations.bas: PrepareChanges.

### R-DAT-16 — Registre des étapes de conversion
Étapes enregistrées : `Array(16, 17, 19)` ; `FIRST_STEP_SCHEMA = 4`. Étapes en attente = celles strictement au-dessus de `schema_version` ET de `migration_step_done`, et ≤ schéma de l'application. Chaque étape est idempotente (rejouable). Un registre incohérent arrête la mise à niveau avant tout changement.
**Sources** : Dat_Steps.bas: StepTargets, PendingSteps, RegistryProblem, NeedsBackup.

### R-DAT-17 — Étape 16 : colonnes retirées
Après le renommage `Request Date` → `Start Date`, les colonnes déclarées retirées (`Linked activity`, `Linked Activity ID` de `tb_activities`) sont supprimées ; leurs valeurs sont perdues (décision du demandeur).
**Sources** : Dat_Steps.bas: RemoveDeclaredColumns ; schema/tables.yaml.

### R-DAT-18 — Étape 17 : Forecasted Cost initial
Pour chaque activité (supprimées comprises) dont `Forecasted Total Cost` ne contient pas de nombre : écrire `Estimated Cost` arrondi au cent, ou 0 si l'estimé est négatif ou absent. Une valeur existante (0 ou négative comprise) n'est pas touchée. But : aucun total ne change. `CostsFilled` = schéma ≥ 17 ou étape 17 faite.
**Sources** : Dat_Steps.bas: FillForecastedCosts ; Dat_Migrations.bas: CostsFilled (dépendance : Dom_Forecast.TryInitialCost).

### R-DAT-19 — Étape 19 : traduction des Start Date saisies
Par activité, lead time par défaut du type retrouvé par code normalisé puis par nom. Issues : `CONVERT_NONE` (activité close, supprimée, ou sans Start Date : rien) ; `CONVERT_SAME` (Start Date déjà = fin − lead time) ; `CONVERT_LEAD` (activité ouverte avec fin, sans lead time propre : `Lead Time` := fin − début, en jours calendaires entiers, sans +1) ; `CONVERT_CONFLICT` (un `Lead Time` propre déjà saisi contredit : il est GARDÉ, la Start Date deviendra fin − lead time ; constante `CONVERSION_REPLACES_LEADS = False`) ; `CONVERT_NO_END` (pas de fin : laissé tel quel, aucune fin créée ; constante `CONVERSION_CREATES_ENDS = False`) ; `CONVERT_REFUSED` (début après la fin, ou plus de 36500 jours avant, ou début qui n'est pas une date : nommé dans l'avis, la Start Date prendra la valeur dérivée au prochain enregistrement) ; `CONVERT_TEXT` (fin ou lead time propre en texte illisible : nommé et laissé). L'avis nomme au plus `MAX_NAMED_PER_PROJECT = 5` lignes par projet et `MAX_PROJECT_LINES = 100` projets ; le détail va au journal. La même traduction s'applique à l'import d'une archive de schéma < 19 et d'un tracker v1.
**Sources** : Dat_Steps.bas: TranslateStartDates ; Dat_StartDates.bas: TranslateRow (dépendance : Dom_StartDate).

### R-DAT-20 — Échec d'une étape de conversion
Une étape qui échoue lève une erreur ; `migration_step_done` garde la dernière étape réussie ; le classeur reste en lecture seule pour la session et un avis le dit. À la prochaine ouverture, la mise à niveau reprend à l'étape suivante (les renommages déjà faits ne sont pas refaits).
**Sources** : Dat_Migrations.bas: ApplySteps, StepFailedNotice.

### R-DAT-21 — Sauvegarde avant conversion
Une seule copie par mise à niveau, avant les renommages/étapes : `<dossier du tracker>\_sauvegardes\<nom> <yyyy-mm-dd hhnnss> schema<N>.<ext>` (`.xlsx` si le classeur n'a pas d'extension). Repli quand le chemin est une URL https (SharePoint/OneDrive) ou que la copie échoue : `<dossier par défaut d'Excel, sinon %USERPROFILE%\Documents, sinon %USERPROFILE%>\Tracker backups`. Aucune sauvegarde possible → rien n'est changé.
**Sources** : Dat_Backup.bas.

### R-DAT-22 — Trace d'ouverture
À l'ouverture en écriture (jamais sur un classeur en lecture seule ou co-édité) : `last_opened_by_version` = version de l'application, `last_opened_by_user` = nom d'utilisateur Office (200 caractères au plus ; une espace est ajoutée devant si le nom commence par `=`, `+`, `-` ou `@`), `last_opened_on` = jour ISO. Écrit seulement si la valeur change.
**Sources** : Dat_Migrations.bas: StampOpening.

### R-DAT-23 — Lecture d'un numéro de schéma
Texte composé uniquement de chiffres, 9 caractères au plus ; sinon 0.
**Sources** : Dat_Migrations.bas: ParseSchemaNumber.

### R-DAT-24 — Historique des schémas (2 → 23)

| Schéma | Changement | min_addin | Sauvegarde / étape |
| --- | --- | --- | --- |
| 2 | `tb_transition.Priority` ajoutée | — | non |
| 3 | « Gate » → « Milestone » : tables `tb_gate_templates` → `tb_milestone_templates`, `tb_gate_template_gates` → `tb_milestone_template_milestones`, colonnes `Gate ID`/`Gate Name` → `Milestone ID`/`Milestone Name`, `tb_projects.Gate Template` → `Milestone Template` | 3 | sauvegarde |
| 4 | `tb_phase_templates`, `tb_phase_template_items`, `tb_projects.Phase Template`, `tb_activities.Predecessors` | 3 | non |
| 5 | `tb_phase_template_items.Substantiation Types` | 3 | non |
| 6 | `tb_schedule_views` | 3 | non |
| 7 | `tb_schedule_baselines`, `tb_schedule_baseline_dates` | 7 (release 2.3.0) | non |
| 8 | `tb_projects.SAP 200 000000`, `SAP 800 000000` | 7 | non |
| 9 | `Deleted On`, `Deleted By` sur 5 tables (suppression douce) | 9 | non |
| 10 | `tb_ece.Cost Category` | 10 | non |
| 11 | 6 colonnes ECE sur `tb_transition`, `tb_projects.ECE Comments` | 10 | non |
| 12 | `tb_currencies`, `tb_activities.Currency` ; data update 4 : USD taux 1, CAD sans taux | 12 | non |
| 13 | `Expense Category`, `Budget Type` sur les activités ; défauts sur les types ; forecast calculé (V-219) | 12 puis 13 | non |
| 14 | `tb_activity_spread` | 14 | non |
| 15 | `tb_budget_entries.Updated By`, `Target Amount` ; ajustement du total FORECAST | 15 | non |
| 16 | `Request Date` → `Start Date` ; `Linked activity`, `Linked Activity ID` retirées | 16 | sauvegarde + étape 16 |
| 17 | le budget d'une activité = `Forecasted Total Cost` seul | 17 | sauvegarde + étape 17 |
| 18 | 21 colonnes renommées, 22 ajoutées (noms demandés par le client) | 18 | sauvegarde |
| 19 | `Start Date` dérivée pour une activité ouverte | 19 | sauvegarde + étape 19 |
| 20 | `tb_actual_corrections` | 20 | non |
| 21 | ajustement de sous-total (`Source Reference` `GROUP`, clé de journal `#ADJUSTMENT`) | 21 | non |
| 22 | ajustement de total (`Source Reference` `TOTAL`, `Budget Type` `UNKNOWN`, clé `#TOTAL-ADJUSTMENT`) | 22 | non |
| 23 | `tb_project_events` | 23 | non |

Règle générale : `min_addin_schema` monte chaque fois qu'une application plus ancienne écrirait des données fausses (elle peut encore lire, plus écrire).
**Sources** : schema/tables.yaml (en-tête) ; Dat_Migrations.bas ; docs/integration-pipeline.md §3.6.

### C. Écriture, concurrence, réglages

### R-DAT-25 — Écrivain unique et mode lecture seule
Avant chaque écriture, dans l'ordre : (1) fichier ouvert en lecture seule → refus : « This tracker is open read-only (locked by someone else, opened as read-only, or a version from the history): your changes cannot be saved. To work in it, close it without saving and open it again when it is free. » ; (2) verdict TOO_OLD → refus avec le message de version ; (3) d'autres utilisateurs ont le fichier ouvert → refus (R-DAT-26, R-DAT-27). Un refus fait passer le classeur en mode lecture seule (mémorisé pour la session, annoncé une fois, titre « Read-only tracker ») ; les changements en attente sont abandonnés et l'action lève un refus ; les lignes de `tb_log` seules sont abandonnées sans message. Les réglages (`tb_settings`) restent modifiables en mémoire dans un classeur en lecture seule (ils ne seront pas enregistrés).
**Sources** : Dat_Store.bas: CheckWritable, RefusalOf, MarkReadOnly ; Dat_Settings.bas: SetValue.

### R-DAT-26 — Le premier arrivé garde l'écriture
La session qui était SEULE dans le fichier au moment de sa préparation (ouverture) est « titulaire » : si d'autres ouvrent le fichier ensuite, elle continue d'écrire (une ligne WARN au journal : « Others opened <fichier> after this session (<noms>): they are read-only, this session keeps writing »), et les suivants sont en lecture seule. Une session qui trouve déjà quelqu'un à son arrivée est en lecture seule.
**Sources** : Dat_Store.bas: ClaimWriter, RefusalOf.

### R-DAT-27 — Liste des co-éditeurs
Les co-éditeurs sont les noms des utilisateurs ayant le fichier ouvert, joints par « , », quand il y en a au moins 2 ; un nom vide s'affiche « (unknown) ». Message : « Someone else has this tracker open (<editors>), so it is open read-only for you. Close it without saving and open it again once the others have closed it. »
**Sources** : Dat_Editors.bas: CoEditors, CoEditingMessage.

### R-DAT-28 — Garde de fraîcheur
Une table n'est écrite que si sa forme sur la feuille est celle qui a été lue (mêmes colonnes, mêmes en-têtes, même nombre de lignes). Sinon l'écriture est refusée, le cache est jeté, message : « Your last change was not written: the data changed since it was read (another user or a newer add-in). Save, close the tracker and open it again. » Toutes les tables modifiées sont contrôlées AVANT d'écrire la première.
**Sources** : Dat_Table.cls: StaleReason, Commit ; Dat_Store.bas: CommitAll, FirstStaleTable.

### R-DAT-29 — Écriture groupée et retour arrière
Les changements sont préparés en mémoire (« staged ») puis écrits ensemble par un `CommitAll` : toutes les tables modifiées, `tb_log` en dernier. Un échec avant toute écriture remet les tables modifiées dans l'état lu (`RevertDirty`). Une table n'écrit que les lignes modifiées et les lignes ajoutées en fin quand aucune ligne n'a été supprimée ; sinon tout son corps. Les lignes conservées sont écrites AVANT que les lignes en excès soient supprimées.
**Sources** : Dat_Store.bas: CommitAll, RevertDirty ; Dat_Table.cls: Commit.

### R-DAT-30 — État « à moitié écrit »
Les tables s'écrivent l'une après l'autre : si l'écriture s'arrête après qu'une feuille a changé, le classeur passe en lecture seule et son enregistrement est annulé. Message : « The last change was only partly written: the tables of a tracker are written one after the other, and the writing stopped. This tracker is now read-only and cannot be saved. Close it WITHOUT saving and open it again: its file is still as it was last saved. If this happens again, send the log (Tracker-log.txt in %TEMP%) to the tracker owner. »
**Sources** : Dat_Store.bas: NoteHalfWritten, HALF_WRITTEN_REASON ; Dat_Table.cls: Commit.

### R-DAT-31 — Journal d'annulation : tables exclues et ruptures
Tables jamais journalisées pour l'Undo : `tb_log`, `tb_meta`, `tb_settings`, `tb_schedule_views`, `tb_schedule_baselines`, `tb_schedule_baseline_dates`. Un geste n'est plus annulable dès qu'il supprime (marque de suppression, effacement de lignes), archive, ou que son écriture échoue. Une ligne supprimée physiquement pendant un geste casse le journal : d'où les lignes « vidées » du spread (R-DAT-78).
**Sources** : Dat_Store.bas: UNJOURNALED_TABLES, BreakJournal ; Dat_Deleted.bas: MarkRow ; Dat_Spread.bas.

### R-DAT-32 — Réglages : lecture, défauts, écriture
Un réglage est une ligne (`Key`, `Value`) de `tb_settings`, clé unique. Lecture : valeur par défaut de l'appelant quand la clé, la table ou le classeur manque, ou quand la cellule est vide/illisible (`GetBool`, `GetNumber`, `GetText`). Écriture : clé vide refusée (« A setting needs a key. ») ; la ligne est créée si absente ; `tb_settings` est écrite immédiatement, seule (pas dans la transaction du geste). Valeurs stockées en texte invariant.
**Sources** : Dat_Settings.bas.

### R-DAT-33 — Journal dans le classeur
`tb_log` : `Timestamp`, `Level` (INFO, WARN, ...), `Source`, `Message` ; 500 lignes au plus ; écrit en dernier ; jamais dans l'Undo ; ignoré par les pipelines.
**Sources** : schema/tables.yaml ; Dat_Store.bas ; docs/integration-pipeline.md §4.

### R-DAT-34 — Ordre des traitements à l'enregistrement
À chaque enregistrement du tracker attaché, hors lecture seule et hors geste ouvert : (1) effacement des lignes vidées de `tb_activity_spread`, écrit aussitôt et seul (R-DAT-78) ; (2) recopie des Start Date dérivées (R-DAT-86) ; (3) copie du forecast dans `tb_budget_entries` (R-DAT-71) ; (4) écriture groupée ; (5) après l'enregistrement, le cache est vidé et le repère de la copie est repris. Aucun de ces traitements ne lève d'erreur : un échec est journalisé et l'enregistrement continue (sauf état à moitié écrit, qui annule l'enregistrement). (Orchestration : sous-système App, événements du classeur.)
**Sources** : Dat_Spread.bas: CleanBeforeSave ; Dat_StartDates.bas: CopyBeforeSave ; Dat_ForecastCopy.bas.

### D. Suppression douce

### R-DAT-35 — Marque de suppression
Cinq tables portent la marque : `tb_projects`, `tb_parts`, `tb_transition`, `tb_activities`, `tb_tasks` (plus `tb_project_events`, qui gère la sienne). Une ligne est supprimée dès que `Deleted On` n'est pas vide ; `Deleted On` = date et heure à la seconde ; `Deleted By` = nom d'utilisateur Office. Supprimer n'efface jamais la ligne ; seuls `Archive Projects...` et `Reset Workbook Data...` effacent réellement des lignes de ces tables.
**Sources** : Dat_Deleted.bas ; Dat_Archive.bas (en-tête) (dépendance : Dom_Deleted.IsMarked).

### R-DAT-36 — Cascade de suppression
Supprimer pose UN horodatage sur la ligne et sur ses descendants VIVANTS : projet → ses PN Levels (par `Project ID`, sinon `Project Number`), ses activités (idem), leurs tâches ; PN Level → ses activités (même `Project Number` + `Part Number`, activités ayant un `Part Number`), leurs tâches ; activité → ses tâches (`Activity ID`) ; pièce et tâche → rien. Un descendant déjà supprimé garde son propre horodatage. Une pièce n'est supprimable que si aucun PN Level vivant ne l'utilise (refus fait par l'écran). La suppression d'une sélection de plusieurs lignes, ou d'un geste en plusieurs appels, utilise un seul horodatage pour tout. Le résultat annonce le nombre de lignes marquées (0 si déjà supprimée).
**Sources** : Dat_Deleted.bas: MarkDeleted, MarkRows, Descendants, CascadeCounts.

### R-DAT-37 — Masquage des lignes dépendantes
Les tables liées (budget, affectations, références, devis, sourcing, lignes de PO, demande annuelle, lignes ECE, spread) ne portent pas de marque : elles sont cachées par leur parent. Est caché : un projet supprimé (par ID ou numéro) ; une pièce supprimée (ID ou numéro) ; un PN Level supprimé, ou dont le projet est supprimé (par `Transition ID`, ou clé projet|pièce) ; une activité supprimée, ou sous un PN Level ou un projet supprimé (par `Activity ID`, ou `Activity Key`, ou la partie avant `||` de la clé traitée comme `Transition Key`) ; une tâche supprimée ou d'une activité cachée. Une ligne marquée sans identifiant est cachée aussi. Les baselines de Schedule ne sont jamais cachées par une suppression.
**Sources** : Dat_Deleted.bas: Hidden, BuildHidden, ProjectHidden, PartHidden, TransitionHidden, TransitionKeyHidden, ActivityHidden, ActivityKeyHidden, TaskHidden, RowHidden, ShownRows.

### R-DAT-38 — Un élément supprimé garde son numéro
Créer un projet, une pièce, un PN Level, une activité ou une tâche dont le numéro/la place est tenu par un élément supprimé est refusé avec : « <sujet> deleted on <yyyy-mm-dd> by <auteur>: restore it with Setup > Restore Deleted... », où le sujet est « Project Number '<n>' belongs to a project », « Part Number '<n>' belongs to a part », « The PN Level <P / PN> was », « The activity <P / PN - Type> was », « The task '<titre>' of <activité> was ». Les clés métier sont donc uniques parmi les lignes VIVANTES seulement.
**Sources** : Dat_Deleted.bas: TakenRefusal (dépendance : Dom_Deleted.TakenMessage).

### R-DAT-39 — Candidats à la restauration
La liste de `Restore Deleted...` contient les lignes supprimées dont le parent est vivant (une ligne supprimée avec son parent revient avec lui), dans l'ordre : projets, pièces, PN Levels, activités, tâches. Libellés : « Project P1 - Name », « Part 123 - Bracket », « PN Level P1 / 123 », « Activity P1 / 123 - Gate A », « Task 'Check' of P1 - Gate A », suivis de la date et de l'auteur de la suppression. Liste vide : « Nothing is deleted. »
**Sources** : Dat_Deleted.bas: RestoreCandidates, RowLabel (dépendance : Dom_Deleted).

### R-DAT-40 — Restauration par même horodatage
Restaurer retire `Deleted On` et `Deleted By` de la ligne et de ses descendants supprimés portant LE MÊME horodatage (deux horodatages sont « les mêmes » s'ils sont lisibles et distants de moins de 0,5 seconde) ; ce qui avait été supprimé avant reste supprimé. Chaque ligne restaurée reprend le nom courant de son projet/fournisseur (R-DAT-85).
**Sources** : Dat_Deleted.bas: Restore, Follows, UnmarkRow (dépendance : Dom_Deleted.SameStamp).

### R-DAT-41 — Refus de restauration
Dans l'ordre : « This element is not deleted any more: the list was out of date. » ; parent supprimé ou disparu — PN Level : « Its project <n> is deleted: restore the project first. » / « The project <n> of this PN Level no longer exists. » / « Its part <pn> is deleted: restore the part <pn> first. » ; activité : mêmes messages de projet (activité de projet) ou « Its PN Level <label> is deleted: restore the PN Level first. » / « The PN Level <label> of this activity no longer exists. » ; tâche : « The activity of this task no longer exists. » / « Its activity <nom> is deleted: restore the activity first. » ; projet dont un PN Level reviendrait avec lui alors que sa pièce est supprimée : « The PN Level <label> comes back with it, and its part <pn> is deleted: restore the part <pn> first. » ; activité : une activité VIVANTE du même type dans le même PN Level (ou projet) → « The activity <nom> cannot come back: a living activity of that type already holds its place. Delete that one first, or keep it. » ; tâche : une tâche vivante de même titre (casse et espaces de bord ignorés) sur l'activité → « The task '<titre>' cannot come back: its activity already has a living task of that title. »
**Sources** : Dat_Deleted.bas: RestoreProblem, ParentProblem, CascadePartProblem, ActivityTwinProblem, TaskTwinProblem.

### R-DAT-42 — Suppression impossible sur un classeur non converti
Si la table n'a pas encore la colonne `Deleted On` (classeur d'avant le schéma 9, jamais ouvert en écriture) : refus, jamais d'effacement à la place — « This tracker must be opened once in edit mode to be updated: <table> has no 'Deleted On' column yet, and nothing can be deleted until then. Close the tracker, then open it again in edit mode when nobody else has it open. »
**Sources** : Dat_Deleted.bas: RequireMark.

### R-DAT-43 — Une suppression ne s'annule pas par Undo
Marquer une ligne retire le geste en cours de la liste d'annulation ; la voie de retour est `Restore Deleted...`.
**Sources** : Dat_Deleted.bas: MarkRow.

### E. Archive

### R-DAT-44 — Projets archivables
Un projet est candidat s'il est `COMPLETED`, `CANCELLED` ou supprimé, ET s'il a un `Project Number`. Les projets sans numéro sont comptés et laissés de côté.
**Sources** : Dat_Archive.bas (candidats).

### R-DAT-45 — Périmètre d'une archive
Une ligne appartient au projet quand UN de ses liens correspond : P = son `Project ID` ; N = son `Project Number` (normalisé) ; K = une `Transition Key` ou `Activity Key` dont le premier segment est le numéro du projet ; T/A/O/B = un `Transition ID` / `Activity ID` / `PO ID` / `Baseline ID` du projet, collecté dans les tables parentes. Tables et liens, parents d'abord : `tb_projects` (P, N) ; `tb_transition` (P, N → T) ; `tb_activities` (P, N → A) ; `tb_tasks` (A) ; `tb_activity_spread` (P, A) ; `tb_budget_entries` (P, N, A, K) ; `tb_actual_corrections` (P, N) ; `tb_project_events` (P, N) ; `tb_ece` (N, A) ; `tb_baseline_versions` (P, N) ; `tb_purchase_orders` (P, N → O) ; `tb_po_lines` (O) ; `tb_quotes` (T) ; `tb_sourcing` (T) ; `tb_external_refs` (P, T) ; `tb_assignments` (N, K) ; `tb_schedule_baselines` (P, N → B) ; `tb_schedule_baseline_dates` (B, N). Les lignes marquées supprimées font partie du projet comme les autres. Les référentiels (pièces, fournisseurs, employés, demande annuelle, catalogues, modèles) n'appartiennent à aucun projet : ils restent.
**Sources** : Dat_Archive.bas: TableSpecs.

### R-DAT-46 — Fichier d'archive et effacement
Un fichier par projet : `archive\<Project Number>-<yyyy-mm-dd>.json`, à côté du classeur, portant le schéma du jour, les colonnes et les lignes de chaque table. L'effacement des lignes n'a lieu qu'une fois les fichiers écrits ET vérifiés ; il est préparé pour tous les projets puis écrit en une fois ; il casse la liste d'annulation. Une ligne que deux projets du même geste détiennent tous deux fait refuser l'archivage (« A row of <table> (<libellé>) ... »).
**Sources** : Dat_Archive.bas: EraseSelections, SharedRowsProblem (format du fichier : Dom_Archive, hors périmètre) ; docs/integration-pipeline.md §5.

### R-DAT-47 — Import : identifiants conservés, refus
Les lignes reviennent avec leurs identifiants d'origine (aucune renumérotation). Refus, table par table : la table archivée n'a pas de colonne clé ; des lignes n'ont pas d'identifiant ; l'archive donne le même identifiant à plusieurs lignes ; des identifiants sont déjà utilisés dans le tracker (« Ids are never renumbered: an archive comes back with its own ids, into a tracker that does not use them. ») ; des lignes de l'archive n'appartiennent pas à son projet selon les liens de R-DAT-45. Les listes de cas dans les messages sont limitées à `MAX_LISTED = 5`.
**Sources** : Dat_Archive.bas: TakenKeys, ForeignRowsProblem, InsertRows.

### R-DAT-48 — Import : colonnes, renommages, conversions
Les noms de tables et de colonnes de l'archive sont traduits par les renommages déclarés plus récents que le schéma de l'archive ; une colonne archivée inconnue est ignorée ; une colonne manquante est laissée vide. Archive de schéma < 17 : `Forecasted Total Cost` vide rempli depuis l'estimé (comme R-DAT-18). Archive de schéma < 19 : Start Date traduites (comme R-DAT-19), avec un avis. Les noms de types d'activité eSync renommés sont ramenés aux noms courants (dépendance : Set_ESyncUpdate), y compris dans `tb_actual_corrections` (R-DAT-84).
**Sources** : Dat_Archive.bas: TableOfArchive, ColumnsOfArchive, InsertRows.

### R-DAT-49 — Import : pièces absentes ou supprimées
Les pièces nommées par les PN Levels archivés et absentes du tracker sont listées à l'utilisateur ; l'import écrit tout de même les PN Levels. Si un PN Level VIVANT de l'archive nomme une pièce SUPPRIMÉE dans le tracker, l'import est refusé (restaurer la pièce d'abord).
**Sources** : Dat_Archive.bas: MissingParts.

### R-DAT-50 — Reliage des identifiants de référentiels à l'import
Colonnes recalées : `tb_transition.Part ID` ← `Part Number` (tb_parts) ; `tb_transition.Actual Supplier ID` ← `PN current supplier code` ; `tb_transition.Future Supplier ID` ← `PN future Supplier code` (tb_suppliers.`Supplier Number`) ; `tb_activities.Part ID` ← `Part Number` ; `tb_purchase_orders`, `tb_sourcing`, `tb_quotes` : `Supplier ID` ← `Supplier Number` ; `tb_assignments.Employee ID` ← `Employee Number`. Règle par cellule : numéro vide → la cellule reste ; l'identifiant existe dans le tracker → il reste (quel que soit son numéro actuel) ; sinon l'identifiant devient celui de la ligne (vivante d'abord) portant le numéro normalisé ; aucune ligne ne porte ce numéro → l'identifiant est vidé. L'avis final compte les liens réécrits (« ... link(s) to a part, a supplier or an employee rewritten from their ... ») et les liens vidés.
**Sources** : Dat_ArchiveLinks.bas: LinkSpecs, TryRelinked ; Dat_Archive.bas: PartRelinkNotice.

### F. Devises

### R-DAT-51 — Devise par défaut
Devise par défaut = réglage `Tracker_DefaultCurrency` normalisé (trim, majuscules) ; absent ou vide → `USD`.
**Sources** : Dat_Currencies.bas: DefaultCode (dépendance : Dom_Currency.DELIVERED_DEFAULT).

### R-DAT-52 — Devises offertes
Les codes de `tb_currencies` dans l'ordre de la table, sans doublon ; table absente ou vide → devises livrées `USD`, `CAD` ; la valeur déjà portée par l'enregistrement en cours d'édition est ajoutée en fin si elle n'y est pas (elle reste offerte). Une devise est « connue » sans tenir compte de la casse ni des espaces.
**Sources** : Dat_Currencies.bas: Codes, IsKnown.

### R-DAT-53 — Code de devise valide
Trois lettres A à Z, majuscules, pas déjà dans la liste. Messages : « Type the code of the currency (three letters: EUR, GBP...). » ; « A currency code has three letters (USD, CAD, EUR...): '<x>' is not one. » ; « A currency code has three letters A to Z: '<x>' is not one. » ; « <x> is already in the list. »
**Sources** : dépendance Dom_Currency.CodeProblem (utilisée par Dat_Currencies.bas).

### R-DAT-54 — Taux
`Rate` = nombre d'unités de la devise par défaut pour UNE unité de la devise (1 CAD = 0,74 USD → 0,74). Taux valide : nombre strictement > 0 ; vide = pas de taux ; texte, 0 ou négatif = pas de taux. La devise par défaut vaut toujours 1, même sans ligne. Saisie refusée : « The rate must be a number above zero (1.35, 0.74...), or blank for no rate: '<x>' is not one. » Pas d'historique : le taux est celui du jour.
**Sources** : Dat_Currencies.bas: RateOf (dépendance : Dom_Currency.TryStoredRate, RateProblem).

### R-DAT-55 — Facteur de conversion
Convertir de A vers B : facteur 1 si même code (aucun taux requis) ; sinon `Rate(A) / Rate(B)` ; impossible si l'un des deux n'a pas de taux — jamais supposer 1. Les codes sans taux sont nommés, joints par « and ».
**Sources** : Dat_Currencies.bas: TryFactor, MissingRates.

### R-DAT-56 — Devise d'un projet et d'une activité
Devise d'un projet = sa `Budget Currency` ; vide → `USD` ; projet introuvable → devise par défaut. Le projet est cherché par `Project ID`, sinon par `Project Number` (ligne vivante d'abord). Devise d'une activité = sa propre `Currency` ; sinon celle de son projet ; sinon la devise par défaut. La `Currency` d'une activité est écrite avec son premier montant : le montant garde sa devise si celle du projet change. La `Budget Currency` d'un projet ne change plus une fois qu'il a une entrée de budget (règle d'écran, sous-système Projets).
**Sources** : Dat_Currencies.bas: ProjectCurrency, ActivityCurrency ; Dat_Forecast.bas: ProjectCodeOf.

### R-DAT-57 — Changement de devise par défaut
*Set as Default* recalcule chaque taux contre la nouvelle devise par défaut : nouveau taux = ancien taux / ancien taux de la nouvelle devise par défaut, arrondi à 10 décimales (`RATE_DECIMALS = 10`) ; sans taux reste sans taux ; la nouvelle devise par défaut vaut 1. Une devise utilisée ou par défaut ne se supprime pas.
**Sources** : dépendance Dom_Currency.RebasedRate, Set_Currencies ; docs/dictionnaire-de-donnees.md §4.14.

### G. Forecast calculé

### R-DAT-58 — Activités comptées
Pour un projet : ses lignes de `tb_activities` (par `Project Number`), moins celles que la suppression cache (R-DAT-37) et moins les activités `CANCELLED`. Une activité sans montant à compter (pas de nombre, 0) ne donne rien, sauf en mode `MANUAL` où ses lignes décident. Projet vide ou sans activité : aucune entrée.
**Sources** : Dat_Forecast.bas: ComputedEntries, HasAmount (dépendance : Dom_Forecast.HasBudgetAmount).

### R-DAT-59 — Montant retenu
Le budget d'une activité est `Forecasted Total Cost` seul (affiché « Forecasted Cost ») ; 0 compte comme 0 ; vide = pas de montant ; un montant négatif compte 0 (jamais de valeur négative écrite par l'application : « Forecasted Cost cannot be negative. »). `Estimated Cost` n'est que le point de départ (import ECE) et n'entre dans aucun calcul.
**Sources** : Dat_Forecast.bas (en-tête, CostAt) ; docs/integration-pipeline.md §3.3.

### R-DAT-60 — Coût sur un classeur pas encore converti (avant schéma 17)
Tant que l'étape 17 n'a pas tourné (classeur en lecture seule), un `Forecasted Total Cost` sans nombre compte l'`Estimated Cost`, comme avant. Le formulaire d'activité affiche la même valeur.
**Sources** : Dat_Forecast.bas: CostAt, CostOf, ResolveColumns.

### R-DAT-61 — Rapprochement du type d'activité et valeurs par défaut
`tb_activities.Activity Type` (texte) est rapproché du catalogue par code normalisé d'abord, par nom normalisé ensuite. Du type viennent : `Default Expense Category`, `Default Budget Type`, `Default Lead Time`, et le nom affiché. Catégorie retenue : celle de l'activité ; sinon celle du type ; sinon celle que le nom du type suggère ; sinon `OTHER`. Budget Type retenu : celui de l'activité ; sinon celui du type ; sinon `MANAGED`.
**Sources** : Dat_Forecast.bas: TypeIndex, RetainedLine, DefaultLeadTimeOf (dépendance : Dom_Forecast.RetainedCategory, RetainedBudgetType).

### R-DAT-62 — Fenêtre et mode de répartition
Fenêtre d'une activité : de `Forecasted Completion Date` − `Lead Time` (vide → `Default Lead Time` du type ; aucun → le seul mois de la date) jusqu'à cette date. `Spread Mode` : `START` (tout sur le premier mois de la fenêtre), `END` (tout sur le mois de la date de fin), `EQUAL` (parts égales au cent, reste sur le dernier mois ; affiché « Even »), `MANUAL` (mois saisis) ; vide → `EQUAL`. Sans date de fin : tout le montant est « not dated ». Constante `FIRST_MONTH_COUNTS_REMAINING_DAYS = True` (dépendance : Dom_Spread, sous-système Budget pour l'algorithme exact).
**Sources** : Dat_Forecast.bas: ActivityFigures (dépendance : Dom_Forecast.ActivityAmounts, Dom_Spread) ; docs/integration-pipeline.md §3.3.

### R-DAT-63 — Mode MANUAL
Les lignes de `tb_activity_spread` de l'activité : montant du mois = `Amount`, sinon `Percent` % du montant retenu (au cent ; quand les pourcentages font 100 %, les cents restants vont au dernier mois, repris sur le mois précédent si le dernier passerait sous 0) ; deux lignes du même mois s'additionnent. Chaque mois compte tel que saisi ; « not dated » = montant retenu − mois, jamais < 0 ; si les mois dépassent le montant retenu, le forecast de l'activité est la somme des mois (elle coûte le plus grand de `Forecasted Total Cost` et de ses mois) et « not dated » = 0. Montant retenu 0 ou absent : les lignes en montant comptent, un pourcentage de 0 vaut 0. Ligne négative : compte 0. Activité en MANUAL sans ligne : tout « not dated ». Les lignes d'une activité dans un autre mode sont conservées et ignorées.
**Sources** : Dat_Forecast.bas (en-tête, ManualLinesOf, ProjectManualLines) ; docs/integration-pipeline.md §3.3.

### R-DAT-64 — Conversion et arrondi
Chaque activité est répartie dans SA devise, puis convertie dans la devise du projet (facteur de R-DAT-55) et arrondie au cent ; mois + « not dated » = montant retenu converti ; l'écart d'arrondi va au dernier mois, repris sur les mois précédents si le dernier passerait sous 0 ; aucun montant négatif.
**Sources** : Dat_Forecast.bas: ActivityFigures (dépendance : Dom_Forecast.ConvertedAmounts).

### R-DAT-65 — Entrées produites
Une entrée par activité et par mois : `Entry Type` `FORECAST`, `Budget Type` et `Expense Category` retenus, `Activity Key` (`PROJECT|PART||TYPE`), `Activity ID`, mois = 1er du mois, montant. La part « not dated » est une entrée de plus sur le mois 0 (`NOT_DATED_MONTH = 0`). Puis, sauf pour la copie à l'enregistrement : les ajustements du total FORECAST (R-DAT-68) et les ajustements de sous-totaux (R-DAT-80).
**Sources** : Dat_Forecast.bas: ProjectEntries, ActivityFigures.

### R-DAT-66 — Activités sans taux
Une activité dont la devise, ou celle de son projet, n'a pas de taux est laissée hors du forecast et nommée : « P/N <pièce> - <type> (<codes>) » ; l'écran en montre au plus `NO_RATE_SHOWN = 15`. Pour une activité seule, le problème est « no rate (<codes>) ». Chemin pour corriger : « Setup > Settings > Currencies... ».
**Sources** : Dat_Forecast.bas: ComputedEntries, ActivityTotal (dépendance : Dom_Forecast.NoRateLabel, Dom_Currency).

### R-DAT-67 — Total d'une activité
Pour le formulaire d'activité : `retained` (montant retenu converti), `spreadTotal` (somme des mois), `notDated` ; `spreadTotal + notDated = retained`, sauf spread manuel en montants dépassant le montant retenu (alors les mois seuls, `notDated` 0). Activité hors budget (annulée, supprimée, sans montant) : tout à 0. Les ajustements n'y entrent jamais.
**Sources** : Dat_Forecast.bas: ActivityTotal.

### R-DAT-68 — Ajustements du total FORECAST lus avec le forecast
Lignes de `tb_budget_entries` du projet avec `Entry Type` FORECAST, `Source Type` `ADJUSTMENT`, qui ne sont pas des ajustements de sous-total (R-DAT-79) et dont `Period Month` se lit. Champs lus : `Budget Entry ID`, `Budget Type`, mois, `Amount` (illisible → 0), `Target Amount` (total saisi, vide si illisible), `Source Reference` (portée : `ALL`, `MANAGED`, `CAPITAL`), `Comments` (raison), `Updated By`, `Updated On`. Aucun pour un projet supprimé. Au plus un par projet, Budget Type et mois. Signalement « ADJUSTMENT OFF TARGET: » quand la somme ne correspond plus au total saisi (au plus `OFF_TARGET_SHOWN = 4` listés).
**Sources** : Dat_Forecast.bas: ProjectAdjustments (dépendance : Dom_BudgetAdjust).

### R-DAT-69 — Répartitions manuelles à revoir
Une activité en MANUAL, non cachée, ayant des lignes, est « à revoir » si ses pourcentages dépassent 100 ou si une ligne est négative (comptée 0). Ces cas ne viennent que d'une saisie directe dans la feuille de données (l'application les refuse à la saisie).
**Sources** : Dat_Forecast.bas: ReviewIds (dépendance : Dom_ManualSpread).

### R-DAT-70 — Cache du forecast
Le forecast calculé d'un projet est réutilisé tant que rien de ce qu'il lit n'a changé : `tb_activities`, `tb_activity_types`, `tb_projects`, `tb_transition`, `tb_currencies`, `tb_activity_spread`, la devise par défaut, l'état de conversion 17, le classeur. `tb_budget_entries` n'en fait pas partie (les ajustements sont relus à chaque fois).
**Sources** : Dat_Forecast.bas: KeptEntries, SourceTables, SourceStamp.

### H. Copie du forecast à l'enregistrement

### R-DAT-71 — Quand la copie s'exécute
Seulement pour le tracker attaché, en écriture, hors de tout geste annulable, et quand `tb_budget_entries` n'a aucun changement non écrit (sinon : copie sautée, WARN « Forecast copy skipped at this save: Budget Entries holds a change not written yet »). Premier enregistrement de la session : tous les projets ; ensuite seulement si une source du forecast (R-DAT-70) ou la devise par défaut a changé depuis la dernière copie confirmée. Seuls les projets dont les données lues ont changé sont recalculés ; le plan s'applique toujours à tous. Un enregistrement fait par l'application événements coupés (`Rebuild Workbook`, enregistrements ultérieurs de `Reset Workbook Data`) ne copie pas.
**Sources** : Dat_ForecastCopy.bas: CopyBeforeSave, Committed, AfterSave, BookClosing.

### R-DAT-72 — Contenu d'une ligne copiée
Champs écrits : `Project ID`, `Project Number` (tels que `tb_projects` les écrit, projet vivant), `Entry Type` = FORECAST, `Budget Type`, `Expense Category`, `Activity Key`, `Activity ID` (minuscules), `Period Month` (1er du mois ; VIDE pour la part « not dated »), `Amount`, `Source Type` = `DERIVED` ; vides : `Transition Key`, `Baseline Version`, `PO Number`, `Source Reference`, `Comments`, `Updated By`, `Target Amount` ; `Updated On` = moment de la copie qui a changé la ligne. Non copiés : un mois (ou « not dated ») à 0, une activité sans `Activity ID`, une activité sans taux, les ajustements. Les lignes `DERIVED` d'une activité s'additionnent à son total.
**Sources** : Dat_ForecastCopy.bas: WritePlan, WriteFields, TargetsOf (dépendance : Dom_ForecastCopy.TargetValues, FieldHeaders).

### R-DAT-73 — Plan de copie
Par projet : une ligne FORECAST stockée est rapprochée d'une cible par (`Activity ID` en minuscules, mois ; mois vide = clé « not dated », une par activité) seulement si elle est `DERIVED`. Rapprochée : mise à jour en place si un champ diffère, rien sinon. Cible sans ligne : ajout (nouvel UUID). Ligne stockée restante (autre provenance, sans `Activity ID`, mois ou activité qui ne se calcule plus, doublon d'activité+mois, projet qui n'a plus d'activité) : retrait. Recyclage : les lignes à retirer sont données aux lignes à ajouter comme mises à jour (dans le projet d'abord, puis entre projets) ; le reste est retiré en une fois. Conséquence : le `Budget Entry ID` d'une ligne FORECAST `DERIVED` n'a pas de sens durable — l'identifier par `Activity ID` + `Period Month`.
**Sources** : Dat_ForecastCopy.bas: StageCopy, StoredForecastRows, ProjectsToCopy (dépendance : Dom_ForecastCopy.Plan, Recycle).

### R-DAT-74 — Lignes jamais touchées par la copie
Les lignes `BASELINE` et `ACTUAL` ; toute ligne FORECAST de `Source Type` `ADJUSTMENT` (jamais lue comme ligne de la copie : ni mise à jour, ni recyclée, ni retirée, ni comptée).
**Sources** : Dat_ForecastCopy.bas: StoredForecastRows.

### R-DAT-75 — Échec de la copie
Jamais d'erreur vers l'utilisateur ni d'enregistrement bloqué : la table est relue de sa feuille (ou sortie du cache), l'échec est journalisé à chaque fois et annoncé UNE fois par session (titre « Forecast not copied ») : « The monthly forecast could not be copied into the Budget Entries table (<cause>). The workbook is saved: the table keeps the forecast of the last copy. The add-in tries again at the next save; the log has the details (this message is shown once per session). »
**Sources** : Dat_ForecastCopy.bas: ReportFailure, RevertEntries.

### I. Répartition manuelle (stockage)

### R-DAT-76 — Lecture d'une ligne de spread
Une ligne est une ligne de répartition si `Period Month` se lit comme une date (≥ 1) ET si `Amount` ou `Percent` contient un nombre ; `Amount` l'emporte si les deux sont remplis ; le mois est ramené au 1er du mois. Sinon la ligne est ignorée (ligne vidée). Les lignes d'une activité supprimée restent (elle est cachée ; sa restauration ramène son spread).
**Sources** : Dat_Spread.bas: TryRowLine, ProjectLines, ActivityLines.

### R-DAT-77 — Écriture en place des lignes d'une activité
À l'enregistrement du formulaire : une ligne par mois voulu (deux lignes du même mois : la dernière gagne) ; une ligne existante déjà sur un mois voulu le garde ; les autres mois prennent les autres lignes existantes dans l'ordre de la table, puis de nouvelles lignes ; les lignes en trop sont VIDÉES (`Period Month`, `Amount`, `Percent` à vide), jamais supprimées. Une ligne en montant vide `Percent` et inversement. `Project ID` est écrit sur chaque ligne (celui de l'activité, sinon celui de son projet). Seules les cellules qui changent sont écrites.
**Sources** : Dat_Spread.bas: StageLines.

### R-DAT-78 — Lignes vidées et nettoyage
Une ligne vidée (les trois cellules vides) est réutilisée par la prochaine écriture de son activité et effacée à un enregistrement ultérieur du classeur, hors geste, sauf si un geste de la liste d'annulation la nomme. Le nettoyage est écrit aussitôt et seul ; il ne fait rien si le classeur est en lecture seule, refusé, si un geste est ouvert, si la table a un changement non écrit ou n'a plus la forme lue. Échec : journalisé, table relue.
**Sources** : Dat_Spread.bas: CleanBeforeSave, IsEmptied.

### J. Ajustements de sous-total et de total (lecture)

### R-DAT-79 — Reconnaître un ajustement
Ligne de `tb_budget_entries` avec `Source Type` = `ADJUSTMENT`. Ajustement du total FORECAST : `Entry Type` FORECAST, `Expense Category` `ADJUSTMENT`, `Transition Key` vide, `Source Reference` ∈ {`ALL`, `MANAGED`, `CAPITAL`}. Ajustement de SOUS-TOTAL : `Entry Type` ACTUAL ; ou FORECAST avec `Source Reference` `GROUP`, ou une `Transition Key`, ou une autre `Expense Category` que `ADJUSTMENT`. Ajustement de TOTAL du projet : `Source Reference` `TOTAL` et `Transition Key` vide — il n'appartient à aucun PN Level (niveau réservé `#TOTAL`, affiché « Unknown PN Level »), jamais au niveau Projet. `Budget Type` `UNKNOWN` (réservé) quand la cellule ne disait pas le type. Libellé de ligne : « Adjustment ».
**Sources** : Dat_Adjustments.bas: IsGroupAt (dépendance : Dom_GroupAdjust.IsGroupRow, Dom_BudgetAdjust) ; docs/integration-pipeline.md §3.4.

### R-DAT-80 — Unicité et lecture d'un ajustement de sous-total
Au plus un par (projet, `Entry Type`, `Budget Type`, catégorie — `ADJUSTMENT` pour un Budget Type ou un PN Level —, niveau : PN Level / Projet (clé vide) / `#TOTAL`, mois). Lu comme entrée : type, Budget Type, catégorie, niveau, mois (1er), `Amount` (illisible → 0), identifiant. Une ligne dont le mois ne se lit pas est ignorée. Les faits affichés d'un ajustement : type, Budget Type, catégorie, niveau, mois, montant, total saisi (`Target Amount`), raison (`Comments`), auteur (`Updated By`), date (`Updated On`). Raison obligatoire à la saisie (« Give the reason of the adjustment. »).
**Sources** : Dat_Adjustments.bas: GroupEntries, GroupTargets, KeyRows, Facts.

### R-DAT-81 — Ajustements d'un projet ou PN Level supprimé
Projet caché : aucun ajustement lu. PN Level caché : ses ajustements ne sont ni montrés ni comptés (entrées et totaux saisis), mais restent pris en compte pour l'unicité (un ajustement par clé, caché ou non).
**Sources** : Dat_Adjustments.bas: GroupEntries, GroupTargets, KeyRows.

### K. Journal des corrections et copies de noms

### R-DAT-82 — Journal des corrections des ACTUAL
`tb_actual_corrections` reçoit une ligne par montant ACTUAL modifié dans un mois clos (réglage `Tracker_ActualsClosedThrough`) : ancienne et nouvelle valeur (vide = aucune / supprimée), raison obligatoire, auteur, horodatage, `Gesture ID` commun aux lignes d'un même geste (collage, *Delete Line*). Une ligne n'est jamais modifiée ensuite, sauf sa clé de ligne. Clés réservées : `Activity Key` = `#ADJUSTMENT` (correction d'un ajustement de sous-total), `#TOTAL-ADJUSTMENT` avec `Transition Key` vide (ajustement de total). Les montants de `tb_budget_entries` sont déjà corrigés : le journal explique, il ne s'additionne pas. (Écriture : sous-système Budget.)
**Sources** : docs/integration-pipeline.md §3.4 ; Dat_Corrections.bas (en-tête).

### R-DAT-83 — Suivi de la clé de ligne du journal
Quand l'application réécrit l'`Activity Key` d'une ligne de budget, la même réécriture est appliquée à `tb_actual_corrections`, dans la même transaction : renommage d'un type d'activité (ancienne clé normalisée → nouvelle clé), noms eSync mis à jour, changement de niveau d'un type (lignes déplacées ; les cellules qui ne bougent pas gardent leur clé), numéro de pièce ayant retrouvé son zéro de tête (`Transition Key` et `Activity Key`). Seule la clé change : aucune ligne ajoutée/retirée, aucun montant, raison, auteur ou date touchés.
**Sources** : Dat_Corrections.bas: RepointKeys, RenameESyncKeys, RepointLines.

### R-DAT-84 — Journal des corrections à l'import d'archive
Les lignes du projet importé (par `Project Number` normalisé) reçoivent le nom courant des types eSync renommés depuis l'archivage.
**Sources** : Dat_Corrections.bas: RenameProjectESyncKeys.

### R-DAT-85 — Copies du nom d'un projet ou d'un fournisseur
Propriétaires : `tb_projects.Project Name` (numéro : `Project Number`) et `tb_suppliers.Supplier Name` (numéro : `Supplier Number`). Copies : `tb_transition.Project Name`, `tb_activities.Project Name` ; `tb_sourcing.Supplier Name` (par `Supplier Number`), `tb_transition.PN Current supplier name` (par `PN current supplier code`), `tb_transition.PN future supplier name` (par `PN future Supplier code`). Un nom « change » si, espaces de bord retirés, le texte diffère (un changement de casse compte) ; un nouveau nom vide n'est pas un renommage (rien n'est effacé). À chaque renommage, toute ligne VIVANTE portant le numéro (comparé normalisé ; numéro vide = pas de lien) et dont la copie dit autre chose est réécrite, dans la même transaction que le propriétaire. Une ligne supprimée n'est jamais réécrite : elle prend le nom courant de son propriétaire (ligne vivante d'abord) quand elle est restaurée ; une annulation réaligne de même.
**Sources** : Dat_NameCopies.bas: NameOf, CopyRenamed, AlignRow (dépendance : Dom_NameCopies.CopiesOf, IsRenamed, TakesName).

### L. Start Date dérivée

### R-DAT-86 — Start Date d'une activité
Activité OUVERTE (ni Completed, ni Cancelled, ni supprimée) avec `Forecasted Completion Date` : `Start Date` = fin − lead time effectif (`Lead Time` propre ; sinon `Default Lead Time` du type ; sinon 0), en jours calendaires entiers, sans +1 (1er → 10 janvier = lead time 9). Activité ouverte SANS fin : garde la Start Date stockée. Activité dont le `Lead Time` propre est un texte illisible : garde sa Start Date. Activité close ou supprimée : garde la valeur qu'elle avait à la clôture. Saisir une Start Date modifie le `Lead Time` (ou calcule la fin), jamais le début seul. À chaque enregistrement, avant la copie du forecast, la colonne est réécrite uniquement là où elle diffère ; rien si lecture seule, écriture refusée ou geste ouvert (« Start Date copy skipped at this save: a gesture is open ») ; ne lève jamais d'erreur. Messages de validation associés : « Start Date must be on or before the Forecasted Completion Date. », « Start Date is more than 36500 days before the Forecasted Completion ... », « Start Date plus the Lead Time is not a valid date. », « Forecasted Completion Date is not a date. », « Lead Time must be a whole number of calendar days, zero or more. ».
**Sources** : Dat_StartDates.bas: DerivedStart, ShownStart, StageClosingStart, CopyBeforeSave (dépendance : Dom_StartDate).

### M. Contrat de lecture externe

### R-DAT-87 — Les six règles du fichier
(1) Classeur `.xlsx` sans macro, reconnu par le nom défini `Tracker_Data`. (2) Chaque table est une table nommée `tb_...` : la trouver par son NOM, jamais par feuille ni position ; en-têtes en ligne 1. (3) Les feuilles de données sont très cachées ; les seules feuilles visibles sont des vues sans donnée de contrat. (4) Lier les colonnes par EN-TÊTE ; ignorer les colonnes en plus ; un en-tête attendu manquant est bloquant, sauf classeur non migré (lire `tb_meta.schema_version`). (5) Ignorer les lignes entièrement vides (une table vide garde une ligne d'insertion). (6) Exclure les lignes supprimées puis celles dont le parent est supprimé.
**Sources** : docs/integration-pipeline.md §1.

### R-DAT-88 — Correspondance des types à la lecture
UUID : `CHAR(36)`, mettre en minuscules et trim (deux colonnes non normalisées par le code : `tb_quotes.Supplier ID`, `tb_part_demand.Demand ID`). Code : texte toujours, clé de comparaison majuscules sans espaces. Text : trim ; `_x000D_` = retour chariot échappé. List : comparer sans casse, cellule vide = valeur par défaut. Date : accepter date Excel, numéro de série (époque 1899-12-30) et texte `yyyy-mm-dd`. Timestamp : série avec fraction, heure locale. Amount : `DECIMAL(18,2)`, vide = NULL. Integer. Boolean : vrai = `TRUE`, `1`, `YES`, `Y`, `Yes` (toute casse) ; faux = `FALSE`, `0` ; valeur d'une cellule vide donnée par champ. Piège : un `Lead Time` vu comme une date (`1900-01-xx`) est un nombre mal formaté.
**Sources** : docs/integration-pipeline.md §2, §3.3.

### R-DAT-89 — Ordre de chargement et mode
Ordre (tables référencées d'abord) : 1) `tb_value_lists`, `tb_project_stages`, `tb_milestone_templates`, `tb_phase_templates`, `tb_reference_types`, `tb_roles`, `tb_employees`, `tb_suppliers`, `tb_parts`, `tb_projects` ; 2) `tb_activity_types`, `tb_milestone_template_milestones`, `tb_phase_template_items`, `tb_ece_activity_map`, `tb_transition`, `tb_part_demand`, `tb_baseline_versions` ; 3) `tb_quotes`, `tb_activities`, `tb_purchase_orders`, `tb_schedule_baselines` ; 4) `tb_sourcing`, `tb_tasks`, `tb_po_lines`, `tb_budget_entries`, `tb_external_refs`, `tb_ece`, `tb_assignments`, `tb_schedule_baseline_dates`. Mode : instantané complet par fichier (remplacer toutes les lignes venues de ce fichier), en ajoutant fichier source et date d'extraction ; plusieurs classeurs (un par équipe) coexistent ; les UUID sont uniques entre classeurs, pas les numéros.
**Sources** : docs/integration-pipeline.md §5.

### R-DAT-90 — Exclusion en cascade des lignes supprimées (côté lecteur)
(1) Exclure les lignes marquées des cinq tables (et `tb_project_events` par sa propre marque). (2) Puis les lignes dont le parent est exclu : par projet (`Project ID`, sinon `Project Number`) : `tb_transition`, `tb_activities`, `tb_budget_entries`, `tb_external_refs`, `tb_assignments`, `tb_purchase_orders` ; par PN Level (`Transition ID` ou clé `PROJECT|PART`) : `tb_activities`, `tb_quotes`, `tb_sourcing`, `tb_po_lines`, `tb_external_refs`, et `tb_assignments` / `tb_budget_entries` de sa `Transition Key` ; par activité : `tb_tasks`, `tb_budget_entries` (`Activity ID`, sinon `Activity Key`), `tb_ece` ; par pièce : `tb_part_demand`. (3) Garder les baselines de Schedule.
**Sources** : docs/integration-pipeline.md §5.

### R-DAT-91 — Projets archivés vus de l'extérieur
Un projet archivé disparaît simplement du fichier (rien ne le marque) ; réimporté, il réapparaît avec les mêmes identifiants. Les fichiers d'archive ne sont pas une source à ingérer.
**Sources** : docs/integration-pipeline.md §5.

### R-DAT-92 — Contrôles recommandés au chargement
Bloquant : en-tête attendu manquant (après prise en compte du schéma du classeur). À journaliser sans bloquer : UUID de clé étrangère sans parent ; valeur hors liste dans un champ List ; clé primaire ou clé d'unicité métier en double ; texte non numérique dans un champ Amount ou Integer.
**Sources** : docs/integration-pipeline.md §5.

### R-DAT-93 — Ce qui n'est pas à ingérer
Les vues (feuilles visibles : *Project Schedule*, *PN Level Schedule*, *Budget*, *Agenda*, *Gantt Chart*, *Milestones*, *Budget Variance*) ; les tables v1 de vues (`tb_schedule_matrix`, `tb_agenda_1..N`, `tb_schedule_column_map`, `tb_schedule_generation_warnings`) ; les quatre tables techniques (`tb_settings` sauf `Tracker_DocumentRoot` et `Tracker_DefaultCurrency`, `tb_meta` sauf `schema_version`, `tb_log`, `tb_schedule_views`) ; les colonnes héritées vides.
**Sources** : docs/integration-pipeline.md §4.

### N. Règles de données propres aux tables

### R-DAT-94 — Unicités métier
`tb_projects.Project Number`, `tb_parts.Part Number`, `tb_suppliers.Supplier Number` uniques (parmi les vivants) ; `tb_transition` : `Project ID` + `Part ID` ; un type d'activité au plus une fois par PN Level (ou par projet pour une activité de projet) ; `tb_tasks.Title` unique dans l'activité ; `tb_part_demand` : `Part ID` + `Year` ; `tb_baseline_versions` et `tb_schedule_baselines` : projet + `Version` ; `tb_assignments` : projet + transition + rôle + personne ; `tb_employees.Employee Number` unique quand rempli ; `tb_activity_types.Activity Type Name` unique dans tout le catalogue ; `tb_value_lists` : `List` + `Value` (comparée sans casse, espaces, tirets, soulignés) ; `tb_phase_templates.Template Name` unique (casse comprise) ; `tb_schedule_views` : nom unique par `Sheet` sans casse, `Standard` réservé ; `tb_budget_entries` : projet + `Entry Type` + `Budget Type` + catégorie + activité + transition + mois + version ; `tb_ece` : `ECE Dossier` + `Project Number` + `Part Number` + `ECE Category` + `ECE Type` + `Work Category` + `Work Type` ; `tb_ece_activity_map` : `ECE Category` + `ECE Type` ; `tb_po_lines` : une transition une seule fois par PO, du projet du PO ; `tb_sourcing` : un même fournisseur au plus une fois par rôle (nouvelle ligne).
**Sources** : docs/integration-pipeline.md §3 ; docs/dictionnaire-de-donnees.md ; Dat_Deleted.bas (jumeaux).

### R-DAT-95 — Niveau d'une entrée de budget
Dérivé, non stocké : activité si `Activity ID` / `Activity Key` ; sinon transition si `Transition Key` ; sinon catégorie ; sinon Budget Type. `Transition Key` et `Activity Key` ne sont jamais remplies ensemble. `Activity ID` l'emporte sur `Activity Key`. `Baseline Version` (le numéro, pas l'UUID) n'est remplie que pour `BASELINE`. La devise d'une entrée est la `Budget Currency` de son projet.
**Sources** : docs/integration-pipeline.md §3.4.

### R-DAT-96 — Versions de baseline budgétaire
`Status` : `DRAFT` (au plus un par projet), `CURRENT` (exactement un une fois appliqué), `SUPERSEDED`. `Applied On` et `Approved By` obligatoires sauf `DRAFT`. Seules les lignes de la version `DRAFT` sont réécrites ; celles d'une version `CURRENT` ou `SUPERSEDED` ne changent jamais ; montants convertis aux taux du moment. Lignes d'une version : une par activité et mois (`DERIVED`), une par ajustement du total FORECAST, une « not dated » par activité (`Period Month` vide), les ACTUAL de chaque activité annulée, et/ou des mois saisis dans le brouillon (`MANUAL`, sans `Activity ID` possible). (Commandes `Start Revision`, `Update Draft from Forecast`, `Apply Revision`, `Discard Revision` : sous-système Budget.)
**Sources** : docs/integration-pipeline.md §3.4.

### R-DAT-97 — Façade fournisseur de `tb_transition`
Quatorze colonnes de `tb_transition` sont une COPIE de `tb_sourcing`, réécrite à chaque enregistrement des lignes de sourcing : première ligne `CURRENT` → `PN current supplier code`, `PN Current supplier name`, `Actual Supplier ID`, `PN VSM - USM (current)`, `Actual Cost (USD)`, `Actual NRE (USD)`, `PN Plant location (current)` ; première ligne `FUTURE` → `PN future Supplier code`, `PN future supplier name`, `Future Supplier ID`, `PN VSM - USM (future)`, `Future Cost (USD)`, `Future NRE (USD)`, `PN Plant location (future)`. Les deux colonnes de montant ne reçoivent que des montants en USD (ligne dans une autre devise → vide). (Dépendance : Dom_Sourcing, sous-système Suppliers.)
**Sources** : docs/integration-pipeline.md §3.2 ; docs/dictionnaire-de-donnees.md §3.3.

### R-DAT-98 — Listes de valeurs configurables
Une valeur ne se supprime pas : elle se désactive (`Is Active` = « No ») ; la ligne qui la porte la garde et l'affiche « (inactive) » ; les formulaires ne la proposent plus. La dernière valeur active d'une liste ne peut pas être désactivée. Ajouter une valeur déjà présente et inactive propose de la réactiver. `Sort Order` est réécrit 10, 20, 30... à chaque enregistrement. Les valeurs de départ ne sont posées que sur une liste VIDE. Projet sans `Project Type` → première valeur de la liste.
**Sources** : docs/dictionnaire-de-donnees.md §4.8 ; docs/integration-pipeline.md §3.6.

### R-DAT-99 — Code et ordre d'un type d'activité
Le code est formé du nom à la création et ne change plus (un renommage garde le code) : majuscules, accents retirés, tout autre caractère → `_`, 30 caractères au plus, suffixe `_2`, `_3`... si pris ; un nom qui donnerait `CUSTOM_...` reçoit le préfixe `TYPE_` (`CUSTOM_` marque les types issus d'une migration). `Sort Order` est géré par l'outil : nouveau type en bas de son stage (sans stage : en bas de liste) ; `Move Up` / `Move Down` échangent ; unique ; les ex æquo hérités sont renumérotés 10, 20, 30. Le stage d'une activité est celui de son type (rien n'est stocké sur l'activité) ; `Stage` = identifiant de stage ou `NONE`.
**Sources** : docs/dictionnaire-de-donnees.md §4.9 (dépendance : Dom_Rules.TypeCodeFromName).

### R-DAT-100 — Empreinte d'une baseline de Schedule
`Fingerprint` = `F1-` + 8 chiffres hexadécimaux : FNV-1a 32 bits du texte canonique de chaque ligne (champs séparés par le caractère 31), sommes des hachages de lignes modulo 2³² (indépendant de l'ordre). Recalculée à la lecture ; une version qui ne correspond plus est marquée « Altered ». Les deux tables sont en ajout seul : jamais mises à jour ni supprimées par l'application. `Version Name` obligatoire ≤ 80 caractères ; `Reason` obligatoire ≤ 2 000 ; `Approved By` obligatoire.
**Sources** : docs/dictionnaire-de-donnees.md §4.13 ; docs/integration-pipeline.md §3.3.

## 3. Configuration

Tous les réglages `Tracker_*` sont des lignes (`Key`, `Value`) de `tb_settings`, valeur en texte invariant. « Absent » = la clé n'existe pas : la valeur par défaut s'applique. Les booléens se lisent « True »/« False ».

### 3.1 Réglages du classeur (`schema/settings.yaml`, toutes les clés)

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-DAT-01 | `Tracker_DeveloperMode` | bool | false | `tb_settings` ; commande `Development Mode` | Montre les commandes développeur du ruban. |
| C-DAT-02 | `Tracker_DocumentRoot` | texte `<ANCRE>\|<chemin relatif>`, ancres `ONEDRIVE` ou `PROFILE` (ex. `PROFILE\|Downloads`) | absent (non configuré) | `tb_settings` ; `Document Root...`, `Forget Document Root` | Racine des `Document Path` relatifs ; absent : la première action sur un document la demande. |
| C-DAT-03 | `Tracker_ScheduleFixedColumns` | texte : codes de colonnes fixes joints par `\|` | "" (colonnes visibles par défaut) | `tb_settings` ; écran du PN Level Schedule | Colonnes fixes du PN Level Schedule. (v1 : découpé en morceaux de 240 caractères `_2`..`_10` ; v2 : une seule clé.) |
| C-DAT-04 | `Tracker_ScheduleColor_Project` | nombre (couleur RGB entier long) | 9851952 (= RGB(48,84,150), `#305496`) | `tb_settings` ; `Schedule Colors...` | Couleur d'en-tête des colonnes fixes de la famille Projet. Une couleur égale au défaut n'est pas stockée. |
| C-DAT-05 | `Tracker_ScheduleColor_Part` | idem | 9851952 | idem | Famille Pièce. |
| C-DAT-06 | `Tracker_ScheduleColor_Transition` | idem | 9851952 | idem | Famille Transition (PN Level). |
| C-DAT-07 | `Tracker_ScheduleColor_Supplier` | idem | 9851952 | idem | Famille Fournisseur. |
| C-DAT-08 | `Tracker_ScheduleColor_Computed` | idem | 9851952 | idem | Colonnes calculées, et toute famille inconnue. |
| C-DAT-09 | `Tracker_ScheduleDeadlineMode` | bool | false | `tb_settings` ; menu d'affichage du Schedule | Vue « Next Milestone » (Next Deadline). Comments, Lead Time et Forecast Cost l'emportent sur elle. |
| C-DAT-10 | `Tracker_ScheduleCommentsMode` | bool | false | idem | Vue Comments ; prioritaire sur toutes les autres vues. |
| C-DAT-11 | `Tracker_ScheduleTasksMode` | bool | false | idem | Une colonne par tâche dans les vues Dates et Comments ; la vue Next Milestone n'est jamais servie quand il est actif. |
| C-DAT-12 | `Tracker_GanttScope` | texte : un Project Number ou `*ALL*` | absent (Gantt jamais configuré) | `tb_settings` ; `Gantt Settings...` | Périmètre du Gantt ; absent : le premier `Refresh Gantt` ouvre la fenêtre de réglages ; les autres clés Gantt ne sont lues que si elle existe. |
| C-DAT-13 | `Tracker_GanttScale` | texte : `WEEKS`, `MONTHS`, `QUARTERS`, `YEARS` | `WEEKS` (inconnu → `WEEKS`) | idem | Échelle de temps du Gantt. |
| C-DAT-14 | `Tracker_GanttShowClosed` | bool | false | idem | Montre les activités closes. |
| C-DAT-15 | `Tracker_GanttLevels` | texte : parmi `PROJECT`, `PART`, `ACTIVITY`, `STAGES`, `GATES`, `TASKS`, joints par `\|` | `PROJECT\|PART\|ACTIVITY` | idem | Niveaux dessinés par le Gantt (tâches sous leur activité). |
| C-DAT-16 | `Tracker_GanttCriticalPath` | texte : `SHOWN`, `HIDDEN` | `SHOWN` | idem | Marquage du chemin critique. |
| C-DAT-17 | `Tracker_PredecessorsSeeded` | bool (drapeau de migration) | false | `tb_settings` ; posé par l'application | Vrai une fois la chaîne de prédécesseurs par défaut écrite (une seule fois). |
| C-DAT-18 | `Tracker_ScheduleToday` | date | absent | `tb_settings` ; recalculé à chaque rendu | Ancre « aujourd'hui » du Schedule (valeur dérivée, pas un choix utilisateur). |
| C-DAT-19 | `Tracker_Perf` | bool | false | `tb_settings` | Journalise les temps d'exécution. |
| C-DAT-20 | `Tracker_ProjectScheduleFixedColumns` | texte (codes joints par `\|`) | "" | `tb_settings` ; Project Schedule | Colonnes fixes du Project Schedule. |
| C-DAT-21 | `Tracker_ScheduleHiddenStages` | texte : Stage ID séparés par `;` | "" | `tb_settings` ; PN Level Schedule | Stages masqués du PN Level Schedule. |
| C-DAT-22 | `Tracker_ProjectScheduleHiddenStages` | idem | "" | `tb_settings` ; Project Schedule | Stages masqués du Project Schedule. |
| C-DAT-23 | `Tracker_ScheduleLeadTimeMode` | bool | false | `tb_settings` ; menu d'affichage | Vue Lead Time : Comments l'emporte sur elle, elle l'emporte sur Next Milestone ; se combine avec TasksMode. |
| C-DAT-24 | `Tracker_ScheduleForecastCostMode` | bool | false | idem | Vue Forecast Cost : Comments et Lead Time l'emportent, elle l'emporte sur Next Milestone. |
| C-DAT-25 | `Tracker_ScheduleView` | texte : View ID (`VW-NN`) | "" (vide/inconnu = `Standard`) | `tb_settings` ; choix de vue nommée | Vue nommée active du PN Level Schedule. |
| C-DAT-26 | `Tracker_ProjectScheduleView` | idem | "" | idem | Vue nommée active du Project Schedule. |
| C-DAT-27 | `Tracker_GanttBaseline` | texte : paires `numéro de projet=Baseline ID` jointes par `;` | "" (aucune) | `tb_settings` ; Gantt | Baseline de Schedule montrée par le Gantt, une par projet ; projet absent = « Baseline: (none) » ; version disparue signalée. |
| C-DAT-28 | `Tracker_DefaultCurrency` | texte : code de devise (3 lettres) | `USD` | `tb_settings` ; `Setup > Settings > Currencies...` (*Set as Default*) | Devise vers laquelle chaque taux de `tb_currencies` est exprimé ; devise d'un nouveau projet ; repli quand un projet est introuvable. |
| C-DAT-29 | `Tracker_BudgetCurrency` | texte : paires `numéro de projet=code` jointes par `;` | "" | `tb_settings` ; feuille Budget | Devise d'affichage du Budget par projet ; projet absent = sa Budget Currency (grille saisissable) ; autre devise = montants convertis, grille en lecture seule. |
| C-DAT-30 | `Tracker_BudgetProject` | texte : Project Number | "" (aucun projet) | `tb_settings` ; `Budget Filters...`, `Variance Filters...`, `Open Budget...` | Le projet montré par le Budget ET la Budget Variance (un seul pour les deux) ; projet supprimé = aucun. |
| C-DAT-31 | `Tracker_BudgetView` | texte : `BASELINE`, `FORECAST`, `ACTUAL`, `FORECAST + ACTUAL`, `ALL` | `FORECAST` | `tb_settings` ; `Budget Filters...` | Types d'entrée montrés par le Budget. |
| C-DAT-32 | `Tracker_BudgetBaselineVersion` | nombre | absent (0/vide = version active) | idem | Version de baseline montrée ; effacé quand le projet change. |
| C-DAT-33 | `Tracker_BudgetFrom` | date `yyyy-mm-01` | absent = janvier de l'année en cours | idem | Premier mois montré. |
| C-DAT-34 | `Tracker_BudgetTo` | date `yyyy-mm-01` | absent = décembre de l'année en cours + 2 | idem | Dernier mois montré. |
| C-DAT-35 | `Tracker_BudgetTypeFilter` | texte : une valeur de Budget Type, ou `ALL` | `ALL` (absent/inconnu = `ALL`) | idem | Budget Type montré. |
| C-DAT-36 | `Tracker_BudgetDetailedMonths` | nombre 1–120 | 12 (hors bornes = 12) | idem | Nombre de mois détaillés un par un. |
| C-DAT-37 | `Tracker_BudgetLevel` | texte : `PN_LEVEL`, `BUDGET_TYPE`, `CATEGORY`, `ACTIVITY` | `ACTIVITY` (l'ancien `TRANSITION` se lit `CATEGORY`) | idem | Niveau de détail de la grille. |
| C-DAT-38 | `Tracker_BudgetPastMonths` | texte : `By Month`, `By Year` | `By Month` | idem | Regroupement des mois passés. |
| C-DAT-39 | `Tracker_BudgetProjectTotal` | bool | false | idem | Montre le total du projet. |
| C-DAT-40 | `Tracker_BudgetGroupTotals` | bool | false | idem | Montre les sous-totaux de groupe. |
| C-DAT-41 | `Tracker_BudgetActivityTypes` | texte : Activity Type Code joints par `\|` | "" (tous) | idem | Types d'activité montrés. |
| C-DAT-42 | `Tracker_BudgetActivityStatus` | texte : `All`, `Active`, `Completed`, `Cancelled` | `All` | idem | Filtre par statut d'activité. |
| C-DAT-43 | `Tracker_VarianceProjectTotal` | bool | false | `tb_settings` ; `Variance Filters...` | Total du projet dans la Budget Variance. |
| C-DAT-44 | `Tracker_VarianceStatusMonth` | date `yyyy-mm-01` | absent = dernier mois complet | idem | Mois de statut de la Variance. |
| C-DAT-45 | `Tracker_AgendaWeeks` | nombre 1–26 | 4 | `tb_settings` ; `Agenda Filters...` | Nombre de semaines de l'Agenda. |
| C-DAT-46 | `Tracker_MilestoneShow` | texte : `ALL`, `LATE`, `SOON`, `MISSING`, `UNJUSTIFIED`, `DONE` | `ALL` (absent/inconnu = `ALL`) | `tb_settings` ; `Milestone Filters...` | Filtre Show de la feuille Milestones. |
| C-DAT-47 | `Tracker_MilestoneProject` | texte : Project Number | "" (tous les projets) | idem | Projet montré par la feuille Milestones. |
| C-DAT-48 | `Tracker_ActualsClosedThrough` | date `yyyy-mm-01` | absent = clos jusqu'à l'avant-dernier mois | `tb_settings` ; `Close Month...`, `Reopen Month...` | Dernier mois clos pour les ACTUAL. `Close Month...` clôt le plus ancien mois ouvert, jamais le mois courant ; `Reopen Month...` rouvre le dernier mois clos tant qu'au plus deux mois sont ouverts ; chaque action écrit une ligne `tb_log`. Clôture effective = le plus tardif de ce réglage et de l'avant-dernier mois. Mois clos : tout changement d'ACTUAL exige une raison → `tb_actual_corrections`. Mois futur : aucun nouvel ACTUAL (un montant futur existant peut être effacé). À partir du 20 du mois, le mois précédent encore ouvert est proposé à la clôture à l'activation du Budget. |
| C-DAT-49 | `Tracker_VarianceAlertAmount` | nombre ≥ 0 | 30000 (illisible ou négatif = 30000 ; vide ou 0 = critère éteint) | `tb_settings` ; `Variance Filters...` | Alerte quand \|forecast − actual\| arrondi au cent est STRICTEMENT supérieur au seuil. |
| C-DAT-50 | `Tracker_VarianceAlertPercent` | nombre ≥ 0 | 10 (illisible ou négatif = 10 ; vide ou 0 = éteint) | idem | Alerte quand \|forecast − actual\| / \|forecast\| × 100 est strictement supérieur ; forecast à 0 → jugé sur le montant seul. |
| C-DAT-51 | `Tracker_FormEngine` | — (retiré) | ignoré | `tb_settings` | Clé retirée : lue par personne. |
| C-DAT-52 | Oubli à la remise à zéro | — | — | codé en dur | `Reset Workbook Data...` oublie les clés `Tracker_Budget*` et `Tracker_VarianceStatusMonth`. |

Ne sont PAS des réglages (noms v1 non repris) : noms de macros v1 (`Tracker_GenerateBaseFile`...), `Budget_MatrixLayoutVersion`, `Budget_DetailedMonths`, `Budget*Validation`, `__ActiveNavigationItemName`.

### 3.2 Méta-données et constantes de stockage

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-DAT-53 | `schema_version` | entier | 23 | `tb_meta` ; codé en dur (schema/tables.yaml) | Version du modèle de données du fichier. |
| C-DAT-54 | `min_addin_schema` | entier | 23 (`MIN_ADDIN_SCHEMA`) | `tb_meta` ; codé en dur | Version minimale de l'application autorisée à écrire. |
| C-DAT-55 | `migration_step_done` | entier | absent | `tb_meta` | Dernière étape de conversion réussie ; étapes existantes 16, 17, 19 ; `FIRST_STEP_SCHEMA = 4`. |
| C-DAT-56 | `data_update_done` | entier | « 0 » à la création | `tb_meta` | Dernière mise à jour de données (semis, renommages livrés) appliquée. |
| C-DAT-57 | `created_on`, `created_by` | horodatage ISO, texte | moment de création, titre de l'application | `tb_meta` | Traçabilité de la création. |
| C-DAT-58 | `last_opened_by_version`, `last_opened_by_user`, `last_opened_on` | texte, texte ≤ 200 car., jour ISO | — | `tb_meta` | Traçabilité de la dernière ouverture en écriture. |
| C-DAT-59 | Marqueur de classeur | nom défini | `Tracker_Data` = 1 ; table cœur `tb_projects` | codé en dur | Reconnaissance d'un tracker. |
| C-DAT-60 | Nom du fichier | texte | `<Name>-Tracker.xlsx` | convention | Un fichier par équipe. |
| C-DAT-61 | Dossier de sauvegarde | chemin | `_sauvegardes` ; repli `Tracker backups` ; nom `<nom> <yyyy-mm-dd hhnnss> schema<N>.<ext>` | codé en dur | Emplacement des copies avant conversion. |
| C-DAT-62 | Dossier et nom d'archive | chemin | `archive\<Project Number>-<yyyy-mm-dd>.json` | codé en dur | Emplacement des projets archivés. |
| C-DAT-63 | Statuts archivables | liste | `COMPLETED`, `CANCELLED`, ou projet supprimé | codé en dur | Projets proposés par `Archive Projects...`. |
| C-DAT-64 | Tables d'une archive | liste de 18 tables et de leurs liens | voir R-DAT-45 | codé en dur | Périmètre « tout ce qui dépend d'un projet ». |
| C-DAT-65 | Liens recalés à l'import | liste de 8 colonnes | voir R-DAT-50 | codé en dur | Référentiels retrouvés par numéro. |
| C-DAT-66 | Tables à suppression douce | liste | `tb_projects`, `tb_parts`, `tb_transition`, `tb_activities`, `tb_tasks` (+ `tb_project_events`) | codé en dur | Portent `Deleted On` / `Deleted By`. |
| C-DAT-67 | Tolérance « même suppression » | durée | < 0,5 seconde | codé en dur | Regroupe les lignes supprimées par un même geste. |
| C-DAT-68 | Tables hors Undo | liste | `tb_log`, `tb_meta`, `tb_settings`, `tb_schedule_views`, `tb_schedule_baselines`, `tb_schedule_baseline_dates` | codé en dur | Changements non annulables. |
| C-DAT-69 | Taille du journal | entier | 500 lignes | codé en dur | Plafond de `tb_log`. |
| C-DAT-70 | Essais d'identifiant | entier | 20 (`MAX_ID_ATTEMPTS`) | codé en dur | Tentatives de génération d'un UUID unique. |
| C-DAT-71 | Préfixes d'identifiants séquentiels | texte | `S` (stages, plancher `S07`), `TPL-` (modèles de Milestones, + identifiant fixe `DEFAULT`), `PTPL-` (modèles de phases), `VW-` (vues du Schedule) ; format `00` ; dérivés `-NN` et `-NNNN` | schema/tables.yaml | Forme des identifiants lisibles. |
| C-DAT-72 | Formats de colonne | texte | `@` (text, id) ; `yyyy-mm-dd` (date) ; `yyyy-mm-dd hh:mm` (en-tête finissant par « On », ou « Timestamp ») ; `General` | codé en dur | Affichage et préservation des zéros de tête. |
| C-DAT-73 | Bornes de traduction des Start Date | entiers, booléens | 36500 jours ; `CONVERSION_CREATES_ENDS = False` ; `CONVERSION_REPLACES_LEADS = False` ; 5 lignes nommées par projet ; 100 projets | codé en dur | Comportement de l'étape 19 et des imports. |
| C-DAT-74 | Limites des listes dans les messages | entiers | `MAX_LISTED = 5` (archive), `MAX_NAMED = 15` (étapes), `NO_RATE_SHOWN = 15`, `OFF_TARGET_SHOWN = 4` | codé en dur | Nombre de cas cités dans un avis. |
| C-DAT-75 | Feuilles de vues | noms | `Project Schedule`, `PN Level Schedule`, `Budget`, `Agenda`, `Gantt Chart`, `Milestones`, `Budget Variance` ; anciens noms repris : `Budget Matrix`, `Part Level Schedule`, `Gates`, `Schedule`, `Home` ; suffixes `(user)`, `(old)` | codé en dur | Noms réservés des vues. |

### 3.3 Devises

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-DAT-76 | Liste des devises | table `tb_currencies` : code 3 lettres A–Z, taux > 0 ou vide | `USD` (taux 1), `CAD` (sans taux) | `Setup > Settings > Currencies...` ; data update 4 | Devises offertes partout ; conversions. |
| C-DAT-77 | Précision d'un taux recalculé | entier | 10 décimales | codé en dur | Arrondi lors de *Set as Default*. |
| C-DAT-78 | Devise d'un projet sans valeur | code | `USD` | codé en dur | `Budget Currency` vide se lit USD. |
| C-DAT-79 | Libellés devise | textes | « (no rate) » ; chemin « Setup > Settings > Currencies... » ; « no rate (<codes>) » | codé en dur | Signalement d'un taux manquant. |

### 3.4 Vocabulaires fermés (aujourd'hui codés en dur, à rendre configurables)

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-DAT-80 | `Project Status` | liste | `ACTIVE` · `ON_HOLD` · `COMPLETED` · `CANCELLED` ; vide → `ACTIVE` | codé en dur (Dom_Rules) | Statut de projet ; `COMPLETED`/`CANCELLED` rendent archivable. |
| C-DAT-81 | `Project Phase` | liste | `INITIATING` · `DEFINING` · `PLANNING` · `LAUNCHING` · `EXECUTING` · `CLOSING` ; vide → `INITIATING` | codé en dur | Phase de projet. |
| C-DAT-82 | `GWT Gate Status` | liste | `NOT_STARTED` · `IN_PROGRESS` · `PASSED` · `ON_HOLD` ; vide → `NOT_STARTED` | codé en dur | Statut de gate. |
| C-DAT-83 | `Status` (pièce, fournisseur) | liste | `Active` · `Inactive` (casse non normalisée dans les données) | codé en dur | État d'un référentiel. |
| C-DAT-84 | `Status` (PN Level, activité, tâche) | liste | `OPEN` · `IN PROGRESS` · `BLOCKED` · `COMPLETED` · `CANCELLED` ; vide → `OPEN` ; anciennes graphies `COMPLETE`, `CANCELED` acceptées en lecture | codé en dur | Cycle de vie ; `COMPLETED`/`CANCELLED` = clos ; `CANCELLED` = hors budget. |
| C-DAT-85 | `Status` (purchase order) | liste | `OPEN` · `ISSUED` · `RECEIVED` · `CLOSED` · `CANCELLED` ; vide → `OPEN` | codé en dur | Cycle d'un PO. |
| C-DAT-86 | `Status` (version de baseline budgétaire) | liste | `DRAFT` · `CURRENT` · `SUPERSEDED` | codé en dur | Cycle d'une révision. |
| C-DAT-87 | `Status` (référence externe) | liste | `DRAFT` · `SUBMITTED` · `APPROVED` · `REJECTED` · `CANCELLED` ; vide → `DRAFT` | codé en dur | Cycle d'un document externe. |
| C-DAT-88 | `Entry Type` | liste | `BASELINE` · `FORECAST` · `ACTUAL` | codé en dur | Nature d'une entrée de budget. |
| C-DAT-89 | `Budget Type` | liste | `MANAGED` · `CAPITAL` ; réservé `UNKNOWN` ; vide → défaut du type, sinon `MANAGED` | codé en dur | Enveloppe budgétaire. |
| C-DAT-90 | `Expense Category` | liste | `SUBSTANTIATION` · `QUALITY` · `TRAVEL_EXPENSES` · `TOOLING` · `RAW_MATERIALS` · `ENGINEERING` · `OTHER` ; réservé `ADJUSTMENT` ; vide → défaut du type, sinon suggestion par le nom du type, sinon `OTHER` | codé en dur | Catégorie de dépense. |
| C-DAT-91 | `Spread Mode` | liste | `START` · `END` · `EQUAL` · `MANUAL` ; libellés « Start », « End », « Even », « Manual » ; vide → `EQUAL` | codé en dur | Répartition mensuelle du coût. |
| C-DAT-92 | `Sourcing Role` | liste | `CURRENT` · `FUTURE` ; obligatoire, pas de défaut | codé en dur | Côté actuel / futur d'un fournisseur. |
| C-DAT-93 | `Level` (type d'activité, Milestone) | liste | `PROJECT` · `TRANSITION` ; vide → `TRANSITION` (types) | codé en dur | Niveau projet ou PN Level. |
| C-DAT-94 | `Role Scope` ; `Scope` (type de référence) | listes | `PROJECT` · `TRANSITION` · `BOTH` (vide → `BOTH`) ; `PROJECT` · `TRANSITION` | codé en dur | Portée d'un rôle / d'un type de document. |
| C-DAT-95 | `ECE Scope` ; `Cost Category` | listes | `LEGACY` · `APU` · `OTHER` (vide/inconnu → `LEGACY`) ; `Labour` · `Direct services` · `Material` · `Tooling` · `Information` | codé en dur | Classement des lignes ECE. |
| C-DAT-96 | Provenance (`Source Type`, `Cost Source`) | texte libre, valeurs écrites | `MANUAL` (valeur d'une cellule vide), `ECE`, `WATS`, `DERIVED`, `ADJUSTMENT` ; héritées v1 : `QCE`, `BUSINESS_CASE`, `SAP`, `BCM`, `MAM`, `ESYNC`, `ENOVIA`, `EDJ`, `ETQ`, `SPARK`, `WEBCON`, `FORM_5012`, `CALCULATED` | codé en dur, sans liste centrale | Origine d'une ligne ; valeur inconnue jamais rejetée. |
| C-DAT-97 | Portée d'un ajustement (`Source Reference`) et clés réservées | texte | `ALL`, `MANAGED`, `CAPITAL` (total FORECAST) ; `GROUP` (sous-total) ; `TOTAL` (total du projet) ; clés `#ADJUSTMENT`, `#TOTAL-ADJUSTMENT`, niveau `#TOTAL` ; libellés « Adjustment », « Unknown PN Level », « ADJUSTMENT OFF TARGET: » | codé en dur | Distinction des trois sortes d'ajustement. |
| C-DAT-98 | Vues nommées du Schedule | listes | `Sheet` : `PROJECT` · `PART` ; `Mode` : `Dates` · `Next Deadline` · `Comments` · `Dates + Tasks` · `Comments + Tasks` ; nom réservé `Standard` | codé en dur | Réglages d'affichage partagés par l'équipe. |
| C-DAT-99 | Valeur d'un booléen vide, par table | convention | `tb_activity_types.Is Active` vide = actif ; `tb_reference_types.Is Active` vide = faux ; `tb_roles` et `tb_employees` vide = vrai ; `tb_value_lists.Is Active` texte `Yes`/`No`, vide = actif ; `Parallel With Previous`, `On Transitions` : `Yes` ou vide (= faux) ; `Is Primary` vide = faux | codé en dur | À uniformiser dans l'application générique. |
| C-DAT-100 | Libellés des éléments supprimés | textes | « Project », « Part », « PN Level », « Activity », « Task » ; « restore it with Setup > Restore Deleted... » ; « Nothing is deleted. » | codé en dur | Messages de suppression/restauration. |
| C-DAT-101 | Copies de nom | liste | voir R-DAT-85 (2 propriétaires, 5 copies) | codé en dur (Dom_NameCopies) | Dénormalisation maintenue par l'application. |
| C-DAT-102 | Sources du forecast | liste de tables | `tb_activities`, `tb_activity_types`, `tb_projects`, `tb_transition`, `tb_currencies`, `tb_activity_spread` (+ devise par défaut) | codé en dur | Ce dont dépend le recalcul et la copie du forecast. |

### 3.5 Référentiels livrés (contenu amorcé dans les tables)

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-DAT-103 | Liste `PROJECT_TYPE` | `tb_value_lists` | 12 valeurs : `TRANSFER`, `RESOURCING`, `INSOURCING`, `NEW_SOURCE`, `OTHER`, `P&WC Strategic Transition`, `Supplier Initiated - T1 Subtier Resourcing`, `Low Level Spares Transition`, `Supplier Initiated - T1 Relocation`, `Supplier Initiated - T1 Subtier Relocation`, `Non-WT/ Distributor VC Change (Add, Remove, Change)`, `Unknown` | `Setup > Referentials > Value Lists...` ; semis sur liste vide | Valeurs de `Project Type`. |
| C-DAT-104 | Liste `SUBSTANTIATION_TYPE` | `tb_value_lists` | 8 valeurs : `CR`, `CRAM`, `MD-CRAM`, `QS`, `MID-TRACK`, `REMOVED`, `REJECT`, `LLS-NPI-MRP` | idem | Valeurs de `Substantiation Type` ; filtre des éléments de modèle de phases. |
| C-DAT-105 | Stages de gestion de projet | `tb_project_stages` | `S01` *Sourcing Strategy* `#1f2a44` ; `S02` *Project Launch* `#22a7d6` ; `S04` *Development* `#f2c500` ; `S05` *Substantiation* `#9b3f73` ; `S06` *Project Take over* `#3dbf9a` (auparavant *Production Take-Over*) ; `Sort Order` 1 à 5 ; `S04`–`S06` « On Transitions » ; `S03` *Execution* retiré, identifiant jamais redonné | `Project Stages` ; `Restore Default Stages` ; data updates 2, 3, 5 ; semis sur table vide | Classement des types d'activité ; couleurs ; numéro d'étiquette = rang (« 01 - Sourcing Strategy »). |
| C-DAT-106 | Modèle de Milestones `DEFAULT` | `tb_milestone_templates` + `tb_milestone_template_milestones` | « Default (from catalogue) », 7 Milestones (nom ; `Level` ; `Milestone Type Code` ; `Required Type Codes`) : 1 *Initiating* ; PROJECT ; `INIT_TRANSITION_REQUEST` ; `INIT_TRANSITION_REQUEST;INIT_SOURCE_SELECTION` — 2 *Pre-Gate A* ; PROJECT ; `LAUNCH_PRE_GATE_A` ; `LAUNCH_PRE_GATE_A` — 3 *Gate A* ; PROJECT ; `LAUNCH_GATE_A` ; `LAUNCH_GATE_A;LAUNCH_ECE;LAUNCH_BC;LAUNCH_MAM;LAUNCH_ECAR` — 4 *Gate B* ; PROJECT ; `LAUNCH_GATE_B` ; `LAUNCH_GATE_B` — 5 *Gate C* ; TRANSITION ; `TAKEOVER_GCA` ; `TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;TAKEOVER_PPAPIA` — 6 *Post-Gate C - Transition Completed* ; TRANSITION ; `TAKEOVER_SAPPC` ; `TAKEOVER_SAPPC` — 7 *Post-Gate C - Project Closing* ; PROJECT ; (aucune Closing Activity) ; (aucun type requis) | `Milestone Templates` ; écrit une fois, quand aucun modèle n'existe ; codé en dur (Dom_Rules.DefaultGateRow) | Modèle pris par un nouveau projet ; un Milestone informe, ne bloque rien ; *Project Closing* n'est jamais « Done ». La doc (dictionnaire §4.10) donne encore les anciens codes (`INIT_HANDOFF`, `GB_GATE_B`, `TAKEOVER_TRANSITION_DONE`, `TAKEOVER_POST_GC_CLOSE`) : le code fait foi. |
| C-DAT-107 | Modèles de phases | `tb_phase_templates` + `tb_phase_template_items` | aucun livré ; le modèle « eSync » est construit par l'application depuis une liste livrée (data update 1) | `Phase Templates` | Création d'activités en série. Contenu eSync : hors périmètre (Dom_ESync). |
| C-DAT-108 | Catalogue des types d'activité | `tb_activity_types` | 76 types livrés (dont 37 = liste eSync par défaut) ; deux codes ajoutés par data update 5 : `INIT_QUOTE_RECEIVED` (*Quote Received*, projet), `DEV_NRE` (*NRE*, PN Level) ; cinq renommages de noms livrés qui changent la clé (voir §4.3, `tb_activity_types`) | `Activity Types` ; codé en dur (catalogue livré, hors périmètre) | Types d'activité, leurs défauts (statut, lead time, niveau, tâches, prédécesseurs, stage, catégorie, budget type). Liste détaillée : sous-système Catalogue. |
| C-DAT-109 | Rôles | `tb_roles` | 23 rôles livrés (ex. `PROJECT_LEADER`, `STO_PE`) | `Roles...` ; codé en dur (hors périmètre) | Rôles affectables. |
| C-DAT-110 | Types de documents | `tb_reference_types` | 26 types livrés (ex. `CRAM`, `NNPO`, `ECE`, `FORM_5012`) | `Document Types...`, `Restore Default Document Types` ; codé en dur (hors périmètre) | Types de références externes. |
| C-DAT-111 | Correspondance ECE → activité | `tb_ece_activity_map` | règles (ECE Category, ECE Type) → Activity Type Code | écran d'import ECE (hors périmètre) | Rattachement des lignes ECE aux activités. |
| C-DAT-112 | Colonnes héritées vides | `tb_transition` | `Planning Parameters`, `Transition Decision`, `Contingency Cost`, `Contingency Hardware Required`, `Tooling Required`, `Substantiation Requirements`, `Engineering Requirement`, `Risk Release Status` | schema/tables.yaml | Conservées, jamais lues ni écrites. |
| C-DAT-113 | Tables v1 non reprises | liste | `tb_agenda_1..N`, `tb_schedule_matrix`, `tb_schedule_column_map`, `tb_schedule_generation_warnings`, `tb_activity_groups` ; tables envisagées non livrées : `tb_ppap`, `tb_decision_log`, `tb_data_sources` | schema/tables.yaml ; dictionnaire §4 | Vues régénérées ou besoins ouverts. |

## 4. Données

37 tables : 33 tables métier et 4 tables techniques (`tb_settings`, `tb_meta`, `tb_log`, `tb_schedule_views`). Schéma 23. Notation : **Type** = type du schéma (`text`, `number`, `date`, `bool`, `id`) suivi, entre parenthèses, de sa lecture (Code = identifiant lisible toujours lu en texte ; List = vocabulaire fermé ; Amount = montant, vide = non renseigné ; Integer ; Timestamp = date et heure locales ; UUID). **Obl.** = valeur toujours présente. **→** = table et colonne référencées. « ex X » = ancien nom de la colonne (renommée au schéma indiqué en R-DAT-24). Les colonnes sont dans l'ordre du schéma (une colonne nouvelle est toujours en fin de table). Les noms/numéros recopiés dans une table enfant sont des copies d'affichage (repli quand l'UUID manque).

### 4.1 Projets, pièces, fournisseurs

**`tb_projects`** — feuille `Projects` ; clé `Project ID` (uuid) ; un projet. 37 colonnes. Dérivés non stockés : nombre de pièces (COUNT des PN Levels), totaux de budget.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Project Number` | text (Code) | ✓ | clé métier unique (vivants) | ex. `RSG20230117` ; recopié dans presque toutes les tables enfants |
| `Project Name` | text | ✓ | | Nom ; copié dans `tb_transition`, `tb_activities` (R-DAT-85) |
| `Related project` | text | | | Libre |
| `eCAR #` | text (Code) | | | Numéro d'un autre système (ex `eCAR Number`) |
| `Project IO # (Budget and Capital)` | text (Code) | | | (ex `IO Number`) |
| `Business Case #` | text (Code) | | | (ex `BCM Number`) |
| `MAM #` | text (Code) | | | (ex `MAM Number`) |
| `Comments` | text | | | Libre |
| `Project ID` | id (UUID) | ✓ | clé primaire | |
| `Project Description` | text | | | Libre |
| `Project Type` | text (List) | | → `tb_value_lists` liste `PROJECT_TYPE` | Vide → première valeur de la liste |
| `Project Status` | text (List) | | | `ACTIVE` · `ON_HOLD` · `COMPLETED` · `CANCELLED` ; vide → `ACTIVE` |
| `Project Phase` | text (List) | | | `INITIATING` · `DEFINING` · `PLANNING` · `LAUNCHING` · `EXECUTING` · `CLOSING` ; vide → `INITIATING` |
| `Project Category` | text | | | Libre |
| `Business Unit` | text | | | Libre |
| `Engine Family` | text | | | Libre |
| `Project Grouping` | text | | | Libre |
| `Project Space` | text | | | Libre (valeur propre au projet) |
| `Department Name` | text | | | Libre |
| `Department Number` | text (Code) | | | Arrive parfois en nombre : lire en texte |
| `GWT Gate Status` | text (List) | | | `NOT_STARTED` · `IN_PROGRESS` · `PASSED` · `ON_HOLD` ; vide → `NOT_STARTED` |
| `ECE Number` | text (Code) | | | Numéro d'un autre système |
| `WBS Number` | text (Code) | | | idem |
| `Network Number` | text (Code) | | | idem |
| `EMO Number` | text (Code) | | | idem |
| `Project Start date (Handoff de WATS)` | date | | | Début du projet (ex `Project Start Date`) |
| `Project End Date` | date | | | Fin du projet |
| `Budget Currency` | text (List) | | → `tb_currencies.Currency` | Vide → `USD` ; devise de TOUTES les entrées de budget du projet et de ses activités sans devise propre ; nouveau projet : devise par défaut ; figée dès que le projet a une entrée |
| `Milestone Template` | text (Code) | | → `tb_milestone_templates.Template ID` | Vide = projet sans modèle ; nouveau projet : `DEFAULT` (ex `Gate Template`) |
| `Phase Template` | text (Code) | | → `tb_phase_templates.Template ID` | Modèle de phases suivi ; vide = aucun |
| `SAP 200 000000` | text | | | Saisi à la main (compte SAP 200 000000) ; vide = non renseigné |
| `SAP 800 000000` | text | | | idem compte 800 000000 |
| `Deleted On` | date (Timestamp) | | marque | Vide = projet vivant |
| `Deleted By` | text | | marque | Auteur de la suppression |
| `ECE Comments` | text | | | Écrit par l'import ECE seulement : un bloc par dossier ECE, en-tête `[<fichier>]`, une ligne `<département>: <commentaire>` |
| `Project Scope` | text | | | Saisi dans le Schedule |
| `Project Leader name` | text | | | Saisi dans le Schedule |

**`tb_parts`** — feuille `Parts` ; clé `Part ID` (uuid) ; une pièce. 7 colonnes (la documentation dit « 5 colonnes » : le schéma fait foi).

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Part Number` | text (Code) | ✓ | clé métier unique (vivants) | ex. `3118759-01` ; zéros de tête significatifs |
| `PN Description` | text | ✓ | | (ex `Part Description`) |
| `Status` | text (List) | ✓ | | `Active` · `Inactive` (casse à normaliser) |
| `Comments` | text | | | |
| `Part ID` | id (UUID) | ✓ | clé primaire | |
| `Deleted On` | date (Timestamp) | | marque | Vide = pièce vivante |
| `Deleted By` | text | | marque | |

**`tb_suppliers`** — feuille `Suppliers` ; clé `Supplier ID` (uuid) ; un fournisseur. 6 colonnes. Pas de suppression douce.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Supplier Number` | text (Code) | ✓ | clé métier unique | Arrive parfois en nombre |
| `Supplier Name` | text | ✓ | | Copié dans `tb_sourcing`, `tb_transition` (R-DAT-85) |
| `Country` | text | | | |
| `Status` | text (List) | ✓ | | `Active` · `Inactive` |
| `Comments` | text | | | |
| `Supplier ID` | id (UUID) | ✓ | clé primaire | |

### 4.2 PN Levels (transitions), sourcing, devis, demande

**`tb_transition`** — feuille `Transitions` ; clé `Transition ID` (uuid) ; une pièce dans un projet (« PN Level »). Unique : `Project ID` + `Part ID`. 69 colonnes : saisies, façade fournisseur (14, R-DAT-97), import ECE, 8 héritées vides.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Project Number` | text (Code) | ✓ | copie | Numéro du projet |
| `Project Name` | text | ✓ | copie | Nom du projet |
| `Part Number` | text (Code) | ✓ | copie | Numéro de la pièce |
| `New Part Number` | text (Code) | | | Numéro après la transition ; sans lien |
| `PN current supplier code` | text (Code) | | façade | Copie de la 1re ligne `CURRENT` de `tb_sourcing` (ex `Actual Supplier Number`) |
| `PN Current supplier name` | text | | façade | (ex `Actual Supplier Name`) |
| `PN VSM - USM (current)` | text | | façade | (ex `Actual USM/VSM`) |
| `Actual Cost (USD)` | number (Amount) | | façade | USD seulement ; autre devise → vide |
| `Actual NRE (USD)` | number (Amount) | | façade | idem |
| `PN Plant location (current)` | text | | façade | (ex `Actual Plant`) |
| `PN future Supplier code` | text (Code) | | façade | Copie de la 1re ligne `FUTURE` (ex `Future Supplier Number`) |
| `PN future supplier name` | text | | façade | (ex `Future Supplier Name`) |
| `PN VSM - USM (future)` | text | | façade | (ex `Future USM/VSM`) |
| `Future Cost (USD)` | number (Amount) | | façade | USD seulement |
| `Future NRE (USD)` | number (Amount) | | façade | idem |
| `PN Plant location (future)` | text | | façade | (ex `Future Plant`) |
| `Substantiation Type` | text (List) | | → `tb_value_lists` liste `SUBSTANTIATION_TYPE` | Filtre les éléments de modèle de phases |
| `Status` | text (List) | | | `OPEN` · `IN PROGRESS` · `BLOCKED` · `COMPLETED` · `CANCELLED` |
| `Project Coordinator` | text | | | Nom libre (pas de lien employé) |
| `MA name` | text | | | Nom libre (ex `MA/ME`) |
| `PCE name` | text | | | Nom libre (ex `PCE - Design`) |
| `STO name` | text | | | Nom libre (ex `STO-PE`) |
| `PN Comments` | text | | | Commentaire saisi (ex `Comments`) |
| `Transition ID` | id (UUID) | ✓ | clé primaire | |
| `Project ID` | id (UUID) | ✓ | → `tb_projects.Project ID` | |
| `Part ID` | id (UUID) | ✓ | → `tb_parts.Part ID` | |
| `Actual Supplier ID` | id (UUID) | | façade → `tb_suppliers.Supplier ID` | |
| `Future Supplier ID` | id (UUID) | | façade → `tb_suppliers.Supplier ID` | |
| `PN Purchase organisation` | text | | | Libre (ex `Purchase Organisation`) |
| `Planning Parameters` | text | | | Héritée, vide, ignorée |
| `Transition Decision` | text | | | Héritée, vide, ignorée |
| `PN NRE status (Payed)` | text | | | Libre (ex `NRE Payment Status`) |
| `Contingency Cost` | number | | | Héritée, vide, ignorée |
| `Contingency Hardware Required` | bool | | | Héritée, vide, ignorée |
| `Tooling Required` | bool | | | Héritée, vide, ignorée |
| `Substantiation Requirements` | text | | | Héritée, vide, ignorée |
| `Engineering Requirement` | text | | | Héritée, vide, ignorée |
| `PN Actionnees` | text | | | Libre (ex `Action Owner`) |
| `Risk Release Status` | text | | | Héritée, vide, ignorée |
| `Current Supplier Coverage End Date` | date | | | Fin de couverture du fournisseur actuel |
| `Priority` | text | | | Libre |
| `Deleted On` | date (Timestamp) | | marque | Vide = PN Level vivant |
| `Deleted By` | text | | marque | |
| `ECE QTY New HW` | number | | | Écrit par l'import ECE ; vide = rien d'importé |
| `ECE QTY Old HW` | number | | | idem |
| `ECE Change Request` | text | | | idem (CRAM) |
| `ECE New PN Required` | text | | | idem |
| `ECE Consumed Material Qty` | number | | | idem |
| `ECE Comments` | text | | | idem ; distinct de `PN Comments` |
| `NNPO #` | text | | | Numéro saisi dans le Schedule |
| `DVPM / CRAM / CR #` | text | | | idem |
| `Project Space` | text | | | Espace projet DU PN Level |
| `PN Engine Model` | text | | | Libre |
| `PPAP PN Flag` | text | | | Libre |
| `Development part QTY` | number (Integer) | | | Entier ≥ 0 |
| `Contingency part QTY` | number (Integer) | | | Entier ≥ 0 |
| `ECE #` | text | | | Numéro saisi |
| `PN Status (DVP/CR/CRAM)` | text | | | Libre |
| `PN NHA` | text | | | Libre |
| `RM information` | text | | | Libre |
| `PN NNPO Date` | date | | | Saisie ; distincte de la date de l'activité NNPO |
| `PN Shopping cart #` | text | | | Numéro saisi |
| `PN Tooling - Go- Nogo` | text | | | Libre |
| `PPAP PN Status (Interim D to Full)` | text | | | Libre |
| `PPAP PN Quantity of pces @ PWC` | number (Integer) | | | Entier ≥ 0 |
| `PN RFA #` | text | | | Numéro saisi |
| `PN RFA Status` | text | | | Libre |
| `PN QN #` | text | | | Numéro saisi |
| `PN QN # Status` | text | | | Libre |

Le Schedule montre aussi *Unit Price (future source)*, *Tooling cost*, *PN RM (To be review)*, *PN Supplier Country*, *PN yearly demand* : ce ne sont PAS des colonnes de cette table (elles viennent de `tb_sourcing` 1re ligne `FUTURE`, de `tb_suppliers.Country`, de `tb_part_demand` année courante).

**`tb_sourcing`** — feuille `_Sourcing` ; clé `Sourcing ID` (uuid) ; un fournisseur (actuel ou futur) d'un PN Level. Une ou plusieurs lignes `CURRENT` et une ou plusieurs lignes `FUTURE` par PN Level (le dictionnaire parle d'« un seul FUTURE » : le contrat et le code admettent plusieurs). 20 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Sourcing Role` | text (List) | ✓ | | `CURRENT` · `FUTURE` ; pas de défaut |
| `Supplier Number` | text (Code) | | copie | |
| `Supplier Name` | text | | copie | Suit le renommage du fournisseur |
| `Material Supply Mode` | text | | | Prévu `USM` / `VSM`, saisie libre |
| `Unit Cost` | number (Amount) | | | Dans la `Currency` de la ligne |
| `NRE` | number (Amount) | | | Coût non récurrent |
| `Plant` | text | | | |
| `Sourcing ID` | id (UUID) | ✓ | clé primaire | |
| `Transition ID` | id (UUID) | ✓ | → `tb_transition.Transition ID` | |
| `Supplier ID` | id (UUID) | | → `tb_suppliers.Supplier ID` | |
| `Dual Source Percent` | number | | | Part du fournisseur sur 0–100 (somme non contrôlée par la fenêtre) |
| `Raw Material` | text | | | |
| `Casting Forging PN` | text | | | |
| `Tooling Cost` | number (Amount) | | | |
| `Substantiation Cost` | number (Amount) | | | |
| `Buffer Stock Days` | number (Integer) | | | ≥ 0 |
| `Commercial Delay Days` | number (Integer) | | | ≥ 0 |
| `Comments` | text | | | |
| `Currency` | text (List) | | → `tb_currencies.Currency` | Vide → `USD` ; devise de tous les montants de la ligne ; hors liste refusée |
| `Quote ID` | id (UUID) | | → `tb_quotes.Quote ID` | Le devis choisi recopie prix unitaire, NRE et devise ; écart ultérieur signalé, non bloquant |

**`tb_quotes`** — feuille `_Quotes` ; clé `Quote ID` (uuid) ; un devis fournisseur. 14 colonnes. Un devis entièrement vide est refusé.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Quote ID` | id (UUID) | ✓ | clé primaire | |
| `Transition ID` | id (UUID) | | → `tb_transition.Transition ID` | |
| `Supplier ID` | id (UUID) | | → `tb_suppliers.Supplier ID` | À mettre en minuscules à la lecture |
| `Supplier Number` | text (Code) | | copie | |
| `Quote Number` | text (Code) | | | Mixte nombre/texte |
| `Received On` | date | | | |
| `Expires On` | date | | | ≥ `Received On` ; expiré le lendemain de cette date |
| `Unit Price` | number (Amount) | | | ≥ 0 ; vide = non coté |
| `NRE` | number (Amount) | | | ≥ 0 |
| `Currency` | text (List) | | → `tb_currencies.Currency` | Vide → `USD` |
| `Comments` | text | | | |
| `Document Path` | text | | | Chemin relatif sous `Tracker_DocumentRoot`, dossier `<projet>\QUOTE` |
| `Created On` | date (Timestamp) | ✓ | | |
| `Updated On` | date (Timestamp) | ✓ | | |

**`tb_part_demand`** — feuille `_PartDemand` ; clé `Demand ID` (uuid) ; la demande annuelle d'une pièce. Unique : `Part ID` + `Year`. 5 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Demand ID` | id (UUID) | ✓ | clé primaire | À mettre en minuscules à la lecture |
| `Part ID` | id (UUID) | ✓ | → `tb_parts.Part ID` | |
| `Year` | number (Integer) | ✓ | | ex. 2026 |
| `Quantity` | number (Integer) | | | Pièces par an, ≥ 0 ; vide ≠ 0 |
| `Source Type` | text | | | Provenance ; vide → `MANUAL` |

### 4.3 Activités, tâches, catalogue, devises, répartition

**`tb_activities`** — feuille `Activities` ; clé `Activity ID` (uuid) ; une activité (jalon) d'un projet ou d'un PN Level. Sans `Part ID` : activité de projet. Au plus une activité vivante par type et par PN Level (ou projet). 32 colonnes (retirées au schéma 16 : `Linked activity`, `Linked Activity ID`).

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Project Number` | text (Code) | | copie | |
| `Project Name` | text | | copie | Suit le renommage du projet |
| `Part Number` | text (Code) | | copie | Vide = activité de projet |
| `Activity Type` | text | ✓ | → `tb_activity_types.Activity Type Name` (accepte aussi le code) | Le NOM du type, unique dans le catalogue |
| `Status` | text (List) | | | `OPEN` · `IN PROGRESS` · `BLOCKED` · `COMPLETED` · `CANCELLED` ; vide → `OPEN` |
| `Start Date` | date | | dérivée | Activité ouverte : fin − lead time effectif (R-DAT-86) ; close/supprimée : valeur figée (ex `Request Date`) |
| `Forecasted Completion Date` | date | | | Date de fin prévue ; pilote le planning et la répartition |
| `Next Milestone Date` | date | | | Affichée « Next Deadline Date » |
| `Completed On` | date | | | Date de clôture |
| `Forecasted Total Cost` | number (Amount) | | | Le budget de l'activité (« Forecasted Cost ») ; seul montant compté ; 0 = ne coûte rien ; vide = pas de montant ; jamais négatif ; dans la devise de l'activité |
| `Comments` | text | | | Multi-ligne |
| `Activity ID` | id (UUID) | ✓ | clé primaire | |
| `Spread Mode` | text (List) | | | `START` · `END` · `EQUAL` · `MANUAL` ; vide → `EQUAL` |
| `Source Type` | text | | | Provenance de la ligne ; vide → `MANUAL` |
| `Source Reference` | text | | | ex. nom du fichier ECE |
| `Estimated Cost` | number (Amount) | | | Montant importé (ECE), lecture seule à l'écran ; point de départ du Forecasted Cost ; compté par aucun calcul ; écart affiché = Forecasted Cost − estimé |
| `Cost Source` | text | | | Provenance de l'estimé (`ECE`, ...) ; vide → `MANUAL` |
| `Project ID` | id (UUID) | ✓ | → `tb_projects.Project ID` | |
| `Part ID` | id (UUID) | | → `tb_parts.Part ID` | Vide = activité de projet |
| `Created On` | date (Timestamp) | | | |
| `Updated On` | date (Timestamp) | | | |
| `Lead Time` | number (Integer) | | | Jours calendaires ≥ 0 ; vide → `Default Lead Time` du type |
| `Postponed Until` | date | | | Report (Agenda seulement) ; vide = aucun |
| `Cancellation Justification` | text | | | Seulement si `Status` = `CANCELLED` ; effacée en quittant ce statut |
| `Cancelled By` | text | | | Auteur de la justification ; suit le texte |
| `Cancelled On` | date | | | Date de la justification (v1 : texte `yyyy-mm-dd`) |
| `Predecessors` | text | | codes → `tb_activity_types.Activity Type Code` | Prédécesseurs PROPRES, codes séparés par `;` ; vide = ceux du type ; un prédécesseur qui fermerait une boucle n'est pas écrit |
| `Deleted On` | date (Timestamp) | | marque | Vide = activité vivante |
| `Deleted By` | text | | marque | |
| `Currency` | text (Code) | | → `tb_currencies.Currency` | Devise des deux coûts ; vide = `Budget Currency` du projet ; écrite avec le premier montant |
| `Expense Category` | text (List) | | | 7 catégories (C-DAT-90) ; vide = défaut du type |
| `Budget Type` | text (List) | | | `MANAGED` · `CAPITAL` ; vide = défaut du type |

**`tb_activity_types`** — feuille `tb_activity_types` ; clé `Activity Type Code` (code) ; un type d'activité du catalogue. 14 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Activity Type Code` | text (Code) | ✓ | clé primaire | Formé du nom à la création, jamais modifié (R-DAT-99) ; ex. `LAUNCH_BC` |
| `Activity Type Name` | text | ✓ | unique | Ce que porte `tb_activities.Activity Type` |
| `Is Active` | bool | | | Mixte `TRUE`/`1`/`0` ; vide = actif |
| `Sort Order` | number (Integer) | | | Géré par l'outil ; unique |
| `Default Status` | text (List) | | | Statut initial d'une activité |
| `Default Lead Time` | number (Integer) | | | Jours calendaires |
| `Level` | text (List) | | | `PROJECT` · `TRANSITION` ; vide → `TRANSITION` |
| `Reference Type` | text (Code) | | → `tb_reference_types.Reference Type Code` | Type de document attendu |
| `Task Template` | text | | | Titres de tâches séparés par `\|` |
| `Parallel With Previous` | text | | | `Yes` ou vide (= faux) |
| `Predecessors` | text | | codes de types | Séparés par `;` (virgule acceptée) ; vide = début de chaîne |
| `Stage` | text (Code) | | → `tb_project_stages.Stage ID` | Ou `NONE` |
| `Default Expense Category` | text (List) | | | Vide = suggérée par le nom du type (ex. *Raw Material Allocation* → `RAW_MATERIALS`), sinon `OTHER` |
| `Default Budget Type` | text (List) | | | `MANAGED` · `CAPITAL` ; vide = `MANAGED` |

Renommages de noms livrés qui changent la clé d'activité (code inchangé) : `INIT_SOURCE_SELECTION` *Source Selection* → *Source Selected* ; `LAUNCH_GATE_B` *NNPO Placed* → *Gate B Completion (NNPO Placed)* ; `DEV_PPAP` *PPAP Interim B Development* → *PPAP Interim B Completion* ; `SUBSTANTIATION_ABETITC` *A/B/E&Ti Test/Check* → *A/B E&Ti Test/Check* ; `DEV_DVPM` *DVPM Completion* → *DVPM Approval*. Appliqués seulement si le type portait encore son nom livré ; propagés à `tb_activities.Activity Type`, `tb_ece.Activity Type`, au segment type des `Activity Key`. Les baselines de Schedule gardent le nom du jour de la prise.

**`tb_tasks`** — feuille `_Tasks` ; clé `Task ID` (uuid) ; une tâche d'une activité. 12 colonnes (la documentation dit « 10 » : le schéma fait foi).

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Title` | text | ✓ | unique dans l'activité (vivants) | |
| `Forecast Date` | date | | | Date prévue |
| `Status` | text (List) | | | Mêmes valeurs que l'activité ; vide → `OPEN` |
| `Completed On` | date | | | |
| `Task ID` | id (UUID) | ✓ | clé primaire | |
| `Activity ID` | id (UUID) | ✓ | → `tb_activities.Activity ID` | |
| `Created On` | date (Timestamp) | | | |
| `Updated On` | date (Timestamp) | | | |
| `Postponed Until` | date | | | |
| `Comments` | text | | | |
| `Deleted On` | date (Timestamp) | | marque | Vide = tâche vivante |
| `Deleted By` | text | | marque | |

**`tb_currencies`** — feuille `_Currencies` ; clé `Currency` (code) ; une devise et son taux. 3 colonnes. Pas d'historique.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Currency` | text (Code) | ✓ | clé primaire | Trois lettres A–Z majuscules |
| `Rate` | number | | | Unités de la devise par défaut pour 1 unité ; > 0 ; 1 pour la devise par défaut ; vide = pas de taux |
| `Updated On` | date (Timestamp) | | | Dernier changement de la ligne |

**`tb_activity_spread`** — feuille `_ActivitySpread` ; clé `Spread Line ID` (uuid) ; un mois de la répartition manuelle d'une activité. 6 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Spread Line ID` | id (UUID) | ✓ | clé primaire | Sans sens durable (ligne réutilisable) |
| `Activity ID` | id (UUID) | ✓ | → `tb_activities.Activity ID` | |
| `Project ID` | id (UUID) | | → `tb_projects.Project ID` | Celui de l'activité (sinon de son projet) |
| `Period Month` | date | | | 1er du mois ; vide = ligne vidée ; peut être hors de la fenêtre de l'activité |
| `Amount` | number (Amount) | | | ≥ 0, devise de l'activité ; l'emporte sur `Percent` |
| `Percent` | number | | | % du montant retenu (25 = 25 %), 0–100, jusqu'à 10 décimales ; utilisé si `Amount` vide |

### 4.4 Budget, commandes, corrections, événements

**`tb_budget_entries`** — feuille `Budget Entries` ; clé `Budget Entry ID` (uuid) ; un montant pour un mois (ou la part « not dated » d'une activité). Devise : `Budget Currency` du projet. 19 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Budget Entry ID` | id (UUID) | ✓ | clé primaire | Sans sens durable sur une ligne FORECAST `DERIVED` |
| `Project Number` | text (Code) | ✓ | copie | |
| `Entry Type` | text (List) | ✓ | | `BASELINE` · `FORECAST` · `ACTUAL` |
| `Budget Type` | text (List) | ✓ | | `MANAGED` · `CAPITAL` ; réservé `UNKNOWN` |
| `Expense Category` | text (List) | | | 7 catégories + réservé `ADJUSTMENT` |
| `Activity Key` | text | | clé naturelle `PROJECT\|PART\|\|TYPE` | Lien de repli vers l'activité ; jamais avec `Transition Key` |
| `Period Month` | date | | | 1er du mois ; obligatoire sauf ligne `DERIVED` « not dated » (FORECAST ou BASELINE) |
| `Amount` | number (Amount) | ✓ | | Signé pour `ADJUSTMENT` et `ACTUAL` ; jamais négatif sur une ligne `DERIVED` ; vide → 0 |
| `PO Number` | text (Code) | | → `tb_purchase_orders.PO Number` (lien lâche) | |
| `Source Reference` | text | | | Sur un ajustement : portée `ALL` / `MANAGED` / `CAPITAL` / `GROUP` / `TOTAL` |
| `Comments` | text | | | Sur un ajustement : la raison (obligatoire) |
| `Updated On` | date (Timestamp) | ✓ | | |
| `Activity ID` | id (UUID) | | → `tb_activities.Activity ID` | L'emporte sur `Activity Key` |
| `Baseline Version` | number (Integer) | | → `tb_baseline_versions.Version` du même projet | Rempli seulement pour `BASELINE` |
| `Source Type` | text | | | `MANUAL` (vide), `DERIVED`, `ADJUSTMENT`, `ECE`, ... |
| `Project ID` | id (UUID) | ✓ | → `tb_projects.Project ID` | |
| `Transition Key` | text | | clé naturelle `PROJECT\|PART` | Entrée au niveau PN Level ; vide + `GROUP` = niveau Projet ; vide + `TOTAL` = aucun PN Level |
| `Updated By` | text | | | Auteur ; rempli sur un ajustement et sur une ligne BASELINE prise du forecast |
| `Target Amount` | number (Amount) | | | Total saisi d'un ajustement ; vide ailleurs |

**`tb_baseline_versions`** — feuille `_BaselineVersions` ; clé `Version ID` (uuid) ; une version de baseline budgétaire. Unique : `Project ID` + `Version`. 10 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Version ID` | id (UUID) | ✓ | clé primaire | |
| `Project Number` | text (Code) | ✓ | copie | |
| `Version` | number (Integer) | ✓ | | 1, 2, 3... par projet |
| `Status` | text (List) | ✓ | | `DRAFT` · `CURRENT` · `SUPERSEDED` |
| `Created On` | date (Timestamp) | ✓ | | |
| `Applied On` | date (Timestamp) | | | Obligatoire sauf `DRAFT` |
| `Approved By` | text | | | Obligatoire sauf `DRAFT` |
| `Change Reference` | text | | | |
| `Comments` | text | | | |
| `Project ID` | id (UUID) | ✓ | → `tb_projects.Project ID` | |

**`tb_purchase_orders`** — feuille `_PurchaseOrders` ; clé `PO ID` (uuid) ; un bon de commande. 16 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `PO Number` | text (Code) | ✓ | clé métier | Mixte nombre/texte |
| `Project Number` | text (Code) | ✓ | copie | |
| `Supplier Number` | text (Code) | ✓ | copie | |
| `Description` | text | | | |
| `Amount` | number (Amount) | | | ≥ 0 ; vide → 0 ; = somme des lignes quand il y a des lignes |
| `Currency` | text (List) | | → `tb_currencies.Currency` | Vide → `USD` ; la Variance affiche « OTHER CURRENCY » pour un PO dans une autre devise que le projet |
| `Status` | text (List) | | | `OPEN` · `ISSUED` · `RECEIVED` · `CLOSED` · `CANCELLED` ; vide → `OPEN` |
| `Issued On` | date | | | |
| `Expected On` | date | | | |
| `Received On` | date | | | |
| `Comments` | text | | | |
| `Updated On` | date (Timestamp) | ✓ | | |
| `PO ID` | id (UUID) | ✓ | clé primaire | |
| `Project ID` | id (UUID) | ✓ | → `tb_projects.Project ID` | |
| `Supplier ID` | id (UUID) | ✓ | → `tb_suppliers.Supplier ID` | |
| `Created On` | date (Timestamp) | ✓ | | |

**`tb_po_lines`** — feuille `_POLines` ; clé `PO Line ID` (uuid) ; une ligne de PO (un PN Level). 6 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `PO Number` | text (Code) | | copie | |
| `Part Number` | text (Code) | | copie | |
| `Amount` | number (Amount) | | | ≥ 0, devise du PO ; vide → 0 |
| `PO Line ID` | id (UUID) | ✓ | clé primaire | |
| `PO ID` | id (UUID) | ✓ | → `tb_purchase_orders.PO ID` | |
| `Transition ID` | id (UUID) | ✓ | → `tb_transition.Transition ID` | Du projet du PO ; une fois par PO |

**`tb_actual_corrections`** — feuille `_ActualCorrections` ; clé `Correction ID` (uuid) ; un montant ACTUAL corrigé dans un mois clos. Ajout seul. 15 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Correction ID` | id (UUID) | ✓ | clé primaire | |
| `Project ID` | id (UUID) | | → `tb_projects.Project ID` | |
| `Project Number` | text | ✓ | | Comme dans `tb_budget_entries` |
| `Entry Type` | text (List) | ✓ | | `ACTUAL` |
| `Budget Type` | text | | | La ligne de budget corrigée |
| `Expense Category` | text | | | idem |
| `Activity Key` | text | | | idem ; réservés `#ADJUSTMENT`, `#TOTAL-ADJUSTMENT` ; seule colonne réécrite après coup (R-DAT-83) |
| `Transition Key` | text | | | idem |
| `Period Month` | date | ✓ | | 1er du mois corrigé |
| `Old Amount` | number (Amount) | | | Avant ; vide = aucun |
| `New Amount` | number (Amount) | | | Après ; vide = supprimé |
| `Reason` | text | ✓ | | Raison saisie |
| `Corrected By` | text | | | Nom d'utilisateur |
| `Corrected On` | date (Timestamp) | ✓ | | |
| `Gesture ID` | id (UUID) | | | Commun aux lignes d'un même geste |

**`tb_project_events`** — feuille `_ProjectEvents` ; clé `Event ID` (uuid) ; un événement de projet expliquant un écart de budget (fenêtre `Project Events...`). N'ajoute aucun montant. 13 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Event ID` | id (UUID) | ✓ | clé primaire | |
| `Project ID` | id (UUID) | | → `tb_projects.Project ID` | |
| `Project Number` | text | ✓ | | |
| `Event Date` | date | ✓ | | Jour de l'événement ; défaut aujourd'hui |
| `Budget Month` | date | | | 1er du mois de budget expliqué ; vide = aucun |
| `Part Number` | text (Code) | | | Le PN Level ; vide = niveau projet |
| `Expense Category` | text (List) | | | Une des 7 catégories ; vide = aucune |
| `Description` | text | ✓ | | Multi-ligne, ≤ 4 000 caractères |
| `Created By` | text | | | |
| `Created On` | date (Timestamp) | | | |
| `Updated On` | date (Timestamp) | | | |
| `Deleted On` | date (Timestamp) | | marque propre | Rempli = événement supprimé (conservé) |
| `Deleted By` | text | | marque propre | |

### 4.5 Références externes et personnes

**`tb_reference_types`** — feuille `_ReferenceTypes` ; clé `Reference Type Code` (code) ; un type de document externe. 7 colonnes. 26 types livrés.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Reference Type Code` | text (Code) | ✓ | clé primaire | ex. `CRAM`, `NNPO`, `ECE`, `FORM_5012` |
| `Reference Type Name` | text | ✓ | | |
| `Form Number` | text (Code) | | | Arrive en nombre |
| `Scope` | text (List) | ✓ | | `PROJECT` · `TRANSITION` : la référence porte un `Project ID` ou un `Transition ID` |
| `Phase` | text | | | Informatif (`Initiating`, `Planning`...) |
| `Sort Order` | number (Integer) | | | |
| `Is Active` | bool | | | Vide = faux |

**`tb_external_refs`** — feuille `_ExternalRefs` ; clé `Reference ID` (uuid) ; une référence externe (document). Exactement un de `Project ID` / `Transition ID` est rempli, selon le `Scope` du type. 13 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Reference Type Code` | text (Code) | ✓ | → `tb_reference_types.Reference Type Code` | |
| `Reference Number` | text (Code) | ✓ | | Mixte nombre/texte |
| `Status` | text (List) | | | `DRAFT` · `SUBMITTED` · `APPROVED` · `REJECTED` · `CANCELLED` ; vide → `DRAFT` |
| `Approved On` | date | | | |
| `Owner` | text | | | Libre |
| `Source Type` | text | | | Provenance ; vide → `MANUAL` |
| `Comments` | text | | | |
| `Reference ID` | id (UUID) | ✓ | clé primaire | |
| `Project ID` | id (UUID) | (✓) | → `tb_projects.Project ID` | |
| `Transition ID` | id (UUID) | (✓) | → `tb_transition.Transition ID` | |
| `Created On` | date (Timestamp) | ✓ | | |
| `Updated On` | date (Timestamp) | ✓ | | |
| `Document Path` | text | | | Relatif `<project number>\<type code>\<fichier>`, séparateur `\`, sous `Tracker_DocumentRoot` ; écrit une fois par l'action d'attache ; collision de nom → suffixe horaire ; caractères `\ / : * ? " < > \|` et noms réservés Windows refusés |

**`tb_roles`** — feuille `_Roles` ; clé d'enregistrement `Role ID` (uuid), clé de lien `Role Code`. 6 colonnes. 23 rôles livrés.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Role ID` | id (UUID) | | clé d'enregistrement | Technique ; pas la clé de lien |
| `Role Code` | text (Code) | ✓ | clé de lien | ex. `PROJECT_LEADER`, `STO_PE` |
| `Role Name` | text | ✓ | | |
| `Role Scope` | text (List) | | | `PROJECT` · `TRANSITION` · `BOTH` ; vide → `BOTH` |
| `Is Active` | bool | | | Vide = vrai |
| `Sort Order` | number (Integer) | | | |

**`tb_assignments`** — feuille `_Assignments` ; clé `Assignment ID` (uuid) ; une personne dans un rôle. Unique : projet + transition + rôle + personne. 8 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Assignment ID` | id (UUID) | ✓ | clé primaire | |
| `Project Number` | text (Code) | ✓ | → `tb_projects.Project Number` (par numéro, pas d'UUID) | |
| `Transition Key` | text | | clé naturelle `PROJECT\|PART` | Vide = affectation au niveau projet |
| `Role Code` | text (Code) | ✓ | → `tb_roles.Role Code` | |
| `Employee Number` | text (Code) | | copie | Réécrit quand le matricule change |
| `Is Primary` | bool | | | Vide = faux |
| `Comments` | text | | | |
| `Employee ID` | id (UUID) | ✓ | → `tb_employees.Employee ID` | Le lien |

**`tb_employees`** — feuille `Employees` ; clé `Employee ID` (uuid) ; une personne. Désactivée, jamais supprimée. 8 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Employee ID` | id (UUID) | ✓ | clé primaire | |
| `Employee Number` | text (Code) | | unique quand rempli | Matricule, facultatif |
| `First Name` | text | | | Au moins un des deux noms |
| `Last Name` | text | | | |
| `Email` | text | | | |
| `Department` | text | | | |
| `Is Active` | bool | | | Vide = vrai |
| `Comments` | text | | | |

### 4.6 ECE, listes, stages, modèles

**`tb_ece`** — feuille `_ECE_Entries` ; pas de clé simple (clé composite : `ECE Dossier` + `Project Number` + `Part Number` + `ECE Category` + `ECE Type` + `Work Category` + `Work Type`, normalisés) ; une ligne d'estimé ECE importée. 16 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Project Number` | text (Code) | ✓ | → `tb_projects.Project Number` | Ligne sans numéro : ignorée |
| `Part Number` | text (Code) | | → `tb_parts.Part Number` | Arrive en nombre |
| `ECE Category` | text | ✓ | → `tb_ece_activity_map` | Libellé du fichier ECE |
| `ECE Type` | text | ✓ | → `tb_ece_activity_map` | idem |
| `Activity Type` | text | | nom de type d'activité | |
| `Work Category` | text | | | Table du fichier (*Direct services*, *Material*...) |
| `Work Type` | text | | | Rempli = ligne d'heures ou ligne d'une table de montants |
| `Hours` | number | | | Heures |
| `Cost per hour` | number | | | Taux horaire |
| `Value` | number | | | Montant d'une ligne `Direct services` / `Material` / `Tooling` ; peut contenir du texte (le contrat dit de le lire en texte, le schéma le type `number`) |
| `Source File` | text | ✓ | | Fichier importé |
| `Imported On` | date (Timestamp) | ✓ | | |
| `Activity ID` | id (UUID) | | → `tb_activities.Activity ID` | |
| `ECE Dossier` | text | ✓ | | Un formulaire ECE soumis (= nom du fichier source) |
| `ECE Scope` | text (List) | | | `LEGACY` · `APU` · `OTHER` ; vide/inconnu → `LEGACY` |
| `Cost Category` | text (List) | | | `Labour` (coût = `Hours` × `Cost per hour`) · `Direct services` · `Material` · `Tooling` (coût = `Value`) · `Information` (aucun coût) ; vide : `Labour` si `Work Type` rempli, sinon `Material`/`Tooling` selon `ECE Category`, sinon `Information` |

**`tb_ece_activity_map`** — feuille `_ECE_ActivityMap` ; clé composite `ECE Category` + `ECE Type` ; une règle ECE → type d'activité. 3 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `ECE Category` | text | ✓ | clé | |
| `ECE Type` | text | ✓ | clé | |
| `Activity Type Code` | text (Code) | | → `tb_activity_types.Activity Type Code` | Vide = pas encore associé |

**`tb_value_lists`** — feuille `_ValueLists` ; clé composite `List` + `Value` ; une valeur d'une liste configurable. 4 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `List` | text (List) | ✓ | clé | `PROJECT_TYPE` · `SUBSTANTIATION_TYPE` |
| `Value` | text | ✓ | clé | Graphie montrée par les formulaires |
| `Sort Order` | number (Integer) | | | Réécrit 10, 20, 30... |
| `Is Active` | text | | | `Yes` / `No` ; vide = actif |

**`tb_project_stages`** — feuille `_ProjectStages` ; clé `Stage ID` (séquence, préfixe `S`) ; un stage de gestion de projet. 5 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Stage ID` | id (Code) | ✓ | clé primaire | `S01`... ; ne change jamais |
| `Stage Name` | text | ✓ | | Nom affiché |
| `Color` | text | | | `#rrggbb` |
| `On Transitions` | text | | | `Yes` ou vide : le stage apparaît aussi sur les lignes de pièce |
| `Sort Order` | number (Integer) | | | Le rang donne le numéro des étiquettes |

**`tb_milestone_templates`** — feuille `_MilestoneTemplates` (ex `tb_gate_templates` / `_GateTemplates`) ; clé `Template ID` (séquence `TPL-`, plus `DEFAULT`). 2 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Template ID` | id (Code) | ✓ | clé primaire | `DEFAULT`, `TPL-01`... |
| `Template Name` | text | ✓ | | |

**`tb_milestone_template_milestones`** — feuille `_MilestoneTemplateMilestones` (ex `tb_gate_template_gates`) ; clé `Milestone ID` (dérivée `<Template ID>-NN`) ; un Milestone d'un modèle. 7 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Milestone ID` | id (Code) | ✓ | clé primaire | `DEFAULT-01`... (ex `Gate ID`) |
| `Template ID` | id (Code) | ✓ | → `tb_milestone_templates.Template ID` | |
| `Milestone Name` | text | ✓ | | (ex `Gate Name`) |
| `Level` | text (List) | ✓ | | `PROJECT` · `TRANSITION` (chaque pièce) |
| `Milestone Type Code` | text (Code) | ✓ sauf *Project Closing* | → `tb_activity_types.Activity Type Code` | La **Closing Activity** : l'activité qui clôt le Milestone |
| `Required Type Codes` | text | | codes de types | Séparés par `;`, la Closing Activity en premier |
| `Sort Order` | number (Integer) | | | |

**`tb_phase_templates`** — feuille `_PhaseTemplates` ; clé `Template ID` (séquence `PTPL-`). 2 colonnes. Un modèle suivi par un projet ne peut pas être supprimé.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Template ID` | id (Code) | ✓ | clé primaire | `PTPL-01`... |
| `Template Name` | text | ✓ | unique (casse comprise) | |

**`tb_phase_template_items`** — feuille `_PhaseTemplateItems` ; clé `Item ID` (dérivée `<Template ID>-NN`) ; une activité d'un modèle de phases. Un type au plus une fois par ensemble de Substantiation Types qui se recouvrent (liste vide = recouvre tout). 8 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Item ID` | id (Code) | ✓ | clé primaire | `PTPL-01-01`... |
| `Template ID` | id (Code) | ✓ | → `tb_phase_templates.Template ID` | |
| `Activity Type Code` | text (Code) | ✓ | → `tb_activity_types.Activity Type Code` | Code absent du catalogue : sauté à l'application |
| `Task Titles` | text | | | Titres séparés par `\|`, À LA PLACE du `Task Template` du type |
| `Lead Time` | number (Integer) | | | Jours ; vide = `Default Lead Time` du type |
| `Predecessors` | text | | codes de types | Séparés par `;` ; vide = ceux du type |
| `Sort Order` | number (Integer) | | | Ordre de création |
| `Substantiation Types` | text | | valeurs de `SUBSTANTIATION_TYPE` | Séparées par `;` ; vide = tous ; un PN Level ne reçoit que les lignes à liste vide ou contenant son type (casse, espaces, tirets ignorés) ; ignoré pour un type de niveau projet |

### 4.7 Baselines de Schedule (versions figées)

**`tb_schedule_baselines`** — feuille `_ScheduleBaselines` ; clé `Baseline ID` (uuid) ; une version figée du Schedule d'un projet. Unique : projet + `Version`. Ajout seul. 10 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Baseline ID` | id (UUID) | ✓ | clé primaire | |
| `Project ID` | id (UUID) | | → `tb_projects.Project ID` | Le projet peut avoir été supprimé depuis |
| `Project Number` | text (Code) | ✓ | copie, lien de repli | |
| `Version` | number (Integer) | ✓ | | 1, 2, 3... par projet |
| `Version Name` | text | ✓ | | ≤ 80 caractères |
| `Taken On` | date (Timestamp) | ✓ | | |
| `Taken By` | text | ✓ | | Nom d'utilisateur |
| `Approved By` | text | ✓ | | Un employé (prénom + nom) ou un nom saisi ; pas une clé |
| `Reason` | text | ✓ | | ≤ 2 000 caractères |
| `Fingerprint` | text | ✓ | | `F1-` + 8 hex (R-DAT-100) |

**`tb_schedule_baseline_dates`** — feuille `_ScheduleBaselineDates` ; clé `Line ID` (dérivée `<Baseline ID>-NNNN`) ; une activité ou une tâche telle qu'elle était à la prise. 12 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Line ID` | id (Code) | ✓ | clé primaire | `<Baseline ID>-0001`... |
| `Baseline ID` | id (UUID) | ✓ | → `tb_schedule_baselines.Baseline ID` | Ligne orpheline : à écarter |
| `Activity ID` | id (UUID) | ✓ | → `tb_activities.Activity ID` (lien historique) | |
| `Task ID` | id (UUID) | | → `tb_tasks.Task ID` (lien historique) | Vide = la ligne est l'activité |
| `Part Number` | text (Code) | | | Vide = activité de projet |
| `Activity Type` | text | ✓ | | Nom du type au jour de la prise |
| `Task Title` | text | | | Vide pour une activité |
| `Forecasted Completion Date` | date | | | (`Forecast Date` pour une tâche) |
| `Completed On` | date | | | Seulement si clos (`COMPLETED`, `CANCELLED`) |
| `Status` | text (List) | | | Valeurs de `tb_activities.Status` |
| `Project Number` | text (Code) | ✓ | copie | |
| `Version` | number (Integer) | ✓ | copie | |

### 4.8 Tables techniques

**`tb_schedule_views`** — feuille `_ScheduleViews` ; clé `View ID` (séquence `VW-`) ; une vue nommée du Schedule, partagée par l'équipe. 9 colonnes.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `View ID` | id (Code) | ✓ | clé primaire | `VW-01`... |
| `Sheet` | text (List) | ✓ | | `PROJECT` · `PART` |
| `View Name` | text | ✓ | unique par `Sheet` (sans casse) | `Standard` réservé |
| `Fixed Columns` | text | | | Codes de colonnes joints par `\|` |
| `Mode` | text (List) | | | `Dates` · `Next Deadline` · `Comments` · `Dates + Tasks` · `Comments + Tasks` |
| `Hidden Stages` | text | | Stage ID | Séparés par `;` |
| `Freeze Row` | number (Integer) | | | Ligne de figeage des volets |
| `Freeze Column` | number (Integer) | | | Colonne de figeage |
| `Updated On` | date (Timestamp) | | | |

**`tb_settings`** — feuille `_Settings` ; clé `Key` (code).

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Key` | text | ✓ | clé primaire | Clés `Tracker_*` (§3.1) |
| `Value` | text | | | Texte invariant |

**`tb_meta`** — feuille `_Meta` ; clé `Key` (code).

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Key` | text | ✓ | clé primaire | `schema_version`, `min_addin_schema`, `migration_step_done`, `data_update_done`, `created_on`, `created_by`, `last_opened_by_version`, `last_opened_by_user`, `last_opened_on` |
| `Value` | text | | | |

**`tb_log`** — feuille `_Log` ; sans clé ; 500 lignes au plus.

| Colonne | Type | Obl. | Clé / lien | Valeurs permises et sens |
| --- | --- | :-: | --- | --- |
| `Timestamp` | date (Timestamp) | ✓ | | |
| `Level` | text | ✓ | | ex. `INFO`, `WARN` |
| `Source` | text | | | Module émetteur |
| `Message` | text | | | |

### 4.9 Relations (résumé)

- `tb_projects` 1—N `tb_transition` (par `Project ID`) N—1 `tb_parts` (`Part ID`) : le PN Level est l'association projet × pièce.
- `tb_transition` 1—N `tb_sourcing`, `tb_quotes`, `tb_po_lines`, `tb_external_refs` (par `Transition ID`) ; 1—N `tb_activities` (par `Project Number` + `Part Number`, pas par `Transition ID`) ; 1—N `tb_assignments` et `tb_budget_entries` (par `Transition Key`).
- `tb_projects` 1—N `tb_activities` (activités de projet : `Part ID` vide), `tb_budget_entries`, `tb_baseline_versions`, `tb_purchase_orders`, `tb_external_refs`, `tb_schedule_baselines`, `tb_project_events`, `tb_actual_corrections`, `tb_activity_spread` ; 1—N `tb_assignments` et `tb_ece` (par `Project Number`).
- `tb_activities` 1—N `tb_tasks`, `tb_activity_spread`, `tb_budget_entries` (`Activity ID`, repli `Activity Key`), `tb_ece` ; N—1 `tb_activity_types` (par NOM ou code).
- `tb_activity_types` N—1 `tb_project_stages` (`Stage`), N—1 `tb_reference_types` (`Reference Type`) ; auto-référence par `Predecessors` (liste de codes).
- `tb_milestone_template_milestones` N—1 `tb_milestone_templates` ; N—1 `tb_activity_types` (Closing Activity) ; N—N `tb_activity_types` (`Required Type Codes`). `tb_projects.Milestone Template` → modèle.
- `tb_phase_template_items` N—1 `tb_phase_templates`, N—1 `tb_activity_types`. `tb_projects.Phase Template` → modèle.
- `tb_suppliers` 1—N `tb_sourcing`, `tb_quotes`, `tb_purchase_orders` ; `tb_purchase_orders` 1—N `tb_po_lines` ; `tb_sourcing` N—1 `tb_quotes` (`Quote ID`).
- `tb_parts` 1—N `tb_part_demand`. `tb_employees` 1—N `tb_assignments` N—1 `tb_roles` (`Role Code`).
- `tb_budget_entries.Baseline Version` → `tb_baseline_versions.Version` (numéro, dans le même projet) ; `tb_budget_entries.PO Number` → `tb_purchase_orders.PO Number` (lien lâche).
- `tb_schedule_baseline_dates` N—1 `tb_schedule_baselines` ; liens historiques vers `tb_activities` / `tb_tasks`.
- Toutes les devises (`Budget Currency`, `Currency`) → `tb_currencies.Currency`.

### 4.10 Écarts entre documentation et code/schéma relevés

- Nombre de colonnes : le dictionnaire titre `tb_projects` « 30 columns » (schéma : 37) et `tb_parts` « 5 columns today » (schéma : 7) ; le contrat annonce `tb_tasks` « 10 columns » (schéma : 12) et `tb_parts` « 5 columns ». Le schéma fait foi.
- Modèle `DEFAULT` : le dictionnaire §4.10 cite les anciennes Closing Activities ; le code livre celles de C-DAT-106 (et *Project Closing* sans Closing Activity).
- `tb_sourcing` : « un seul FUTURE » dans le dictionnaire, plusieurs admis par le contrat (multi-sourcing).
- `tb_ece.Value` : `number` dans le schéma, « texte » dans le contrat.
- `tb_meta` : le contrat ne liste pas `data_update_done` ni les clés `last_opened_*`, que le code écrit.
- Booléens : `tb_activity_types.Is Active` est `bool`, `tb_value_lists.Is Active` est un texte `Yes`/`No`.

## 5. Points d'attention pour le portage

### 5.1 Propre à Excel (à ne pas reproduire tel quel)

- Le « fichier par équipe » `<Name>-Tracker.xlsx`, le nom défini `Tracker_Data`, les feuilles très cachées, les tables nommées, la liaison par en-tête : ce sont le support de stockage. Le besoin réel est un espace de données par équipe, avec un contrat de lecture stable pour le reporting.
- Format Texte `@` posé avant la valeur, dates en numéro de série (époque 1899-12-30), `Lead Time` mal formaté en date, `_x000D_`, casse non normalisée des `Status` : pièges d'Excel. Le besoin réel : les codes (numéros de pièce, de projet, de PO) sont des chaînes dont les zéros de tête comptent, jamais des nombres.
- Garde de fraîcheur, état « à moitié écrit », écriture table par table, sauvegarde `_sauvegardes` avant conversion, consigne « redémarrer Excel » : compensent l'absence de transactions et de serveur. Une base transactionnelle les remplace ; garder en revanche une sauvegarde/point de reprise avant toute migration destructive.
- Lignes « vidées » de `tb_activity_spread` et nettoyage différé : uniquement pour ne pas casser l'Undo d'Excel. Inutile avec des transactions.
- Recopie de la Start Date et copie du forecast « à l'enregistrement » : matérialisations faites au moment du Save parce que Power BI lit le fichier fermé. Dans une application serveur : calculer à l'écriture (ou exposer une vue/matérialisation) pour que le reporting voie toujours la valeur courante ; garder la forme des lignes `DERIVED` si le contrat Power BI doit survivre.
- Journal `tb_log` plafonné à 500 lignes dans le fichier et `Tracker-log.txt` : remplacer par un journal serveur.
- Couleurs en entier RGB « Long » (9851952), réglages découpés en morceaux de 240 caractères (v1), ancre `ONEDRIVE`/`PROFILE` du `Tracker_DocumentRoot` (chemins de fichiers locaux) : à repenser (couleurs hex, stockage de documents).
- Renommage des feuilles de vues héritées, feuille « Home » : sans objet.

### 5.2 Besoins métier réels portés par ce sous-système

- Suppression douce avec cascade, restauration groupée (ce qui a été supprimé ensemble revient ensemble, ce qui l'était avant reste supprimé), refus de restauration si un parent est supprimé ou si un jumeau vivant occupe la place, et unicité des clés métier parmi les vivants seulement. Dans une base : préférer un identifiant de lot de suppression à la tolérance de 0,5 seconde sur l'horodatage.
- Archivage d'un projet clos dans un fichier autonome et réimport avec les MÊMES identifiants, y compris conversion d'une archive plus ancienne et recalage des référentiels par numéro.
- Versionnage du modèle : numéro de schéma, version minimale d'un client autorisé à écrire, renommages déclarés, étapes de conversion idempotentes et reprenables, lecture tolérante d'un jeu de données pas encore converti.
- Multi-devises : une devise par projet, une devise propre par activité/ligne de sourcing/devis/PO, un taux par devise vers une devise pivot, pas d'historique de taux, absence de taux = pas de conversion (l'élément est exclu et signalé, jamais compté à 1).
- Forecast dérivé des activités (jamais saisi), ajustements manuels tracés (raison, auteur, total visé), baselines figées, journal des corrections des mois clos, clôture mensuelle des ACTUAL.
- Traçabilité : `Created On` / `Updated On` / `Updated By`, `Deleted By`, `Corrected By`, `Taken By`, `Cancelled By`, dernière ouverture. Aujourd'hui l'auteur est le nom d'utilisateur Office (texte libre) : il n'y a ni comptes ni droits. Une application serveur doit introduire l'identité.
- Contrat de reporting externe (types, clés, valeurs par défaut des cellules vides, ordre de chargement, exclusion des supprimés) : à conserver comme API/vues d'export.

### 5.3 Multi-utilisateur et concurrence

- Modèle actuel : UN écrivain par fichier ; le premier ouvert garde l'écriture, tous les autres sont en lecture seule ; pas de fusion, pas de verrou par ligne. Une application serveur doit définir sa propre politique (verrou optimiste par enregistrement recommandé) : aucune règle métier ne dépend de l'écrivain unique, mais plusieurs en profitent implicitement (unicité vérifiée en mémoire, numérotation séquentielle « max + 1 », « au plus un `DRAFT` par projet », « au plus un ajustement par clé »). Ces invariants doivent devenir des contraintes d'unicité en base.
- Les réglages `Tracker_*` sont stockés DANS le classeur et donc partagés par toute l'équipe : filtres du Budget, projet affiché, vues du Schedule, échelle du Gantt, etc. changent pour tout le monde. À scinder : préférences par utilisateur (filtres, vues actives, modes d'affichage, couleurs, `Tracker_DocumentRoot`, `Tracker_DeveloperMode`, `Tracker_Perf`) et paramètres d'espace de travail (`Tracker_DefaultCurrency`, `Tracker_ActualsClosedThrough`, seuils `Tracker_VarianceAlert*`). `Tracker_ScheduleToday` et `Tracker_PredecessorsSeeded` sont de l'état technique, pas des réglages.
- Les vues nommées (`tb_schedule_views`) sont volontairement partagées par l'équipe.
- Horodatages en heure locale du poste, sans fuseau : passer en UTC + fuseau d'affichage.

### 5.4 Surprises du modèle

- Une activité est rattachée à son PN Level par `Project Number` + `Part Number` (pas par `Transition ID`) et à son type par le NOM du type (pas par son code). `Activity Key` contient le nom normalisé du type : renommer un type oblige à réécrire les activités, les lignes ECE, les clés de budget et le journal des corrections. Dans l'application générique : clés étrangères par identifiant partout, et suppression des clés naturelles composées.
- `tb_assignments` pointe le projet par numéro et le PN Level par `Transition Key` ; `tb_budget_entries.Baseline Version` pointe un numéro de version, pas son identifiant ; `PO Number` est un lien lâche.
- Les 14 colonnes « façade fournisseur » de `tb_transition`, les copies de `Project Name` / `Supplier Name` et tous les numéros recopiés sont de la dénormalisation entretenue par l'application : à remplacer par des jointures/vues.
- Le `Budget Entry ID` d'une ligne FORECAST `DERIVED` n'est pas stable (lignes recyclées) ; `Period Month` vide désigne la part « not dated ».
- Trois sortes d'ajustement partagent la même table et se distinguent par une combinaison de `Entry Type`, `Expense Category`, `Transition Key`, `Source Reference`, avec des valeurs réservées (`ADJUSTMENT`, `UNKNOWN`, `GROUP`, `TOTAL`, `#ADJUSTMENT`, `#TOTAL-ADJUSTMENT`, `#TOTAL`). Un type d'ajustement explicite serait plus sûr.
- Sens d'une cellule vide variable : montant vide ≠ 0 (sauf `tb_budget_entries.Amount`, PO) ; `Is Active` vide = actif, vrai ou faux selon la table ; `Budget Currency` vide = `USD` en dur (pas la devise par défaut), alors qu'un projet introuvable retombe sur la devise par défaut ; listes vides → première valeur ou valeur par défaut codée.
- Normalisations de comparaison différentes selon les cas : codes (majuscules, espaces retirés), valeurs de listes (en plus tirets et soulignés ignorés), noms de modèles de phases (casse comprise), noms de vues et titres de tâches (sans casse). À unifier explicitement.
- Beaucoup de colonnes sont propres au client (`eCAR #`, `MAM #`, `SAP 200 000000`, `GWT Gate Status`, la vingtaine de colonnes `PN ...`, colonnes ECE, 8 colonnes héritées vides) : dans l'application générique ce sont des champs personnalisés configurables par entité, pas des colonnes du modèle.
- Seules deux listes sont configurables (`PROJECT_TYPE`, `SUBSTANTIATION_TYPE`) ; tous les autres vocabulaires (statuts, phases, catégories de dépense, budget types, rôles de sourcing, portées, modes de répartition) sont codés en dur et portent des règles (ex. `COMPLETED`/`CANCELLED` = clos ; `CANCELLED` = hors budget). Les rendre configurables suppose de garder un « rôle sémantique » par valeur.
- `Start Date` n'est pas une donnée saisie : elle est dérivée pour une activité ouverte et figée à la clôture. La valeur stockée d'un fichier non enregistré récemment peut être périmée.
- Une valeur de liste, un employé, un rôle, un type ne se suppriment pas : ils se désactivent et restent valides sur les enregistrements qui les portent.
- Les identifiants ne sont jamais renumérotés ni réutilisés (y compris `S03`, retiré) ; les UUID sont uniques entre classeurs, pas les numéros de projet ou de pièce.

## 6. Non couvert

- `src/data/Dat_Table.cls` : en-tête, `Bind` et liste des membres lus ; le corps (cache mémoire, écriture par blocs, index, journal d'annulation) n'a pas été lu en entier.
- `src/data/Dat_Schema.bas` : non lu (généré depuis `schema/tables.yaml`, lu en entier).
- `src/data/Dat_RowIndex.cls` : non lu (index de recherche).
- `schema/v1_contract.json` : structure et liste des 28 tables inspectées ; colonnes non relues une à une.
- `schema/snapshot.json`, `schema/forms_v1.json` : seulement aperçus (hors périmètre).
- Contenus livrés non énumérés ici car définis hors périmètre : les 76 types d'activité, les 23 rôles, les 26 types de documents, la liste eSync et son modèle de phases, les règles par défaut de `tb_ece_activity_map`, le détail des data updates 1 à 8 (`Dom_Rules`, `Dom_ESync`, `Dom_ESyncList`, `Set_Catalog`, `Set_DataUpdates`).
- Modules de règles seulement sondés (constantes et quelques fonctions) : `Dom_Currency`, `Dom_Deleted`, `Dom_ForecastCopy`, `Dom_NameCopies`, `Dom_Forecast`, `Dom_Spread`, `Dom_ManualSpread`, `Dom_GroupAdjust`, `Dom_BudgetAdjust`, `Dom_StartDate`, `Dom_ActualCorrection`, `Dom_Rules` (DefaultValues, DefaultGateRow). L'algorithme exact de répartition mensuelle, d'arrondi et du plan de copie y est défini.
- Non lus : `Dom_Archive` (format exact du fichier JSON), `App_Events` (orchestration de l'enregistrement), `App_Undo`, et les écrans/commandes `Set_Archive`, `Set_ArchiveImport`, `Set_Currencies`, `Set_Repair`, `Bud_Adjustments`, `Bud_Corrections`.
- Textes exacts non relevés : messages `TooOldMessage`, `NewerMessage`, `ConvertedNotice`, `NotConvertedNotice`, `StepFailedNotice`, `NotMigratedNotice`, `NotUpdatedMessage` de `Dat_Migrations.bas` (seul leur rôle est décrit).

