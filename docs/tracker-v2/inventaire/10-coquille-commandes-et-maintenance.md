# Coquille applicative, commandes (ruban), fenêtres et maintenance (code APP)

Périmètre : démarrage et attachement du classeur de données, ruban et menus, Undo, protections, messages et journal, mises à jour (add-in, structure, données livrées), commandes Setup de maintenance (New Data Workbook, Demo Workbook, Rebuild Workbook, Reset Workbook Data, Verify Installation, Restore Deleted, Show/Hide Data Sheets, Freeze Panes, Development Mode), socle de rendu des vues et standard des fenêtres.

Dépendances vers d'autres sous-systèmes (une ligne chacune) : `Dat_Store` / `Dat_Migrations` / `Dat_Install` / `Dat_Backup` (stockage, schéma, sauvegardes — couche données) ; `Set_Catalog`, `Set_Import`, `Set_Guide`, `Set_Archive`, `Set_ArchiveImport`, `Set_Settings`, `Set_Currencies`, `Set_ESyncUpdate`, `Set_LevelUpdate` (autres commandes Setup) ; `Smx_*`, `Bmx_*`, `Gnt_*`, `Gat_*`, `Agd_*`, `Var_*`, `Bsl_*` (vues) ; `Dat_Deleted` / `Dom_Deleted` (suppression logique).

## 1. Fonctionnalités

### F-APP-01 — Ouvrir un classeur de données (préparation automatique)

- **Déclencheur** : ouverture ou activation d'un classeur Excel portant le nom caché `Tracker_Data` et la table `tb_projects` (ou premier événement de feuille sur un tel classeur).
- **Ce que fait l'utilisateur** : il ouvre simplement le fichier `<Nom>-Tracker.xlsx`.
- **Résultat** : une fois par session et par classeur : AutoSave coupé, contrôle de compatibilité de schéma, migration additive de structure (avec sauvegarde préalable), renommage des anciennes feuilles de vue, horodatage d'ouverture (`last_opened_by_version`, `last_opened_by_user`, `last_opened_on`), attachement au Store, déverrouillage des feuilles Schedule, mises à jour de données livrées en attente, planification de la vérification de nouvelle version, avis éventuels (fenêtre « Tracker update »), puis dessin de la vue au premier plan. Le journal reçoit « Data workbook ready: … » (suffixe « | READ-ONLY » le cas échéant). Un classeur qui porte `Tracker_Data` sans `tb_projects` n'est pas ouvert comme tracker (ligne WARN au journal).
- **Sources** : `src/app/App_Main.bas` (App_OnOpen, PrepareDataWorkbook, EnsurePrepared) ; `src/app/App_Events.cls` (WorkbookOpen, WorkbookActivate).

### F-APP-02 — Ouverture en lecture seule (mode dégradé)

- **Déclencheur** : fichier verrouillé/ouvert en lecture seule/version d'historique ; co-édition détectée ; add-in trop ancien pour le classeur (TOO_OLD) ; AutoSave impossible à couper ; préparation échouée ; écriture interrompue à moitié.
- **Ce que fait l'utilisateur** : il consulte ; toute commande d'écriture est refusée avec la raison.
- **Résultat** : toutes les vues restent consultables ; les formulaires d'édition s'ouvrent en disposition VIEW ; les entrées de menu marquées « W » sont grisées et le menu contextuel commence par la ligne grisée « Read-only: <reason> » ; rien n'est écrit dans `tb_log` ; à l'enregistrement, le cache est abandonné au lieu d'être écrit. Messages verbatim en R-APP-08 à R-APP-12.
- **Sources** : `src/app/App_Main.bas` (PrepareDataWorkbook, PreparationFailed, AUTOSAVE_REASON) ; `src/data/Dat_Store.bas` (RefusalOf, HALF_WRITTEN_REASON) ; `src/render/Rnd_Menu.bas`.

### F-APP-03 — Créer un classeur de données vide (New Data Workbook)

- **Déclencheur** : Setup > Data Workbook > New Data Workbook, ou File > Tracker > New Data Workbook (Backstage, disponible sans classeur de données ouvert).
- **Ce que fait l'utilisateur** : un clic ; aucune question de nom de fichier.
- **Résultat** : nouveau classeur `.xlsx` sans macro, dans une nouvelle fenêtre, NON enregistré : toutes les tables du schéma, `tb_meta` (schema_version, min_addin_schema, created_on, created_by), les sept feuilles de vue dans l'ordre Project Schedule, PN Level Schedule, Budget, Agenda, Gantt Chart, Milestones, Budget Variance, le catalogue livré (types d'activité, rôles…), puis toutes les mises à jour de données depuis 0. Ouvert sur Project Schedule, dessinée. Compte rendu : « Data workbook created: <name> … It holds the delivered reference lists and no project yet. … It is NOT saved yet: save it (File > Save As, Excel Workbook *.xlsx) where the team keeps its trackers, under a name like Project-Tracker.xlsx. » suivi de l'offre du guide Getting Started (question, réponse par défaut Oui). En cas d'échec : « The new workbook <name> is incomplete: close it without saving. »
- **Sources** : `src/features/setup/Set_Workbook.bas` (NewDataWorkbook, CreateAndAttach, UnsavedNotice, ShowFirstView) ; `ribbon/base.xml`.

### F-APP-04 — Créer un classeur de démonstration (Demo Workbook)

- **Déclencheur** : Setup > Data Workbook > Demo Workbook.
- **Ce que fait l'utilisateur** : un clic.
- **Résultat** : nouveau classeur non enregistré avec catalogue livré, mises à jour de données depuis 0, puis données d'exemple cohérentes : 3 suppliers, 4 parts (dont un numéro à zéro initial), 3 employees, 2 projects, 4 PN Levels (transitions) avec lignes de sourcing CURRENT et FUTURE, un coordinateur par projet, des activités créées par les API métier (une clôturée, dates de prévision à partir d'aujourd'hui), un coût (Forecasted Cost 13 500, catégorie SUBSTANTIATION) sur deux activités, et la baseline des projets prise de la prévision à l'état de brouillon (à approuver par Budget > Baseline > Apply Revision). Toutes les vues sont rafraîchies. Compte rendu (15 lignes max) terminé par « The names and numbers are fictitious: use it to try things, never as a working file. … It is not saved: close it without saving when you are done, or save it as Demo-Tracker.xlsx. » Ce qu'une API métier refuse est nommé dans le compte rendu.
- **Sources** : `src/features/setup/Set_Demo.bas` (CreateDemo, en-tête).

### F-APP-05 — Enregistrer le tracker (Ctrl+S)

- **Déclencheur** : enregistrement Excel (Ctrl+S, Save As, fermeture avec enregistrement).
- **Ce que fait l'utilisateur** : il enregistre comme un classeur normal ; il n'y a pas d'enregistrement automatique.
- **Résultat** : avant l'enregistrement : nettoyage des lignes vidées du spread manuel, copie des Start Date des activités ouvertes, copie de la prévision calculée dans `tb_budget_entries`, écriture de tout le cache (`CommitAll`), verrouillage des feuilles Schedule pour le fichier sur disque. Après : déverrouillage, cache abandonné (la prochaine lecture voit le classeur tel qu'enregistré, fusions Excel comprises). Un tracker « half written » n'est pas enregistré (annulation + avertissement titré « Tracker not saved »).
- **Sources** : `src/app/App_Events.cls` (WorkbookBeforeSave, WorkbookAfterSave) ; `src/app/App_ViewLock.bas`.

### F-APP-06 — Navigation par le ruban (groupe Navigate)

- **Déclencheur** : Home > Navigate > Agenda / Gantt Chart / Milestones / Project Schedule / PN Level Schedule / Budget / Variance.
- **Ce que fait l'utilisateur** : un clic ouvre la feuille de vue correspondante.
- **Résultat** : la feuille est affichée et dessinée ; l'onglet contextuel de la vue apparaît et est sélectionné selon la règle R-APP-17.
- **Sources** : `ribbon/base.xml` (grpNavigate) ; `src/app/App_Ribbon.bas` (Dispatch, OnSheetActivated).

### F-APP-07 — Onglets contextuels par feuille

- **Déclencheur** : activation d'une feuille.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : sur un classeur de données, les onglets Import et Setup sont toujours visibles ; Schedule, Budget, Gantt, Variance, Agenda, Milestones ne le sont que sur leur feuille (attribut `tag`). Sur un classeur ordinaire, aucun onglet ni groupe Tracker n'est visible. Sur une feuille Tracker, les onglets Excel Insert, Draw, Page Layout, Formulas, Data, Review, View, Add-ins sont masqués, ainsi que les groupes Font, Alignment, Number, Styles, Cells, Editing de Home ; Help reste ; Developer suit le Development Mode.
- **Sources** : `ribbon/base.xml` ; `src/app/App_Ribbon.bas` (MatchesTag, OnTrackerSheet, App_GetBuiltInVisible, App_GetDeveloperTabVisible).

### F-APP-08 — Rafraîchir la vue active (Refresh <View>)

- **Déclencheur** : Home > View > bouton `App_RefreshView`.
- **Ce que fait l'utilisateur** : un clic.
- **Résultat** : la vue de la feuille active est régénérée depuis les données stockées. Le libellé suit la feuille : « Refresh Schedule », « Refresh Agenda », « Refresh Gantt », « Refresh Milestones », « Refresh Budget », « Refresh Variance », « Refresh Comparison » ; ailleurs « Refresh », bouton grisé, info-bulle « This sheet carries no generated view to refresh. »
- **Sources** : `src/app/App_Ribbon.bas` (RefreshTargetOf, App_GetLabel, App_GetScreentip).

### F-APP-09 — Annuler le dernier geste (Undo / Ctrl+Z)

- **Déclencheur** : Schedule > Update > Undo ; Ctrl+Z sur une feuille Schedule ; entrée « Undo <label> » en fin de menu contextuel.
- **Ce que fait l'utilisateur** : il annule, un geste à la fois, dans l'ordre inverse.
- **Résultat** : les valeurs d'avant sont réécrites et validées, la vue redessinée, barre d'état « Undone: <label>. ». Liste vide : « Nothing to undo. ». Refus si les données ont changé depuis (R-APP-24). Pas de Redo. Détails R-APP-20 à R-APP-27.
- **Sources** : `src/app/App_Undo.bas` ; `src/domain/Dom_Undo.bas`.

### F-APP-10 — Menus contextuels des vues (clic droit)

