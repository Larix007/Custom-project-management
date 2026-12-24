# Référentiels et assistant de configuration (CFG)

## 1. Fonctionnalités

### F-CFG-01 — Fenêtres de liste « All … » des référentiels
- **Déclencheur** : *Home > Data > Projects / Parts / Suppliers / Employees / Activity Types > « All … »* ; *Setup > Referentials > Roles...* et *Role Assignments...*.
- **Ce que fait l'utilisateur** : filtre la liste (zone de filtre + compteur « N item(s) » / « N / M item(s) »), sélectionne une ou plusieurs lignes, puis Add, Edit (Entrée ou double-clic), Delete, Activate/Deactivate, Move Up / Move Down, ou le bouton propre à la liste (Open Budget pour les projets).
- **Résultat** : ouvre la fiche de l'élément ou applique le geste à toute la sélection ; la liste est relue et la vue active rafraîchie. Colonnes : Projects (Project Number, Project Name, eCAR, IO, Comments) ; Parts (Part Number, Description, Status, Comments) ; Suppliers (Supplier Number, Supplier Name, Country, Status, Comments) ; Employees (Employee Number, Last Name, First Name, Email, Department, Active) ; Activity Types (Code, Name, Level, Predecessors, Lead Time, Active, Stage, Used) ; Roles (Role Code, Role Name, Role Scope, Active) ; Role Assignments (Project Number, PN Level, Role Code, Employee Number, Primary).
- **Sources** : Ref_Main.bas, Ref_Manager.bas, referentials/README.md.

### F-CFG-02 — Fiche projet (création et modification)
- **Déclencheur** : *Home > Data > Projects > Add...* ou Edit dans « All Projects... » ; aussi depuis l'assistant (Edit..., « Add more details now »).
- **Ce que fait l'utilisateur** : remplit les onglets General, Finance, Comments & References (Project Number, Project Name, Project Type, Project Status, Project Phase, GWT Gate Status, Budget Currency, Milestone Template, Phase Template + case « Create the missing activities now », références documentaires Add / Details / Open).
- **Résultat** : projet créé ou mis à jour dans `tb_projects` ; le nom renommé est recopié sur les PN Levels et les activités ; le Phase Template choisi peut être appliqué immédiatement (rapport « Phase Template Applied ») ; entrées d'annulation « New Project », « Edit Project », « Change Templates ».
- **Sources** : Ref_Projects.bas.

### F-CFG-03 — Suppression d'un projet (avec cascade)
- **Déclencheur** : Delete dans « All Projects... » (un seul projet à la fois).
- **Ce que fait l'utilisateur** : confirme une question unique qui compte les PN Levels, activités et tâches emportés.
- **Résultat** : suppression logique (« Deleted On » / « Deleted By », même tampon) du projet, de ses PN Levels, activités et tâches vivants ; message « Project <n> deleted: Setup > Restore Deleted... brings it back. » ; Schedule et vue active rafraîchis.
- **Sources** : Ref_Projects.bas, Ref_Manager.bas.

### F-CFG-04 — Open Budget...
- **Déclencheur** : *Home > Data > Open Budget...* ou bouton Open Budget de « All Projects... ».
- **Ce que fait l'utilisateur** : sélectionne une ligne d'un projet (Schedule, Gantt, table Projects).
- **Résultat** : le projet de la ligne active est écrit dans le réglage `Tracker_BudgetProject` et la feuille Budget est reconstruite sur ce projet ; refus si aucune ligne de projet n'est sélectionnée.
- **Sources** : Ref_Projects.bas, Ref_Main.bas.

### F-CFG-05 — Fiche Part
- **Déclencheur** : *Home > Data > Parts > Add...* / Edit dans « All Parts... » ; formulaire rapide et collage de liste dans l'assistant.
- **Ce que fait l'utilisateur** : saisit Part Number, Part Description, Status (Active / Inactive), Comments.
- **Résultat** : ligne de `tb_parts` créée ou modifiée ; notes « Part created. » / « Part updated. ».
- **Sources** : Ref_Parties.bas.

### F-CFG-06 — Suppression de Parts
- **Déclencheur** : Delete dans « All Parts... » (sélection multiple).
- **Ce que fait l'utilisateur** : confirme « Delete the N selected part row(s)? » (« Nothing is erased: Setup > Restore Deleted... brings each of them back. »).
- **Résultat** : suppression logique de chaque part non citée par un PN Level vivant ; les refus sont listés (« N deleted; failures: … »).
- **Sources** : Ref_Parties.bas, Ref_Manager.bas.

### F-CFG-07 — Fiche Supplier et désactivation
- **Déclencheur** : *Home > Data > Suppliers > Add...* / « All Suppliers... » (Edit, Deactivate/Activate) ; « New supplier... » dans l'assistant.
- **Ce que fait l'utilisateur** : saisit Supplier Number, Supplier Name, Country, Status, Comments ; ou bascule le statut de la sélection.
- **Résultat** : ligne de `tb_suppliers` ; un fournisseur ne se supprime jamais, il se désactive ; le renommage est recopié sur les lignes de sourcing et les PN Levels.
- **Sources** : Ref_Parties.bas, Ref_Main.bas.

### F-CFG-08 — Fiche Employee et désactivation
- **Déclencheur** : *Home > Data > Employees > Add...* / « All Employees... ».
- **Ce que fait l'utilisateur** : saisit Employee Number (facultatif), First Name, Last Name, Email, Department, case Active, Comments ; ou Activate/Deactivate sur la sélection.
- **Résultat** : ligne de `tb_employees` (identité = Employee ID généré) ; le changement de numéro est recopié dans `tb_assignments.Employee Number`.
- **Sources** : Ref_Parties.bas.

### F-CFG-09 — Rôles
- **Déclencheur** : *Setup > Referentials > Roles...*.
- **Ce que fait l'utilisateur** : Add / Edit (Role Code, Role Name, Role Scope, Active), Activate/Deactivate, Move Up / Move Down.
- **Résultat** : `tb_roles` mis à jour ; l'ordre (Sort Order) règle l'ordre d'affichage des rôles.
- **Sources** : Ref_Roles.bas, Ref_Main.bas.

### F-CFG-10 — Affectations de rôles (Role Assignments)
- **Déclencheur** : *Setup > Referentials > Role Assignments...*.
- **Ce que fait l'utilisateur** : Add / Edit (Project, PN Level facultatif, Role, Employee, « Primary holder », Comments), Delete.
- **Résultat** : ligne de `tb_assignments` ; un seul titulaire principal par (projet, PN Level, rôle), maintenu automatiquement ; la suppression d'une affectation efface réellement la ligne.
- **Sources** : Ref_Roles.bas.

### F-CFG-11 — Value Lists
- **Déclencheur** : *Setup > Referentials > Value Lists...*.
- **Ce que fait l'utilisateur** : choisit la liste (« Project Types », « Substantiation Types »), ajoute une valeur, active/désactive, réordonne ; OK ou Cancel.
- **Résultat** : à OK seulement, chaque liste modifiée est vérifiée puis réécrite dans `tb_value_lists` (ordre et Is Active) ; aucune valeur n'est jamais renommée ni retirée.
- **Sources** : Ref_ValueLists.bas, Dom_Rules.bas.

### F-CFG-12 — Fiche Activity Type (catalogue)
- **Déclencheur** : *Home > Data > Activity Types > Add...* / « All Activity Types... » ; aussi pré-remplie depuis l'import ECE.
- **Ce que fait l'utilisateur** : saisit Name, Default Status, Default Lead Time, Active, Level, Predecessors (deux listes catalogue / retenus, « Add > » / « < Remove »), Stage, Default Expense Category, Default Budget Type. Le Code est en lecture seule (« (formed from the name on Save) »).
- **Résultat** : type créé (code dérivé du nom, placé après le dernier type de son stage) ou modifié ; un renommage est propagé aux activités, lignes de budget, corrections et lignes ECE ; note « Activity type saved, code X. ».
- **Sources** : Ref_Catalog.bas, Dom_Rules.bas.

### F-CFG-13 — Ordre et activation des Activity Types
- **Déclencheur** : Move Up / Move Down, Activate / Deactivate dans « All Activity Types... ».
- **Ce que fait l'utilisateur** : déplace un type dans tout le catalogue (boutons grisés en tête/fin et quand le filtre masque des lignes) ou bascule l'état de la sélection sans confirmation.
- **Résultat** : Sort Order échangé avec le voisin (renumérotation 10, 20, 30… si des ordres sont vides ou en double) ; rapport « N of M selected row(s) changed. Not changed: … ».
- **Sources** : Ref_Main.bas, Ref_Manager.bas, Ref_Catalog.bas.

### F-CFG-14 — Changement de niveau d'un Activity Type (Project ↔ PN Level)
- **Déclencheur** : enregistrement de la fiche d'un type dont le Level change, ou dont des activités sont restées sur l'autre niveau.
- **Ce que fait l'utilisateur** : lit la fenêtre « Change of level » (faits, mémo par projet « Project by project, what Convert does (read only) ») et choisit « Convert the activities (recommended) », « Delete the activities », « Leave them as they are » (seulement si le niveau ne change pas) ou Cancel ; bouton OK libellé « Save the type ».
- **Résultat** : conversion projet par projet (fusion ou éclatement) avec contrôle des totaux au cent, ou suppression logique des activités de l'ancien niveau, puis rapport « Change of level » ; non annulable par Undo.
- **Sources** : Ref_LevelConvert.bas, Ref_LevelStage.bas, Ref_LevelPast.bas, Ref_LevelWrite.bas, Dom_LevelConvert.bas, Dom_LevelChange.bas.

### F-CFG-15 — Project Stages
- **Déclencheur** : *Home > Data > Project Stages*.
- **Ce que fait l'utilisateur** : sur une copie de travail : Add, Remove, Move Up / Move Down, Apply, nom, couleur (pastille / sélecteur), case On Transitions, Restore Defaults ; OK.
- **Résultat** : `tb_project_stages` réécrite en entier ; « Project stages saved. » ; un stage retiré laisse ses types sans stage.
- **Sources** : Ref_Stages.bas, Dom_Rules.bas.

### F-CFG-16 — Restore Default Stages
- **Déclencheur** : *Setup > Referentials > Restore Default Stages*.
- **Ce que fait l'utilisateur** : confirme « Put back the five default project stages? … The activity types keep the stage they name: a stage that goes leaves them without one. ».
- **Résultat** : les cinq stages livrés remplacent la liste.
- **Sources** : Ref_Stages.bas.

### F-CFG-17 — Milestone Templates
- **Déclencheur** : *Home > Data > Milestone Templates*.
- **Ce que fait l'utilisateur** : sur une copie de travail : New From Catalogue, New Empty, Duplicate, Rename, Delete, Assign To Projects, Edit Milestones... ; OK.
- **Résultat** : `tb_milestone_templates` et `tb_milestone_template_milestones` réécrites en un seul commit ; « Milestone templates saved. ».
- **Sources** : Ref_Gates.bas, Dom_Rules.bas.

### F-CFG-18 — Edit Milestones... (Milestones d'un template)
- **Déclencheur** : bouton Edit Milestones... de la fenêtre Milestone Templates.
- **Ce que fait l'utilisateur** : pour chaque Milestone : nom, Level (Project / PN Level), Closing Activity (parmi les types requis actifs du niveau), types requis cochés (types actifs du niveau, affichés avec leur stage), ordre.
- **Résultat** : la liste des Milestones du template est gardée dans la copie de travail (écrite au OK de la fenêtre parente).
- **Sources** : Ref_Gates.bas.

### F-CFG-19 — Assign To Projects (Milestone Template)
- **Déclencheur** : bouton Assign To Projects de la fenêtre Milestone Templates.
- **Ce que fait l'utilisateur** : sélectionne un template.
- **Résultat** : au OK, chaque projet vivant sans template reçoit celui-ci (« N project(s) now follow '…'. »).
- **Sources** : Ref_Gates.bas.

### F-CFG-20 — Phase Templates
- **Déclencheur** : *Home > Data > Phase Templates* (colonnes Phase Template, Id, Activities, Projects).
- **Ce que fait l'utilisateur** : Add (« Start From » : Empty / « Copy of <name> » ; nom facultatif), Edit, Delete, « Assign To Project... », « Apply To Project... ».
- **Résultat** : template créé (id PTPL-NN), supprimé avec ses items (les activités déjà créées restent), suivi par un projet (rien créé) ou appliqué (activités manquantes créées, rapport « Phase Template Applied »).
- **Sources** : Ref_Phases.bas.

### F-CFG-21 — Template Activities (items d'un Phase Template)
- **Déclencheur** : Edit dans Phase Templates (colonnes Phase, Activity Type, Code, Level, Substantiation Types, Lead Time, Predecessors, Tasks).
- **Ce que fait l'utilisateur** : Add (« Add Activities » → « Add Selected »), Edit (« Template Activity » : Lead Time, Predecessors, Substantiation Types, Tasks), Delete, « Rename Template... ».
- **Résultat** : lignes de `tb_phase_template_items` ; une valeur égale au défaut du type est stockée vide (= suit le défaut courant du type).
- **Sources** : Ref_PhaseItems.bas.

### F-CFG-22 — Données de référence livrées (catalogue)
- **Déclencheur** : *Setup > Data Workbook > New Data Workbook*, *Rebuild Workbook*, *Demo Workbook*, option « restore delivered reference data » de *Reset Workbook Data...*.
- **Ce que fait l'utilisateur** : rien de plus.
- **Résultat** : insertion (jamais de mise à jour) des 76 Activity Types et 23 rôles livrés, chaînage initial des prédécesseurs (une fois par classeur), renumérotation des ordres en double ; les stages et le Phase Template eSync sont posés par les data updates ; listes de valeurs et template DEFAULT sont semés par leur propriétaire à la première ouverture.
- **Sources** : Set_Catalog.bas, Set_Rules.bas, docs/monter-un-classeur.md.

### F-CFG-23 — Tracker Settings
- **Déclencheur** : *Setup > Settings > Settings...* (aussi *File > Tracker > More Commands > Settings*).
- **Ce que fait l'utilisateur** : coche « Log the timings », saisit « Alert amount » et « Alert % of forecast ».
- **Résultat** : `Tracker_Perf`, `Tracker_VarianceAlertAmount`, `Tracker_VarianceAlertPercent` écrits dans `tb_settings` ; Budget Variance reconstruite si un seuil a changé.
- **Sources** : Set_Settings.bas.