- **Déclencheur** : clic droit dans une vue.
- **Ce que fait l'utilisateur** : il choisit une action ; chaque action est la même commande que le bouton de ruban de même identifiant.
- **Résultat** : menu temporaire construit par la vue à partir de lignes `"category|caption|actionId|flags"` ; sous-menus par catégorie (jusqu'à 4 niveaux, chemin « Dates>Update Line ») ; entrées grisées, cochées ou masquées selon l'état ; première ligne « Read-only: <reason> » en lecture seule ; entrées natives Copy/Paste d'Excel possibles.
- **Sources** : `src/render/Rnd_Menu.bas` ; `src/app/App_Router.bas` (RouteRightClick).

### F-APP-11 — Double-clic, saisie et sélection dans une vue

- **Déclencheur** : double-clic, modification de cellule, changement de sélection sur une feuille de vue.
- **Ce que fait l'utilisateur** : il agit directement dans la grille.
- **Résultat** : l'événement est routé vers la vue propriétaire de la feuille (`<P>_OnDoubleClick`, `<P>_OnChange`, `<P>_OnSelect`) ; ce qui se passe entièrement dans la zone libre est ignoré ; une saisie qui remet la même valeur n'écrit rien (R-APP-31).
- **Sources** : `src/app/App_Router.bas`.

### F-APP-12 — Zone libre à droite de chaque vue

- **Déclencheur** : l'utilisateur écrit à droite du tableau d'une vue.
- **Ce que fait l'utilisateur** : notes, formules, formats personnels.
- **Résultat** : conservés par tous les rafraîchissements ; sur les vues de largeur variable (Schedules, Budget, Gantt) la zone se déplace avec le tableau ; mention en ligne 1 : « Free area: your notes and calculations, kept by every refresh; it moves with the table ». Cellules non verrouillées (saisie possible sans l'add-in).
- **Sources** : `src/render/Rnd_Zone.bas` ; `src/domain/Dom_FreeZone.bas`.

### F-APP-13 — Filtre automatique conservé au rafraîchissement

- **Déclencheur** : redessin complet d'une vue portant un filtre Excel posé par l'utilisateur.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : les critères sont repris avant le redessin et reposés après, colonne retrouvée par son en-tête ; ce qui ne peut pas être reposé est dit dans la barre d'état, jamais perdu en silence.
- **Sources** : `src/render/Rnd_Filter.bas`.

### F-APP-14 — Volets figés (défaut, Freeze Panes, Unfreeze Panes)

- **Déclencheur** : premier dessin d'une vue (gel par défaut) ; Setup > Display > Freeze Panes / Unfreeze Panes ; « Freeze Panes Here » / « Unfreeze Panes » d'un menu d'en-tête de vue.
- **Ce que fait l'utilisateur** : il fige à la cellule active (comportement Excel) ou libère.
- **Résultat** : le gel par défaut n'est appliqué qu'une fois par feuille ; tout choix de l'utilisateur est ensuite respecté définitivement.
- **Sources** : `src/features/setup/Set_Maintenance.bas` (FreezePanes) ; `src/render/Rnd_Grid.bas` (FreezeDefault, FreezeAt, Unfreeze).

### F-APP-15 — Afficher / masquer les feuilles de données

- **Déclencheur** : Setup > Display > Show Data Sheets / Hide Data Sheets.
- **Ce que fait l'utilisateur** : un clic.
- **Résultat** : Show : toutes les feuilles de tables deviennent visibles ; fenêtre « <n> data sheet(s) shown: editing them by hand bypasses every check. … Run Setup > Display > Hide Data Sheets once you are done. ». Hide : remises en very hidden ; barre d'état « <n> data sheet(s) hidden. ». La dernière feuille visible n'est jamais masquée.
- **Sources** : `src/features/setup/Set_Maintenance.bas` (ShowDataSheets, SetDataSheetsVisible).

### F-APP-16 — Development Mode

- **Déclencheur** : Setup > Tracker > Development Mode (bouton bascule).
- **Ce que fait l'utilisateur** : il active/désactive.
- **Résultat** : état mémorisé dans le classeur (`Tracker_DeveloperMode`) ; ON : feuilles de données affichées et onglet Excel Developer visible — « Developer mode ON (remembered with the workbook): <n> data sheet(s) shown. Run Developer Mode again to turn it off. » ; OFF : « Developer mode OFF: <n> data sheet(s) hidden. ». L'état enfoncé du bouton est toujours la valeur stockée.
- **Sources** : `src/features/setup/Set_Maintenance.bas` (ToggleDeveloperMode) ; `src/features/setup/Set_Ribbon.bas` (Set_RibbonPressed).

### F-APP-17 — Rebuild Interface (rafraîchir toutes les vues)

- **Déclencheur** : Setup > Tracker > Rebuild Interface (`Set_RefreshAll`).
- **Ce que fait l'utilisateur** : un clic.
- **Résultat** : chaque vue est reconstruite (ordre : Smx, Gnt, Gat, Agd, Bmx, Var, Bsl). Rapport « Views refreshed: Smx, Gnt, … . » ; lignes supplémentaires « Not in this add-in: … . » et « NOT refreshed: <P> (<error>) … . ». Si toutes ont réussi : simple note de barre d'état, sinon fenêtre titrée « Refresh All ».
- **Sources** : `src/features/setup/Set_Maintenance.bas` (RefreshAll, RefreshViews).

### F-APP-18 — Rebuild Workbook (réparation idempotente)

- **Déclencheur** : Setup > Data Workbook > Rebuild Workbook.
- **Ce que fait l'utilisateur** : un clic.
- **Résultat** : passes successives décrites en R-APP-41, enregistrement du classeur, rapport dans une fenêtre « Rebuild Workbook » (« Data: nothing to repair. » si rien). Refusé en lecture seule (raison affichée).
- **Sources** : `src/features/setup/Set_Maintenance.bas` (RebuildWorkbook) ; `src/features/setup/Set_Repair.bas`.

### F-APP-19 — Verify Installation

- **Déclencheur** : Setup > Tracker > Verify Installation (`Set_Verify`).
- **Ce que fait l'utilisateur** : un clic.
- **Résultat** : mise à niveau de schéma si possible, puis contrôles de structure, clés, références, marqueurs (R-APP-43 à R-APP-47). Rapport « Verify » : soit « Verification complete. All the expected sheets, tables and columns are in place, no key is duplicated and no reference is orphaned. », soit « Verification found <n> problem(s): » + liste (25 max), puis les notes (10 max).
- **Sources** : `src/features/setup/Set_Verify.bas`.

### F-APP-20 — Reset Workbook Data (copie de démonstration vidée)

- **Déclencheur** : Setup > Data Workbook > Reset Workbook Data... (seule commande Setup destructrice).
- **Ce que fait l'utilisateur** : (1) confirme l'avertissement (défaut Non) ; (2) répond à la question Yes/No/Cancel sur les listes de référence (YES = garder, NO = restaurer les valeurs livrées, CANCEL = arrêter) ; (3) choisit le fichier de la copie (proposé : « <nom> - Demo.xlsx » dans le même dossier).
- **Résultat** : le fichier de travail est enregistré dans son état courant, la copie est enregistrée (Save As .xlsx), puis SEULE la copie est vidée ; elle devient le classeur à l'écran. Rapport : lignes effacées, réglages oubliés, listes gardées/restaurées, vues rafraîchies, « Demo workbook saved as: <path> … THIS is the workbook in front of you. Your working file is intact on disk: reopen it to get back to it. ». Règles R-APP-48 à R-APP-52.
- **Sources** : `src/features/setup/Set_Maintenance.bas` (ResetWorkbookData, Purge, ForgetSettings, AskCopyPath).

### F-APP-21 — Restore Deleted (restaurer un élément supprimé)

- **Déclencheur** : Setup > Referentials > Restore Deleted...
- **Ce que fait l'utilisateur** : choisit un élément dans une liste déroulante (fenêtre « Restore Deleted... », largeur 560, champ « Deleted element », note « The deleted projects, parts, PN Levels, activities and tasks whose parent is living, the newest deletion first. What was deleted at the same time as the element comes back with it. »), puis confirme.
- **Résultat** : l'élément et tout ce qui a été supprimé du même geste (même horodatage) reviennent ; une seule validation ; toutes les vues redessinées ; barre d'état « <label> restored, with <n> row(s) deleted with it. ». Liste vide : « Nothing is deleted. ». Règles R-APP-53 à R-APP-56.
- **Sources** : `src/features/setup/Set_Restore.bas`.

### F-APP-22 — Mises à jour des données livrées à l'ouverture

- **Déclencheur** : ouverture d'un tracker inscriptible ; Rebuild Workbook ; création d'un classeur (depuis 0).
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : les mises à jour numérotées non encore reçues s'exécutent dans l'ordre ; barre d'état pendant l'exécution « Updating the tracker data (<n>): <description>... » ; à la fin « Tracker data updated: <labels>. » ; tout libellé commençant par WARNING est en plus montré dans une fenêtre « Tracker data updated ». Règles R-APP-57 à R-APP-61 ; contenu livré C-APP-40 à C-APP-49.
- **Sources** : `src/features/setup/Set_DataUpdates.bas`.

### F-APP-23 — Avis de nouvelle version de l'add-in

- **Déclencheur** : un fichier `Tracker.version.txt` à côté de l'add-in annonce une version plus récente ; vérifié à l'ouverture d'un tracker puis toutes les 5 minutes.
- **Ce que fait l'utilisateur** : il enregistre et redémarre Excel quand il le souhaite.
- **Résultat** : barre d'état « Tracker <ver> is available: save your work and restart Excel. » et, une fois par build et par session, fenêtre « New version available » : « Tracker <ver> (<build>) is available: save your work and restart Excel. » + si la nouvelle version exige un schéma supérieur : « Until you restart, a tracker already updated by this version opens read-only. »
- **Sources** : `src/app/App_Updates.bas`.

### F-APP-24 — About

- **Déclencheur** : Setup > Tracker > About ; File > Tracker > About.
- **Ce que fait l'utilisateur** : un clic.
- **Résultat** : fenêtre « About Tracker » : titre « Tracker 2.4.2 (<build>) », chemin de l'add-in, version de schéma, classeur de données attaché, état des événements (« armed » / « NOT armed »), état du ruban (« alive » / « recovered » / « lost »), chemin du journal.
- **Sources** : `src/app/App_Ribbon.bas` (App_About) ; `src/app/App_Version.bas`.

### F-APP-25 — Open Log

- **Déclencheur** : Setup > Tracker > Open Log ; File > Tracker > Open Log.
- **Ce que fait l'utilisateur** : il lit, copie le texte (bouton Copy text).
- **Résultat** : fenêtre « Tracker log » montrant les 300 dernières lignes (65 536 octets max) du fichier `%TEMP%\Tracker-log.txt`, défilée à la fin.
- **Sources** : `src/app/App_Log.bas`.

### F-APP-26 — Refresh Ribbon

- **Déclencheur** : Setup > Tracker > Refresh Ribbon (`App_ReloadRibbon`).
- **Ce que fait l'utilisateur** : un clic quand les onglets ne suivent plus la feuille.
- **Résultat** : le ruban est invalidé/récupéré ; si l'objet ruban est perdu : avertissement « The ribbon no longer follows the selection (most often after the macros were reset), but its buttons still work. … Close and reopen Excel to restore it. »
- **Sources** : `src/app/App_Ribbon.bas` (App_ReloadRibbon).

### F-APP-27 — Fenêtre de compte rendu (frm_report)

- **Déclencheur** : tout message long, rapport d'import, de vérification, journal.
- **Ce que fait l'utilisateur** : lit un texte verrouillé défilant ; boutons OK et Copy text ; pour une question longue, boutons de réponse.
- **Résultat** : fenêtre modale titrée, niveau Information / Warning / Error.
- **Sources** : `src/forms/ui/frm_report.frm` ; `src/app/App_Errors.bas`.

### F-APP-28 — Sélecteur de date (frm_date_picker)

- **Déclencheur** : bouton « ... » à côté de tout champ date.
- **Ce que fait l'utilisateur** : clique un jour, Today, Clear (seulement si le champ peut être vidé) ou Cancel ; navigue par <, >, liste des mois, liste des années.
- **Résultat** : la date est écrite `yyyy-mm-dd` (vide après Clear). Un champ verrouillé est laissé tel quel ; un champ dont le contenu n'est pas une date est refusé (titre « Date Picker »).
- **Sources** : `src/forms/ui/frm_date_picker.frm` ; `src/forms/Frm_DatePicker.bas`.

### F-APP-29 — Sélecteur de couleur

- **Déclencheur** : clic sur la pastille de couleur à côté d'un champ `#RRGGBB` (Schedule Colors, Project Stages, Gantt Settings).
- **Ce que fait l'utilisateur** : choisit dans le dialogue de couleur ou tape `#RRGGBB`.
- **Résultat** : pastille repeinte immédiatement ; texte illisible : pastille neutre avec « ? ».
- **Sources** : `src/forms/Frm_ColorSwatch.cls` ; `src/forms/Frm_ColorPicker.bas`.

### F-APP-30 — Fenêtre de liste partagée (frm_entity_manager)

- **Déclencheur** : menus « All … » du groupe Data et toutes les listes de l'application (types de documents, purchase orders, budget entries, PN Levels, activités, documents, quotes, tâches).
- **Ce que fait l'utilisateur** : filtre les lignes, sélectionne, puis Add, Edit (bouton par défaut), Activate, Deactivate, Action1, Action2, Delete, Close.
- **Résultat** : la fenêtre ne connaît aucune entité ; elle rend le geste demandé à la fonctionnalité appelante. Largeur 600 à 960 pt, 24 lignes max visibles.
- **Sources** : `src/forms/ui/frm_entity_manager.frm` ; `docs/architecture.md` §2.4.

### F-APP-31 — Formulaire générique construit à l'exécution (Frm_Form)

- **Déclencheur** : toute saisie simple (filtres, Settings, Restore Deleted, etc.).
- **Ce que fait l'utilisateur** : remplit des champs texte, listes, dates, cases, mémos ; OK / Cancel ; éventuel bouton supplémentaire.
- **Résultat** : valeurs rendues à l'appelant après contrôle des champs requis ; refus signalé par frm_report au-dessus du formulaire, qui reste ouvert.
- **Sources** : `src/forms/Frm_Form.cls` ; `src/forms/Frm_Common.bas` ; `src/forms/frmHost.frm`.

### F-APP-32 — Fenêtres composées réutilisables

- **Déclencheur** : selon la fonctionnalité appelante.
- **Ce que fait l'utilisateur** : `Frm_CheckList` (une liste à cocher avec Search) ; `Frm_DualList` (Available / Selected, boutons Add >, Add All >>, < Remove, << Remove All) ; `Frm_BatchWizard` (assistant Add Parts Activities en 3 étapes : PN Levels, Activity Types and Defaults, Review) ; `Frm_Spread` (répartition mensuelle manuelle : Add, Even, Clear, OK, Cancel) ; `Frm_Guide` (fenêtre de guide à étapes, non modale, avec listes filtrables Search / Show New / All, volets Preview, Map, Options, Text) ; `Frm_FieldPanel` (seconde vue d'un formulaire : General / PN Level Fields) ; `Frm_Filters` (champs communs Project, Baseline Version, Show the project total des fenêtres Budget Filters et Variance Filters).
- **Résultat** : composants d'interface partagés ; la logique métier reste dans la fonctionnalité appelante.
- **Sources** : `src/forms/Frm_*.cls`, `src/forms/Frm_*.bas` (en-têtes).

### F-APP-33 — Toute fenêtre tient dans l'écran

- **Déclencheur** : affichage de toute fenêtre.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : une fenêtre plus grande que l'écran est ramenée à l'écran, reçoit des barres de défilement sur tout son contenu et est replacée dans l'écran ; aucun contrôle n'est inaccessible.
- **Sources** : `src/forms/Frm_Screen.bas`.

### F-APP-34 — Copier / couper / coller dans les vues

- **Déclencheur** : Ctrl+C, Ctrl+X, puis collage dans une vue.
- **Ce que fait l'utilisateur** : copie une cellule et la colle plusieurs fois.
- **Résultat** : après un collage traité par une vue (qui redessine et ferait perdre le mode copie), le mode copie est réarmé si les valeurs collées égalent la source mémorisée ; un couper est oublié après collage.
- **Sources** : `src/app/App_Clip.bas`.

### F-APP-35 — Signalement d'erreur

- **Déclencheur** : erreur inattendue dans une commande ou un événement.
- **Ce que fait l'utilisateur** : lit le message, peut ouvrir le journal.
- **Résultat** : « Something went wrong in <source>. <description> (error TRK+n) » ; un refus métier (règle) est montré comme avertissement, sans « Something went wrong ». Tout est écrit au journal.
- **Sources** : `src/app/App_Errors.bas` (Report, ErrorCode).

### F-APP-36 — Mesure des durées (Perf)

- **Déclencheur** : réglage `Tracker_Perf` à vrai (Setup > Settings > Settings...).
- **Ce que fait l'utilisateur** : active le réglage.
- **Résultat** : lignes « PERF <label> 0.000 s » au journal pour les opérations mesurées.
- **Sources** : `src/app/App_Perf.bas`.

### F-APP-37 — Récupération après réinitialisation des macros et chien de garde

- **Déclencheur** : perte d'état VBA (Reset), événements désarmés.
- **Ce que fait l'utilisateur** : rien (ou Refresh Ribbon).
- **Résultat** : toutes les 10 s un tic vérifie l'état ; après 3 tics manqués l'état est rétabli (événements réarmés, écran/événements/calcul restaurés depuis `Tracker_SavedCalc`), le Store réattaché au classeur affiché.
- **Sources** : `src/app/App_Main.bas` (watchdog, RestoreAfterReset, AttachShown).

### F-APP-38 — Tableau complet du ruban

Tous les boutons : `onAction="App_OnAction"` ; bascule : `App_OnToggle` ; menus dynamiques : `getContent="App_GetContent"`. L'identifiant `<P>_<Action>` est envoyé à `<P>_OnRibbon`. (L) = grand bouton. « ctx » = activé selon le contexte (`App_GetContextEnabled`) ; « ena » = `App_GetEnabled`.

| Onglet (id, visibilité) | Groupe (id) | Contrôle | Libellé | id | onAction / callback |
|---|---|---|---|---|---|
| Home (TabHome, feuilles tracker) | Navigate (grpNavigate) | bouton (L) | Agenda | Agd_OpenSheet | App_OnAction |
| Home | Navigate | bouton (L) | Gantt Chart | Gnt_Show | App_OnAction |
| Home | Navigate | bouton (L) | Milestones | Gat_OpenSheet | App_OnAction |
| Home | Navigate | bouton (L) | Project Schedule | Smx_OpenProjectSchedule | App_OnAction |
| Home | Navigate | bouton (L) | PN Level Schedule | Smx_OpenPartSchedule | App_OnAction |
| Home | Navigate | bouton (L) | Budget | Bmx_OpenMatrix | App_OnAction |
| Home | Navigate | bouton (L) | Variance | Var_OpenVariance | App_OnAction |
| Home | Data (grpData) | menu dynamique | Projects | Sch_EntityProject | App_GetContent |
| Home | Data | menu dynamique | Parts | Sch_EntityPart | App_GetContent |
| Home | Data | menu dynamique | PN Levels | Sch_EntityTransition | App_GetContent |
| Home | Data | menu dynamique | Activities | Sch_EntityActivity | App_GetContent |
| Home | Data | menu dynamique | Suppliers | Ref_EntitySupplier | App_GetContent |
| Home | Data | menu dynamique | Employees | Ref_EntityEmployee | App_GetContent |
| Home | Data | menu dynamique | Purchase Orders | Bud_EntityPurchaseOrder | App_GetContent |
| Home | Data | menu dynamique | Budget Entries (lecture seule) | Bud_EntityBudgetEntry | App_GetContent |
| Home | Data | menu dynamique | Activity Types | Ref_EntityActivityType | App_GetContent |
| Home | Data | bouton | Project Stages | Ref_ProjectStages | App_OnAction |
| Home | Data | bouton | Milestone Templates | Ref_GateTemplates | App_OnAction |
| Home | Data | bouton | Phase Templates | Ref_PhaseTemplates | App_OnAction |
| Home | Data | bouton | Open Budget... | Ref_OpenBudget | App_OnAction |
| Home | Data | bouton (ena) | Check Milestone Template... | Gat_CheckTemplate | App_OnAction |
| Home | View (grpView) | bouton (L, libellé dynamique, ctx) | Refresh <View> | App_RefreshView | App_OnAction ; App_GetLabel, App_GetScreentip |
| Home | Documents (grpDocuments) | bouton (ena) | Documents... | Doc_References | App_OnAction |
| Home | Documents | bouton (ena) | Project Documents... | Doc_ProjectReferences | App_OnAction |
| Home | Documents | bouton (ena) | Quotes... | Doc_Quotes | App_OnAction |
| Import (tabImport, tout classeur de données) | From Excel (grpFromExcel) | bouton (L, ena) | From WATS | Imp_FromWats | App_OnAction |
| Import | From Excel | bouton (L) | ECE Estimate | Imp_EceEstimate | App_OnAction |
| Setup (tabSetup, tout classeur de données) | Documents (grpSetDocuments) | bouton (L, ena) | Document Root... | Doc_DocumentRoot | App_OnAction |
| Setup | Documents | bouton | Forget Document Root | Doc_ClearRoot | App_OnAction |
| Setup | Documents | bouton | Document Types... | Doc_ReferenceTypes | App_OnAction |
| Setup | Documents | bouton | Restore Default Document Types | Doc_RestoreTypes | App_OnAction |
| Setup | Referentials (grpSetReferentials) | bouton (L) | Roles... | Ref_Roles | App_OnAction |
| Setup | Referentials | bouton | Role Assignments... | Ref_Assignments | App_OnAction |
| Setup | Referentials | bouton | Value Lists... | Ref_ValueLists | App_OnAction |
| Setup | Referentials | bouton | Restore Default Stages | Ref_RestoreStages | App_OnAction |
| Setup | Referentials | bouton | Restore Deleted... | Set_RestoreDeleted | App_OnAction |
| Setup | Referentials | bouton | Archive Projects... | Set_ArchiveProjects | App_OnAction |
| Setup | Referentials | bouton | Import Archive... | Set_ImportArchive | App_OnAction |
| Setup | Data Workbook (grpSetWorkbook) | bouton (L) | New Data Workbook | Set_NewDataWorkbook | App_OnAction |
| Setup | Data Workbook | bouton (L) | Import Tracker v1 | Set_ImportV1 | App_OnAction |
| Setup | Data Workbook | bouton | Getting Started... | Set_GettingStarted | App_OnAction |
| Setup | Data Workbook | bouton | Demo Workbook | Set_DemoWorkbook | App_OnAction |
| Setup | Data Workbook | bouton | Rebuild Workbook | Set_RebuildWorkbook | App_OnAction |
| Setup | Data Workbook | bouton | Reset Workbook Data... | Set_ResetData | App_OnAction |
| Setup | Settings (grpSetSettings) | bouton (L, ena) | Settings... | Set_Settings | App_OnAction |
| Setup | Settings | bouton | Schedule Colors... | Set_ScheduleColors | App_OnAction |
| Setup | Settings | bouton | Currencies... | Set_Currencies | App_OnAction |
| Setup | Display (grpSetDisplay) | bouton | Show Data Sheets | Set_ShowDataSheets | App_OnAction |
| Setup | Display | bouton | Hide Data Sheets | Set_HideDataSheets | App_OnAction |
| Setup | Display | séparateur | — | Set_SepPanes | — |
| Setup | Display | bouton | Freeze Panes | Set_FreezePanes | App_OnAction |
| Setup | Display | bouton | Unfreeze Panes | Set_UnfreezePanes | App_OnAction |
| Setup | Tracker (grpSetTracker) | bouton (L) | About | App_About | App_OnAction |
| Setup | Tracker | bouton | Verify Installation | Set_Verify | App_OnAction |
| Setup | Tracker | bouton | Open Log | App_OpenLog | App_OnAction |
| Setup | Tracker | séparateur | — | Set_SepInterface | — |
| Setup | Tracker | bouton | Rebuild Interface | Set_RefreshAll | App_OnAction |
| Setup | Tracker | bouton | Refresh Ribbon | App_ReloadRibbon | App_OnAction |
| Setup | Tracker | bascule | Development Mode | Set_DeveloperMode | App_OnToggle ; App_GetPressed |
| Schedule (tabSchedule, feuilles « Project Schedule » et « PN Level Schedule ») | Activity (grpScheduleActivity) | bouton (L, ctx) | Add Parts Activities | Sch_AddPartsActivities | App_OnAction |
| Schedule | Activity | bouton (L, ctx) | Add Project Activity | Sch_AddProjectActivity | App_OnAction |
| Schedule | Activity | bouton (ctx) | Create Here | Sch_CreateHere | App_OnAction |
| Schedule | Activity | bouton (ctx) | Edit Activity | Sch_EditActivity | App_OnAction |
| Schedule | Activity | bouton (ctx) | Delete Activity | Sch_DeleteActivity | App_OnAction |
| Schedule | Activity | bouton (ctx) | Close Activity | Sch_CloseActivity | App_OnAction |
| Schedule | Task (grpScheduleTask) | bouton (ctx) | Add Task... | Sch_AddTask | App_OnAction |
| Schedule | Task | bouton (ctx) | Edit Task... | Sch_EditTask | App_OnAction |
| Schedule | Task | bouton | Tasks... | Sch_Tasks | App_OnAction |
| Schedule | Dates (grpScheduleDates) | bouton (L, ctx) | Select Date... | Sch_SelectDate | App_OnAction |
| Schedule | Dates | menu | Update Line | Sch_DatesLine | — |
| Schedule | Dates > Update Line | bouton | From Selected Date... | Sch_UpdateDates | App_OnAction |
| Schedule | Dates > Update Line | bouton | From First Date... | Sch_UpdateLineFromFirst | App_OnAction |
| Schedule | Dates > Update Line | bouton | From Last Date... | Sch_UpdateLineFromLast | App_OnAction |
| Schedule | Dates | menu | Update All | Sch_DatesAll | — |
| Schedule | Dates > Update All | bouton | From Selected Date... | Sch_UpdateWholeColumn | App_OnAction |
| Schedule | Dates > Update All | bouton | From First Date... | Sch_UpdateAllFromFirst | App_OnAction |
| Schedule | Dates > Update All | bouton | From Last Date... | Sch_UpdateAllFromLast | App_OnAction |
| Schedule | Dates | bouton (ctx) | Dependencies... | Sch_Dependencies | App_OnAction |
| Schedule | View (grpScheduleView) | menu dynamique (L, libellé dynamique, contenu recalculé à chaque ouverture) | View (nom de la vue active) | Smx_ViewMenu | App_GetContent ; App_GetLabel |
| Schedule | PN Level (grpScheduleTransition) | bouton (ctx) | Suppliers... | Sch_Suppliers | App_OnAction |
| Schedule | PN Level | bouton (ctx) | Delete PN Level | Sch_DeleteTransition | App_OnAction |
| Schedule | Update (grpScheduleUpdate) | bouton (L, ctx) | Mass Update... | Sch_MassUpdate | App_OnAction |
| Schedule | Update | bouton (L, ctx, info-bulle dynamique) | Undo | App_Undo | App_OnAction ; App_GetScreentip |
| Budget (tabBudget, feuille « Budget ») | View (grpBudgetView) | bouton (L) | Budget Filters... | Bmx_OpenFilters | App_OnAction |
| Budget | Entries (grpBudgetEntries) | bouton (L, ena) | Add Entry | Bud_AddEntry | App_OnAction |
| Budget | Entries | bouton (L, ctx) | Delete Line | Bud_DeleteLine | App_OnAction |
| Budget | Entries | bouton | Close Month... | Bud_CloseMonth | App_OnAction |
| Budget | Entries | bouton | Reopen Month... | Bud_ReopenMonth | App_OnAction |
| Budget | Entries | bouton | Corrections... | Bud_Corrections | App_OnAction |
| Budget | Baseline (grpBudgetBaseline) | bouton (ctx) | Start Revision | Bud_StartRevision | App_OnAction |
| Budget | Baseline | bouton (ctx) | Update Draft from Forecast | Bud_UpdateDraft | App_OnAction |
| Budget | Baseline | bouton (ctx) | Apply Revision | Bud_ApplyRevision | App_OnAction |
| Budget | Baseline | bouton (ctx) | Discard Revision | Bud_DiscardRevision | App_OnAction |
| Budget | Baseline | bouton | Compare Versions | Bud_CompareVersions | App_OnAction |
| Budget | Tools (grpBudgetTools) | bouton (L) | Show Variance | Var_ShowVariance | App_OnAction |
| Budget | Tools | bouton | Check Orders | Bud_CheckOrders | App_OnAction |
| Budget | Tools | bouton | Project Events... | Bud_ProjectEvents | App_OnAction |
| Gantt (tabGantt, feuille « Gantt Chart ») | Gantt (grpGanttActions) | bouton (L, ena) | Refresh Gantt | Gnt_RefreshChart | App_OnAction |
| Gantt | Gantt | bouton (L) | Gantt Settings... | Gnt_OpenSettings | App_OnAction |
| Gantt | Gantt | bouton (L) | Baseline... | Gnt_ChooseBaseline | App_OnAction |
| Variance (tabVariance, feuille « Budget Variance ») | (grpVarianceActions) | bouton (L, ena) | Refresh Variance | Var_RefreshVariance | App_OnAction |
| Variance | (grpVarianceActions) | bouton (L) | Variance Filters... | Var_OpenFilters | App_OnAction |
| Variance | (grpVarianceActions) | bouton (L) | Compare Versions | Bud_VarianceCompare | App_OnAction |
| Variance | (grpVarianceActions) | bouton (L) | Back to Budget | Var_BackToMatrix | App_OnAction |
| Variance | (grpVarianceActions) | bouton (L) | Project Events... | Var_ProjectEvents | App_OnAction |
| Variance | (grpVarianceActions) | bouton (L) | Comment Variance... | Var_CommentVariance | App_OnAction |
| Agenda (tabAgenda, feuille « Agenda ») | View (grpAgendaView) | bouton | Agenda Filters... | Agd_OpenFilters | App_OnAction |
| Milestones (tabMilestones, feuille « Milestones ») | View (grpMilestonesView) | bouton | Milestone Filters... | Gat_OpenFilters | App_OnAction |
| File > Tracker (Backstage, App_Backstage) | Data Workbook (grpAppBsWorkbook) | bouton principal | New Data Workbook | Set_NewDataWorkbookBs | App_OnAction (suffixe « Bs » retiré) |
| File > Tracker | Add-in (grpAppBsHelp) | bouton | Settings... | Set_SettingsBs | App_OnAction |
| File > Tracker | Add-in | bouton | Open Log | App_OpenLogBs | App_OnAction |
| File > Tracker | Add-in | bouton | About | App_AboutBs | App_OnAction |

Texte d'aide du groupe Backstage : « Create a Tracker data workbook. The Tracker tabs of the ribbon appear only while a data workbook is active. »

- **Sources** : `ribbon/base.xml` (lu en entier) ; `src/app/App_Ribbon.bas` ; `src/features/setup/Set_Ribbon.bas`.

### F-APP-39 — Raccourcis clavier

- **Déclencheur / Résultat** : Ctrl+Z sur une feuille Schedule = Undo du Tracker (ailleurs, ou sélection dans la zone libre = Undo d'Excel) ; Ctrl+S = enregistrement (seul moyen de persister sur disque) ; Ctrl+C / Ctrl+X interceptés pour mémoriser la source (F-APP-34) ; dans les fenêtres : Entrée = bouton par défaut (confirmation), Échap = Cancel = croix ; ordre de tabulation champs → OK → Cancel ; un bouton destructeur n'est jamais le bouton par défaut. Aucun autre raccourci propre au Tracker.
- **Sources** : `src/app/App_Undo.bas` (UNDO_KEY "^z", SyncKey) ; `src/app/App_Clip.bas` ; `docs/ui-standard.md` §6.

### F-APP-40 — Inventaire des fenêtres portées (29 formulaires dessinés + hôte)

| Fenêtre | Rôle | Champs / contenu principaux |
|---|---|---|
| frm_activity | Détail d'une activité (création/édition/vue) | sections Project & Part, Activity (type choisi à la création seulement, stage affiché, Status liste fermée, Lead Time), Schedule (Start / Forecast Completion / Completed On, Next follow-up), coût, commentaires |
| frm_activity_definition | Un type d'activité | Code (géré par l'outil, verrouillé), Name, Stage, Level (Part / Project), Default Status, Default Lead Time, Active, Predecessors (deux listes côte à côte avec filtre) |
| frm_activity_draft_edit | Une activité générée par l'assistant Add Parts Activities avant création | status, dates, coût, lead time, commentaires (projet, part, stage, type affichés) |
| frm_baseline_revision | Trace d'approbation d'une révision de baseline | approbateur, demande de changement |
| frm_budget_entry | Une écriture budgétaire | portée (PN Level OU activité), période (mois ou année), montant, répartition ; actions SAVE / DELETE |
| frm_date_picker | Calendrier | 42 jours (dimanche en premier), listes mois et année (2 ans en arrière, 10 en avant), <, >, Today, Clear, Cancel |
| frm_employee | Un employé | Employee ID (créé par l'outil), numéro de paie optionnel, Active (désactivé, jamais supprimé) |
| frm_entity_manager | Liste partagée | filtre, colonnes, Add, Edit, Activate, Deactivate, Action1, Action2, Delete, Close |
| frm_external_ref | Un document / référence externe d'un projet ou PN Level | type (choisi une fois), provenance, date de création, chemin (affichés) |
| frm_forecast_from_estimates | Retirée (V-219) | plus ouverte par rien |
| frm_gantt_settings | Ce que montre le Gantt | portée (liste « number - name »), options |
| frm_gate_templates | Modèles de Milestones et leurs Milestones (copie de travail, écrit sur OK) | liste des modèles, Delete refusé selon règles |
| frm_import_options | Options de l'import WATS | cases Create (cochée), Fill (cochée), Replace (décochée), quatrième case indépendante |
| frm_part | Une pièce | Part Number (jamais modifié après création), statut |
| frm_po_line | Une ligne de commande | PN Level couvert, montant (devise de la commande) |
| frm_project | Un projet | trois onglets General, Finance, Comments & References |
| frm_project_stages | Stages de projet (copie de travail) | Id (fixe), Name, Color, OnTransitions |
| frm_purchase_order | Une commande | numéro (clé, verrouillé en édition), projet, fournisseur (« CODE - Name »), lignes |
| frm_quote | Un devis fournisseur d'un PN Level | rien d'obligatoire (brouillon accepté) |
| frm_report | Compte rendu | texte verrouillé défilant, OK, Copy text |
| frm_schedule_colors | Couleur d'en-tête par famille de colonnes fixes | lignes Project, Part, Transition, Supplier, Computed (#RRGGBB + pastille) |
| frm_schedule_columns | Colonnes fixes d'une feuille Schedule | deux listes (masquées par famille / affichées dans l'ordre) |
| frm_sourcing_line | Une ligne de sourcing | rôle, fournisseur, mode d'approvisionnement, coûts, délais, devise, devis désigné |
| frm_supplier | Un fournisseur | numéro (fixe), désactivé jamais supprimé |
| frm_task | Une tâche de checklist | titre, statut (liste fermée, vide = OPEN), Completed On (proposé à aujourd'hui), Created On (affiché) |
| frm_template_gates | Milestones d'UN modèle (copie de travail) | types requis cochés, ordre |
| frm_tooling_schedule | Retirée (V-219) | plus ouverte par rien |
| frm_transition | Un PN Level | projet et pièces (à la création), New Part Number, lignes de sourcing |
| frm_value_lists | Listes de valeurs configurées (project types, substantiation types) | liste, valeurs ordonnées, Move Up, Move Down, Activate / Deactivate |
| frmHost | Hôte vide des fenêtres construites à l'exécution | bandeau d'en-tête, séparateur, contrôles ajoutés par le code |

- **Sources** : en-têtes de `src/forms/ui/*.frm`, `src/forms/frmHost.frm`.

## 2. Règles et logique métier

### R-APP-01 — Reconnaissance d'un classeur de données

Un classeur est un tracker si et seulement s'il porte le nom caché `Tracker_Data` ET la table `tb_projects`. Test sans lecture disque (valable en lecture seule et depuis https/SharePoint). Tous les gestionnaires d'événements sortent immédiatement pour tout autre classeur.
**Sources** : `src/app/App_Events.cls` (IsData, WorkbookOpen) ; `src/data/Dat_Store.bas` (DATA_MARKER).

### R-APP-02 — Ordre de préparation à l'ouverture

1) valider les écritures en attente du classeur précédent ; 2) effacer l'état lecture seule ; 3) couper AutoSave ; 4) calculer le refus d'écriture (WriteRefusal) ; 5) revendiquer le rôle d'écrivain ; 6) migration de structure `Upgrade` ; 7) renommage des feuilles de vue ; 8) horodatage d'ouverture (touche Échap neutralisée pendant l'écriture) ; 9) attacher ; 10) abandonner le cache si la structure a changé ; 11) marquer « préparé » ; 12) déverrouiller les vues ; 13) journal ; 14) mises à jour de données ; 15) planifier la vérification de version ; 16) avertissements lecture seule / schéma plus récent ; 17) avis (fenêtre « Tracker update ») ; 18) dessin de la vue affichée. Une seule fois par classeur et par session ; ensuite `EnsurePrepared` ne fait qu'attacher.
**Sources** : `src/app/App_Main.bas` (PrepareDataWorkbook, EnsurePrepared).

### R-APP-03 — Un seul classeur attaché à la fois ; deux trackers ouverts

Le Store est attaché au classeur affiché ; à chaque commande de ruban et activation, `AttachShown` réattache le classeur au premier plan (V-342) : les écritures en attente du précédent sont validées d'abord, la liste Undo est vidée à l'attachement.
**Sources** : `src/app/App_Main.bas` (AttachShown) ; `src/app/App_Undo.bas` (Clear).

### R-APP-04 — AutoSave coupé, enregistrement explicite

AutoSave est désactivé à l'ouverture (ADR 0003). S'il ne peut pas l'être, le tracker passe en lecture seule avec : « AutoSave could not be turned off, so this tracker is open read-only to protect the other users' work. … Turn AutoSave off (top left of the Excel window), then close the tracker and open it again. »
**Sources** : `src/app/App_Main.bas` (AUTOSAVE_REASON).

### R-APP-05 — Séquence d'enregistrement

Avant : si « half written » → annuler + avertir (« Tracker not saved ») ; si lecture seule → abandonner le cache ; sinon nettoyage du spread manuel → copie des Start Date → copie de la prévision → `CommitAll` → re-test « half written » → verrouillage Schedule. Toute autre erreur laisse l'enregistrement se poursuivre (le contenu des feuilles est sain). Après : déverrouillage, cache abandonné, horodatage de la copie de prévision relu.
**Sources** : `src/app/App_Events.cls` (WorkbookBeforeSave, WorkbookAfterSave).

### R-APP-06 — Verrouillage des feuilles Schedule dans le fichier enregistré

Seules les deux feuilles Schedule sont protégées, uniquement pour le fichier sur disque : protection posée juste avant l'enregistrement (mot de passe `"schedule"`, autorisés : filtrage, mise en forme des colonnes, mise en forme des lignes), retirée juste après et à toute activation/sélection de la feuille. Le verrouillage ne marque jamais le classeur comme modifié. But : qui ouvre le fichier sans l'add-in ne peut pas modifier la grille (mais peut écrire dans la zone libre, déverrouillée).
**Sources** : `src/app/App_ViewLock.bas` (LOCK_PASSWORD, LockForSave, UnlockAfterSave, EnsureUnlocked).

### R-APP-07 — Écrivain unique et co-édition

Un seul utilisateur écrit dans un tracker à la fois (ADR 0005 D1). Si d'autres éditeurs sont détectés à l'ouverture, la session est en lecture seule (message de co-édition de `Dat_Editors`). Si d'autres ouvrent APRÈS une session déjà écrivain, celle-ci continue d'écrire et le journal reçoit « Others opened <name> after this session (<editors>): they are read-only, this session keeps writing ».
**Sources** : `src/data/Dat_Store.bas` (RefusalOf) ; `docs/architecture.md` §5 (ADR 0005 D1).

### R-APP-08 — Message fichier en lecture seule

« This tracker is open read-only (locked by someone else, opened as read-only, or a version from the history): your changes cannot be saved. … To work in it, close it without saving and open it again when it is free. »
**Sources** : `src/data/Dat_Store.bas` (RefusalOf).

### R-APP-09 — Compatibilité add-in / classeur

Quatre verdicts à partir de `schema_version` et `min_addin_schema` du classeur et du schéma de l'add-in (23) : CURRENT ; MIGRATE (classeur plus ancien : migré à l'ouverture) ; NEWER (classeur plus récent mais add-in ≥ min_addin_schema : écriture permise, avis unique par session « Newer tracker » : « This tracker was updated by a newer Tracker add-in (tracker schema N, this one is schema M): you can keep working. … When convenient, save, close Excel completely and open it again to load the new add-in. ») ; TOO_OLD (add-in < min_addin_schema : lecture seule : « This tracker was updated by a newer Tracker add-in (tracker schema N, it needs add-in schema K or later; this one is schema M), so it is open read-only. … Save your other work, close Excel completely and open it again to load the new add-in. »).
**Sources** : `src/data/Dat_Migrations.bas` (TooOldMessage, NewerMessage) ; `src/data/Dat_Store.bas` (NoticeNewer).

### R-APP-10 — Échec de préparation

Toute erreur pendant la préparation met le tracker en lecture seule : « This tracker could not be prepared (<detail>), so it is open read-only. … Close it WITHOUT saving and open it again; if this happens again, send the log (Tracker-log.txt in %TEMP%) to the tracker owner. » Le ruban est invalidé aussi sur le chemin d'erreur (jamais les onglets de la fenêtre précédente).
**Sources** : `src/app/App_Main.bas` (PreparationFailed) ; `src/app/App_Events.cls`.

### R-APP-11 — Écriture interrompue (« half written »)

Les tables sont écrites l'une après l'autre ; si l'écriture s'arrête au milieu, le tracker devient lecture seule et NE PEUT PAS être enregistré : « The last change was only partly written: the tables of a tracker are written one after the other, and the writing stopped. This tracker is now read-only and cannot be saved. … Close it WITHOUT saving and open it again: its file is still as it was last saved. If this happens again, send the log (Tracker-log.txt in %TEMP%) to the tracker owner. » (erreur TRK+15). Refusé aussi par les enregistrements internes (Rebuild, Reset).
**Sources** : `src/data/Dat_Store.bas` (HALF_WRITTEN_REASON) ; `src/features/setup/Set_Workbook.bas` (RefuseHalfWritten).