### F-CFG-24 — Schedule Colors...
- **Déclencheur** : *Setup > Settings > Schedule Colors...* ; aussi depuis le menu d'en-tête du Schedule (ouvert sur la famille visée).
- **Ce que fait l'utilisateur** : choisit une couleur d'en-tête par famille de colonnes (Project, Part, Transition, Supplier, Computed).
- **Résultat** : `Tracker_ScheduleColor_<Family>` écrit (vide si égal au défaut) ; le Schedule affiché est redessiné.
- **Sources** : Set_Settings.bas, Set_Rules.bas.

### F-CFG-25 — Assistant Getting Started : fenêtre et navigation
- **Déclencheur** : *Setup > Data Workbook > Getting Started...* ; proposé à la fin de New Data Workbook (« Start the Getting Started guide? It walks you through your first project, step by step. »).
- **Ce que fait l'utilisateur** : avance avec Next (« Start > », « Next > », « Next: <step> > », « Skip, enter by hand > »), recule avec « < Back », ferme (« Not now », « Close guide », « Close », X, Esc). Barre d'étapes : Start, Projects, Parts, PN Levels, Suppliers, Templates, ECE, Dates, Ready.
- **Résultat** : fenêtre non modale (« Getting Started »), une seule à la fois, liée au classeur ; rien n'est annulé à la fermeture, tout ce qui a été créé reste ; le Schedule affiché est redessiné une fois à la fermeture si quelque chose a changé.
- **Sources** : Set_Guide.bas, Set_GuideDriver.bas, Dom_Guide.bas, Dom_GuideWindow.bas.

### F-CFG-26 — Assistant : Welcome
- **Déclencheur** : première page, seulement si le tracker n'a aucun projet vivant.
- **Ce que fait l'utilisateur** : lit « Let's set up your first project » et les 7 points (projet, parts, PN Levels, suppliers, templates, ECE, dates) ; « Start > » ou « Not now ».
- **Résultat** : passe à Source ; n'écrit rien.
- **Sources** : Dom_Guide.bas, Set_Guide.bas.

### F-CFG-27 — Assistant : Source
- **Déclencheur** : après Welcome, ou première page si un projet existe ; aussi « Add another project » de Ready.
- **Ce que fait l'utilisateur** : répond à « Do you have a WATS report for your project? » : « Yes, I have a WATS report (or can download one) », « No, I'll enter my project by hand », « I'm not sure ».
- **Résultat** : Yes → page WATS report ; les deux autres → Projects. N'écrit rien (le choix est gardé pour la session).
- **Sources** : Dom_Guide.bas, Set_Guide.bas.

### F-CFG-28 — Assistant : WATS report
- **Déclencheur** : source « WATS ».
- **Ce que fait l'utilisateur** : « Open WATS report » (navigateur), filtre et exporte en Excel, puis « Import from WATS... ».
- **Résultat** : l'import WATS habituel crée projets, parts et PN Levels ; la page affiche « Imported: N project(s), N part(s), N PN Level(s). » et le nombre de PN Levels sans Substantiation Type ; Next devient « Next: Projects > ».
- **Sources** : Set_GuideWats.bas, Dom_Guide.bas (dépendance : import WATS, Imp_Wats).

### F-CFG-29 — Assistant : Step 1 — Projects
- **Déclencheur** : page Projects.
- **Ce que fait l'utilisateur** : « Add project... » (formulaire rapide « New Project » : Project Number, Project Name, Project Type, Status, case « Add more details now (dates, budget, team, comments) »), « Edit... », « Remove... ».
- **Résultat** : projet créé par les règles de la fiche complète (F-CFG-02) ; fenêtre « Saved » ; liste : Project Number, Project Name, Project Type, Phase Template, Milestone Template.
- **Sources** : Set_Guide.bas, Dom_Guide.bas, Ref_Projects.bas.

### F-CFG-30 — Assistant : Step 2 — Parts
- **Déclencheur** : page Parts.
- **Ce que fait l'utilisateur** : « Add part... » (« New Part » : Part Number, Part Description, « Add more details now (status, comments) »), « Paste a list... » (une part par ligne), « Edit... », « Remove... ».
- **Résultat** : parts créées (Status Active) ; rapport de collage « Created / Skipped / Not read ».
- **Sources** : Set_Guide.bas, Dom_Guide.bas, Ref_Parties.bas.

### F-CFG-31 — Assistant : Step 3 — PN Levels
- **Déclencheur** : page PN Levels.
- **Ce que fait l'utilisateur** : 1) choisit un projet (liste Project, Project Name, PN Levels) ; 2) à gauche, sélectionne des PN Levels du projet et « Set type » (Substantiation Type), « Edit... », « Remove... » ; 3) à droite, sélectionne des « Parts in no project » avec leur type et « Add ».
- **Résultat** : PN Levels créés sans formulaire (avec leurs activités selon les règles du Schedule) ; types écrits en un geste annulable ; avec un seul projet, les nouvelles parts reçoivent leur PN Level automatiquement à l'ouverture de la page.
- **Sources** : Set_GuideLevels.bas, Set_GuideLevelTypes.bas, Dom_GuideLevels.bas.

### F-CFG-32 — Assistant : Step 4 — Suppliers (optional)
- **Déclencheur** : page Suppliers (liste PN Level, Current, Future).
- **Ce que fait l'utilisateur** : sélectionne un ou plusieurs PN Levels (tous projets), « Set suppliers... » : jusqu'à 3 fournisseurs par rôle (Current, Future) avec leur part en % ; « New supplier... » (number, name, « Use it as »).
- **Résultat** : lignes de `tb_sourcing` et façade de `tb_transition` écrites en un commit ; résumé « Suppliers set for … ».
- **Sources** : Set_GuideSuppliers.bas, Dom_GuideSuppliers.bas (dépendance : Sch_SourcingRoles, Dom_Sourcing).

### F-CFG-33 — Assistant : Step 5 — Templates and activities
- **Déclencheur** : page Templates (liste Project, Phase template, Milestone template, Activities).
- **Ce que fait l'utilisateur** : « Change templates... » (formulaire « Templates of <project> » : « Phase template (activities) », « Milestone template (Gates) »), lit l'aperçu du projet, puis « Create for <Project Number> » ou « Create for all N projects ».
- **Résultat** : templates du projet enregistrés ; activités manquantes créées depuis le Phase Template (eSync donné à un projet qui n'en suit aucun) ; rapport et résumé ; jamais de modification d'une activité existante.
- **Sources** : Set_GuideTemplates.bas, Set_GuideLevels.bas, Dom_GuideTemplates.bas, Dom_GuideLevels.bas.

### F-CFG-34 — Assistant : Step 6 — ECE estimate (optional)
- **Déclencheur** : page ECE (liste Project, ECE file, Rows, Estimated cost, Imported On).
- **Ce que fait l'utilisateur** : sélectionne un projet puis « Import ECE... », ou la ligne d'un fichier puis « Edit ECE... ».
- **Résultat** : l'import ECE habituel s'ouvre sur ce projet ; une ligne résume le fichier changé (« ECE estimate imported for … »).
- **Sources** : Set_GuideEce.bas, Dom_GuideEce.bas, Dom_GuideMap.bas (dépendance : Imp_Ece).

### F-CFG-35 — Assistant : Step 7 — Dates and lead times
- **Déclencheur** : page Dates (liste Project, Activities, Start date ; sous la liste, lead times du projet : Activity, Lead time (days), After).
- **Ce que fait l'utilisateur** : sélectionne un ou plusieurs types et « Edit lead time... » ; « Set a start date... » (activité d'ancrage + sa date, puis aperçu et question).
- **Résultat** : lead times des activités ouvertes de ce projet seulement ; dates calculées depuis l'ancre par les lead times et prédécesseurs ; résumés.
- **Sources** : Set_GuideDates.bas, Dom_GuideDates.bas (dépendance : Sch_Dates, Dom_Cpm).

### F-CFG-36 — Assistant : Ready
- **Déclencheur** : dernière page (« Your Schedule is ready »).
- **Ce que fait l'utilisateur** : lit le résumé et « What is left: », puis « Open Project Schedule », « Open PN Level Schedule », « Add another project » ou « Close ».
- **Résultat** : ferme l'assistant et affiche la feuille demandée, ou repart à Source.
- **Sources** : Set_GuideDates.bas, Dom_GuideDates.bas, Dom_Guide.bas.

### F-CFG-37 — Assistant : Search et Show New / All
- **Déclencheur** : au-dessus de la liste des pages Projects, Parts, PN Levels, Suppliers, Templates, ECE, Dates.
- **Ce que fait l'utilisateur** : tape une recherche (« Search: ») ; choisit « New (n) » ou « All (n) » (« Show: »).
- **Résultat** : la liste est filtrée dans la fenêtre ; New = ce que cette session de l'assistant a créé.
- **Sources** : Dom_GuideLists.bas, Set_GuideLists.bas.

### F-CFG-38 — Assistant : Remove...
- **Déclencheur** : bouton « Remove... » des pages Projects, Parts, PN Levels.
- **Ce que fait l'utilisateur** : sélectionne un élément créé dans cette session et confirme la question (« Remove project X? … »).
- **Résultat** : l'élément est EFFACÉ avec ce qui a été créé avec lui (numéro de nouveau libre), ou marqué supprimé si quelque chose d'extérieur à l'assistant en dépend ; toutes les vues sont redessinées à la fermeture.
- **Sources** : Set_GuideLists.bas, Dom_GuideLists.bas.

### F-CFG-39 — Assistant : fenêtre Saved
- **Déclencheur** : après chaque création par formulaire rapide ou liste collée.
- **Ce que fait l'utilisateur** : « Add another project / part / PN Level », « Paste another list », ou « Next step: <step> > » ; Esc / X restent sur la page.
- **Résultat** : rouvre le formulaire rapide vide, ou avance d'une page.
- **Sources** : Set_Guide.bas, Dom_Guide.bas.

### F-CFG-40 — Demo Workbook
- **Déclencheur** : *Setup > Data Workbook > Demo Workbook*.
- **Ce que fait l'utilisateur** : rien (le classeur n'est pas enregistré).
- **Résultat** : nouveau classeur avec catalogue, data updates et données fictives (2 projets, 4 parts, 3 suppliers, 4 PN Levels et leurs lignes de sourcing, 3 employés, 12 activités, un coût sur 2 activités, un brouillon de baseline) ; rapport « Demo workbook created: … ».
- **Sources** : Set_Demo.bas, docs/monter-un-classeur.md.

### F-CFG-41 — Data update 8 (CRAM/CR Approval et Gate B Completion deviennent des étapes projet)
- **Déclencheur** : automatique, à la première ouverture en écriture d'un tracker antérieur (géré par Set_DataUpdates) ; rejoué par Restore Deleted pour les activités qui reviennent.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : pour chaque projet, les activités PN Level de ces deux types sont supprimées logiquement (Deleted By « Tracker data update 8 (<user>) ») et UNE activité projet par type est créée ; leurs lignes de budget ACTUAL/BASELINE suivent et sont additionnées.
- **Sources** : Set_LevelUpdate.bas, Set_LevelBudget.bas.

### F-CFG-42 — Monter un classeur de données (parcours documenté)
- **Déclencheur** : *File > Tracker > New Data Workbook* puis, au besoin, *Setup > Data Workbook > Import Tracker v1*, *Setup > Tracker > Verify Installation*, *Rebuild Workbook*, *Demo Workbook*, *Reset Workbook Data...*, *Setup > Documents > Document Root...*.
- **Ce que fait l'utilisateur** : crée le classeur vide, l'enregistre sous `<Name>-Tracker.xlsx`, importe éventuellement un v1, vérifie, reconstruit.
- **Résultat** : feuilles, tables `tb_*`, nom caché `Tracker_Data`, `tb_meta`, 7 vues et données de référence livrées ; Rebuild est idempotent ; Reset travaille sur une copie vidée (garder / restaurer les données livrées / annuler).
- **Sources** : docs/monter-un-classeur.md, Set_Rules.bas (dépendance : Set_Workbook, Set_Import, Set_Verify, Set_Maintenance — autre sous-système).

## 2. Règles et logique métier

### R-CFG-01 — Clés de comparaison des textes
- `NormalizeCode` : majuscules, tous les espaces retirés (codes, numéros, clés). `NormalizeKey` : majuscules, rogné, espaces internes gardés.
- `ValueKey` (valeurs de listes) : majuscules sans espaces, tirets ni soulignés (« MD-CRAM » = « md cram »).
- `SameNumber` : deux numéros sont égaux aussi quand l'un est l'autre privé de ses zéros de tête (chiffres seulement).
- `ToBool` : lit TRUE/FALSE, 1/0, Yes/No, Vrai/Faux, Oui/Non ; toute autre valeur, cellule vide comprise, rend la valeur par défaut (un `Is Active` vide d'un type ou d'un employé = actif).
- **Sources** : Dom_Text.bas: NormalizeCode, ToBool, IsLostLeadingZero ; Dom_Rules.bas: ValueKey, SameNumber.

### R-CFG-02 — Lecture des nombres saisis
- Accepte point ou virgule décimale, groupes de milliers ; « 12,000 » (1 à 3 chiffres ne commençant pas par 0, une virgule, exactement 3 chiffres) est AMBIGU et refusé, jamais interprété.
- Saisie de formulaire : « $ » et espaces de milliers (normal, insécable, fine insécable) retirés ; un espace n'est accepté qu'entre groupes de milliers.
- **Sources** : Dom_Text.bas: TryParseNumber, IsAmbiguousNumber, TryParseInput.

### R-CFG-03 — Unicité et immuabilité des numéros
- Project Number, Part Number, Supplier Number : requis, uniques y compris parmi les éléments supprimés logiquement (un élément supprimé garde son numéro), jamais modifiables après création. Les Part Numbers sont du texte et gardent leurs zéros de tête.
- Refus : « A project with Project Number '<n>' already exists. », « - Part Number already exists: <n>. », « - Supplier Number already exists. ».
- **Sources** : Ref_Projects.bas: Validate/Save ; Ref_Parties.bas: SavePart, SaveSupplier.