### R-APP-12 — Données changées depuis la lecture

Une validation refusée parce que la table a changé sous le cache : « Your last change was not written: the data changed since it was read (another user or a newer add-in). … Save, close the tracker and open it again. » (TRK+13 / +27). Écriture refusée en lecture seule : TRK+12.
**Sources** : `src/data/Dat_Store.bas`.

### R-APP-13 — Répartition des commandes par préfixe

Un identifiant de contrôle `<P>_<Action>` est exécuté par la procédure `<P>_OnRibbon(controlId)` de la fonctionnalité de préfixe P ; un suffixe « Bs » (Backstage) est retiré avant. Avant toute commande : démarrage assuré, note de barre d'état effacée, classeur affiché réattaché. Les entrées de menu contextuel passent par le même chemin (`App_OnMenu`). Identifiant inconnu : erreur TRK+900 « Unknown control '<id>'. » (Setup) ; TRK+1/+2/+3 côté App.
**Sources** : `src/app/App_Ribbon.bas` (Dispatch, App_OnAction, App_OnMenu) ; `src/features/setup/Set_Ribbon.bas`.

### R-APP-14 — Visibilité par `tag`

`tag="*"` : visible sur tout classeur de données ; `tag="A|B"` : visible seulement quand la feuille active porte l'un de ces noms. Sans classeur de données actif : rien de visible sauf l'onglet Backstage Tracker.
**Sources** : `src/app/App_Ribbon.bas` (MatchesTag).

### R-APP-15 — Feuilles « tracker »

Sont des feuilles tracker (onglets Excel masqués) : Project Schedule, PN Level Schedule, Budget, Agenda, Gantt Chart, Milestones, Budget Variance, Baseline Comparison, plus les feuilles de données cachées. Sur une feuille ajoutée par l'utilisateur, les onglets Excel reviennent.
**Sources** : `src/app/App_Ribbon.bas` (OnTrackerSheet).

### R-APP-16 — Activation d'état des boutons

`App_GetEnabled` : désactivé sans classeur attaché (et, pour les écritures, en lecture seule) ; `App_GetContextEnabled` : demandé à `<P>_RibbonEnabled(controlId)` de la fonctionnalité (absent = activé). Undo activé seulement si `CanUndo` (liste non vide, attaché, pas en lecture seule).
**Sources** : `src/app/App_Ribbon.bas`.

### R-APP-17 — Suivi de l'onglet contextuel

À l'activation d'une feuille de vue, l'onglet contextuel correspondant (PaintedTabOf : Schedules→tabSchedule, Budget→tabBudget, Gantt Chart→tabGantt, Budget Variance→tabVariance, Agenda→tabAgenda, Milestones→tabMilestones) est activé seulement si l'utilisateur se trouvait sur l'onglet contextuel de la feuille quittée (ou arrive par un bouton Navigate) : un onglet contextuel ne vole jamais la sélection d'un onglet choisi par l'utilisateur (Home, Setup…).
**Sources** : `src/app/App_Ribbon.bas` (OnSheetActivated, PaintedTabOf) ; `docs/ui-standard.md` §4.

### R-APP-18 — Routage des événements de feuille

Chaque feuille de vue a un préfixe propriétaire (`ViewPrefix`). Sont ignorés : les écritures de l'add-in lui-même, tout ce qui se passe entièrement dans la zone libre. Une modification manuelle d'une feuille de données (visible en Development Mode) invalide le cache de la table. Gestionnaire absent : une ligne « Handler not found » au journal, une seule fois.
**Sources** : `src/app/App_Router.bas`.

### R-APP-19 — Rien ne déplace des cellules pendant un événement de feuille

Pendant un événement de feuille (Change, SelectionChange, BeforeDoubleClick, BeforeRightClick, Activate), aucune colonne/ligne n'est insérée, supprimée ou coupée (un autre add-in recevant la même cible plantait Excel). Un redessin complet qui déplacerait la zone libre est différé juste après l'événement (ligne INFO « <sheet>: full redraw deferred until the sheet event is over (<reason>) ») ; nouvelle tentative après 1 s si une fenêtre est encore ouverte dans l'événement ; abandon si le classeur a été fermé. Vues concernées : Schedule (Smx), Budget (Bmx), Gantt (Gnt).
**Sources** : `src/app/App_SheetEvent.bas` (RETRY_SECONDS = 1, DeferDrawing, App_RunOwedDrawings).

### R-APP-20 — Périmètre de la liste Undo

Liste propre au Tracker : au plus `MAX_GESTURES = 10` gestes, en mémoire de session seulement, vidée à l'attachement d'un autre classeur et perdue à la fermeture d'Excel. Un « geste » = toutes les écritures d'une commande (un formulaire, une saisie de cellule, un Mass Update…). Tables non journalisées : `tb_log`, `tb_meta`, `tb_settings`, `tb_schedule_views`, `tb_schedule_baselines`, `tb_schedule_baseline_dates`. Un geste qui supprime physiquement des lignes ou touche une table sans clé n'entre pas dans la liste (journal : « Not on the Undo list (rows deleted, or a table without keys): <label> »). Pas de Redo.
**Sources** : `src/domain/Dom_Undo.bas` (MAX_GESTURES) ; `src/app/App_Undo.bas` ; `src/data/Dat_Store.bas` (UNJOURNALED_TABLES).

### R-APP-21 — Contenu d'un geste

Deux sortes de changements : `SET` (cellule : table, clé, colonne, valeur avant, valeur après) et `ADD` (ligne créée : table, clé). Les changements successifs de la même cellule dans un geste sont fusionnés (premier « avant », dernier « après »). `SameValue` : deux valeurs vides/blanches sont égales ; nombres et dates comparés par valeur ; textes exactement.
**Sources** : `src/domain/Dom_Undo.bas` (DiffRows, AddChanges, SameValue).

### R-APP-22 — Libellés des gestes

Geste de commande : « New Activity », « Edit Activity », « Close Activity », « Add Task », « Edit Task », « Tasks of Activity », « Select Date », « Edit PN Level », « New PN Level », « PN Level Suppliers », « Mass Update ». Saisie en grille : « change of F12 (PN Level Schedule) » pour une cellule, « change of 12 cells (<sheet>) » pour plusieurs. Libellé tronqué à `MAX_LABEL = 60` caractères. Info-bulle du bouton : « Undo: nothing to undo » ou « Undo <label> ». Les menus contextuels reçoivent en fin une ligne de séparation et « Undo <label> » (action `App_Undo`, drapeau W).
**Sources** : `src/domain/Dom_Undo.bas` (ControlGestureLabel, EditLabel, ScreentipText, MenuRowsWithUndo).

### R-APP-23 — Exécution d'un Undo

Dernier geste d'abord. Lecture seule : avertissement « Nothing can be undone: <reason> ». Sinon contrôle de refus (R-APP-24) ; si accepté : chaque SET remet la valeur « avant », chaque ADD supprime la ligne créée ; une validation ; redessin de la Schedule (ou de la vue affichée) ; barre d'état « Undone: <label>. ». L'Undo lui-même n'est pas un geste annulable.
**Sources** : `src/app/App_Undo.bas` (UndoLast).

### R-APP-24 — Refus d'un Undo