### R-CFG-04 — Validation de la fiche projet
- Requis : Project Number (« Project Number is required. »), Project Name (« Project Name is required. »).
- Project Type : parmi les valeurs ACTIVES de la liste PROJECT_TYPE ; vide → première active ; une valeur inactive déjà portée par le projet est gardée ; sinon refus + « Setup > Referentials > Value Lists... lists the allowed values. ».
- Listes fermées (variantes d'orthographe rapprochées, vide → première valeur, inconnue → « Unknown <field>: '<v>' (accepted: …). ») : Project Status, Project Phase, GWT Gate Status, Budget Currency (devises du tracker + celle déjà portée).
- Défauts à la création : Budget Currency = devise par défaut (USD), Project Type = première active, Project Status ACTIVE, Project Phase INITIATING, GWT Gate Status NOT_STARTED, Milestone Template = DEFAULT (semé s'il n'existe aucun template), Phase Template vide.
- Listes déroulantes : Milestone Template = « (none) » puis templates par nom ; Phase Template = templates puis « (none) ».
- **Sources** : Ref_Projects.bas ; Dom_Rules.bas: ProjectStatuses, ProjectPhases, GwtGateStatuses, ListValueProblem.

### R-CFG-05 — Verrou de la devise de budget d'un projet
- La Budget Currency ne peut plus changer dès qu'il existe des lignes BASELINE ou ACTUAL (ou FORECAST de type ajustement) : « Validation failed: the budget currency of project X cannot change from A to B: the project already has N budget entr(y|ies) in A, and the tracker converts nothing. ». Devise stockée vide = USD.
- **Sources** : Ref_Projects.bas ; Dom_Rules.bas: CountsInBudgetCurrency, StoredCurrency.

### R-CFG-06 — Propagation des renommages
- Renommer un projet recopie le nom sur ses PN Levels et activités ; renommer un fournisseur recopie le nom sur les lignes de sourcing et les PN Levels ; changer l'Employee Number le recopie dans `tb_assignments`.
- **Sources** : Ref_Projects.bas, Ref_Parties.bas (dépendance : Dat_NameCopies).

### R-CFG-07 — Suppression d'un projet
- Un projet à la fois (« Select exactly one project. ») ; suppression logique du projet et, sous le même tampon, de ses PN Levels, activités et tâches vivants ; une seule question qui les compte ; restaurable par *Setup > Restore Deleted...*.
- **Sources** : Ref_Projects.bas: DeleteProject (dépendance : Dom_Deleted, Dat_Deleted).

### R-CFG-08 — Parts : validation et suppression
- Requis : Part Number, Part Description, Status ; Status ∈ {Active, Inactive} (« - Status must be either 'Active' or 'Inactive'. ») ; Active proposé à la création ; en-tête d'erreurs « Please correct the following errors: ».
- Suppression refusée si un PN Level vivant cite la part : « The part <n> cannot be deleted because PN Levels are still associated with it. » ; sinon suppression logique.
- **Sources** : Ref_Parties.bas: ValidatePart, DeletePart.

### R-CFG-09 — Création de parts par liste collée
- Lecture : une part par ligne ; le numéro finit à la première tabulation, sinon au premier « ; », sinon à la première « , » (la description garde ses virgules) ; guillemets autour d'une valeur retirés, cellule multi-lignes entre guillemets lue comme une valeur (saut de ligne → espace) ; lignes vides ignorées ; une première ligne d'en-têtes est ignorée (première colonne ∈ partnumber, partno, partnum, pn, number, itemnumber, itemno, itemnum ; ou deuxième ∈ description, partdescription, desc, partdesc, itemdescription, itemdesc — comparaison sans casse, espaces ni ponctuation).
- Refus par ligne (« Line n: … ») : « more than two columns: copy only the number and the description. », « no Part Description. », « no tab, ; or , between the number and the description. », « no Part Number. », « the Part Number holds a , or a ;: keep only the number before the separator. », « the text before the first , holds a space: put the , right after the number, or use a tab. ».
- Création en un seul commit ; parts ignorées : « <n>: Part Number and Part Description are required. », « <n>: twice in the list. », « <n>: belongs to a deleted part (Setup > Restore Deleted... brings it back). », « <n>: already in the tracker. ».
- Rapport : « Created: N part(s). » + « Skipped: N part(s) » + « Not read: N line(s), nothing was created for them » ; rien de lisible : « No part could be read from the list. … Nothing was saved. ».
- **Sources** : Dom_Guide.bas: ReadPartList, SplitPartLine, IsHeaderLine, PasteReport ; Ref_Parties.bas: CreatePartList.

### R-CFG-10 — Suppliers
- Requis : Supplier Number, Supplier Name, Status (Active / Inactive). Jamais supprimé : « A supplier is deactivated, not deleted: in Suppliers > All Suppliers..., select it and click Deactivate. ». Création rapide (assistant) : Status Active.
- **Sources** : Ref_Parties.bas ; Ref_Main.bas.

### R-CFG-11 — Employees
- Au moins un prénom ou un nom (« A first name or a last name is required. ») ; Email vide ou contenant « @ » (« Email 'x' is not an address. ») ; Employee Number facultatif mais unique s'il est donné (« employee number X already belongs to <Last, First>. »).
- Libellé : « Last, First (number) » ou, sans numéro, « (id <8 premiers caractères de l'id>) ». Désactivé, jamais supprimé.
- **Sources** : Ref_Parties.bas ; Dom_Rules.bas: EmployeeProblem, IsValidEmail, DisplayName.

### R-CFG-12 — Rôles
- Role Code : requis à la création, normalisé (majuscules, sans espaces), unique (« Role Code 'X' already exists. »), immuable ensuite (« Role Code: X  (the assignments carry it) ») ; Role Name requis ; Role Scope ∈ PROJECT, TRANSITION (affiché « PN Level »), BOTH (défaut BOTH ; vide = BOTH ; « Unknown role scope '…'. ») ; Active par défaut ; Sort Order d'un nouveau rôle = plus grand + 10.
- Le scope ne peut pas être restreint tant que des affectations en ont besoin : « The Role Scope of 'X' cannot become <label>: the role is assigned on N project(s)|PN Level(s): » + jusqu'à 5 lieux nommés, « - and N more », « (N deleted) », puis « Delete these assignments first (Setup > Role Assignments...), or keep the scope. ».
- **Sources** : Ref_Roles.bas ; Dom_Roles.bas: ScopeLoses, ScopeRefusal ; Dom_Rules.bas: RoleAcceptsScope.

### R-CFG-13 — Affectations
- Project Number requis (« … an assignment always belongs to a project, even when it names a part. ») ; PN Level = Transition Key « PROJECT|PART » d'un PN Level vivant du projet, vide = niveau projet (« PN Level blank = the role is held at the project level. ») ; refus : « The PN Level K is not one of project P. », « The PN Level K names no part: … », « The PN Level K does not exist in project P. » (une clé déjà stockée sur un PN Level supprimé depuis se réenregistre).
- Role Code requis et connu ; Employee ID requis (« … a role with nobody in it is not an assignment. ») ; le scope du rôle doit accepter le niveau (« Role 'X' cannot be held on a PN Level. » / « Role 'X' does not accept the PROJECT level. ») ; doublon : « This employee already holds the role X there. ».
- Listes proposées : projets vivants ; rôles actifs + celui porté ; employés actifs + celui porté.
- **Sources** : Ref_Roles.bas: SaveAssignment ; Dom_Rules.bas: AssignmentScope.

### R-CFG-14 — Titulaire principal (Primary)
- Un seul Primary par (Project Number, Transition Key, Role Code). Cocher Primary décoche les autres ; le premier titulaire devient Primary automatiquement ; quand le Primary part (ligne supprimée — suppression réelle — ou déplacée), le premier titulaire restant le devient.
- **Sources** : Ref_Roles.bas.

### R-CFG-15 — Value Lists
- Lues comme les défauts du code tant que la table n'en contient aucune ; semées à la première ouverture (Sort Order 10, 20… ; Is Active « Yes »). `ListValues(activeOnly)` n'est jamais vide (toute la liste si aucune valeur active).
- Ajout : vide → « Type the value to add. » ; valeur déjà présente inactive → « 'X' is already in the list, inactive: select it and click Activate to offer it again. » ; déjà présente → « 'X' is already in the list, as 'Y'. Case, spaces and hyphens do not count. ».
- Désactivation de la dernière active refusée : « 'X' is the last active value of the list: the forms would have nothing to offer. Activate another value first. ».
- Au OK, chaque liste modifiée est vérifiée avant toute écriture (« <List>: a list needs at least one value. », « a value cannot be blank. », « 'A' and 'B' are the same value. », « the inactive value 'X' is not in the list. », « at least one value must stay active, or the forms would have nothing to offer. » + « N list(s) saved before this one; nothing else changed. »), puis Sort Order = position × 10.
- Une valeur n'est jamais renommée ni retirée.
- **Sources** : Ref_ValueLists.bas ; Dom_Rules.bas: CheckAddValue, CheckDeactivateValue, DefaultValues.

### R-CFG-16 — Code d'un Activity Type
- Formé du nom à la création : majuscules, accents Latin-1 ramenés à la lettre simple, tout autre caractère → un seul « _ », 30 caractères au plus, pas de « _ » final, vide → « TYPE », un code qui commencerait par « CUSTOM_ » reçoit le préfixe « TYPE_ » ; rendu unique par suffixe _2, _3… dans la limite de 30 caractères. Immuable ensuite.
- **Sources** : Dom_Rules.bas: TypeCodeFromName, MakeUniqueCode.

### R-CFG-17 — Validation d'un Activity Type
- Nom requis (« Activity Type Name is required. ») et unique sans casse ni espaces (« The type 'CODE' already carries the name '…'. »).
- Default Lead Time : entier de jours calendaires ≥ 0, 9 chiffres au plus, vide = pas de défaut (« Default Lead Time must be a whole number of calendar days, zero or more. Leave it empty for no default. »).
- Stage : un stage du classeur ou NONE (« Stage '…' is not a project stage of this workbook. Nothing was saved. »).
- Level : tout ce qui n'est pas PROJECT est TRANSITION.
- Défauts d'un nouveau type : Is Active vrai, Level TRANSITION, Default Status OPEN, Stage NONE. Reference Type et Task Template ne sont pas dans la fiche mais sont préservés.
- Default Expense Category / Default Budget Type : listes de l'arbre budgétaire ; une valeur inconnue est stockée telle quelle.
- **Sources** : Ref_Catalog.bas ; Dom_Rules.bas: TryParseLeadTime, NormalizeLevel.

### R-CFG-18 — Prédécesseurs d'un type
- Stockés « A;B » (affichés « A, B ») ; à la lecture : majuscules, rognés, dédoublonnés, « , » accepté comme séparateur.
- Refus : le type est son propre prédécesseur ; « Predecessor X is not an activity type of the catalogue: nothing was saved. » ; boucle : « These predecessors would make a loop, so nothing was saved: » + chemin « A -> B -> A » + « Remove X from the predecessors of Y, or change one of the other links. ».
- Boucle aussi contrôlée dans chaque groupe (projet / PN Level) dont les activités ont des prédécesseurs propres issus d'un Phase Template : « These predecessors would make a loop on <P / part>, whose activities have predecessors of their own (from a Phase Template), so nothing was saved: ».
- **Sources** : Dom_Rules.bas: SplitCodes, PredecessorProblem ; Ref_Catalog.bas (dépendance : Dom_Phases.GroupLoopProblem).

### R-CFG-19 — Placement d'un nouveau type dans le catalogue
- Après le dernier type de son stage (ordre = ordre de l'ancre + 1) ; si le stage est vide, après le dernier type du stage antérieur le plus proche qui en a ; si aucun, avant tous (cible = plus petit ordre, minimum 1) ; si la cible est prise, tous les ordres ≥ cible sont décalés de +1 ; sans stage ou catalogue vide : plus grand ordre + 10.
- **Sources** : Ref_Catalog.bas: PlaceOf.

### R-CFG-20 — Renommage d'un type
- Refusé si deux activités entreraient en collision (clé d'activité = PROJECT|PART||TYPE normalisée) : « This rename would make two activities collide: <key> already exists. … Choose another name, or merge the two activities first. » ; sinon propagé à `tb_activities.Activity Type`, `tb_budget_entries.Activity Key`, clés du journal de corrections, `tb_ece.Activity Type`.
- **Sources** : Ref_Catalog.bas ; Dom_Rules.bas: ActivityKey, SameTypeName.

### R-CFG-21 — Ordre des listes ordonnées (types, rôles)
- Move échange le Sort Order avec le voisin ; si un ordre est vide ou en double, renumérotation préalable 10, 20, 30… ; tri numérique stable, vides en dernier, lignes supprimées ignorées ; en bout de liste : « '<label>' is already at the top/bottom of the list. ». Les autres listes : « This list keeps its own order. ».
- **Sources** : Ref_Main.bas: MoveRow, SortedRows ; Set_Rules.bas: OrderPositions, HasTiedOrders.

### R-CFG-22 — Gestes de masse des listes
- Edit exige exactement une ligne (« Select exactly one <item>. »). Delete n'existe que pour projets, parts, affectations ; ailleurs « This list does not delete: deactivate the item instead. ». Activate/Deactivate s'applique à toute la sélection sans confirmation.
- Colonne Used des types = nombre d'activités vivantes portant le nom du type. Les affectations d'un projet ou PN Level masqué ne sont pas listées.
- Les lignes sans id ou à id dupliqué reçoivent un nouvel UUID (journalisé WARN).
- **Sources** : Ref_Manager.bas ; Ref_Main.bas: EnsureKeysOf.

### R-CFG-23 — Changement de niveau : question et choix
- Sans activité sur l'ancien niveau mais avec des Milestones ou items de Phase Template qui citent le type : simple confirmation (« Change the level of 'X' from A to B? … Yes: save the type. No: nothing changes. ») qui signale les Milestones qui liront le type « Missing », les items réservés à des Substantiation Types (« a project step ignores them ») et les activités qui le citent parmi leurs prédécesseurs propres.
- Avec activités : fenêtre à trois réponses. Convert (défaut) ; Delete = suppression logique des activités de l'ancien niveau et de leurs tâches (leurs lignes de budget et ECE restent, masquées) ; Leave (seulement si le niveau ne change pas) ; Cancel = rien n'est enregistré. Ni Convert ni Delete ne sont annulables.
- **Sources** : Dom_LevelChange.bas: LevelChangeQuestion ; Dom_LevelConvert.bas: QuestionHead, QuestionFoot ; Ref_LevelConvert.bas: AcceptLevelChange.

### R-CFG-24 — Conversion PN Levels → Project (fusion)
- Par projet, UNE activité projet du type (celle déjà là complétée, sinon créée ; une supprimée par une conversion antérieure est restaurée).
- Statut fusionné (annulées mises à part) : BLOCKED si l'une l'est, sinon IN PROGRESS, sinon OPEN (statut vide ou inconnu = OPEN), sinon COMPLETED ; CANCELLED seulement si toutes le sont.
- Dates : plus ancienne Start Date des non annulées ; plus tardive Forecasted Completion Date ; plus tardif Completed On si COMPLETED, plus tardif Cancelled On si CANCELLED.
- Comments : ceux de l'activité projet, puis une ligne par commentaire « <part>: <comment> » (un même commentaire une seule fois « P1, P2: … ») ; plafond 30 000 caractères puis « (more comments: on the deleted activities) ».
- Coût : somme des Forecasted cost des non annulées, seulement si même devise, même Expense Category, même Budget Type et aucun Spread Mode MANUAL ; sinon le projet n'est pas converti. Les tâches vivantes passent à l'activité projet.
- Refus par projet : activité projet supprimée à la main qui tient la place ; coûts non additionnables ; activité projet déjà là Cancelled avec un coût propre ; activités sans Project Number ; lignes de budget sans Activity ID sous la clé cible.
- **Sources** : Dom_LevelConvert.bas: MergedStatus, MergedStart, MergedDates, MergedComments, MergeRefusal, OrphanRefusal ; Dom_LevelChange.bas: MergedCost (MAX_COMMENTS = 30000).

### R-CFG-25 — Conversion Project → PN Levels (éclatement)
- L'activité projet est copiée sur chaque PN Level ouvert (vivant, ni Completed ni Cancelled) : dates, statut, commentaires, lead time, prédécesseurs ; son coût est partagé en parts égales exactes au cent (part tronquée au cent, reste sur la dernière) ; ses tâches vont au premier PN Level.
- Refus par projet : plus d'une activité projet du type ; aucun PN Level ouvert ; Spread Mode MANUAL ; activité supprimée à la main tenant la place sur un PN Level ; activité déjà sur un PN Level ne pouvant prendre sa part (Cancelled, spread manuel, autre devise / catégorie / type de budget).
- **Sources** : Dom_LevelConvert.bas: SplitRefusal, EqualParts, CanShareCost.

### R-CFG-26 — Le passé reste sur l'ancienne activité (V-299) et contrôle des totaux
- Seul le forecast à partir du mois courant est converti. Une ancienne activité ayant un passé (ligne ACTUAL ou BASELINE, correction d'un mois clos, forecast dans des mois passés) est gardée et fermée (COMPLETED, Completed On = dernier jour du mois précédent, coût = ses mois passés, note en tête des Comments) ; les autres sont supprimées logiquement. La baseline n'est jamais touchée ; l'Estimated Cost et les lignes ECE ne sont pas convertis.
- Avant/après, par projet : forecast par devise (total et mois passés), ACTUAL et BASELINE doivent être égaux au cent ; sinon le projet est remis en l'état, exclu, et les autres rejoués (au plus projets + 1 tours, sinon « The conversion of the activities of '…' did not settle. Nothing was saved. »).
- **Sources** : Ref_LevelConvert.bas: StageConversion, SameTotals ; Ref_LevelPast.bas (en-tête) ; Dom_LevelConvert.bas: TotalsAgree, TotalsRefusal.

### R-CFG-27 — Project Stages
- Id d'un nouveau stage : « S » + (plus grand numéro + 1), au moins S07, sur 2 chiffres ; jamais un id qu'un type nomme encore ni un id déjà livré (plus haut stage livré = 6).
- Libellé « NN - Name » où NN = rang ; « (none) » pour vide, NONE ou inconnu. Couleur normalisée « #rrggbb » minuscules.
- OK refuse toute la liste avec toutes les raisons : « The stages cannot be saved: » + « - At least one stage is needed. », « - Stage NN has no name. », « - <name>: the colour must read #RRGGBB, got '…'. », « - The id X is used twice. », « - The name X is used twice. » (sans casse).
- Écriture : table entière, Sort Order 1, 2, 3… ; On Transitions « Yes » ou vide. Semés (5 défauts) si la table est vide.
- **Sources** : Ref_Stages.bas ; Dom_Rules.bas: NextStageId, StageLabel, NormalizeHexColor.

### R-CFG-28 — Milestone Templates : identifiants, noms, défaut
- Template DEFAULT (« Default (from catalogue) ») semé quand aucun template n'existe (jamais en lecture seule) avec les 7 gates du catalogue filtrées aux codes encore actifs au niveau du gate ; Sort Order i × 10 ; Milestone ID = « <Template ID>-NN ».
- Nouveaux templates : id « TPL-NN » (2 chiffres) ; nom rendu libre (« name (2) »).
- Enregistrement refusé : « The Milestone templates cannot be saved: » + « - The template X has no name. », « - Two templates are named '…'. », « - The id X is used twice. », « - The Milestone X belongs to no template (…). ».
- Suppression refusée : « These templates cannot be deleted: » + défaut (« the default template is given to the projects created without one. »), suivi par N projets, suivi par N projets supprimés.
- **Sources** : Ref_Gates.bas ; Dom_Rules.bas: NextPrefixedId, FreeName.

### R-CFG-29 — Règles d'un Milestone
- Nom requis (« The Milestone has no name. ») ; Level ∈ Project / PN Level ; Closing Activity = un type actif du niveau (ou aucune : le Milestone n'est alors jamais Done et ne bloque rien) ; la Closing Activity est toujours la première des types requis et ne peut pas être décochée ; changer le Level ou la Closing Activity retire les codes hors niveau.
- **Sources** : Dom_Rules.bas: GateProblem, ClosingProblem, RequiredWithMilestone, KeepCodesOfLevel ; Ref_Gates.bas.

### R-CFG-30 — Phase Templates : noms et suppression
- Id « PTPL-NN » ; nom requis (« A Phase Template needs a name. »), ne doit pas se lire comme un id (« 'X' reads as a Phase Template id (PTPL-nn). Choose another name. »), unique (« A Phase Template is already named 'X'. Choose another name. ») ; nom proposé « New Phase Template » ou « <name> (copy) ».
- Suppression refusée si un projet le suit ; confirmation « Delete N Phase Template(s) and their activities? … The activities already created in the projects stay. ».
- « Assign To Project... » : le projet suit le template, rien n'est créé (« Project <n> now follows '…'. Nothing was created. ») ; « Apply To Project... » : suit + crée ce qui manque.
- **Sources** : Ref_Phases.bas (dépendance : Dom_Phases.NameProblem, DeleteProblem ; Sch_PhaseApply.ApplyTemplate).

### R-CFG-31 — Items d'un Phase Template
- Un type au plus une fois par ensemble de Substantiation Types qui se recouvrent (vide = tous, recouvre tout) ; un item de niveau Project ne porte pas de Substantiation Types.
- Nouvel item : Task Titles = Task Template du type, Lead Time et Predecessors vides (= défaut COURANT du type), Sort Order = plus grand + 10, id « <template>-NN ».
- Lead Time : entier ≥ 0 ou vide (« … Leave it empty for the default of the activity type. ») ; Predecessors : codes séparés par « ; », même contrôle de boucle que le catalogue, par variante de PN Level (« On <PN Level label>: … ») ; Tasks : un titre par ligne, stockés joints par « | » ; Substantiation Types : valeurs de la liste SUBSTANTIATION_TYPE jointes par « ; ».
- Affichage : trié par rang du stage du type puis Sort Order (type sans stage = rang 9999).
- **Sources** : Ref_PhaseItems.bas (dépendance : Dom_Phases).

### R-CFG-32 — Semis du catalogue
- Insertion seule : un code existant n'est jamais modifié ; un type livré dont le nom est déjà porté par un autre type n'est pas ajouté (journalisé). Nouveau type : Default Status OPEN, Task Template vide, Parallel With Previous vide.
- Chaînage initial des prédécesseurs, une fois par classeur (drapeau `Tracker_PredecessorsSeeded`) : le premier type n'en a pas ; un type « parallèle » reçoit ceux du type au-dessus (rejoint le groupe) ; tout autre type suit tous les membres du groupe au-dessus, joints par « ; ».
- Ordres en double : renumérotation 10, 20, 30… seulement si deux types partagent un ordre.
- **Sources** : Set_Catalog.bas: SeedAll, SeedActivityTypes, ChainPredecessors, SeparateTiedOrders ; Set_Rules.bas: ChainedPredecessors.

### R-CFG-33 — Tracker Settings
- Seuils : nombre ≥ 0 ; vide ou 0 = alerte coupée ; stocké en texte numérique si > 0, vide sinon ; refus : « Type a number of 0 or more (blank or 0 turns the alert off), without a thousands comma: 30000 or 30 000. ». Note : « Budget Variance: a month is in red when Forecast - Actual is over one of these (blank or 0: off). ».
- **Sources** : Set_Settings.bas ; Dom_VarianceAlert.bas (dépendance).

### R-CFG-34 — Couleurs du Schedule
- Une couleur d'en-tête par famille (Project, Part, Transition, Supplier, Computed) ; stockée en entier RGB (0..16777215) ; égale au défaut → stockée vide ; valeur hors plage → défaut. Lecture d'une couleur : « R, G, B », « #RRGGBB » ou nombre.
- **Sources** : Set_Settings.bas: ChooseColors ; Set_Rules.bas: FamilyNames, DefaultFamilyColor, TryParseColor.

### R-CFG-35 — Nom de fichier et structure du classeur
- Nom proposé « <stem>-Tracker.xlsx » (stem par défaut « New ») ; un fichier .xlsm / .xlsb est reconnu comme v1.
- Ordre des 7 vues : Project Schedule, PN Level Schedule, Budget, Agenda, Gantt Chart, Milestones, Budget Variance.
- Réglages oubliés par une copie de démo / reset : `tracker_gantt*`, `tracker_budget*`, `tracker_documentroot`, `tracker_milestoneproject`, `tracker_actualsclosedthrough`, `tracker_variancestatusmonth` ; réglages restaurés : `tracker_scheduleview`, `tracker_projectscheduleview`, `tracker_schedulehiddenstages`, `tracker_projectschedulehiddenstages`, `tracker_defaultcurrency`.
- Relations vérifiées par Verify (enfant → parent) : tb_transition→projects/parts ; tb_activities→projects/parts ; tb_tasks→activities ; tb_budget_entries→projects/activities ; tb_ece→activities ; tb_baseline_versions→projects ; tb_purchase_orders→projects/suppliers ; tb_external_refs→projects/transition/reference_types ; tb_assignments→employees ; tb_part_demand→parts ; tb_sourcing→transition/suppliers/quotes ; tb_quotes→transition/suppliers ; tb_po_lines→purchase orders/transition ; tb_milestone_template_milestones→milestone_templates ; tb_phase_template_items→phase_templates ; tb_activity_spread→activities/projects ; tb_actual_corrections→projects ; tb_project_events→projects ; tb_ece_activity_map→activity_types.
- **Sources** : Set_Rules.bas: ProposedDataFileName, ViewSheetOrder, IsResetSettingKey, IsRestoreSettingKey, Relations.

### R-CFG-36 — Assistant : ordre des pages
- Première page : Welcome si aucun projet vivant, sinon Source (sans Back).
- Next : Welcome → Source → (WATS report si source WATS, sinon Projects) ; WATS report → Projects → Parts → PN Levels → Suppliers → Templates → ECE → Dates → Ready (pas de Next).
- Back : l'inverse ; Projects revient à WATS report si la source est WATS, sinon à Source.
- Titres : « Step 1 — Projects », « Step 2 — Parts », « Step 3 — PN Levels », « Step 4 — Suppliers (optional) », « Step 5 — Templates and activities », « Step 6 — ECE estimate (optional) », « Step 7 — Dates and lead times », « Your Schedule is ready ».
- Champs requis affichés : Projects (Project Number, Project Name) ; Parts (Part Number, Part Description) ; PN Levels (Project, Part(s)).
- « Add another project » : repart à Source, garde la source choisie, oublie les résumés ; ce qui a été créé reste.
- **Sources** : Dom_Guide.bas: FirstStep, NextStep, BackStep, StepTitle, RequiredItems, AgainStep.

### R-CFG-37 — Assistant : fenêtre non modale et robustesse
- Un seul assistant à la fois ; relancé pendant qu'il est ouvert, il revient au premier plan (sur un autre tracker : « The Getting Started guide is already open on <book>. … »). Il ne travaille que sur son tracker ; fermé avec lui.
- Chaque clic : rattache le tracker, note les lignes ajoutées ou modifiées hors assistant, puis exécute l'action ; si l'enregistrement sélectionné a été supprimé entre-temps, l'action n'est pas exécutée et la page est redessinée (« The <kind> selected was deleted or removed while the guide was open. … »).
- Un clic pendant qu'une autre commande tourne ou affiche un formulaire attend : réessai toutes les 2 s, 5 fois au plus, puis abandon avec note en barre d'état.
- Lecture seule : l'assistant s'ouvre et montre ; les boutons qui écrivent sont grisés (« Read-only tracker: nothing can be changed here. ») et refusent (« … Nothing was changed. The guide only shows what the tracker holds while it is read-only. »). Boutons qui écrivent : Add, Paste, Remove, Import (WATS), Set suppliers, Set type, Import ECE, Edit ECE, Change templates, Create for…, Create for all, Edit lead time, Set a start date.
- L'assistant n'écrit rien lui-même : les référentiels, le Schedule et les imports écrivent avec leurs propres règles.
- **Sources** : Set_GuideDriver.bas (RETRY_SECONDS, RETRY_COUNT) ; Dom_GuideWindow.bas: SelectionKind, WritesData, SideFollow, FollowEnabled ; Set_Guide.bas: OnClick, RefusedReadOnly.

### R-CFG-38 — Assistant : filtre New / All et « créé dans cette session »
- « Créé » = clés des lignes vivantes de `tb_projects`, `tb_parts`, `tb_transition` apparues par les formulaires rapides, la liste collée, l'import WATS ou la page PN Levels pendant la session. Sur PN Levels, Templates, ECE et Dates, un projet est « New » aussi quand l'assistant a créé un de ses PN Levels ; sur Suppliers, les PN Levels créés.
- Search : dans toutes les colonnes visibles, sans casse ; vide = toutes les lignes. New est choisi par défaut s'il y a des lignes nouvelles, sinon All (« New (0) » reste cliquable). Le choix New/All se garde de page en page ; la recherche tant que la page reste (effacée par une création).
- Liste vide : texte de la page ; New sans nouvelle ligne : « Nothing new yet. Show all to see the N existing <items>. » ; recherche sans résultat : « No <item> matches '<text>'. » / « No new <item> matches '<text>'. Show all to search them all. ».
- Affichage : chaque cellule sur une ligne (sauts de ligne, tabulations, espaces insécables → espace, espaces multiples réduits).
- **Sources** : Dom_GuideLists.bas: FilterRows, NewChosen, FilteredEmptyText, OneLine ; Set_GuideLists.bas: NewKeysFor, NoteNewRows.

### R-CFG-39 — Assistant : Remove...
- Seulement un élément créé par cette session ; sinon : « <Kind> <label> was in the tracker before the guide opened: the guide removes only what it created. Delete it from <Home > Data > … > All …>. Nothing was changed. ».
- EFFACEMENT réel (une suppression de lignes par table, un commit, jamais dans la liste Undo), après une question qui compte : projet → ses PN Levels, activités, tâches, lignes fournisseurs ; part → ses PN Levels et les leurs ; PN Level → ses activités, tâches et lignes fournisseurs (la part reste). Le numéro redevient libre.
- MARQUAGE supprimé à la place (un tampon, restaurable) quand autre chose en dépend : ligne d'une table liée (budget lines, ECE rows, budget versions, purchase orders, purchase order lines, quotes, documents, role assignments, part demand, schedule baselines, manual spread lines, corrections of the actuals, project events), PN Level non créé par la session, activité / tâche / ligne fournisseur présente avant la session ou modifiée hors assistant, PN Level déjà marqué supprimé. Une ligne FORECAST stockée de budget ne compte pas (un ajustement compte).
- Part utilisée par un PN Level vivant non créé par la session : refus « Part <n> is used by <P / part>, which the guide did not create. ».
- Un PN Level retiré n'est jamais recréé automatiquement. Échec de commit : « The tracker may be half changed: … Close the tracker WITHOUT saving it, then open it again … ».
- **Sources** : Set_GuideLists.bas: RemoveRecord, PlanRemoval, PlanProject, PlanLevel ; Dom_GuideLists.bas: EraseQuestion, MarkQuestion, RelatedWords, RemoveRefusal.

### R-CFG-40 — Assistant : PN Levels
- Boutons du volet (rien sans projet sélectionné) : Add = au moins une part sélectionnée (le type peut rester « (not set) ») ; Set type = au moins un PN Level et un type choisi ; Edit... = exactement un PN Level ; Remove... = exactement un, créé par la session.
- Liste de droite = parts vivantes qu'aucun PN Level vivant d'un projet vivant n'utilise ; une part déjà dans un autre projet s'ajoute par *Home > Data > PN Levels > Add...*.
- Création automatique : en entrant sur la page avec UN projet (le seul créé dans la session, sinon le seul projet vivant du tracker), ses nouvelles parts sans aucun PN Level reçoivent le leur, sans Substantiation Type, une seule fois (« N PN Levels created for <project>: remove those that don't belong. ») ; rien d'automatique avec plusieurs projets.
- Set type : chaque PN Level sélectionné est « à écrire », « déjà de ce type » (comparaison ValueKey, non touché) ou « disparu » (ignoré) ; question « Set the Substantiation Type of N PN Level(s) of <project> to <type>? » avec détails (ceux qui ont déjà des activités les gardent telles quelles — la page Templates crée ce qui manque ; un PN Level fermé prend seulement le type) ; un commit, un geste annulable.
- Statut fermé d'un PN Level : COMPLETED, COMPLETE, CANCELLED, CANCELED — il ne reçoit aucune activité.
- Aide des types (texte codé en dur par type) et compteurs « N activities, M tasks » calculés sur le template eSync.
- **Sources** : Dom_GuideLevels.bas: PaneButtonEnabled, PartsInNoProject, AutoProjectKey, AutoPartKeys, TypeLineState, TypeChangeDetails, IsClosedStatus, TypeSentence ; Set_GuideLevels.bas: AutoCreate, AddFromPane ; Set_GuideLevelTypes.bas (dépendance : Sch_Transitions.QuickCreateLevels, Sch_LevelTypes.SetLevelTypes).

### R-CFG-41 — Assistant : Suppliers
- Plusieurs PN Levels sélectionnables, de n'importe quel projet. Un seul sélectionné : écrit quel que soit son statut ; parmi plusieurs, les fermés sont laissés de côté ; tous fermés : refus.
- Formulaire : 3 lignes par rôle (Current, Future), fournisseur parmi les actifs (« number - name », « (inactive) » après un inactif), part en % ; un fournisseur seul : % vide ; plusieurs : parts totalisant 100 ; le même fournisseur une seule fois par rôle.
- Avec plusieurs PN Levels, un rôle est pré-rempli seulement si tous ont les mêmes fournisseurs avec les mêmes parts ; sinon laissé vide avec une note ; un rôle laissé tel quel n'est pas écrit ; des fournisseurs choisis remplacent ceux de tous les PN Levels sélectionnés.
- Un rôle ayant plus de 3 fournisseurs : refus (« … the guide shows 3 at most. … »).
- Si une ligne serait effacée (son fournisseur quitte le rôle) : question nommant les lignes (12 au plus, puis « - and N more »), non annulable.
- « New supplier... » : number, name, « Use it as » ∈ « Current supplier », « Future supplier », « Not now (only add it to the lists) » ; créé Active immédiatement.
- **Sources** : Dom_GuideSuppliers.bas: LeavesOut, SameRole, TooManyRefusal, EraseQuestion, UseChoices ; Set_GuideSuppliers.bas (dépendance : Sch_SourcingRoles.SetRoleSuppliers, Dom_Sourcing).

### R-CFG-42 — Assistant : Templates
- Cellules : Phase template = celui du projet, sinon « eSync (proposed) », sinon « (none) » ; Milestone template ou « (none) » ; Activities = « to create » ou « N created ».
- Aperçu par projet : « Project activities: N activities, M tasks », puis une ligne par PN Level (« <part> · <type>: … » ; sans type : « no Substantiation Type: common activities only (…) » ; fermé : « closed, receives nothing »).
- « Change templates... » : Phase template (eSync proposé si aucun) et Milestone template (DEFAULT si aucun) ; rien n'est créé.
- « Create for <project> » : applique le Phase Template (ce qui manque seulement) ; un projet sans Phase Template reçoit eSync d'abord ; sans eSync dans le tracker : refus.
- « Create for all N projects » : projets vivants ni completed ni cancelled ; actif à partir de 2 projets ouverts ; une question, puis chaque projet avec son propre commit, Schedule redessiné une fois, UN rapport ; un refus passe au projet suivant, un échec arrête là et nomme les projets non traités ; une activité supprimée par l'utilisateur revient si le template l'a.
- **Sources** : Dom_GuideLevels.bas: PhaseCell, ActivitiesCell, PreviewText, ApplySummary ; Dom_GuideTemplates.bas: AllEnabled, AllQuestion, AllDetails, AllReport ; Set_GuideTemplates.bas: CreateForAll ; Set_GuideLevels.bas: ApplyProject.

### R-CFG-43 — Assistant : Dates et lead times
- Une ligne par Activity Type des activités ouvertes du projet : lead time effectif (le leur, sinon le Default Lead Time du type) ; cellule = valeur unique, « mixed (a-b) », « mixed (a, none) » ou « (none) » ; « After » = noms des prédécesseurs.
- Edit lead time : entier de jours ≥ 0 ; vide = retour au défaut du type ; écrit seulement les activités ouvertes de CE projet (étape projet et tous les PN Levels) ; le défaut du type ne change jamais ; les dates ne sont pas recalculées.
- Ancre proposée pour « Set a start date... » : Gate A Completion (`LAUNCH_GATE_A`) si le projet l'a comme étape projet, sinon sa première étape projet ; sans étape projet, le premier type de PN Level ayant une activité non datée, sinon le premier type. La date d'une activité projet date le projet puis tous ses PN Levels ; une étape projet Completed garde sa date.
- Cellule Start date : « <nom de l'ancre>: AAAA-MM-JJ » ou « not set » ; Activities : « none », « 12, none dated », « 12, 5 dated », « 12, all dated ».
- La date est facultative : sans date le Schedule affiche « Missing ».
- **Sources** : Dom_GuideDates.bas: GroupLeadTimes, LeadCell, LeadInputProblem, StartAnchor, ProposedAnchor, StartCell ; Set_GuideDates.bas (dépendance : Sch_Dates.SetProjectLeadTimes, Sch_Dates.DateFromAnchor).

### R-CFG-44 — Assistant : Ready
- Résumé : « Your tracker holds N project(s), N PN Level(s) and N activity(ies): N dated, N Missing. ».
- « What is left: » (lignes numérotées, seulement si non nulles) : PN Levels ouverts sans Substantiation Type ayant déjà des activités ; idem sans activités ; PN Levels ouverts sans fournisseur (optional) ; projets ouverts sans activité ; projets sans ECE (optional) ; projets dont aucune activité ouverte n'est datée (optional).
- **Sources** : Dom_Guide.bas: ReadyRemaining ; Dom_GuideDates.bas: ReadySummary ; Set_GuideLevels.bas: ReadyCounts.

### R-CFG-45 — Assistant : ECE
- Une ligne par fichier ECE importé de chaque projet vivant (nom, nombre de lignes, coût estimé au format « #,##0 », dernier Imported On) ; une ligne « none » pour un projet sans fichier ; « Edit ECE... » actif seulement sur une ligne de fichier.
- Si l'import (WATS ou ECE) se termine sur un autre tracker, rien n'est compté et l'utilisateur est averti.
- Volet de correspondance générique (lignes à gauche, cibles à droite) : une réponse par ligne (Map, choix fixe ou aucune) ; lignes verrouillées comptées à part ; une cible prise quitte la liste en mode un-pour-un ; après une réponse, la sélection va à la ligne suivante sans réponse ; des lignes liées partagent leur réponse.
- **Sources** : Dom_GuideEce.bas ; Set_GuideEce.bas ; Dom_GuideMap.bas ; Dom_GuideWindow.bas: ImportElsewhereText.

### R-CFG-46 — Listes de choix : valeur portée mais plus offerte
- Si l'enregistrement édité porte une clé que la liste n'offre plus (comparaison NormalizeCode), une ligne supplémentaire « <clé> - <note> » est ajoutée : la valeur reste affichée, sélectionnée et conservée.
- **Sources** : Dom_Choices.bas: WithHeld.

### R-CFG-47 — Data update 8
- Types visés : CRAM/CR Approval (`LAUNCH_CRAM_CR_APPRO`) et Gate B Completion (NNPO Placed) (`LAUNCH_GATE_B`) ; un type absent, désactivé ou réservé à des Substantiation Types par un Phase Template est laissé (journalisé).
- Par projet : activités PN Level vivantes supprimées logiquement ; UNE activité projet créée à leur date la plus tardive si aucune n'existe (lead time et prédécesseurs du Phase Template ; coût forecast repris quand il s'additionne).
- Budget : les lignes ACTUAL et BASELINE suivent l'activité projet ; dans chaque cellule une ligne est gardée (celle de l'activité projet, sinon celle du PO Number qui porte le plus) et les autres y sont ADDITIONNÉES (Amount et Target Amount) ; la ligne absorbée reste, masquée, à 0, ses Comments nommant la ligne gardée ; les lignes non additionnables restent masquées et sont annoncées avec leur montant ; les lignes ECE restent.
- Le Milestone d'index 4 (Gate B) se clôt avec Gate B Completion quand aucun Gate B Approval n'existe. Un rejeu reconnaît ses suppressions par leur Deleted By.
- **Sources** : Set_LevelUpdate.bas (en-tête, DELETED_BY_MARK, GATE_B_INDEX) ; Set_LevelBudget.bas (en-tête).

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
|---|---|---|---|---|---|
| C-CFG-01 | Liste Project Types | liste de valeurs ordonnée, chaque valeur active/inactive | TRANSFER ; RESOURCING ; INSOURCING ; NEW_SOURCE ; OTHER ; P&WC Strategic Transition ; Supplier Initiated - T1 Subtier Resourcing ; Low Level Spares Transition ; Supplier Initiated - T1 Relocation ; Supplier Initiated - T1 Subtier Relocation ; Non-WT/ Distributor VC Change (Add, Remove, Change) ; Unknown | `tb_value_lists` (List = PROJECT_TYPE) via *Setup > Referentials > Value Lists...* | Valeurs offertes au champ Project Type |
| C-CFG-02 | Liste Substantiation Types | idem | CR ; CRAM ; MD-CRAM ; QS ; MID-TRACK ; REMOVED ; REJECT ; LLS-NPI-MRP | `tb_value_lists` (List = SUBSTANTIATION_TYPE) | Type d'un PN Level ; décide quelles activités d'un Phase Template il reçoit |
| C-CFG-03 | Ensemble des listes configurables | 2 listes seulement | PROJECT_TYPE (« Project Types »), SUBSTANTIATION_TYPE (« Substantiation Types ») | codé en dur | Une application générique devrait permettre de créer d'autres listes |
| C-CFG-04 | Project Status | liste fermée | ACTIVE ; ON_HOLD ; COMPLETED ; CANCELLED (défaut ACTIVE) | codé en dur | Statut du projet ; COMPLETED / CANCELLED = projet fermé |
| C-CFG-05 | Project Phase | liste fermée | INITIATING ; DEFINING ; PLANNING ; LAUNCHING ; EXECUTING ; CLOSING (défaut INITIATING) | codé en dur | Phase du projet |
| C-CFG-06 | GWT Gate Status | liste fermée | NOT_STARTED ; IN_PROGRESS ; PASSED ; ON_HOLD (défaut NOT_STARTED) | codé en dur | Champ du projet |
| C-CFG-07 | Statuts d'activité | liste fermée | OPEN ; IN PROGRESS ; BLOCKED ; COMPLETED ; CANCELLED | codé en dur | Default Status d'un type ; statut fusionné |
| C-CFG-08 | Statut Part / Supplier | liste fermée | Active ; Inactive (défaut Active) | codé en dur | Offert ou non dans les listes |
| C-CFG-09 | Niveaux | 2 valeurs | PROJECT (« Project ») ; TRANSITION (« PN Level », ancien libellé « Part ») | codé en dur | Niveau d'un Activity Type, d'un Milestone |
| C-CFG-10 | Role Scope | 3 valeurs | PROJECT ; TRANSITION (« PN Level ») ; BOTH (défaut) | codé en dur | Où un rôle peut être tenu |
| C-CFG-11 | Catalogue des Activity Types | table : code, nom, ordre, lead time par défaut, niveau, type de référence, actif, stage, prédécesseurs, statut par défaut, task template, catégorie / type de budget par défaut | 76 types livrés — voir « Contenu livré A » | `tb_activity_types` via *Home > Data > Activity Types* ; semé par Set_Catalog | Types d'activité offerts partout |
| C-CFG-12 | Rôles | table : code, nom, scope, actif, ordre | 23 rôles livrés — voir « Contenu livré B » | `tb_roles` via *Setup > Referentials > Roles...* | Rôles affectables |
| C-CFG-13 | Project Stages | table : id, nom, couleur #rrggbb, On Transitions, ordre | S01 « Sourcing Strategy » #1f2a44 (On Transitions non) ; S02 « Project Launch » #22a7d6 (non) ; S04 « Development » #f2c500 (oui) ; S05 « Substantiation » #9b3f73 (oui) ; S06 « Project Take over » #3dbf9a (oui) ; S03 « Execution » retiré | `tb_project_stages` via *Home > Data > Project Stages* | Regroupement et couleur des types dans Schedule / Gantt |
| C-CFG-14 | Stage « aucun » | constante | id `NONE`, libellé « (none) » | codé en dur | Choix explicite « sans stage » |
| C-CFG-15 | Plus haut stage livré / premier id libre | entier | 6 → premier nouveau stage S07 | codé en dur | Numérotation des stages ajoutés |
| C-CFG-16 | Milestone Template DEFAULT | template + 7 Milestones | « Default (from catalogue) » — voir « Contenu livré C » | `tb_milestone_templates`, `tb_milestone_template_milestones` via *Home > Data > Milestone Templates* ; définition codée en dur | Template donné aux projets créés sans template |
| C-CFG-17 | Préfixes d'identifiants | texte | `TPL-` (Milestone Templates), `PTPL-` (Phase Templates), `S` (stages), `<template>-NN` (Milestones, items) | codé en dur | Forme des identifiants |
| C-CFG-18 | Phase Template eSync | template + items | nom « eSync » — voir « Contenu livré D » | `tb_phase_templates`, `tb_phase_template_items` via *Home > Data > Phase Templates* ; livré par data update 1 (définition codée en dur dans Dom_ESync) | Template proposé par l'assistant aux projets sans Phase Template |
| C-CFG-19 | Nom du template proposé par l'assistant | texte | « eSync » | codé en dur | L'assistant cherche le template par ce nom exact |
| C-CFG-20 | Longueur max. d'un code de type | entier | 30 | codé en dur | Troncature du code généré |
| C-CFG-21 | Préfixe réservé | texte | `CUSTOM_` (un code généré ne peut pas commencer ainsi → préfixe `TYPE_`) ; code vide → `TYPE` | codé en dur | Forme des codes |
| C-CFG-22 | Lead time max. | entier | 9 chiffres | codé en dur | Validation |
| C-CFG-23 | Séparateurs | texte | « ; » (prédécesseurs, types requis, Substantiation Types) ; « \| » (Task Template / Task Titles, clés) | codé en dur | Format de stockage |
| C-CFG-24 | Pas des ordres | entier | 10, 20, 30… (types, rôles, valeurs de listes, Milestones) ; 1, 2, 3… (stages) ; nouveau = max + 10 | codé en dur | Renumérotation |
| C-CFG-25 | Défauts d'un nouveau type | — | Active ; Level TRANSITION ; Default Status OPEN ; Stage NONE | codé en dur | Fiche type |
| C-CFG-26 | `Tracker_Perf` | bool | False | `tb_settings` via Settings... (« Log the timings ») | Journalise les temps |
| C-CFG-27 | `Tracker_VarianceAlertAmount` | nombre ≥ 0 (vide/0 = coupé) | 30000 | `tb_settings` via Settings... (« Alert amount ») | Mois en rouge dans Budget Variance si Forecast − Actual dépasse |
| C-CFG-28 | `Tracker_VarianceAlertPercent` | nombre ≥ 0 (vide/0 = coupé) | 10 | `tb_settings` via Settings... (« Alert % of forecast ») | Idem en % du forecast |
| C-CFG-29 | `Tracker_ScheduleColor_Project` / `_Part` / `_Transition` / `_Supplier` / `_Computed` | entier RGB 0..16777215 | 9851952 (#305496, RGB 48, 84, 150) pour chaque famille | `tb_settings` via Schedule Colors... | Couleur d'en-tête des familles de colonnes du Schedule |
| C-CFG-30 | Familles de colonnes | liste fermée | Project ; Part ; Transition ; Supplier ; Computed | codé en dur | Familles colorables |
| C-CFG-31 | `Tracker_PredecessorsSeeded` | bool | False | `tb_settings` (drapeau interne) | Le chaînage initial des prédécesseurs ne se fait qu'une fois |
| C-CFG-32 | `Tracker_DeveloperMode` | bool | False | `tb_settings` via *Setup > Tracker > Development Mode* | Mode développement |
| C-CFG-33 | `Tracker_BudgetProject` | texte (Project Number) | "" | `tb_settings`, écrit par Open Budget... | Projet affiché par la feuille Budget |
| C-CFG-34 | `Tracker_DefaultCurrency` | code devise | USD | `tb_settings` via *Setup > Settings > Currencies...* (autre sous-système) | Budget Currency d'un nouveau projet |
| C-CFG-35 | `Tracker_DocumentRoot` | texte « ANCHOR\|relative path » | vide | `tb_settings` via *Setup > Documents > Document Root...* (autre sous-système) | Racine des documents |
| C-CFG-36 | Réglages des vues (autres sous-systèmes, rappel) | — | `Tracker_ScheduleFixedColumns` "", `Tracker_ProjectScheduleFixedColumns` "", `Tracker_ScheduleDeadlineMode` / `CommentsMode` / `TasksMode` / `LeadTimeMode` / `ForecastCostMode` False, `Tracker_ScheduleHiddenStages` / `Tracker_ProjectScheduleHiddenStages` "", `Tracker_ScheduleView` / `Tracker_ProjectScheduleView` "", `Tracker_GanttScope` (vide, « *ALL* »), `Tracker_GanttScale` WEEKS (WEEKS / MONTHS / QUARTERS / YEARS), `Tracker_GanttShowClosed` False, `Tracker_GanttLevels` « PROJECT\|PART\|ACTIVITY » (+ STAGES, GATES, TASKS), `Tracker_GanttCriticalPath` SHOWN (HIDDEN), `Tracker_GanttBaseline` "", `Tracker_BudgetCurrency` "", `Tracker_BudgetView` FORECAST (BASELINE / FORECAST / ACTUAL / FORECAST + ACTUAL / ALL), `Tracker_BudgetBaselineVersion`, `Tracker_BudgetFrom` / `To` (janvier de l'année courante / décembre de l'année + 2), `Tracker_BudgetTypeFilter` ALL, `Tracker_BudgetDetailedMonths` 12 (1..120), `Tracker_BudgetLevel` ACTIVITY (PN_LEVEL / BUDGET_TYPE / CATEGORY / ACTIVITY), `Tracker_BudgetPastMonths` « By Month » (« By Year »), `Tracker_BudgetProjectTotal` False, `Tracker_BudgetGroupTotals` False, `Tracker_BudgetActivityTypes` "", `Tracker_BudgetActivityStatus` All (Active / Completed / Cancelled), `Tracker_VarianceProjectTotal` False, `Tracker_VarianceStatusMonth`, `Tracker_AgendaWeeks` 4 (1..26), `Tracker_MilestoneShow` ALL (LATE / SOON / MISSING / UNJUSTIFIED / DONE), `Tracker_MilestoneProject` "", `Tracker_ActualsClosedThrough` | `tb_settings` (schema/settings.yaml) ; réglés par leurs vues | Détail dans les inventaires des vues |
| C-CFG-37 | Préfixe et forme des réglages | texte | préfixe `Tracker_` ; valeurs longues découpées en 10 morceaux au plus | codé en dur | Stockage clé / valeur |
| C-CFG-38 | Nom du fichier de données | texte | suffixe « -Tracker », extension « .xlsx », stem par défaut « New » | codé en dur | Nom proposé à l'enregistrement |
| C-CFG-39 | Ordre des vues | liste | Project Schedule ; PN Level Schedule ; Budget ; Agenda ; Gantt Chart ; Milestones ; Budget Variance | codé en dur | Ordre des feuilles |
| C-CFG-40 | Inventaire des tables | listes | 24 tables de travail, 11 tables de référence, 2 tables système (voir § 4) | codé en dur (Set_Rules) | Reset / Verify / Archive |
| C-CFG-41 | Adresse du rapport WATS | URL | https://webcon.pwc.ca/db/1/app/1050/report/392 | codé en dur | Bouton « Open WATS report » |
| C-CFG-42 | Colonnes minimales du rapport WATS (texte d'aide) | texte | Instance number, Project Name, Part Number, Description, current and future supplier (name and code) | codé en dur | Aide de la page WATS |
| C-CFG-43 | Pages et libellés de l'assistant | liste | Start, Projects, Parts, PN Levels, Suppliers, Templates, ECE, Dates, Ready ; titres, textes, aides et messages | codé en dur | Parcours fixe |
| C-CFG-44 | Aide par Substantiation Type | texte par type | CR : « full substantiation at the new supplier: development, the substantiation tests, FAIR and takeover » ; CRAM et MD-CRAM : « reduced substantiation: development, a side-by-side test, FAIR and takeover » ; QS : « takeover without new substantiation tests: development checks, PPAP, takeover and the buyer checklist » ; MID-TRACK et LLS-NPI-MRP : « no activities of its own: the common activities only » ; REMOVED : « the part is taken out of the transfer: the common activities only » ; REJECT : « the transfer of this part is refused: the common activities only » ; (blank) : « not sure? The common activities only » | codé en dur | Aide de la page PN Levels (un type inconnu n'affiche que son nom) |
| C-CFG-45 | Ancre de date proposée | code de type | `LAUNCH_GATE_A` (Gate A Completion) | codé en dur | Activité proposée par « Set a start date... » |
| C-CFG-46 | Mot du Schedule pour « non daté » | texte | « Missing » | codé en dur | Résumés de l'assistant |
| C-CFG-47 | Fournisseurs par rôle dans l'assistant | entier | 3 lignes par rôle (Current, Future) | codé en dur | Au-delà, refus et renvoi à la fenêtre Suppliers... |
| C-CFG-48 | Statuts fermés d'un PN Level | liste | COMPLETED ; COMPLETE ; CANCELLED ; CANCELED | codé en dur | Ne reçoit ni activités ni fournisseurs en lot |
| C-CFG-49 | Attente d'un clic de l'assistant | entiers | réessai toutes les 2 s, 5 fois | codé en dur | Concurrence avec une autre commande |
| C-CFG-50 | Tailles de l'assistant | points / lignes | largeur 540 à 780 pt (marge écran 24 pt), hauteur de contenu 432 pt ; formulaires rapides 420 pt, collage 480 pt et 12 lignes ; listes 3 à 9 lignes selon la page | codé en dur | Présentation (propre à Excel) |
| C-CFG-51 | Plafonds de texte | entiers | 12 lignes nommées dans la question d'effacement de lignes fournisseurs ; 90 caractères de noms dans le formulaire Lead time ; 3 projets nommés dans le résumé Create for all ; 2 fichiers ECE nommés ; 8 parts nommées dans une fusion ; 30 000 caractères de Comments ; 5 lieux nommés dans le refus de scope | codé en dur | Longueur des messages |
| C-CFG-52 | Types visés par le data update 8 | codes | `LAUNCH_CRAM_CR_APPRO`, `LAUNCH_GATE_B` ; Milestone Gate B = index 4 ; marque « Tracker data update 8 » | codé en dur | Migration de niveau |
| C-CFG-53 | Classeur de démonstration | jeu de données | voir « Contenu livré E » | codé en dur (Set_Demo) | Données d'essai fictives |
| C-CFG-54 | Tables suivies par l'assistant (« hors assistant ») | liste | tb_activities, tb_tasks, tb_sourcing, tb_projects, tb_parts, tb_transition | codé en dur | Décide effacer / marquer dans Remove... |
| C-CFG-55 | En-têtes reconnus d'une liste de parts collée | listes | numéro : partnumber, partno, partnum, pn, number, itemnumber, itemno, itemnum ; description : description, partdescription, desc, partdesc, itemdescription, itemdesc | codé en dur | Première ligne d'en-têtes ignorée |
| C-CFG-56 | Lectures de booléens | listes | vrai : TRUE, 1, Yes, Vrai, Oui ; faux : FALSE, 0, No, Faux, Non ; écrit « True »/« False » ou « Yes »/« No » selon la table | codé en dur | Compatibilité de données |
| C-CFG-57 | Rôles de sourcing et modes d'approvisionnement (démo) | valeurs | Sourcing Role CURRENT / FUTURE ; Material Supply Mode VSM / USM | codé en dur (propriétaire : sous-système sourcing) | Lignes de sourcing |

### Contenu livré A — 76 Activity Types (C-CFG-11)

Format : code | nom | ordre | lead time par défaut (jours) | niveau | type de référence | stage. Tous actifs sauf mention.

| Code | Name | Sort | Lead | Level | Reference Type | Stage |
|---|---|---|---|---|---|---|
| INIT_SSRB | SSRB Sourcing Strategy | 10 | 30 | PROJECT | | S01 |
| INIT_PN_LIST | Part Number List | 11 | 15 | PROJECT | | S01 |
| INIT_ERF | Export Review Form | 12 | 15 | PROJECT | ERF | S01 |
| INIT_RFQ | Request for Quotation | 13 | 45 | PROJECT | | S01 |
| INIT_RFQ_ANALYSIS | RFQ Analysis | 14 | 15 | PROJECT | RFQ_ANALYSER | S01 |
| INIT_SOURCE_SELECTION | Source Selected | 15 | 15 | PROJECT | | S01 |
| INIT_QUOTE_RECEIVED | Quote Received | 15.5 | 15 | PROJECT | | S01 |
| INIT_WATS_PROJECT | Project Created in WATS | 16 | 10 | PROJECT | | S01 |
| INIT_SOURCING_CHECKLIST | Sourcing Checklist | 17 | 10 | PROJECT | SOURCING_CHECKLIST | S01 |
| INIT_HANDOFF | Handoff to Transition Team | 18 | 10 | PROJECT | | S01 |
| INIT_TRANSITION_REQUEST | Transition project request | 19 | 15 | PROJECT | | S01 |
| PGA_PRELIM_IO | Preliminary IO | 20 | 10 | PROJECT | | S02 |
| PGA_NHA | NHA / Functionality Analysis | 21 | 30 | PROJECT | | S02 |
| PGA_CHECKLIST | Pre-Gate A Checklist | 22 | 10 | PROJECT | | S02 |
| PGA_MEETING | Pre-Gate A Meeting | 23 | 30 | PROJECT | | S02 |
| LAUNCH_PRE_GATE_A | Pre-Gate A Completion | 24 | 30 | PROJECT | | S02 |
| LAUNCH_ECE | ECE- Engineering Cost Estimate | 30 | 30 | PROJECT | ECE | S02 |
| GA_QCE | Quality Cost Estimate | 31 | 20 | PROJECT | QCE | S02 |
| GA_MAME | MA/ME Estimate | 32 | 20 | PROJECT | MAME_ESTIMATE | S02 |
| LAUNCH_MAM | MAM Approval | 33 | 30 | PROJECT | | S02 |
| LAUNCH_BC | Business Case | 34 | 45 | PROJECT | | S02 |
| GA_WRITEUP | Business Write-up | 35 | 10 | PROJECT | BUSINESS_WRITEUP | S02 |
| LAUNCH_ECAR | eCAR Approval | 36 | 30 | PROJECT | | S02 |
| GA_IPT_MEETING | IPT Meeting | 37 | 30 | PROJECT | | S02 |
| LAUNCH_GATE_A | Gate A Completion | 38 | 90 | PROJECT | | S02 |
| GB_WBS_IO | WBS / IO / Network | 40 | 15 | PROJECT | | S02 |
| GB_GATE_B | Gate B Approval | 41 | 15 | PROJECT | | S02 |
| GB_SUPPLIER_KICKOFF | Supplier Kick-off Meeting | 42 | 15 | PROJECT | | S02 |
| LAUNCH_LINK_CR | CR / CRAM Created | 43 | 20 | TRANSITION | | S02 |
| LAUNCH_CRAM_CR_APPRO | CRAM/CR Approval | 44 | 30 | PROJECT | | S02 |
| LAUNCH_5012_APPROVAL | 5012 Approval | 45 | 30 | TRANSITION | FORM_5012 | S02 |
| LAUNCH_GATE_B | Gate B Completion (NNPO Placed) | 46 | 30 | PROJECT | NNPO | S02 |
| GB_EUS | End User Statement | 47 | 20 | TRANSITION | EUS | S02 |
| DEV_NRE | NRE | 49 | 30 | TRANSITION | | S04 |
| DEV_DVP | DVP Approval | 49.5 | 30 | TRANSITION | DVP | S04 |
| DEV_RM_ALLOC | Raw Material Allocation | 50 | 120 | TRANSITION | | S04 |
| DEV_SUPPLIER_RM | Supplier RM Received | 51 | 60 | TRANSITION | | S04 |
| DEV_SHD | Substantiation Hardware Development | 52 | 90 | TRANSITION | | S04 |
| DEV_PPAP | PPAP Interim B Completion | 53 | 60 | TRANSITION | | S04 |
| DEV_HPOD | Hardware Promise on dock | 54 | 30 | TRANSITION | | S04 |
| SUBSTANTIATION_FAIR_SUB | FAIR Submission | 56 | 15 | TRANSITION | | S05 |
| SUBSTANTIATION_FAIR | FAIR Inspection | 57 | 30 | TRANSITION | | S05 |
| SUBSTANTIATION_FAIR_VALIDATION | FAIR Validation | 57.5 | 120 | TRANSITION | | S05 |
| SUBSTANTIATION_LRS_LAIR | LRS/LAIR | 58 | 20 | TRANSITION | | S05 |
| SUBSTANTIATION_KCC | Key Characteristic Comparison | 58.5 | 15 | TRANSITION | | S05 |
| SUBSTANTIATION_SXS | Side by Side | 59 | 15 | TRANSITION | | S05 |
| SUBSTANTIATION_SBS_APPRO | SBS Approval | 60 | 15 | TRANSITION | | S05 |
| SUBSTANTIATION_TF | Trial fit | 62 | 15 | TRANSITION | | S05 |
| SUBSTANTIATION_OJQC | Oil Jet Quality Comparison | 63 | 10 | TRANSITION | | S05 |
| SUBSTANTIATION_OJFC | Oil Jet Flow Comparison | 64 | 10 | TRANSITION | | S05 |
| SUBSTANTIATION_SPT | Salt Spray Test | 65 | 30 | TRANSITION | | S05 |
| SUBSTANTIATION_FTAB | Flow Test A/B | 66 | 20 | TRANSITION | | S05 |
| SUBSTANTIATION_ETAB | Engine Test A/B | 67 | 45 | TRANSITION | | S05 |
| SUBSTANTIATION_PETAB | Prod Engine Test A/B | 68 | 45 | TRANSITION | | S05 |
| SUBSTANTIATION_3DOWTC | 3D Overlay for Wall Thickness Check | 69 | 15 | TRANSITION | | S05 |
| SUBSTANTIATION_PTC | Patch Test Comparison | 70 | 10 | TRANSITION | | S05 |
| SUBSTANTIATION_WC | Weight Comparison | 71 | 10 | TRANSITION | | S05 |
| SUBSTANTIATION_ABETITC | A/B E&Ti Test/Check | 72 | 30 | TRANSITION | | S05 |
| SUBSTANTIATION_FPV | Fire Proof Validation | 73 | 30 | TRANSITION | | S05 |
| DEV_DVPM | DVPM Approval | 73.5 | 30 | TRANSITION | DVPM | S05 |
| SUBSTANTIATION_PRI | PRI | 74 | 30 | TRANSITION | | S05 |
| SUBSTANTIATION_FORM3 | Form 3 Approval | 75 | 20 | TRANSITION | FORM_3 | S05 |
| TAKEOVER_CHO | Contingency Hardware Order | 75.5 | 90 | TRANSITION | | S06 |
| TAKEOVER_UPPAP_INTERIM | UPPAP Interim | 76 | 30 | TRANSITION | | S06 |
| TAKEOVER_PPAPIA | PPAP Interim A or full Completion | 77 | 45 | TRANSITION | | S06 |
| DEV_RISK_RELEASE | Risk Release | 79 | 20 | TRANSITION | | S05 |
| TAKEOVER_GCA | Gate C Approval | 80 | 30 | TRANSITION | | S06 |
| PGC_BUYER_CHECKLIST | Post-Gate C Buyer Checklist | 81 | 15 | TRANSITION | | S06 |
| TAKEOVER_SAPPC | SAP Parameters Change | 82 | 30 | TRANSITION | | S06 |
| TAKEOVER_POST_GC_PO | Production PO | 83 | 20 | TRANSITION | | S06 |
| PGC_PRODUCTION_STORE | Move Part to Production Store | 84 | 10 | TRANSITION | | S06 |
| TAKEOVER_PN_COMPLETION | PN Completion | 85 | 15 | TRANSITION | | S06 |
| TAKEOVER_TRANSITION_DONE | Transition Completed | 86 | 15 | TRANSITION | | S06 |
| PGC_POST_MORTEM | Post-Mortem Meeting | 87 | 15 | PROJECT | | S06 |
| TAKEOVER_POST_GC_CLOSE | Project Closing | 88 | 30 | PROJECT | | S06 |
| TAKEOVER_POST_GC_5012 | Post Gate C - 5012 (livré INACTIF) | 89 | 20 | TRANSITION | | S06 |

### Contenu livré B — 23 rôles (C-CFG-12)

Tous actifs. Code | nom | scope | ordre : STO_PROJECT « Support to Operation - Project » BOTH 10 ; PROJECT_LEADER « Project Leader » PROJECT 20 ; PROJECT_COORDINATOR « Project Coordinator » BOTH 30 ; PCE « PCE » BOTH 40 ; PCE_NAME « PCE Name » PROJECT 50 ; ME « ME » BOTH 60 ; MA_ME « MA/ME » BOTH 70 ; MA_NAME « MA Name » PROJECT 80 ; TQE « TQE » BOTH 90 ; FINANCIAL_ANALYST « Financial Analyst » PROJECT 100 ; CONTRACT « Contract » PROJECT 110 ; CM_FUTURE « Future Commodity Manager (VSM) » BOTH 120 ; CM_CURRENT « Current Commodity Manager (VSM) » BOTH 130 ; NDT « NDT » BOTH 140 ; METALLURGICAL_SD « Metallurgical Supplier Development » BOTH 150 ; MATERIAL_ENGINEERING « Material Engineering » BOTH 160 ; NPI « NPI » BOTH 170 ; TT_ASSOCIATE_DIRECTOR « Technical Transition Project Associate Director » PROJECT 180 ; OPM_MANAGER « OPM Manager » PROJECT 190 ; TECHNICAL_PM « Technical Project Manager » PROJECT 200 ; STO_NAME « STO Name » PROJECT 210 ; STO_PE « STO-PE » BOTH 220 ; PCE_DESIGN « PCE - Design » BOTH 230.

### Contenu livré C — Milestones du template DEFAULT (C-CFG-16)

| # | Milestone Name | Level | Closing Activity | Required Type Codes |
|---|---|---|---|---|
| 1 | Initiating | PROJECT | INIT_TRANSITION_REQUEST | INIT_TRANSITION_REQUEST ; INIT_SOURCE_SELECTION |
| 2 | Pre-Gate A | PROJECT | LAUNCH_PRE_GATE_A | LAUNCH_PRE_GATE_A |
| 3 | Gate A | PROJECT | LAUNCH_GATE_A | LAUNCH_GATE_A ; LAUNCH_ECE ; LAUNCH_BC ; LAUNCH_MAM ; LAUNCH_ECAR |
| 4 | Gate B | PROJECT | LAUNCH_GATE_B | LAUNCH_GATE_B |
| 5 | Gate C | TRANSITION | TAKEOVER_GCA | TAKEOVER_GCA ; DEV_RM_ALLOC ; DEV_SHD ; DEV_PPAP ; DEV_HPOD ; DEV_DVP ; TAKEOVER_PPAPIA |
| 6 | Post-Gate C - Transition Completed | TRANSITION | TAKEOVER_SAPPC | TAKEOVER_SAPPC |
| 7 | Post-Gate C - Project Closing | PROJECT | (aucune) | (aucun) — jamais Done, ne bloque rien |

### Contenu livré D — Phase Template eSync (C-CFG-18)

Lu dans la dépendance Dom_ESync (définition seule). Format : type | lead time (jours, vide = défaut du type) | prédécesseurs propres | Substantiation Types. Une ligne sans prédécesseur donné reçoit la ligne qui la précède dans la liste de sa variante (la première ligne commune reste sans prédécesseur).
- Communs (étapes projet, tous types) : INIT_SOURCE_SELECTION (vide) ; INIT_QUOTE_RECEIVED (vide) ; INIT_TRANSITION_REQUEST 1 ; LAUNCH_PRE_GATE_A 30 ← INIT_TRANSITION_REQUEST ; LAUNCH_ECE 20 ← LAUNCH_PRE_GATE_A ; LAUNCH_MAM 60 ← LAUNCH_PRE_GATE_A ; LAUNCH_BC 30 ← LAUNCH_ECE;LAUNCH_MAM ; LAUNCH_ECAR 30 ← LAUNCH_BC ; LAUNCH_GATE_A 20 ← LAUNCH_ECAR ; LAUNCH_CRAM_CR_APPRO 25 ← LAUNCH_GATE_A ; LAUNCH_GATE_B 15 ← LAUNCH_GATE_A.
- Variante « CR » : DEV_NRE (vide) ; DEV_DVP 60 ← LAUNCH_CRAM_CR_APPRO ; DEV_RM_ALLOC 1 ← LAUNCH_GATE_B ; DEV_SHD 120 ← DEV_DVP ; DEV_PPAP 30 ← DEV_SHD ; DEV_HPOD 10 ← DEV_PPAP ; SUBSTANTIATION_FAIR_VALIDATION 120 ← DEV_DVP;DEV_HPOD ; puis, chacun 1 jour ← DEV_DVP;DEV_HPOD : SUBSTANTIATION_KCC, _SXS, _TF, _OJQC, _OJFC, _SPT, _FTAB, _ETAB, _PETAB, _3DOWTC, _PTC, _WC, _ABETITC, _FPV ; DEV_DVPM 20 ← FAIR Validation + les 14 précédents ; TAKEOVER_CHO 60 ← DEV_DVPM ; TAKEOVER_PPAPIA 30 ← TAKEOVER_CHO ; TAKEOVER_GCA 20 ← TAKEOVER_PPAPIA ; TAKEOVER_SAPPC 10 ← TAKEOVER_GCA.
- Variante « CRAM; MD-CRAM » : DEV_RM_ALLOC 1 ← LAUNCH_GATE_B ; DEV_SHD 120 ← LAUNCH_CRAM_CR_APPRO ; DEV_PPAP 30 ← DEV_SHD ; DEV_HPOD 10 ← DEV_PPAP ; SUBSTANTIATION_FAIR_VALIDATION 120 ; SUBSTANTIATION_SXS 1 ; TAKEOVER_CHO 60 ; TAKEOVER_PPAPIA 30 ← TAKEOVER_CHO ; TAKEOVER_GCA 20 ← TAKEOVER_PPAPIA ; TAKEOVER_SAPPC 10 ← TAKEOVER_GCA.
- Variante « QS » : DEV_RM_ALLOC 1 ← LAUNCH_GATE_B ; DEV_SHD 120 ← LAUNCH_CRAM_CR_APPRO ; DEV_PPAP 30 ← DEV_SHD ; DEV_HPOD 10 ← DEV_PPAP ; TAKEOVER_CHO 60 ← DEV_HPOD ; TAKEOVER_PPAPIA 30 ← TAKEOVER_CHO ; PGC_BUYER_CHECKLIST 20 ← TAKEOVER_PPAPIA ; TAKEOVER_SAPPC 10 ← PGC_BUYER_CHECKLIST.
- Un PN Level sans Substantiation Type, ou d'un type sans variante (MID-TRACK, REMOVED, REJECT, LLS-NPI-MRP), ne reçoit que les activités communes.

### Contenu livré E — Classeur de démonstration (C-CFG-53)

- Base : nouveau classeur + catalogue livré (A, B) + tous les data updates depuis 0 (stages, eSync).
- Suppliers (Status Active) : 100234 « Northwind Castings » (Canada) ; 100871 « Contoso Precision » (United States) ; 101552 « Fabrikam Machining » (Mexico).
- Parts (Status Active) : 0332417130 « Bracket, oil pump » (zéro de tête) ; 3072215-01 « Housing, gearbox » ; 3109874 « Seal ring » ; 3245560 « Tube assembly, fuel ».
- Employees (Is Active vrai ; Email = prenom.nom@example.com en minuscules) : E1001 Alex Martin (Transition) ; E1002 Sam Tremblay (Engineering) ; E1003 Robin Gagnon (Quality).
- Projects : DEMO-001 « Demo - Gearbox resourcing » (décalage 0) ; DEMO-002 « Demo - Fuel system resourcing » (décalage 30). Pour chacun : Project Description « Sample project of the demo workbook. », Business Unit « Demo », Project Start date = aujourd'hui + décalage − 60, Project End Date = aujourd'hui + décalage + 420, Budget Currency USD, Project Status ACTIVE, Project Phase INITIATING, GWT Gate Status NOT_STARTED.
- Role Assignments (Is Primary vrai) : DEMO-001 / PROJECT_COORDINATOR / E1001 ; DEMO-002 / PROJECT_COORDINATOR / E1002.
- PN Levels (Status OPEN, PN Comments « Demo transition. ») avec deux lignes de sourcing chacun (CURRENT en mode VSM, FUTURE en mode USM, Currency USD) : DEMO-001 × 0332417130 : Northwind 41.5 → Contoso 38.2 ; DEMO-001 × 3072215-01 : Northwind 1250 → Fabrikam 1180 ; DEMO-002 × 3109874 : Contoso 3.1 → Fabrikam 2.75 ; DEMO-002 × 3245560 : Fabrikam 212 → Contoso 199.5 (Unit Cost).
- Activités (12, créées par l'API du Schedule) : par projet, INIT_SOURCE_SELECTION (Forecasted Completion Date = aujourd'hui − 45, puis fermée) et LAUNCH_GATE_A (aujourd'hui + 20) ; par PN Level de rang r = 1..4, DEV_DVP (aujourd'hui + 10 + 7r) et SUBSTANTIATION_FAIR_VALIDATION (aujourd'hui + 90 + 14r).
- Budget : sur les deux premières activités DEV_DVP (PN Levels de DEMO-001) : Forecasted Total Cost 13 500, Expense Category SUBSTANTIATION, Currency = devise du projet ; puis un brouillon de baseline tiré du forecast pour le projet concerné, à approuver par *Budget > Baseline > Apply Revision*.
- Rapport final : « Sample data: 2 projects, 4 parts, 3 suppliers, 4 PN Levels with their sourcing lines, 3 employees. », « Activities created: N. », « Activity costs set: N. », « Baseline drafts taken from the forecast: N … », puis « The names and numbers are fictitious: use it to try things, never as a working file. » ; non enregistré (nom suggéré « Demo-Tracker.xlsx »).

## 4. Données

| Table | Colonnes (type) | Clé / relations | Remarques |
|---|---|---|---|
| `tb_projects` | Project Number, Project Name, Related project, eCAR #, Project IO # (Budget and Capital), Business Case #, MAM #, Comments, Project ID (id), Project Description, Project Type, Project Status, Project Phase, Project Category, Business Unit, Engine Family, Project Grouping, Project Space, Department Name, Department Number, GWT Gate Status, ECE Number, WBS Number, Network Number, EMO Number, Project Start date (Handoff de WATS) (date), Project End Date (date), Budget Currency, Milestone Template, Phase Template, SAP 200 000000, SAP 800 000000, Deleted On (date), Deleted By, ECE Comments, Project Scope, Project Leader name | clé Project ID (UUID) ; Project Number unique ; Milestone Template → `tb_milestone_templates.Template ID` ; Phase Template → `tb_phase_templates.Template ID` ; Project Type → liste PROJECT_TYPE | suppression logique ; nom recopié sur PN Levels et activités |
| `tb_parts` | Part Number (texte), PN Description, Status, Comments, Part ID (id), Deleted On, Deleted By | clé Part ID ; Part Number unique | suppression logique |
| `tb_part_demand` | Demand ID (id), Part ID (id), Year, Quantity, Source Type | → `tb_parts` | non montrée dans la fiche Part ; empêche l'effacement d'une part par Remove... |
| `tb_suppliers` | Supplier Number, Supplier Name, Country, Status, Comments, Supplier ID (id) | clé Supplier ID ; Supplier Number unique | pas de suppression (Status Active / Inactive) |
| `tb_employees` | Employee ID (id), Employee Number, First Name, Last Name, Email, Department, Is Active (bool), Comments | clé Employee ID | Is Active vide = actif |
| `tb_roles` | Role ID (id), Role Code, Role Name, Role Scope, Is Active (bool), Sort Order | clé Role ID ; Role Code unique, porté par les affectations | |
| `tb_assignments` | Assignment ID (id), Project Number, Transition Key (« PROJECT\|PART », vide = projet), Role Code, Employee Number (copie), Is Primary (bool), Comments, Employee ID (id) | → `tb_employees` ; Role Code → `tb_roles` ; Project Number → `tb_projects` | suppression réelle ; un Primary par (projet, clé, rôle) |
| `tb_value_lists` | List, Value, Sort Order, Is Active (texte « Yes » / « No » / vide = actif) | clé composite List + Value | |
| `tb_activity_types` | Activity Type Code, Activity Type Name, Is Active (bool), Sort Order, Default Status, Default Lead Time, Level, Reference Type, Task Template (titres joints par « \| »), Parallel With Previous (« Yes » / vide), Predecessors (codes joints par « ; »), Stage, Default Expense Category, Default Budget Type | clé = code ; Stage → `tb_project_stages.Stage ID` ; Reference Type → `tb_reference_types` ; le NOM du type est la référence dans `tb_activities.Activity Type`, `tb_budget_entries.Activity Key`, `tb_ece.Activity Type` | colonne « Used » dérivée (activités vivantes du type) |
| `tb_project_stages` | Stage ID (id), Stage Name, Color (« #rrggbb »), On Transitions (« Yes » / vide), Sort Order | clé Stage ID (S01…) | réécrite en entier |
| `tb_milestone_templates` | Template ID (id), Template Name | clé Template ID (DEFAULT, TPL-NN) | |
| `tb_milestone_template_milestones` | Milestone ID (« <Template ID>-NN »), Template ID, Milestone Name, Level, Milestone Type Code (= Closing Activity), Required Type Codes (joints par « ; »), Sort Order | → `tb_milestone_templates` ; codes → `tb_activity_types` | réécrite en entier avec la table des templates |
| `tb_phase_templates` | Template ID (id), Template Name | clé Template ID (PTPL-NN) ; nom unique | |
| `tb_phase_template_items` | Item ID (« <Template ID>-NN »), Template ID, Activity Type Code, Task Titles (joints par « \| »), Lead Time, Predecessors, Sort Order, Substantiation Types (joints par « ; », vide = tous) | → `tb_phase_templates` ; code → `tb_activity_types` | Lead Time / Predecessors vides = défaut courant du type |
| `tb_settings` | Key, Value | clé Key (`Tracker_*`) | voir § 3 |
| `tb_meta` | Key, Value | clé Key | `schema_version`, `min_addin_schema`, date de création, origine v1 |
| `tb_transition` (lu / écrit via le Schedule) | Transition ID, Project Number, Project Name, Project ID, Part Number, Part ID, Status, Substantiation Type, PN Comments, … | → projets / parts ; clé métier « PROJECT\|PART » | lu par l'assistant ; écrit par la démo et par les API du Schedule |
| `tb_sourcing` (via le sourcing) | Transition ID, Sourcing Role, Supplier ID, Supplier Number, Supplier Name, Material Supply Mode, Unit Cost, Currency, … | → transition / suppliers | écrit par la démo et par Set suppliers... |
| `tb_activities`, `tb_tasks`, `tb_budget_entries`, `tb_ece`, `tb_actual_corrections` | (autres sous-systèmes) | | lus / modifiés par le changement de niveau, le renommage d'un type, Remove... et le data update 8 |

Inventaire des tables (Set_Rules) : tables de travail = tb_projects, tb_parts, tb_suppliers, tb_transition, tb_sourcing, tb_activities, tb_tasks, tb_purchase_orders, tb_po_lines, tb_external_refs, tb_quotes, tb_part_demand, tb_employees, tb_assignments, tb_budget_entries, tb_baseline_versions, tb_ece, tb_ece_activity_map, tb_log, tb_schedule_baselines, tb_schedule_baseline_dates, tb_activity_spread, tb_actual_corrections, tb_project_events ; tables de référence = tb_activity_types, tb_reference_types, tb_roles, tb_value_lists, tb_project_stages, tb_milestone_templates, tb_milestone_template_milestones, tb_phase_templates, tb_phase_template_items, tb_schedule_views, tb_currencies ; tables système = tb_settings, tb_meta. Tables retirées reconnues : tb_schedule_matrix, tb_activity_groups.

Valeurs dérivées : libellé de stage « NN - Name » ; libellé d'employé « Last, First (number) » ; clé d'activité PROJECT|PART||TYPE ; Transition Key PROJECT|PART (normalisés) ; compteur Used ; état « New » de l'assistant (en mémoire, non stocké).

## 5. Points d'attention pour le portage

- **Propre à Excel, à ne pas reproduire tel quel** : classeur de données + complément, feuilles de données masquées, nom caché `Tracker_Data`, Rebuild / Verify / Freeze Panes / Refresh Ribbon, largeurs en points, fenêtre non modale rattachée à un classeur, réessais de clic (2 s × 5), « autre tracker passé au premier plan », avertissement « Close the tracker WITHOUT saving », découpage des réglages en morceaux, lecture des booléens français, nombres ambigus selon les paramètres régionaux (la règle de refus de « 12,000 » reste utile si la saisie libre est gardée).
- **Besoin métier réel** : tous les référentiels et leurs règles (unicité et immuabilité des numéros, désactivation plutôt que suppression, suppression logique restaurable avec cascade, Primary unique, scope des rôles), les templates (Milestone, Phase) avec variantes par Substantiation Type, l'ordre manuel du catalogue, la conversion de niveau avec conservation des totaux, l'assistant pas à pas et son « Remove... » limité à ce que la session a créé.
- **Mono-utilisateur** : le code suppose un seul éditeur à la fois (classeur dans un dossier SharePoint synchronisé). Les fenêtres « tout ou rien » (Value Lists, Project Stages, Milestone Templates) réécrivent la table entière au OK : en multi-utilisateur il faudra un contrôle de version ou des écritures par ligne. Chaque geste = un commit ; « Create for all » fait un commit par projet et s'arrête au premier échec.
- **Référence par le nom** : les activités, lignes de budget et lignes ECE référencent le type d'activité par son NOM (d'où la propagation et le refus de collision au renommage) ; les affectations portent Role Code et une copie d'Employee Number ; les PN Levels portent des copies de noms. Une application générique devrait référencer par identifiant.
- **Listes fermées codées en dur** à rendre configurables : statuts et phases de projet, GWT Gate Status, statuts d'activité, niveaux (deux niveaux seulement : Project et PN Level), scopes de rôle, familles de colonnes, les deux seules listes de valeurs, l'aide par Substantiation Type, l'ancre `LAUNCH_GATE_A`, le nom « eSync », l'URL WATS, la définition du template DEFAULT et d'eSync.
- **Surprises** :
  - Le catalogue livré compte 76 types dans le code, alors que `docs/monter-un-classeur.md` dit 74 et le README de setup 72 (le code fait foi).
  - Le README des référentiels parle encore de « Gate Templates » ; l'interface dit « Milestone Templates » et « Closing Activity » ; l'identifiant de commande reste `Ref_GateTemplates` et la colonne `Milestone Type Code`.
  - La colonne Level de « All Activity Types... » affiche « Project » / « Part » alors que le reste de l'application dit « PN Level ».
  - `Set_Rules` n'est pas un écran : c'est un module de règles pures (aucun « écran des règles » n'existe).
  - Les stages livrés sautent S03 (retiré) ; un stage supprimé laisse ses types sans stage, sans réaffectation.
  - Le semis du catalogue n'insère que ce qui manque : un type livré modifié ou désactivé par l'équipe n'est jamais rétabli, et un type livré dont le nom est déjà pris n'est pas ajouté.
  - Un item de Phase Template vide « suit le défaut COURANT du type » : changer le lead time d'un type change les futurs projets sans toucher au template.
  - Un Milestone sans Closing Activity (n° 7 du DEFAULT) n'est jamais Done.
  - « Remove... » de l'assistant efface réellement (pas de restauration) alors que partout ailleurs la suppression est logique ; la suppression d'une affectation est elle aussi réelle.
  - Ni la conversion de niveau, ni Delete de niveau, ni Remove... ne passent par Undo.
  - La fusion de niveau ferme l'ancienne activité en COMPLETED (et non CANCELLED) pour que son forecast passé continue de compter.
  - Dans l'assistant, « Create for all » redonne une activité que l'utilisateur avait supprimée si le template la contient.

## 6. Non couvert

- `src/features/referentials/Ref_LevelConvert.bas` : lignes 1 à 420 lues en entier ; lignes 420 à 842, commentaires et signatures seulement.
- `src/features/referentials/Ref_LevelPast.bas`, `Ref_LevelStage.bas`, `Ref_LevelWrite.bas` : en-têtes de module seulement (le détail des écritures de la conversion de niveau n'a pas été vérifié ligne à ligne).
- `src/features/setup/Set_LevelUpdate.bas`, `Set_LevelBudget.bas` : en-têtes et constantes seulement (data update 8).
- `src/features/setup/Set_GuideLists.bas`, `Set_GuideLevels.bas`, `Set_GuideLevelTypes.bas`, `Set_GuideTemplates.bas`, `Set_GuideWats.bas`, `Set_GuideDriver.bas`, `Set_GuideSuppliers.bas`, `Set_GuideDates.bas`, `Set_GuideEce.bas` : commentaires, signatures, constantes et messages lus ; corps des procédures non lus en entier.
- `src/domain/Dom_GuideTemplates.bas`, `Dom_GuideSuppliers.bas`, `Dom_GuideEce.bas`, `Dom_GuideWindow.bas`, `Dom_GuideMap.bas`, `Dom_GuideDates.bas` : fonctions publiques lues ; fonctions privées non lues (ou lues en version condensée).
- `src/domain/Dom_Text.bas` : signatures publiques et commentaires seulement.
- `src/features/setup/README.md` : 150 premières lignes seulement.
- Dépendances hors périmètre lues partiellement : `Dom_LevelChange.bas`, `Dom_LevelConvert.bas`, `Dom_LevelPast.bas` (en-têtes et fonctions choisies), `Dom_ESync.bas` (définition du template seulement), `Dom_Roles.bas` (début). Non lues : `Dom_Phases.bas`, `Set_DataUpdates.bas`, `Sch_Transitions.bas`, `Sch_PhaseApply.bas`, `Sch_Dates.bas`, `Sch_SourcingRoles.bas`, `Imp_Wats.bas`, `Imp_Ece.bas`, les classes de formulaires `Frm_*` et les UserForms.
- Le contenu exact du template eSync réellement écrit dans un classeur (après les data updates 1 et 5) n'a pas été vérifié au-delà de la définition de `Dom_ESync`.