Refusé si, depuis le geste : la valeur actuelle d'une cellule n'est plus la valeur « après » (« the <col> of this <item> has changed since ») ; la ligne n'existe plus (« this <item> no longer exists ») ; une ligne créée a été modifiée (« the <item> it created has changed since ») ; une ligne créée a maintenant N enregistrements liés (« the <item> it created now has N linked record(s) (tasks, budget, documents or assignments) »). Message : « Undo <label> refused: <problem>. … Nothing was changed. This change has been taken off the Undo list. » (titre « Undo »). Le geste refusé est retiré de la liste.
**Sources** : `src/domain/Dom_Undo.bas` (RefusalText, problèmes) ; `src/app/App_Undo.bas`.

### R-APP-25 — Enregistrements liés contrôlés avant de défaire une création

- activité (`tb_activities`) : `tb_tasks`, `tb_budget_entries`, `tb_ece`, `tb_activity_spread` par Activity ID ;
- PN Level (`tb_transition`) : `tb_activities`, `tb_budget_entries`, `tb_assignments` par clé de groupe ; `tb_external_refs`, `tb_sourcing`, `tb_quotes`, `tb_po_lines` par Transition ID ;
- devis (`tb_quotes`) : `tb_sourcing` par Quote ID ;
- projet (`tb_projects`) : `tb_transition`, `tb_activities`, `tb_budget_entries`, `tb_baseline_versions`, `tb_purchase_orders`, `tb_external_refs`, `tb_activity_spread`, `tb_actual_corrections`, `tb_project_events` par Project ID ; `tb_assignments` par Project Number ;
- pièce (`tb_parts`) : `tb_transition`, `tb_activities`, `tb_part_demand` par Part ID.
Les lignes FORECAST stockées de `tb_budget_entries` (copie de la prévision calculée, hors ajustements) ne comptent pas comme liées. La colonne dérivée `tb_activities."Start Date"` n'est pas contrôlée.
**Sources** : `src/domain/Dom_Undo.bas` (DependencySpecs, IgnoredReferrer, IsDerivedColumn).

### R-APP-26 — Ctrl+Z

Le raccourci n'appartient au Tracker que lorsqu'une feuille Schedule d'un classeur de données est active (resynchronisé à chaque activation de classeur, fenêtre, feuille et nouveau classeur). Hors Schedule, ou si la sélection est dans la zone libre : Undo natif d'Excel.
**Sources** : `src/app/App_Undo.bas` (SyncKey, App_UndoKey) ; `src/app/App_Events.cls`.

### R-APP-27 — Interruption d'un geste

Une erreur pendant un geste l'interrompt : rien n'entre dans la liste ; les écritures en attente sont annulées par la commande appelante (« Nothing was saved. »).
**Sources** : `src/app/App_Undo.bas` (Interrupt) ; `src/app/App_Gesture.cls`.

### R-APP-28 — Garde d'exécution

Chaque commande s'exécute sous une garde imbriquable qui coupe rafraîchissement d'écran, événements et calcul automatique, et restaure exactement l'état d'entrée à la sortie (même sur erreur). Le mode de calcul n'est pas touché quand un copier/couper est en cours. Les questions à l'utilisateur sont posées écran allumé, avant la garde du travail.
**Sources** : `src/app/App_Guard.cls` ; `src/app/App_Main.bas` ; `src/features/setup/Set_Ribbon.bas`.

### R-APP-29 — Chien de garde

Tic toutes les `WATCHDOG_SECONDS = 10` s ; état considéré perdu après `WATCHDOG_STALE_TICKS = 3` tics manqués ; alors réarmement des événements et restauration de l'état Excel sauvegardé (nom `Tracker_SavedCalc`).
**Sources** : `src/app/App_Main.bas`.

### R-APP-30 — Repeinture à l'activation

À l'activation d'une feuille de vue, la vue n'est redessinée que si ses données ont changé depuis son dernier dessin (ou si Budget/Variance sont au premier plan à l'ouverture) ; après une commande, la vue affichée est rafraîchie sauf si la commande l'a déjà fait (`RefreshActiveView(exceptPrefix)`).
**Sources** : `src/app/App_Router.bas` (QueueRepaint, RefreshActiveView, RouteActivate).

### R-APP-31 — Saisie inchangée

Si l'utilisateur valide une cellule avec la valeur qu'elle avait déjà et que la vue l'accepte (`<P>_KeepsSameEdit`), rien n'est écrit, aucun geste Undo, aucun redessin (V-267).
**Sources** : `src/app/App_Router.bas`.

### R-APP-32 — Menus contextuels : spécification

Ligne = `"category|caption|actionId|flags"`. `category` vide = racine ; lignes consécutives de même catégorie = un sous-menu ; chemin `A>B` = sous-menus imbriqués (profondeur max `MAX_DEPTH = 4`). `caption` « - » = séparateur avant l'entrée suivante affichée. `actionId` « #19 » / « #22 » = commande native Excel Copy / Paste. Drapeaux : `W` écrit (grisé en lecture seule) ; `C` cochable ; `E` affiché seulement si activé ; `O:<tag>` affiché seulement si le contexte contient ce tag ; `X:<tag>` masqué si le contexte le contient. Un sous-menu vide est retiré ; un sous-menu dont tout est grisé est grisé. Ligne d'information tronquée à `MAX_INFO_LENGTH = 80`. Ordre des catégories : Activity, Task, Transition, Part, Project, Budget, Baseline, Documents, Dates, View, Lists.
**Sources** : `src/render/Rnd_Menu.bas` ; `docs/architecture.md` §2.3.

### R-APP-33 — Zone libre : frontière

Vues de largeur fixe : première colonne libre fixe — Variance H (8), Agenda L (12), Milestones N (14), Baseline Comparison K (11). Vues de largeur variable (Schedules, Budget, Gantt) : dernière colonne du tableau T, colonne d'écart T+1 (largeur 3), zone libre à partir de T+2 ; la frontière est mémorisée par deux noms cachés de feuille `Tracker_FreeZoneGap` et `Tracker_FreeZoneStart` ; quand le tableau grandit ou rétrécit, des colonnes entières sont insérées/supprimées avant l'écart, de sorte que le contenu de l'utilisateur suit. Un dessin n'efface, ne formate et ne masque que ses propres colonnes. Le tableau garde au minimum 3 colonnes (`MIN_TABLE_LAST`).
**Sources** : `src/render/Rnd_Zone.bas` ; `src/domain/Dom_FreeZone.bas`.

### R-APP-34 — Zone libre : plus de place

Si la zone libre atteint la fin de la feuille (16 384 colonnes) et empêche le tableau de grandir : erreur TRK+237 « The free area right of the <sheet> table reaches too close to the last column of the sheet (XFD) for the table to grow: delete the last columns of the free area, or choose fewer columns, then refresh. » ; TRK+238 si Excel refuse de déplacer les colonnes ; TRK+239 si un déplacement est demandé pendant un événement de feuille. Budget : 53 colonnes de montants au maximum.
**Sources** : `src/render/Rnd_Zone.bas` (ERR_NO_ROOM, ERR_NOT_MOVED, ERR_IN_EVENT, NoRoomMessage) ; `docs/architecture.md` §2.3.

### R-APP-35 — Gel des volets par défaut, une seule fois

Chaque vue a un gel par défaut (lignes d'en-tête et colonnes clés) appliqué à son premier dessin au premier plan, seulement si aucun volet n'est déjà figé ; la « dette » (`Tracker_FreezeOwed`) est alors soldée et les volets ne sont plus jamais touchés par l'application (activation, rafraîchissement, édition, changement de mode) : le choix de l'utilisateur reste. La partie défilable doit garder au moins la moitié de la largeur de fenêtre. « Freeze Panes Here » fige lignes 1..n et colonnes jusqu'à m, comptées depuis A si elles tiennent dans la fenêtre, sinon depuis la première colonne affichée.
**Sources** : `src/render/Rnd_Grid.bas` (FreezeDefault, FreezeAt, Unfreeze) ; `docs/ui-standard.md`.

### R-APP-36 — Setup > Display > Freeze / Unfreeze Panes

Comportement natif d'Excel : les volets sont d'abord libérés (split 0/0) puis figés à la cellule active ; Unfreeze libère seulement.
**Sources** : `src/features/setup/Set_Maintenance.bas` (FreezePanes).

### R-APP-37 — Filtre utilisateur conservé

Avant redessin, chaque critère du filtre automatique est « prouvé » (reposé sur sa colonne, gardé seulement si les mêmes lignes restent visibles). Après redessin, il est reposé sur la colonne de même en-tête si elle montre encore le même genre de données ; sinon l'utilisateur est averti dans la barre d'état. Les critères qu'Excel ne restitue pas (jours/mois/années cochés d'une colonne date) ne peuvent pas être conservés.
**Sources** : `src/render/Rnd_Filter.bas`.

### R-APP-38 — Mise en forme conditionnelle

Aucune fonction volatile dans les règles ; « aujourd'hui » vient du nom `Tracker_ScheduleToday` mis à jour par l'application. Les formules sont écrites en anglais et traduites dans la langue/séparateurs de l'Office local avant d'être posées.
**Sources** : `src/render/Rnd_Rules.bas` ; `docs/ui-standard.md`.

### R-APP-39 — Messages : trois canaux

1) Barre d'état (StatusNote, tronquée à 250 caractères) pour un geste réussi sans fenêtre ; 2) boîte de message pour information/avertissement/question courts ; 3) fenêtre frm_report pour tout texte long (question de plus de 8 lignes ou 400 caractères ; message de plus de 1000 caractères). `Confirm` : bouton par défaut = Non (sauf demande explicite, ex. offre du guide = Oui). Chaque message est aussi écrit au journal (sauts de ligne remplacés par « | »).
**Sources** : `src/app/App_Errors.bas` (LONG_QUESTION_LINES, LONG_QUESTION_CHARS, MSGBOX_TEXT_LIMIT, STATUS_NOTE_LIMIT) ; `src/features/setup/Set_Workbook.bas` (Inform, StatusNote).

### R-APP-40 — Journal

Fichier `%TEMP%\Tracker-log.txt` (par poste, par utilisateur) : ligne `<horodatage ISO>  <LEVEL>  [source] message`, niveaux INFO / WARN / ERROR / PERF ; rotation vers `Tracker-log.txt.old` au-delà de 2 000 000 octets ; message tronqué à 2000 caractères. Copie dans la table `tb_log` du classeur (Timestamp, Level, Source, Message), limitée aux 500 dernières lignes, sauf en lecture seule. Un message commençant par `=`, `+`, `-` ou `@` est préfixé d'une espace (anti-injection de formule).
**Sources** : `src/app/App_Log.bas`.

### R-APP-41 — Rebuild Workbook : passes

Refus en lecture seule. Dans l'ordre : (1) valider ; (2) migration de structure (« Tables: <n> schema change(s). ») ; (3) renommage des anciennes feuilles (« View sheets renamed: Schedule -> Project Schedule and PN Level Schedule, Part Level Schedule -> PN Level Schedule, Budget Matrix -> Budget, Gates -> Milestones. ») ; (4) feuilles de vue créées/remises dans l'ordre (« View sheets: <n> created or put back in order. ») ; (5) suppression de l'ancienne feuille Home (« The former Home sheet was removed. ») ; (6) avis de migration ; (7) migrations v1 rejouées (R-APP-42) ; (8) catalogue livré complété (`Set_Catalog.SeedAll`) ; (9) mises à jour de données en attente ; (10) avis de retard éventuel ; (11) « Data: nothing to repair. » si rien ; (12) toutes les vues rafraîchies ; (13) enregistrement du classeur ; (14) rapport.
**Sources** : `src/features/setup/Set_Maintenance.bas` (RebuildWorkbook).

### R-APP-42 — Réparations idempotentes rejouées (héritage v1)

Chaque passe est silencieuse si elle n'a rien à faire et n'écrit que des blancs ou ce qu'elle peut prouver :
- numéros de pièce : le zéro initial perdu est rendu d'après le Part ID (`tb_transition`, `tb_activities`) ; les clés qui citent le PN Level suivent (`tb_budget_entries` Transition Key et Activity Key, `tb_assignments` Transition Key, journal des corrections) ; une clé qui nomme aussi une pièce saine du projet est laissée (ambiguë) ;
- fournisseurs d'un PN Level (quatorze anciennes colonnes Actual/Future × Supplier Number, Supplier Name, Supplier ID, USM/VSM, Cost (USD), NRE (USD), Plant) convertis en lignes `tb_sourcing` CURRENT et FUTURE (devise USD), anciennes cellules vidées ; un PN Level qui a déjà des lignes n'en reçoit pas ; sans Transition ID : laissé tel quel ;
- `tb_sourcing.Currency` vide → `USD` ;
- champs fournisseur du PN Level (façade lue par la Schedule) reconstruits depuis sa première ligne CURRENT et sa première ligne FUTURE ; les montants ne sont copiés que si la ligne est en USD (ou sans devise) ;
- `tb_projects."Budget Currency"` vide → `USD` ;
- `tb_value_lists."Is Active"` vide → Yes ;
- `tb_activity_types."Is Active"` vide → TRUE (un blanc se lit actif) ;
- `tb_projects."Milestone Template"` vide → `DEFAULT` si le modèle DEFAULT existe.
Seules les cellules vides de lignes existantes sont remplies ; la table n'est jamais complétée de lignes.
**Sources** : `src/features/setup/Set_Repair.bas` (ReplayV1Migrations, FillBlanks, RestorePartNumbers, MigrateTransitionSourcing, SyncSupplierFacades).

### R-APP-43 — Verify : mise à niveau préalable

Classeur inscriptible : valider, migrer la structure, noter « Schema upgraded: <n> change(s) (tables or columns added at the end, see the log). ». Lecture seule : cache abandonné, note « The workbook is read-only: it is checked, not upgraded. ». Rien d'autre n'est modifié par Verify.
**Sources** : `src/features/setup/Set_Verify.bas` (BuildReport).

### R-APP-44 — Verify : structure

Pour chaque table du schéma : absente → problème « Missing table: <table> (sheet <sheet>). » ; colonnes manquantes → problème « <table>: missing column(s) … . » ; colonnes hors schéma → note « <table>: column(s) outside the schema, kept and ignored: … . » ; table sur une autre feuille → note « <table> sits on the sheet '<x>' instead of '<y>'. ». Exemples limités à 5 (`MAX_EXAMPLES`).
**Sources** : `src/features/setup/Set_Verify.bas` (CheckStructure).

### R-APP-45 — Verify : clés

Par table ayant une colonne clé : doublons (comparaison insensible à la casse, texte nettoyé) → « <table>: <n> duplicated <key> (…). » ; clés vides sur une clé générée (type id ou préfixe de séquence) → « <table>: <n> row(s) without <key>. ».
**Sources** : `src/features/setup/Set_Verify.bas` (CheckKeys).

### R-APP-46 — Verify : références orphelines

Relations contrôlées (enfant.colonne → clé du parent) : tb_transition.Project ID→tb_projects ; tb_transition.Part ID→tb_parts ; tb_activities.Project ID→tb_projects ; tb_activities.Part ID→tb_parts ; tb_tasks.Activity ID→tb_activities ; tb_budget_entries.Project ID→tb_projects ; tb_budget_entries.Activity ID→tb_activities ; tb_ece.Activity ID→tb_activities ; tb_baseline_versions.Project ID→tb_projects ; tb_purchase_orders.Project ID→tb_projects ; tb_purchase_orders.Supplier ID→tb_suppliers ; tb_external_refs.Project ID→tb_projects ; tb_external_refs.Transition ID→tb_transition ; tb_external_refs.Reference Type Code→tb_reference_types ; tb_assignments.Employee ID→tb_employees ; tb_part_demand.Part ID→tb_parts ; tb_sourcing.Transition ID→tb_transition ; tb_sourcing.Supplier ID→tb_suppliers ; tb_sourcing.Quote ID→tb_quotes ; tb_quotes.Transition ID→tb_transition ; tb_quotes.Supplier ID→tb_suppliers ; tb_po_lines.PO ID→tb_purchase_orders ; tb_po_lines.Transition ID→tb_transition ; tb_milestone_template_milestones.Template ID→tb_milestone_templates ; tb_phase_template_items.Template ID→tb_phase_templates ; tb_activity_spread.Activity ID→tb_activities ; tb_activity_spread.Project ID→tb_projects ; tb_actual_corrections.Project ID→tb_projects ; tb_project_events.Project ID→tb_projects ; tb_ece_activity_map.Activity Type Code→tb_activity_types. Références vides ignorées ; une ligne supprimée logiquement n'est pas orpheline et un parent supprimé logiquement existe toujours pour ses enfants ; les lignes FORECAST stockées (hors ajustements) sont ignorées. Problème : « <child>.<column>: <n> row(s) cite a missing <parent> (…). »
**Sources** : `src/features/setup/Set_Rules.bas` (Relations) ; `src/features/setup/Set_Verify.bas` (CheckReferences).

### R-APP-47 — Verify : marqueurs

Problèmes : « The workbook name Tracker_Data is missing. » ; « tb_meta has no schema_version. » ; « Schema version <x> in the workbook, <y> in the add-in. » ; retard des mises à jour de données (« Data updates: this tracker received <d> of <n>; the next writable opening, or Rebuild Workbook, adds the missing delivered data. ») ; « The add-in's events are not armed: close and reopen Excel if the sheets stop reacting. »
**Sources** : `src/features/setup/Set_Verify.bas` (CheckMarkers) ; `src/features/setup/Set_DataUpdates.bas` (LagMessage).

### R-APP-48 — Reset : garde-fous d'entrée

Refusé (avertissement titré « Reset Workbook Data ») si le tracker est en lecture seule ou non inscriptible ; refusé si jamais enregistré : « This data workbook has never been saved: save it first (File > Save As), then run Reset Workbook Data again. Nothing was changed. ». Toutes les questions sont posées avant toute écriture.
**Sources** : `src/features/setup/Set_Maintenance.bas` (ResetWorkbookData).

### R-APP-49 — Reset : avertissement et question

Avertissement (défaut Non) : « This command saves this workbook, then makes a DEMO copy of it whose data is erased for good. Your working file stays intact on disk. … 1. This workbook is saved first. 2. You choose where to save the COPY. 3. All the data of the COPY is erased: projects, parts, suppliers, PN Levels, activities, tasks, purchase orders, documents, budget, baselines and ECE. 4. The copy is then the workbook in front of you. … Continue? ». Question Yes/No/Cancel (défaut Yes) : « What should happen to the reference lists -- activity types, document types, roles, value lists, project stages, Milestone templates? … YES: KEEP them as they are, including the rows you added. … NO: RESTORE them to the values shipped with the tool. … CANCEL: stop here, changing nothing. »
**Sources** : `src/features/setup/Set_Maintenance.bas` (ResetWarning, ReferenceQuestion).

### R-APP-50 — Reset : choix du fichier de copie

Proposé « <nom sans extension> - Demo.xlsx » dans le dossier du fichier ; extension forcée `.xlsx`. Refus si même NOM de fichier que le fichier de travail (comparaison par nom, car un classeur synchronisé se connaît par une adresse web) : « The demo copy must be another file than your working file: nothing was touched. … Run the command again and choose another name. » ; refus si un classeur de ce nom est ouvert : « A workbook named <x> is open. Nothing was touched. » ; fichier existant : confirmation « The file already exists: <path> … Replace it? ».
**Sources** : `src/features/setup/Set_Maintenance.bas` (AskCopyPath) ; `src/features/setup/Set_Rules.bas` (SameFileName, WithDataExtension).

### R-APP-51 — Reset : ce qui est vidé

Toujours : toutes les lignes des tables de travail `tb_projects, tb_parts, tb_suppliers, tb_transition, tb_sourcing, tb_activities, tb_tasks, tb_purchase_orders, tb_po_lines, tb_external_refs, tb_quotes, tb_part_demand, tb_employees, tb_assignments, tb_budget_entries, tb_baseline_versions, tb_ece, tb_ece_activity_map, tb_log, tb_schedule_baselines, tb_schedule_baseline_dates, tb_activity_spread, tb_actual_corrections, tb_project_events` (« Work data erased: <n> row(s) - … »). Si « restaurer » : en plus les tables de référence `tb_activity_types, tb_reference_types, tb_roles, tb_value_lists, tb_project_stages, tb_milestone_templates, tb_milestone_template_milestones, tb_phase_templates, tb_phase_template_items, tb_schedule_views, tb_currencies`, puis catalogue livré réensemencé et toutes les mises à jour de données rejouées depuis 0 (« Reference lists restored to the delivered values (value lists, Milestone templates and document types are written when first opened). ») ; sinon « Reference lists kept as they are. ». Tables système jamais vidées : `tb_settings`, `tb_meta`.
**Sources** : `src/features/setup/Set_Rules.bas` (WORK_TABLES, REFERENCE_TABLES, SYSTEM_TABLES) ; `src/features/setup/Set_Maintenance.bas` (Purge).

### R-APP-52 — Reset : réglages oubliés et échec

Toujours oubliés : clés commençant par `Tracker_Gantt` ou `Tracker_Budget`, `Tracker_DocumentRoot`, `Tracker_MilestoneProject`, `Tracker_ActualsClosedThrough`, `Tracker_VarianceStatusMonth` (aucun fichier supprimé). Si « restaurer » : en plus `Tracker_PredecessorsSeeded`, `Tracker_ScheduleView`, `Tracker_ProjectScheduleView`, `Tracker_ScheduleHiddenStages`, `Tracker_ProjectScheduleHiddenStages`, `Tracker_DefaultCurrency`. Rapport « Settings forgotten: <n> (Gantt, Budget, Milestones, closed months, Variance month, document root; no file is deleted). ». Échec après enregistrement de la copie : « Your working file is intact on disk. The copy in front of you may be half emptied: close it WITHOUT saving, then reopen your working file. » ; avant : « Nothing was changed. »
**Sources** : `src/features/setup/Set_Rules.bas` (IsResetSettingKey, IsRestoreSettingKey) ; `src/features/setup/Set_Maintenance.bas` (ForgetSettings).

### R-APP-53 — Restore Deleted : candidats

Sont proposés les projets, pièces, PN Levels, activités et tâches supprimés logiquement dont le parent est vivant, la suppression la plus récente d'abord. Libellé : « Project P1 - Name (deleted 2026-11-23 by J. Smith) », rendu unique si deux libellés coïncident. Lecture seule : « This tracker is open read-only: nothing can be restored. <reason> ».
**Sources** : `src/features/setup/Set_Restore.bas` (RestoreDeleted, ListLabels).

### R-APP-54 — Restore Deleted : refus

Refusé si le parent a été supprimé depuis, ou si une activité vivante du même type (une tâche vivante du même titre) occupe sa place (`Dat_Deleted.RestoreProblem`) ; une activité dont le type a changé de niveau depuis (Project ↔ PN Level) est refusée (elle reviendrait là où elle n'a plus sa place), sauf si elle avait été conservée sur son ancien niveau avec son passé.
**Sources** : `src/features/setup/Set_Restore.bas` (LevelProblem) ; dépendance `Dat_Deleted`, `Dom_LevelChange`.

### R-APP-55 — Restore Deleted : cascade

Revient avec l'élément tout ce qui porte le même horodatage de suppression (un horodatage par geste). La question de confirmation compte ce qui revient réellement (PN Levels, activités, tâches). Un projet ou un PN Level revient SANS ses activités dont le type a changé de niveau : celles d'un type devenu étape de projet reçoivent le traitement de la mise à jour 8 (une activité de projet par projet et type, lignes budgétaires et coût déplacés, puis re-supprimées sous sa marque) ; les autres sont re-marquées supprimées avec leur horodatage et auteur d'origine (leurs tâches avec elles).
**Sources** : `src/features/setup/Set_Restore.bas` (StayingActivities, StageRestore, MarkAgain).

### R-APP-56 — Restore Deleted : écriture

Un seul geste gardé : marques retirées, une validation, journal « Restored: <label> (<n> row(s)) », toutes les vues redessinées. Un échec abandonne tout ce qui était préparé. Barre d'état : « <label> restored, with <n> row(s) deleted with it. » + « <k> activity(ies) of a type now on the other level stay deleted. ».
**Sources** : `src/features/setup/Set_Restore.bas`.

### R-APP-57 — Mises à jour de données : registre

Chaque mise à jour a un numéro (1, 2, 3… sans trou), une description d'une ligne et une procédure. `LAST_DATA_UPDATE = 10`. La clé `tb_meta.data_update_done` (absente = 0) mémorise la dernière reçue. Une mise à jour livrée ne change jamais (numéro, description, contenu) ; pour ajouter des données plus tard on ajoute une NOUVELLE mise à jour. Registre invalide (trou, désordre) : rien ne s'exécute, WARN « Data updates not run: wrong registry (<problem>) ».
**Sources** : `src/features/setup/Set_DataUpdates.bas` (UpdateNumbers, RegistryProblem, PendingUpdates).

### R-APP-58 — Mises à jour de données : nature

Une mise à jour AJOUTE des données de référence manquantes (reconnues par leur code ou leur nom, casse à part) et n'ajoute jamais ce qui existe déjà. Elle peut CORRIGER une donnée livrée seulement si la valeur est encore celle livrée : elle ne réécrit jamais une valeur qu'une équipe a changée (le cas est journalisé). Toute autre correction est une étape de conversion de structure (avec sauvegarde et `min_addin_schema`).
**Sources** : `src/features/setup/Set_DataUpdates.bas` (en-tête).

### R-APP-59 — Mises à jour de données : quand

(a) À l'ouverture, après migration et attachement, seulement si le tracker est inscriptible : jamais en lecture seule (« the tracker is read-only »), ni si le schéma n'est pas celui de l'add-in (« the tracker schema is not the schema of this add-in »), ni co-édité (« the tracker may not be changed now (someone else has it open?) ») ; alors journal « Data updates left for the next opening: <reason> ». (b) Rebuild Workbook, après le catalogue. (c) Création d'un classeur (New, Demo, Import v1) et Reset avec restauration : depuis 0, toutes, quel que soit le compteur.
**Sources** : `src/features/setup/Set_DataUpdates.bas` (RunPending, RunRefusal).

### R-APP-60 — Mises à jour de données : atomicité

Le travail en cours de l'appelant est validé d'abord. Chaque mise à jour : ses lignes sont préparées, validées, PUIS son compteur est validé (touche Échap neutralisée entre les deux). Une coupure entre les deux ne fait que rejouer la mise à jour (elles sont rejouables). Échec (message ou erreur) : ses lignes sont annulées, le compteur reste, WARN « Data update <n> (<description>) not done: <problem>. It and the next ones wait for the next opening. » ; les suivantes attendent ; le tracker reste inscriptible. Journal par mise à jour : « Data update <n> done (<description>): <labels | nothing to do> ».
**Sources** : `src/features/setup/Set_DataUpdates.bas` (RunOne, StageDone).

### R-APP-61 — Mises à jour de données : compte rendu

Rien de fait : aucune note. Sinon barre d'état « Tracker data updated: <label>, <label>… . ». Les libellés commençant par « WARNING » sont repris dans une fenêtre « Tracker data updated » : « The update of this tracker's data reports: … The whole report is in the log (%TEMP%\Tracker-log.txt). »
**Sources** : `src/features/setup/Set_DataUpdates.bas` (AddedSummary, SayWarnings, WarningLines).

### R-APP-62 — Vérification de nouvelle version de l'add-in

Fichier `Tracker.version.txt` à côté de l'add-in (lignes `version=`, `build=`, `schema_version=`, `min_addin_schema=` ; lu jusqu'à 4096 octets). Vérifié seulement après l'ouverture d'un tracker, puis toutes les `CHECK_MINUTES = 5`. Comparaison sémantique x.y.z : avis si la version du fichier est supérieure, ou égale avec un build différent ; retiré si même build ou version plus ancienne. Fenêtre une fois par build et par session (nom caché `Tracker_UpdateNoticed`). Un add-in de build « source » (développement) ne vérifie rien. La nouvelle version n'est chargée qu'au redémarrage d'Excel.
**Sources** : `src/app/App_Updates.bas` (VERSION_FILE, CHECK_MINUTES, MAX_FILE_BYTES, CompareSemver).

### R-APP-63 — Migration de structure à l'ouverture (rappel de dépendance)

À l'ouverture d'un tracker plus ancien : copie de sauvegarde d'abord dans `<dossier du tracker>\_sauvegardes\<nom> <yyyy-mm-dd hhmmss> schema<N>.<ext>` (repli : dossier local « Tracker backups »), puis ajouts de tables/colonnes (toujours à la fin), renommages déclarés et étapes de conversion numérotées (`migration_step_done`) ; le classeur est alors marqué `schema_version` et `min_addin_schema`. Il n'existe AUCUNE commande « restaurer depuis une sauvegarde » : la restauration consiste à rouvrir manuellement le fichier de `_sauvegardes` (ou l'historique des versions SharePoint).
**Sources** : `src/data/Dat_Migrations.bas`, `src/data/Dat_Backup.bas` (BACKUP_FOLDER) ; `docs/architecture.md` §2.1, §5 (ADR 0005 D6).

### R-APP-64 — Classeur neuf non enregistré

Tout classeur créé (New, Demo, Import v1) est laissé non enregistré dans une nouvelle fenêtre ; l'application ne demande jamais de nom de fichier ; l'utilisateur l'enregistre où l'équipe garde ses trackers. Nom proposé dans le message : `<Nom>-Tracker.xlsx` (extension retirée, suffixe « -Tracker » non doublé, « New » si vide).
**Sources** : `src/features/setup/Set_Workbook.bas` (UnsavedNotice) ; `src/features/setup/Set_Rules.bas` (ProposedDataFileName, DATA_SUFFIX, DATA_EXTENSION).

### R-APP-65 — Feuilles de vue : ordre et réparation

Les sept feuilles de vue sont créées si absentes et remises dans l'ordre Project Schedule, PN Level Schedule, Budget, Agenda, Gantt Chart, Milestones, Budget Variance, la première avant toute autre feuille visible (les feuilles de données très cachées ne comptent pas). Les feuilles ajoutées par l'utilisateur sont conservées. Pas de feuille Home.
**Sources** : `src/features/setup/Set_Workbook.bas` (EnsureViewSheets) ; `src/features/setup/Set_Rules.bas` (ViewSheetOrder).

### R-APP-66 — Commande sans classeur de données

Toute commande Setup qui exige un tracker sans qu'il y en ait un : « Open a Tracker data workbook first (or create one: File > Tracker > New Data Workbook). »
**Sources** : `src/features/setup/Set_Workbook.bas` (RequireData).

### R-APP-67 — Guide Getting Started et fermeture du classeur

La fenêtre du guide est non modale ; avant la fermeture d'un tracker elle est prévenue et se ferme une fois la fermeture terminée si son tracker a disparu.
**Sources** : `src/app/App_Events.cls` (WorkbookBeforeClose).

### R-APP-68 — Standard des fenêtres : comportement

Toutes les fenêtres sont modales (sauf le guide et Dependencies). Un seul bouton par défaut, sur la confirmation ; Cancel = Échap = croix, ne change rien ; fenêtre d'information : une seule sortie ; ordre de tabulation champs → OK → Cancel. Listes et référentiels édités sur une COPIE DE TRAVAIL : rien n'est écrit avant OK ; un refus rouvre la fenêtre sur ce qui était saisi. Un formulaire d'édition passe automatiquement en disposition VIEW (champs verrouillés, pas de Save) en lecture seule. Une valeur stockée absente d'une liste fermée est ajoutée à la liste plutôt que perdue.
**Sources** : `docs/ui-standard.md` §6 ; en-têtes `src/forms/ui/*.frm`.

### R-APP-69 — Standard des messages

Messages en anglais ; échec : « Could not … » ; rien écrit : « Nothing was saved. » / « Nothing was changed. » ; une commande est citée par son chemin complet (« Setup > Tracker > Refresh Ribbon ») ; pluriels « row(s) » ; listes d'exemples bornées (« … and N more »). Aucune exception pour une erreur métier : une règle refusée est un message, pas une erreur.
**Sources** : `docs/ui-standard.md` ; `docs/architecture.md` §5 ; `src/features/setup/Set_Rules.bas` (JoinLimited).

### R-APP-70 — Décisions d'architecture et comportement garanti

- ADR 0001 : deux fichiers — add-in (code) + classeur de données sans macro, un par équipe ; le classeur s'ouvre sans l'add-in (données lisibles, zone libre utilisable).
- ADR 0003 : AutoSave coupé ; enregistrement explicite.
- ADR 0005 : D1 écrivain unique ; D2 un add-in plus ancien que le classeur reste utilisable tant que `min_addin_schema` le permet ; D3 évolutions « expand/contract » (ajouts d'abord, retraits plus tard) ; D4 livraison entre 17:00 et 09:00 avec 2 jours de préavis ; D5 pilote avant généralisation ; D6 sauvegarde avant toute conversion ; D7 versions x.y.z ; D8 dossier synchronisé SharePoint « Always keep on this device » ; D9 Power BI lit les tables du classeur v2.
- ADR 0006 : « Gates » renommés « Milestones » partout.
- ADR 0007 : v1 décommissionnée (import unique).
- ADR 0008 : supprimer = marquer (Deleted On / Deleted By, un horodatage par geste, restauration possible).
- ADR 0009 : archivage de projets en JSON `archive\<Project Number>-<yyyy-mm-dd>.json`.
- ADR 0010 : la prévision est calculée, jamais saisie. ADR 0011 : la Start Date est dérivée.
- Les données sont mises à jour à l'ouverture (V-162) ; ruban et formulaires sont ceux de la v1 ; pas de référence VBA de projet à projet.
**Sources** : `docs/architecture.md` §5.

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré (verbatim) | Où c'est réglé aujourd'hui | Effet |
|---|---|---|---|---|---|
| C-APP-01 | Nom de l'application | texte | `Tracker` | codé en dur (App_Version.APP_TITLE) | titres de fenêtres, About |
| C-APP-02 | Version | x.y.z | `2.4.2` | codé en dur (App_Version.VERSION) | About, comparaison de versions |
| C-APP-03 | Build | texte | `source` (remplacé à la livraison) | codé en dur (BUILD_ID, BUILD_PROFILE "") | « source » désactive la vérification de mise à jour |
| C-APP-04 | Marqueur de classeur de données | nom caché | `Tracker_Data` | codé en dur (Dat_Store.DATA_MARKER) | reconnaissance d'un tracker |
| C-APP-05 | Suffixe et extension du fichier de données | texte | `-Tracker`, `.xlsx` | codé en dur (Set_Rules) | nom proposé `<Nom>-Tracker.xlsx` |
| C-APP-06 | Ordre des feuilles de vue | liste ordonnée | `Project Schedule, PN Level Schedule, Budget, Agenda, Gantt Chart, Milestones, Budget Variance` | codé en dur (Set_Rules.ViewSheetOrder) | onglets créés, vue d'ouverture = première |
| C-APP-07 | Version de schéma / schéma minimal de l'add-in | entiers | `23` / `23` | codé en dur (Dat_Schema.SCHEMA_VERSION, Dat_Migrations.MIN_ADDIN_SCHEMA) ; `tb_meta.schema_version`, `min_addin_schema` | compatibilité, lecture seule TOO_OLD |
| C-APP-08 | Dossier de sauvegarde avant conversion | nom de dossier | `_sauvegardes` (repli local `Tracker backups`) | codé en dur (Dat_Backup) | emplacement des copies de sécurité |
| C-APP-09 | Période du chien de garde | secondes / tics | `10` s, `3` tics | codé en dur (App_Main) | récupération après reset |
| C-APP-10 | Taille de la liste Undo | entier | `10` | codé en dur (Dom_Undo.MAX_GESTURES) | nombre de gestes annulables |
| C-APP-11 | Longueur max d'un libellé Undo | entier | `60` | codé en dur (Dom_Undo.MAX_LABEL) | troncature |
| C-APP-12 | Raccourci Undo | touche | `Ctrl+Z` (`"^z"`) sur feuilles Schedule seulement | codé en dur (App_Undo.UNDO_KEY) | annulation |
| C-APP-13 | Libellés des gestes Undo | table id→texte | « New Activity », « Edit Activity », « Close Activity », « Add Task », « Edit Task », « Tasks of Activity », « Select Date », « Edit PN Level », « New PN Level », « PN Level Suppliers », « Mass Update » | codé en dur (Dom_Undo.ControlGestureLabel) | info-bulle, menu, messages |
| C-APP-14 | Tables hors Undo | liste | `tb_log, tb_meta, tb_settings, tb_schedule_views, tb_schedule_baselines, tb_schedule_baseline_dates` | codé en dur (Dat_Store.UNJOURNALED_TABLES) | non annulables |
| C-APP-15 | Dépendances contrôlées par Undo | table parent→enfants | voir R-APP-25 | codé en dur (Dom_Undo.DependencySpecs) | refus d'annuler une création |
| C-APP-16 | Mot de passe de verrouillage Schedule | texte | `schedule` | codé en dur (App_ViewLock.LOCK_PASSWORD) | protection du fichier enregistré |
| C-APP-17 | Actions permises sur feuille verrouillée | drapeaux | filtrage, mise en forme colonnes, mise en forme lignes | codé en dur (App_ViewLock) | ce qu'un lecteur sans add-in peut faire |
| C-APP-18 | Fichier journal | chemin | `%TEMP%\Tracker-log.txt` (+ `.old`) | codé en dur (App_Log) | diagnostic |
| C-APP-19 | Taille max du journal | octets | `2000000` | codé en dur (MAX_FILE_BYTES) | rotation |
| C-APP-20 | Lignes max de `tb_log` | entier | `500` | codé en dur (MAX_TABLE_ROWS) | journal embarqué |
| C-APP-21 | Longueur max d'un message de journal | caractères | `2000` | codé en dur (MAX_MESSAGE_LENGTH) | troncature |
| C-APP-22 | Fenêtre Open Log | lignes / octets | `300` lignes, `65536` octets | codé en dur (TAIL_MAX_LINES, TAIL_MAX_BYTES) | extrait affiché |
| C-APP-23 | Mesure des durées | booléen | `False` | réglage `Tracker_Perf` (tb_settings ; Setup > Settings > Settings...) | lignes PERF au journal |
| C-APP-24 | Development Mode | booléen | `False` | réglage `Tracker_DeveloperMode` (tb_settings ; bascule Setup > Tracker) | feuilles de données et onglet Developer visibles |
| C-APP-25 | Seuils message long | entiers | question : `8` lignes ou `400` caractères ; boîte : `1000` caractères ; barre d'état : `250` | codé en dur (App_Errors) | choix boîte / fenêtre de rapport |
| C-APP-26 | Base des codes d'erreur | entier | `vbObjectError + 5000`, affiché « TRK+n » | codé en dur (App_Errors.ERR_BASE) | codes dans les messages |
| C-APP-27 | Fichier d'annonce de version | nom, clés | `Tracker.version.txt` : `version=`, `build=`, `schema_version=`, `min_addin_schema=` | fichier à côté de l'add-in | avis de nouvelle version |
| C-APP-28 | Période de vérification de version | minutes | `5` | codé en dur (App_Updates.CHECK_MINUTES) | fréquence |
| C-APP-29 | Taille max du fichier de version | octets | `4096` | codé en dur | lecture bornée |
| C-APP-30 | Fenêtre de livraison | plage horaire, préavis | 17:00–09:00, 2 jours de préavis | décision (ADR 0005 D4), hors code | exploitation |
| C-APP-31 | Délai de nouvelle tentative de redessin différé | secondes | `1` | codé en dur (App_SheetEvent.RETRY_SECONDS) | redessin après événement |
| C-APP-32 | Première colonne libre des vues fixes | colonnes | Variance `H` (8), Agenda `L` (12), Milestones `N` (14), Baseline Comparison `K` (11) | codé en dur (Dom_FreeZone) | frontière zone libre |
| C-APP-33 | Écart et noms de frontière des vues mobiles | largeur, noms | largeur `3` ; `Tracker_FreeZoneGap`, `Tracker_FreeZoneStart` ; mention taille 8, gris `#808080` | codé en dur (Rnd_Zone, Dom_FreeZone) | zone libre mobile |
| C-APP-34 | Texte de la mention de zone libre | texte | « Free area: your notes and calculations, kept by every refresh; it moves with the table » | codé en dur (Dom_FreeZone.MarkText) | ligne 1 de la zone |
| C-APP-35 | Limite de colonnes | entiers | feuille `16384` ; tableau min `3` ; Budget max `53` colonnes de montants | codé en dur | TRK+237 |
| C-APP-36 | Gel par défaut par vue | lignes / colonnes | Schedule : en-tête ligne 4 ; Budget : lignes 1–7 ; Milestones : lignes 1–6, colonnes A–B ; Agenda : lignes 1–6 ; Gantt : lignes 1–7, colonnes A–N ; part défilable ≥ moitié de la fenêtre | codé en dur (vues, ui-standard) ; dette `Tracker_FreezeOwed` | gel initial unique |
| C-APP-37 | Menu contextuel : profondeur, info | entiers | profondeur `4`, info `80` caractères | codé en dur (Rnd_Menu) | rendu des menus |
| C-APP-38 | Ordre des catégories de menu | liste | `Activity, Task, Transition, Part, Project, Budget, Baseline, Documents, Dates, View, Lists` | codé en dur (vues, architecture §2.3) | sous-menus |
| C-APP-39 | Structure du ruban | onglets, groupes, contrôles, libellés, info-bulles, tags | voir F-APP-38 | `ribbon/base.xml` | navigation et commandes |
| C-APP-40 | Mise à jour de données 1 | description | « Transition Project Request and FAIR Validation types, eSync Phase Template » (types `INIT_TRANSITION_REQUEST`, `SUBSTANTIATION_FAIR_VALIDATION` ; modèle de phases « eSync ») | codé en dur (Set_DataUpdates.Update1) | ajoute types et modèle manquants |
| C-APP-41 | Mise à jour de données 2 | description | « Stages follow eSync: Execution types move to Project Launch » (les cinq types livrés au stage `S03` passent à `S02` ; stage S03 retiré s'il n'est plus nommé et porte encore son nom livré) | codé en dur (Update2) | corrige les stages livrés |
| C-APP-42 | Mise à jour de données 3 | description | « Project stages written; activity types without stage get the delivered one » (cinq stages livrés si table vide) | codé en dur (Update3) | stages par défaut |
| C-APP-43 | Mise à jour de données 4 | description | « Currencies: USD (rate 1) and CAD (no rate) » | codé en dur (Update4) | devises livrées |
| C-APP-44 | Mise à jour de données 5 | description | « The revised eSync list: type names, Quote Received and NRE, eSync Phase Template » | codé en dur (Update5 → Set_ESyncUpdate) | liste eSync révisée |
| C-APP-45 | Mise à jour de données 6 | description | « Milestone Post-Gate C - Project Closing closes with SAP Parameters Change » | codé en dur (Update6) | Closing Activity du Milestone |
| C-APP-46 | Mise à jour de données 7 | description | « Document types: RFA apart from QN » (type `RFA` : nom `RFA`, Form Number vide, Scope `TRANSITION`, Phase `Executing`, Sort Order `535`, actif ; « QN / RFA » renommé « QN ») | codé en dur (Update7) | types de documents |
| C-APP-47 | Mise à jour de données 8 | description | « CRAM/CR Approval and Gate B Completion become project steps » | codé en dur (Update8 → Set_LevelUpdate) | changement de niveau |
| C-APP-48 | Mise à jour de données 9 | description | « Milestone Post-Gate C - Project Closing: a project Milestone without Closing Activity » | codé en dur (Update9) | Milestone sans activité de clôture |
| C-APP-49 | Mise à jour de données 10 | description | « Default task lists removed where still as delivered » | codé en dur (Update10) | vide les listes de tâches livrées non modifiées |
| C-APP-50 | Compteur des mises à jour | entier | dernier = `10` ; clé `data_update_done` | `tb_meta` ; codé en dur (LAST_DATA_UPDATE) | mises à jour en attente |
| C-APP-51 | Tables de travail (vidées par Reset) | liste | voir R-APP-51 | codé en dur (Set_Rules.WORK_TABLES) | Reset |
| C-APP-52 | Tables de référence (restaurables) | liste | voir R-APP-51 | codé en dur (Set_Rules.REFERENCE_TABLES) | Reset avec restauration |
| C-APP-53 | Tables système | liste | `tb_settings, tb_meta` | codé en dur (Set_Rules.SYSTEM_TABLES) | jamais vidées |
| C-APP-54 | Réglages oubliés par Reset | motifs de clés | voir R-APP-52 | codé en dur (Set_Rules.IsResetSettingKey, IsRestoreSettingKey) | Reset |
| C-APP-55 | Suffixe de la copie de démonstration | texte | ` - Demo` + `.xlsx` ; filtre « Excel Workbook (*.xlsx),*.xlsx » ; titre « Save the demo copy as » | codé en dur (Set_Maintenance) | nom proposé |
| C-APP-56 | Relations contrôlées par Verify | liste enfant\|colonne\|parent | voir R-APP-46 (30 relations) | codé en dur (Set_Rules.Relations) | intégrité référentielle |
| C-APP-57 | Bornes des rapports Verify | entiers | exemples `5`, problèmes `25`, notes `10` | codé en dur (Set_Verify) | longueur du rapport |
| C-APP-58 | Valeurs de repli des réparations | textes | devise `USD` ; modèle de Milestones `DEFAULT` ; rôles de sourcing `CURRENT`, `FUTURE` | codé en dur (Set_Repair) | Rebuild Workbook |
| C-APP-59 | Largeur de la fenêtre Restore Deleted | points | `560` | codé en dur (Set_Restore.FORM_WIDTH) | présentation |
| C-APP-60 | Préfixe des clés de réglage | texte | `Tracker_` ; séparateurs `\|` (clés) et `;` (prédécesseurs) | codé en dur (Set_Rules) | nommage |
| C-APP-61 | Familles de colonnes Schedule et couleur d'en-tête | 5 familles, couleur RGB | `Project, Part, Transition, Supplier, Computed` ; défaut unique `9851952` = RGB(48, 84, 150) = `#305496` | réglages `Tracker_ScheduleColor_<Family>` (Setup > Settings > Schedule Colors...) ; une couleur égale au défaut n'est pas stockée | en-têtes des colonnes fixes |
| C-APP-62 | Formats de couleur acceptés en saisie | texte | « R, G, B » (aussi « ; » ou espaces), `#RRGGBB`, ou nombre 0–16777215 | codé en dur (Set_Rules.TryParseColor) | saisie des couleurs |
| C-APP-63 | Palette du thème | couleurs RGB | navy (31,45,61) ; texte (55,58,64) ; atténué (92,102,106)/(89,89,89) ; groupe de lignes (226,232,240) ; sous-groupe (241,245,249) ; éditable (221,235,247) ; cumul sable (250,243,224) ; grille (190,195,200) ; en-tête de tâche (203,213,225) ; pêche (250,234,190) | codé en dur (thème, ui-standard) | apparence des vues ; « le bleu appartient à l'éditable » |
| C-APP-64 | Grille de page des vues | hauteurs, polices | ligne 1 titre 26 pt (Aptos gras navy 16/14) ; ligne 2 info 16 pt (Aptos 9 gris) ; ligne 3 espace 6 pt ; contenu ligne 4+, colonne A ; police Aptos | codé en dur (ui-standard) | apparence |
| C-APP-65 | Standard des fenêtres : couleurs | couleurs | bandeau `#7BA7BC` 24 pt, titre blanc gras Aptos Display ; fond blanc ; séparateur `#BEC3C8` ; bord de champ `#CCCCCC` ; champ verrouillé RGB(241,245,249) ; message bloquant rouge | codé en dur (frmHost, ui-standard §6) | apparence des fenêtres |
| C-APP-66 | Standard des fenêtres : tailles | points | polices 9.75 / 11.25 / 14.25 gras / 20.25 gras / 9 ; GAP 6 ; MARGIN 12 ; ROW_HEIGHT 18 ; LABEL_HEIGHT 12 ; pas de ligne 36 (24 sans libellé) ; bouton 114×24 (min 72) ; bouton date « ... » 24 ; largeur min 300 ; fenêtre max 646 × 960 | codé en dur (ui-standard §6, Frm_Form) | mise en page |
| C-APP-67 | Ajustement à l'écran | points | plancher 510 × 960 ; minimum 300 × 400 | codé en dur (Frm_Screen) | fenêtres défilables |
| C-APP-68 | Liste partagée | bornes | largeur 600–960 ; 24 lignes ; boutons Add, Edit, Activate, Deactivate, Action1, Action2, Delete, Close | codé en dur (frm_entity_manager) | listes |
| C-APP-69 | Calendrier | bornes | semaine commençant dimanche ; années de −2 à +10 ; format `yyyy-mm-dd` | codé en dur (frm_date_picker) | saisie des dates |
| C-APP-70 | Fenêtre de guide / assistant | points | guide 540 ou 780 de large, contenu 432 de haut ; assistant Add Parts Activities 900, 3 étapes | codé en dur (Frm_Guide, Frm_BatchWizard) | assistants |
| C-APP-71 | Noms des feuilles reconnues comme vues | liste | les 7 de C-APP-06 + `Baseline Comparison` | codé en dur (App_Ribbon) | visibilité des onglets, Refresh |
| C-APP-72 | Libellés du bouton Refresh | table | « Refresh Schedule / Agenda / Gantt / Milestones / Budget / Variance / Comparison », repli « Refresh » | codé en dur (App_Ribbon) | libellé dynamique |
| C-APP-73 | Paramètres Settings... cités par le ruban | réglages | couleurs d'en-tête par famille, colonnes fixes, seuils d'alerte de variance (montant 30 000, pourcentage 10), durées au journal | réglages tb_settings (fenêtre Settings... — sous-système Set_Settings) | divers |

## 4. Données

- **Classeur de données** : fichier `.xlsx` sans macro ; nom caché `Tracker_Data` ; tables `tb_*` chacune sur une feuille très cachée ; sept feuilles de vue visibles (+ `Baseline Comparison` créée à la demande) ; feuilles ajoutées par l'utilisateur conservées.
- **`tb_meta`** (Key, Value) : `schema_version`, `min_addin_schema`, `created_on`, `created_by`, `last_opened_by_version`, `last_opened_by_user`, `last_opened_on`, `migration_step_done`, `data_update_done`.
- **`tb_settings`** (Key, Value) : toutes les clés `Tracker_*` ; pour ce sous-système `Tracker_DeveloperMode`, `Tracker_Perf`, `Tracker_ScheduleColor_<Family>`, `Tracker_PredecessorsSeeded`. Environ 50 clés déclarées dans `schema/settings.yaml` (les autres appartiennent aux autres sous-systèmes).
- **`tb_log`** (Timestamp, Level, Source, Message) : 500 dernières lignes.
- **Noms cachés techniques** (état, pas des données métier) : `Tracker_Started`, `Tracker_SavedCalc`, `Tracker_UpdateNoticed`, `Tracker_FreezeOwed` (par feuille), `Tracker_FreeZoneGap`, `Tracker_FreeZoneStart` (par feuille), `Tracker_ScheduleToday`.
- **Liste Undo** : en mémoire seulement — par geste : libellé, liste de changements (SET : table, clé, colonne, avant, après ; ADD : table, clé).
- **Suppression logique** : colonnes `Deleted On` / `Deleted By` sur projets, pièces, PN Levels, activités, tâches (un horodatage commun par geste).
- **Fichiers externes** : `%TEMP%\Tracker-log.txt` (+ `.old`) ; `Tracker.version.txt` à côté de l'add-in ; sauvegardes `_sauvegardes\<nom> <yyyy-mm-dd hhmmss> schema<N>.<ext>` ; archives `archive\<Project Number>-<yyyy-mm-dd>.json`.
- **Classification des tables** : travail (24), référence (11), système (2) — listes en R-APP-51.

## 5. Points d'attention pour le portage

1. **Tout le ruban devient une navigation + barre d'actions contextuelle** : le modèle « identifiant d'action unique `<P>_<Action>` partagé par bouton, menu contextuel et raccourci » (R-APP-13, R-APP-32) est directement réutilisable comme registre de commandes ; l'état activé/coché/visible est calculé par fonctionnalité.
2. **Spécification déclarative des menus** (`category|caption|actionId|flags`, drapeaux W/C/E/O/X) : à porter comme configuration de menus contextuels.
3. **Une grande part du sous-système est de la plomberie Excel sans équivalent web** : chien de garde, récupération après reset VBA, garde écran/événements/calcul, App_Clip, verrouillage de feuille, différé de redessin pendant un événement, traduction locale des formules de mise en forme, Refresh Ribbon, Rebuild Interface. À ne pas porter tel quel ; garder seulement l'intention (ex. Refresh d'une vue).
4. **Multi-utilisateur** : le modèle actuel est « un classeur par équipe sur SharePoint synchronisé, un seul écrivain, les autres en lecture seule, enregistrement explicite, AutoSave coupé ». Le portage serveur doit décider d'un modèle de concurrence ; en POC mono-fichier, conserver au minimum la détection « données changées depuis la lecture » (R-APP-12) et un mode lecture seule généralisé (F-APP-02) avec raison affichée.
5. **Lecture seule transversale** : toute commande d'écriture doit savoir se griser et dire pourquoi ; tout formulaire d'édition a une disposition VIEW automatique.
6. **Undo** : exigences précises à reprendre — 10 gestes, par session, un geste = une commande, refus si les données ont changé ou si la création a reçu des enregistrements liés, retrait du geste refusé, pas de Redo, périmètre limité aujourd'hui aux feuilles Schedule (un portage peut l'étendre, mais doit au moins égaler). La taille (10) et les tables exclues sont des constantes à rendre configurables.
7. **Zone libre de l'utilisateur** (notes/formules à droite de chaque vue, conservées et mobiles) : fonctionnalité visible sans équivalent naturel en web ; prévoir des colonnes personnelles/notes par vue ou l'assumer comme écart.
8. **Filtres et volets de l'utilisateur conservés** entre rafraîchissements, gel par défaut appliqué une seule fois : à traduire en préférences d'affichage persistantes par vue.
9. **Versionnement des données** : deux mécanismes distincts à conserver — (a) migrations de structure avec sauvegarde préalable et compatibilité `schema_version` / `min_addin_schema` (quatre verdicts) ; (b) registre de mises à jour de DONNÉES LIVRÉES numérotées, idempotentes, qui n'écrasent jamais une valeur modifiée par l'équipe. Dans une application générique, le contenu des dix mises à jour (types eSync, stages S02/S03, devises USD/CAD, type de document RFA, Milestone Post-Gate C…) relève de gabarits/configurations livrés, mais le mécanisme « n'ajoute que le manquant, ne corrige que ce qui est encore à la valeur livrée » doit exister.
10. **Pas de commande de restauration depuis une sauvegarde** : « Restore » dans l'outil = restauration d'éléments supprimés logiquement (R-APP-53 à 56). La sauvegarde n'est qu'un fichier copié avant conversion. Le portage doit fournir export/import complet (JSON) pour égaler.
11. **Reset Workbook Data** ne détruit jamais le fichier de travail : il crée une COPIE vidée. Porter comme « dupliquer l'espace de travail en gabarit vide », avec le choix garder/restaurer les référentiels et la liste des réglages oubliés.
12. **Verify** : contrôle d'intégrité (structure, clés dupliquées/vides, 30 relations, marqueurs) à reprendre comme diagnostic ; la liste des relations doit dériver du modèle de données configuré.
13. **Réparations v1** (R-APP-42) : propres à l'historique des fichiers v1 ; utiles seulement à un import de données existantes, à l'exception des valeurs de repli (devise USD, modèle DEFAULT, Is Active par défaut vrai) qui sont des règles par défaut à rendre configurables.
14. **Journal** : fichier local + table embarquée bornée ; prévoir un journal applicatif consultable (Open Log) avec copie du texte, niveaux, et neutralisation des débuts de ligne `= + - @` si export tableur.
15. **Messages** : textes anglais précis et ton normalisé ; trois canaux (note discrète, boîte, fenêtre de rapport copiable). Les textes cités verbatim ici sont à internationaliser.
16. **Écarts docs / code relevés** : `docs/ui-standard.md` annonce 33 fenêtres (frmHost + 32) et « four » onglets contextuels, alors que `src/forms/ui` contient 29 fenêtres (dont 2 retirées) et que `ribbon/base.xml` définit 6 onglets contextuels ; ui-standard §4 liste pour l'onglet Budget les groupes « Entries, Forecast, Baseline, Tools » alors que le XML a View, Entries, Baseline, Tools (pas de groupe Forecast) ; l'en-tête de `Set_Ribbon.bas` et un commentaire du XML citent un groupe Backstage « More Commands » et placent Import Tracker v1 / Demo Workbook dans le Backstage, alors que le Backstage ne contient que New Data Workbook, Settings..., Open Log, About ; ui-standard donne des couleurs d'en-tête distinctes par famille Schedule (Project RGB(48,84,150), Part RGB(56,118,29), PN Level RGB(197,90,17), Supplier RGB(112,48,160), Computed RGB(89,89,89)) alors que le code livre une couleur unique `#305496` pour toutes (V-266) ; un bloc de code d'`architecture.md` montre `MIN_ADDIN_SCHEMA = 18` alors que le code a 23 ; l'en-tête de Set_Maintenance dit « six sheets » pour sept feuilles de vue ; le libellé du ruban est « Development Mode » alors que les messages disent « Developer mode ». Le code fait foi.
17. **Fenêtres** : 27 formulaires actifs + composants génériques ; le standard (une confirmation par défaut, copie de travail, refus qui rouvre la saisie, valeur hors liste conservée) est à reprendre comme règles UX transversales.
18. **Development Mode / Show Data Sheets** : équivalent web = vue « données brutes » réservée à un rôle administrateur, avec l'avertissement que l'édition manuelle contourne tous les contrôles.

## 6. Non couvert

- `src/render/Rnd_Filter.bas`, `Rnd_Grid.bas`, `Rnd_Menu.bas`, `Rnd_Rules.bas`, `Rnd_Zone.bas` : en-têtes, constantes, signatures publiques et quelques procédures lus (FreezeDefault, FreezeAt, FirstFreeColumn, NoRoomMessage) ; pas lus en entier.
- `src/forms/ui/*.frm` (29), `src/forms/frmHost.frm`, `src/forms/Frm_*.bas` et `Frm_*.cls` : seuls les commentaires d'en-tête ont été lus ; les champs listés en F-APP-40 viennent de ces en-têtes et de `docs/architecture.md` §2.4, pas d'une lecture champ par champ (les champs détaillés de chaque formulaire métier relèvent des inventaires de leurs sous-systèmes). Les `.frx` ne sont pas lisibles.
- `src/features/setup/Set_DataUpdates.bas` : lu sauf la fin des règles pures (MissingCodes, NameTakenBy, HasName). Le détail des mises à jour 5, 6, 8, 9 est dans `Set_ESyncUpdate.bas` et `Set_LevelUpdate.bas`, non lus (hors périmètre).
- `src/features/setup/Set_Demo.bas` : en-tête et CreateDemo lus ; les valeurs exactes des données d'exemple (noms, numéros) non relevées.
- `src/features/setup/Set_Rules.bas` : lu presque en entier (hors périmètre nominal, utilisé pour confirmer les constantes).
- `src/app/App_EventScope.cls` : non lu (40 lignes, compteur d'événements décrit par App_SheetEvent).
- `docs/architecture.md` : lus §2 (couches app, render, forms, ribbon, extraits données) et §5 ; le reste non lu. `docs/creer-un-formulaire.md` non lu.
- Couche données (`Dat_Store`, `Dat_Migrations`, `Dat_Install`, `Dat_Backup`, `Dat_Editors`) : seulement des extraits (messages, constantes) ; le texte exact du message de co-édition (`Dat_Editors.CoEditingMessage`) et le détail des étapes de conversion ne sont pas relevés ici.
- `schema/settings.yaml` : seulement les clés de ce sous-système (grep) ; `Set_Settings.bas` (fenêtre Settings...), `Set_Currencies.bas`, `Set_Catalog.bas`, `Set_Guide*.bas`, `Set_Import.bas`, `Set_Archive*.bas` non lus (autres sous-systèmes).
- Le gel par défaut exact de chaque vue (C-APP-36) vient de `docs/ui-standard.md`, non confirmé dans le code de chaque vue.
- Aucun test exécuté ; `src/tests` non consulté.
