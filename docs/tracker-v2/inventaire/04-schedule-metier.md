# Schedule — logique métier : projets, PN Levels, activités, tâches, dates, dépendances, Phase Templates, sourcing

## 1. Fonctionnalités

### F-SCH-01 — Onglet de ruban « Schedule » contextuel aux deux feuilles Schedule
- **Déclencheur** : automatique — l'onglet `Schedule` n'apparaît que sur les feuilles « Project Schedule » et « PN Level Schedule ». Groupes et boutons : `Activity` (Add Parts Activities, Add Project Activity, Create Here, Edit Activity, Delete Activity, Close Activity) ; `Task` (Add Task..., Edit Task..., Tasks...) ; `Dates` (Select Date..., menu Update Line : From Selected Date... / From First Date... / From Last Date..., menu Update All : idem, Dependencies...) ; `View` (hors périmètre) ; `PN Level` (Suppliers..., Delete PN Level) ; `Update` (Mass Update...).
- **Ce que fait l'utilisateur** : sélectionne une cellule de la matrice (ligne = projet ou PN Level, colonne = type d'activité ou tâche) puis clique une commande.
- **Résultat** : la commande agit sur l'enregistrement que la cellule désigne ; ce que la commande enregistre forme **une** entrée de la liste Undo ; le Schedule est redessiné et l'état grisé des boutons est recalculé.
- **Sources** : ribbon/base.xml ; Sch_Ribbon.bas ; Sch_RibbonState.bas ; Sch_Context.bas.

### F-SCH-02 — Menu contextuel (clic droit) du Schedule
- **Déclencheur** : clic droit sur une cellule du Schedule.
- **Ce que fait l'utilisateur** : choisit une entrée (mêmes identifiants de commandes que le ruban).
- **Résultat** : mêmes actions et mêmes règles de grisage que le ruban (l'état de la cellule est lu une fois à l'ouverture du menu).
- **Sources** : Sch_Ribbon.bas (`Sch_OnRibbon`) ; Sch_RibbonState.bas (`Snapshot`, `EndSnapshot`, `Sch_RibbonEnabled`).

### F-SCH-03 — Menus d'entités de Home > Data : Projects, Parts, PN Levels, Activities
- **Déclencheur** : onglet `Home`, groupe `Data`, menus dynamiques `Projects`, `Parts`, `PN Levels`, `Activities`.
- **Ce que fait l'utilisateur** : `Projects` : Edit (projet de la ligne active), Open Budget, Add..., All Projects..., Take Schedule Baseline..., Schedule Baselines..., Compare Baselines... ; `Parts` : Edit (pièce de la ligne PN Level), Add..., All Parts... ; `PN Levels` : Edit, Add..., All PN Levels... ; `Activities` : Edit, Delete, Add..., All Activities....
- **Résultat** : Edit / Open Budget / Delete sont grisés hors d'une cellule correspondante ; Add et All sont toujours disponibles ; « Take Schedule Baseline... » est grisé en lecture seule. Les formulaires projet et pièce appartiennent aux référentiels (dépendance).
- **Sources** : Sch_RibbonState.bas (`Sch_RibbonContent`, `RecordOfRow`).

### F-SCH-04 — Modifier le projet ou la pièce de la ligne active
- **Déclencheur** : Home > Data > Projects > Edit, ou Parts > Edit ; clic droit.
- **Ce que fait l'utilisateur** : se place sur une ligne du Schedule et lance Edit.
- **Résultat** : ouvre le formulaire du projet (toute ligne) ou de la pièce (ligne du PN Level Schedule seulement — sinon « Select a row of the PN Level Schedule first: a project row has no part. ») ; le Schedule est redessiné si quelque chose a changé. Si l'enregistrement n'est plus dans sa liste : « This project|part is not in the … list. Refresh the Schedule. ».
- **Sources** : Sch_RibbonState.bas (`RecordOfRow`).

### F-SCH-05 — Open Budget du projet de la ligne
- **Déclencheur** : Home > Data > Projects > Open Budget ; clic droit ; action « Open Budget » de la liste All Activities.
- **Ce que fait l'utilisateur** : sélectionne une ligne (ou une activité dans la liste) et lance la commande.
- **Résultat** : le réglage `Tracker_BudgetProject` reçoit le numéro du projet, la feuille « Budget » est recalculée et affichée.
- **Sources** : Sch_RibbonState.bas (`OpenBudgetOfRow`, `OpenBudgetOfProject`).

### F-SCH-06 — Liste « All Activities... »
- **Déclencheur** : Home > Data > Activities > All Activities....
- **Ce que fait l'utilisateur** : consulte la liste de toutes les activités vivantes (colonnes `Project`, `Part`, `Type`, `Status`, `Estimated` ; l'estimé est vide quand il n'y en a pas — « estimé à zéro » et « non estimé » restent distincts), puis Add (ouvre l'assistant de création en lot), Edit (Entrée ou double-clic : formulaire d'activité, exactement une sélection), Remove (une activité : mêmes questions que Delete Activity ; plusieurs : **une** question puis suppression en lot qui ne s'arrête pas au premier refus), Open Budget (une sélection), Close.
- **Résultat** : après chaque geste la liste est relue et réaffichée ; à la fermeture, le Schedule et la vue active sont redessinés si quelque chose a changé. Suppression multiple : question « Delete the N selected activities? Their tasks leave the views with them; their budget rows stay in the workbook, hidden with them. Nothing is erased: Setup > Restore Deleted... brings each of them back. » (+ avertissement budget), puis récapitulatif « N activity(ies) deleted. Failures: - <label>: <raison> ».
- **Sources** : Sch_RibbonState.bas (`ShowActivityList`, `RunActivityGesture`, `DeleteActivities`, `ActivityListRows`).

### F-SCH-07 — Gestes par identifiant depuis les autres vues (Gantt, Agenda, Budget)
- **Déclencheur** : automatique — une autre vue appelle un geste sur une activité (`Edit`, `Close`, `Delete`, `AddTask`, `Tasks`) ou sur un PN Level (`Edit`, `Suppliers`) désigné par son ID.
- **Ce que fait l'utilisateur** : agit sur une ligne du Gantt, de l'Agenda ou du Budget.
- **Résultat** : même formulaire / même règle que depuis le Schedule ; si l'enregistrement n'existe plus : « This activity no longer exists. Refresh the sheet. » / « This PN Level no longer exists. Refresh the sheet. » ; Close sur une activité déjà fermée : « This activity is closed already. » ; si quelque chose a été enregistré, seule la feuille Schedule à l'écran est redessinée.
- **Sources** : Sch_Ribbon.bas (`Sch_ActivityGesture`, `Sch_TransitionGesture`).

### F-SCH-08 — Add Project Activity (étape de projet)
- **Déclencheur** : Schedule > Activity > Add Project Activity (actif sur la Project Schedule, hors cellule de tâche).
- **Ce que fait l'utilisateur** : sélectionne une cellule d'une ligne du projet et lance la commande ; le formulaire d'activité s'ouvre en création pour le projet, sans pièce.
- **Résultat** : une activité de niveau projet est créée (elle atterrit sur la Project Schedule). Sans ligne résolue : « Select a cell on one of the project's rows first. ».
- **Sources** : Sch_Ribbon.bas (`AddProjectActivity`) ; Sch_ActivityForm.bas (`NewActivity`).

### F-SCH-09 — Create Here (créer l'activité de la cellule vide)
- **Déclencheur** : Schedule > Activity > Create Here (actif sur une colonne d'activité dont la cellule ne porte pas d'activité).
- **Ce que fait l'utilisateur** : sélectionne une cellule vide de la matrice et lance la commande ; le formulaire s'ouvre avec projet, pièce et type pré-remplis.
- **Résultat** : l'activité de ce type est créée sur cette ligne. Refus : hors matrice « Select a cell in the Schedule Matrix first. » ; cellule de tâche « The selected activity cell could not be resolved. » ; cellule déjà occupée « This cell already holds an activity: use Edit Activity. ».
- **Sources** : Sch_Ribbon.bas (`CreateHere`).

### F-SCH-10 — Close Activity
- **Déclencheur** : Schedule > Activity > Close Activity (actif sur une activité non fermée) ; clic droit ; geste par ID.
- **Ce que fait l'utilisateur** : sélectionne la cellule d'une activité et clique.
- **Résultat** : l'activité passe `COMPLETED`, `Completed On` = aujourd'hui s'il était vide, sa Start Date du moment est figée, ses tâches en cours sont fermées ; enregistré immédiatement, sans question.
- **Sources** : Sch_Ribbon.bas (`ActivityAction`) ; Sch_Activities.bas (`CloseActivity`, `ApplyStatus`).

### F-SCH-11 — Delete Activity
- **Déclencheur** : Schedule > Activity > Delete Activity ; Home > Data > Activities > Delete ; clic droit ; touche Suppr (question propre) ; liste All Activities.
- **Ce que fait l'utilisateur** : sélectionne l'activité, confirme.
- **Résultat** : refus avant toute question si un Milestone du gabarit du projet la requiert ; si elle est fermée, question « This activity is Completed|Cancelled. Delete it anyway? » ; puis confirmation « Delete the activity <P / PN - Type>? Its tasks leave the views with it; its budget rows stay in the workbook, hidden with it. Nothing is erased: Setup > Restore Deleted... brings it back. » (+ avertissement budget). L'activité et ses tâches vivantes sont marquées supprimées sous un même horodatage (suppression douce).
- **Sources** : Sch_Activities.bas (`DeleteActivityDialog`, `DeleteActivityRow`, `DeleteActivityRows`, `DeleteWarningOf`).

### F-SCH-12 — Formulaire d'activité : création (New)
- **Déclencheur** : Create Here, double-clic sur une cellule vide de la matrice, Add Project Activity.
- **Ce que fait l'utilisateur** : renseigne `Activity Type` (verrouillé s'il vient de la cellule ; pour une étape de projet, choisi parmi les types de niveau projet ; la pièce est verrouillée), `Status`, `Start Date`, `Forecasted Completion Date`, `Completed On`, `Next follow-up`, `Lead Time` (pré-rempli avec le défaut du type), `Forecasted Cost` (0 par défaut), `Currency`, `Expense Category`, `Budget Type`, `Spread` (+ bouton `Spread...` en mode Manual), `Comments`, `Cancellation Justification`, puis Save.
- **Résultat** : contrôles puis création (R « conditions de création », « valeurs initiales ») ; note d'état « Activity created. ». Un enregistrement refusé rend le même formulaire avec ce qui était tapé (« Please correct the following errors: » + une ligne par problème).
- **Sources** : Sch_ActivityForm.bas (`NewActivity`, `CheckFields`, `WriteFields`) ; Sch_ActivityBudget.bas (`AddNewChoices`).

### F-SCH-13 — Formulaire d'activité : modification (Edit)
- **Déclencheur** : Schedule > Activity > Edit Activity ; Home > Data > Activities > Edit ; clic droit ; liste All Activities ; gestes par ID (Gantt, Agenda, Budget).
- **Ce que fait l'utilisateur** : modifie les mêmes champs (projet, pièce et type verrouillés) ; voit en lecture : `Estimated Cost`, `Gap to Estimate`, `Budget (months)`, `Budget (not dated)`, la ventilation ECE, `Cancelled By` (« nom, date ») ; bouton `Edit Project...` pour ouvrir le formulaire du projet.
- **Résultat** : enregistrement en un seul commit (une entrée Undo) ; note « Activity updated. ». Sur un classeur en lecture seule, le formulaire se verrouille de lui-même (pas de geste « View » distinct). Si l'activité a disparu : « The activity no longer exists. Refresh the schedule to update the matrix. ».
- **Sources** : Sch_ActivityForm.bas (`EditActivity`, `StoredValues`, `BudgetTexts`, `EditProject`).

### F-SCH-14 — Recalcul en direct des trois champs de dates du formulaire
- **Déclencheur** : automatique, à la sortie (ou au choix dans le calendrier) des champs `Start Date`, `Forecasted Completion Date`, `Lead Time` du formulaire d'activité (et de l'éditeur de brouillon du lot).
- **Ce que fait l'utilisateur** : tape l'une des trois valeurs.
- **Résultat** : les deux autres champs s'ajustent selon la règle d'arbitrage (début tapé → lead time ou fin ; fin tapée seule → le lead time suit pour garder le début ; sinon le début dérivé est réaffiché). Rien pour un statut fermant (la Start Date est alors propre à l'activité).
- **Sources** : Sch_ActivityForm.bas (`RefreshDates`) ; Dom_StartDate.bas (`ShownDates`).

### F-SCH-15 — Section Budget du formulaire d'activité
- **Déclencheur** : formulaire d'activité.
- **Ce que fait l'utilisateur** : tape le `Forecasted Cost`, choisit `Currency`, `Expense Category` (sept catégories), `Budget Type` (`MANAGED` / `CAPITAL`), `Spread` (`Start` / `End` / `Even` / `Manual`) ; en `Manual`, ouvre `Spread...` pour répartir mois par mois en montants ou en pourcentages.
- **Résultat** : affichage en direct de `Gap to Estimate` (« +200.00 CAD », « -300.00 CAD », « 0.00 CAD », « -- » sans estimé, « negative, counted 0 »), de `Budget (months)` et `Budget (not dated)` dans la devise du projet (« no rate (CAD) » si une devise n'a pas de taux ; « -- » pour une activité non encore enregistrée), et de la ligne ECE « ECE: Labour x - Direct services x - Material x - Tooling x (CAD) » ou « ECE: no row for this activity. ». Les lignes de spread confirmées sont écrites dans le même commit que le formulaire. (Règles de calcul : Dom_Forecast, Dom_ManualSpread, Dom_Spread — sous-système budget.)
- **Sources** : Sch_ActivityBudget.bas (`ShowChoices`, `ShowTypedBudget`, `ShowTypedSummary`, `GapTexts`, `EditSpread`, `PrefillLines`, `EceBreakdownText`, `WriteChoices`, `WriteSpread`, `ShowSpreadState`).

### F-SCH-16 — Fenêtre Tasks... (checklist d'une activité)
- **Déclencheur** : Schedule > Task > Tasks... ; clic droit ; geste par ID depuis d'autres vues.
- **Ce que fait l'utilisateur** : consulte la liste « Tasks - <P / PN - Type> » (colonnes `Title`, `Status`, `Forecast Date`, `Completed On`, `Comments` ; sous-titre « The checklist of the activity: the steps to clear before closing it. »), puis Add, Edit (exactement une sélection : « Select exactly one task. »), Remove (au moins une : « Select at least one task. » ; question « Delete the task '<titre>'? » ou « Delete the N selected tasks? » + « Nothing is erased: Setup > Restore Deleted... restores a deleted task. »), Close.
- **Résultat** : après chaque geste la liste est relue ; le Schedule (et la vue active) est redessiné si une tâche a changé.
- **Sources** : Sch_Tasks.bas (`ShowTasks`, `RunTaskGesture`, `TaskListRows`, `DeleteTasks`).

### F-SCH-17 — Add Task...
- **Déclencheur** : Schedule > Task > Add Task... ; bouton Add de la fenêtre Tasks ; sur une cellule de tâche vide (mode Tasks) le titre de la colonne est pré-rempli.
- **Ce que fait l'utilisateur** : saisit `Title`, `Status`, `Forecast Date`, `Completed On`, `Comments`, puis Save.
- **Résultat** : une tâche est créée sur l'activité et le formulaire se ferme ; un refus rend le formulaire avec ce qui était tapé. Sur une cellule de tâche qui montre déjà une tâche : « This cell already shows a task: use Edit Task... ».
- **Sources** : Sch_Tasks.bas (`AddTaskDialog`, `SaveTask`) ; Sch_RibbonState.bas (`AddTask`).

### F-SCH-18 — Edit Task... (et suppression d'une tâche)
- **Déclencheur** : Schedule > Task > Edit Task... sur une cellule de tâche (mode Tasks) ; bouton Edit de la fenêtre Tasks.
- **Ce que fait l'utilisateur** : modifie les champs (le `Created On` est affiché « yyyy-mm-dd hh:mm »), Save ; ou Delete (une question : « Are you sure you want to delete Task '<titre>'? » + note de restauration ; Non rend le détail tel quel).
- **Résultat** : tâche mise à jour ou marquée supprimée. Hors cellule de tâche : « Select a task cell of the Schedule first (View > Tasks). » ; cellule sans tâche : « This cell holds no task yet: use Add Task... » ; tâche disparue : « The task no longer exists. ». Le formulaire se verrouille en lecture seule.
- **Sources** : Sch_Tasks.bas (`EditTaskDialog`, `DeleteTask`) ; Sch_RibbonState.bas (`EditTask`).

### F-SCH-19 — Select Date... (calendrier sur la cellule)
- **Déclencheur** : Schedule > Dates > Select Date... ; clic droit.
- **Ce que fait l'utilisateur** : sur une cellule d'activité, choisit une date dans le calendrier (ouvert sur la date que la cellule montre, titre « Select Forecasted Completion Date »), ou Clear.
- **Résultat** : la Forecasted Completion Date de l'activité est écrite (l'activité est **créée** si la cellule n'en a pas, sous réserve des conditions de création) ; une activité fermée est rouverte (`IN PROGRESS`) en gardant son `Completed On` ; la Start Date affichée est gardée, le lead time suit. Clear vide la date, le statut reste, aucune activité n'est créée pour rien. En vue Next Deadline, si la cellule montre l'échéance d'une tâche, c'est la `Forecast Date` de **cette tâche** qui est choisie/vidée, l'activité n'est pas touchée (refus si la tâche a disparu ou est fermée).
- **Sources** : Sch_Dates.bas (`SelectDate`, `ShownTask`, `SelectTaskDeadline`).

### F-SCH-20 — Update Line (recalcul des dates d'un projet entier)
- **Déclencheur** : Schedule > Dates > Update Line > From Selected Date... / From First Date... / From Last Date....
- **Ce que fait l'utilisateur** : sélectionne une cellule (From Selected Date : une cellule d'activité, qui sert d'ancre et dont la date est gardée ; les deux autres : n'importe quelle cellule de la ligne), lit l'aperçu de toutes les dates qui bougeraient, confirme.
- **Résultat** : recalcul des Forecasted Completion Dates de **tout le projet** de la ligne (ses étapes de projet et tous ses PN Levels). Aperçu : en-tête « Update Line - <mode> » + ancre (« Anchor: <type> of <ligne> on <date> (kept). »), notes, « N line(s) not calculated: », « N project(s) with no date to calculate from: », puis une ligne par date « <ligne> - <type> : <ancienne> -> <nouvelle> » (« (none) » pour pas de date). Si rien ne bouge : « Every date of <projet> and its PN Levels already matches the lead times. Nothing to update. ». Après accord : écriture, note « N forecast date(s) updated. ». La question précise quels niveaux changent et que le calcul ne peut pas être annulé. (Algorithme : Dom_Cpm — sous-système calcul des dates.)
- **Sources** : Sch_DatesCalc.bas (`UpdateLine`, `PreviewText`, `QuestionOf`, `Commit`).

### F-SCH-21 — Update All (recalcul des dates de tous les projets)
- **Déclencheur** : Schedule > Dates > Update All > From Selected Date... / From First Date... / From Last Date....
- **Ce que fait l'utilisateur** : From Selected Date : sélectionne une cellule dont la colonne (type) sert d'ancre dans chaque ligne qui la porte ; From First / Last Date : aucune cellule requise.
- **Résultat** : même aperçu et même confirmation, pour tous les projets. En-têtes : « Anchor: <type>, in every line that carries it (kept). » ; From First Date : « One first date per project: its first open dated activity, else its Project Start Date, else its first completed activity. Every activity follows its predecessors; one without a date and without a dated predecessor starts with the project. » ; From Last Date : « One last date per project: its last open dated activity, else its Project End Date. The dates of From First Date, moved together so that the latest open activity lands on it. ». Rien à faire : « No forecast date to update. ».
- **Sources** : Sch_DatesCalc.bas (`UpdateAll`, `RunAll`).

### F-SCH-22 — Guide Getting Started, étape Dates : changer le Lead Time de types dans un projet
- **Déclencheur** : étape Dates du guide Getting Started (appel `SetProjectLeadTimes`).
- **Ce que fait l'utilisateur** : choisit un projet, un ou plusieurs types et un nombre de jours (ou vide pour « suivre de nouveau le défaut du type »).
- **Résultat** : le Lead Time de toutes les activités **ouvertes** de ces types dans le projet (étape de projet et tous ses PN Levels) est écrit ; le `Default Lead Time` du type n'est pas modifié ; aucune date n'est recalculée ; un commit, un geste Undo « Change Lead Time » ; note « N lead time(s) of <type|k activity types> in <projet> updated. ».
- **Sources** : Sch_Dates.bas (`SetProjectLeadTimes`).

### F-SCH-23 — Guide Getting Started, étape Dates : poser une date de départ (ancre) et calculer le projet
- **Déclencheur** : étape Dates du guide (appel `DateFromAnchor`).
- **Ce que fait l'utilisateur** : choisit un projet, un type d'ancre et une date ; lit l'aperçu ; confirme.
- **Résultat** : la date est écrite comme Forecasted Completion Date de chaque activité ouverte de ce type dans le projet (les ancres), puis toutes les dates du projet (deux niveaux) sont calculées à partir d'elles ; un commit, un geste Undo « Set Start Date » ; note « N forecast date(s) written in <projet>. ». Si l'utilisateur dit Non, tout ce qui était préparé est annulé.
- **Sources** : Sch_Dates.bas (`DateFromAnchor`).

### F-SCH-24 — New PN Level (formulaire frm_transition, création)
- **Déclencheur** : Home > Data > PN Levels > New ; bouton Add de la liste PN Levels ; (le projet de la ligne active est pré-sélectionné).
- **Ce que fait l'utilisateur** : choisit un projet (liste « numéro - nom » des projets vivants), une **ou plusieurs** pièces (liste « numéro - description » des pièces vivantes), puis `Status`, `Substantiation Type`, `New Part Number` (une seule pièce), l'équipe (`Project Coordinator`, `MA name`, `PCE name`, `STO name`), `PN Comments`, `Current Supplier Coverage End Date`, `Priority`, les champs de la vue PN Level Fields, et des lignes fournisseurs (sourcing).
- **Résultat** : **un PN Level par pièce** sélectionnée, chacun avec une copie des lignes de sourcing du formulaire ; si le projet suit un Phase Template, chaque nouveau PN Level reçoit dans le même commit les activités PN Level de ce gabarit. Notes d'état : « PN Level created. <note du gabarit> », « PN Levels created. », « PN Levels created, with the activities of the project's Phase Template. », « …; N without Substantiation Type received the common activities only. ». Les pièces refusées sont nommées (« Some PN Levels could not be created: - Part X: … ») et le formulaire revient ; les autres sont créées. Prérequis : au moins un projet (« There is no project yet: create one first (Home, Projects). ») et une pièce (« There is no part yet: create one first (Home, Parts). »).
- **Sources** : Sch_Transitions.bas (`NewTransition`, `AddTransitionRow`, `TakenProblem`).

### F-SCH-25 — Edit PN Level
- **Déclencheur** : Home > Data > PN Levels > Edit ; Edit Project/Part de la ligne ; liste PN Levels (Entrée, double-clic) ; Schedule > PN Level > Suppliers....
- **Ce que fait l'utilisateur** : modifie `Status`, `Substantiation Type`, `New Part Number`, l'équipe, `PN Comments`, `Current Supplier Coverage End Date`, `Priority`, les champs PN Level Fields et les lignes de sourcing ; consulte en lecture seule la section d'information ECE ; gère les sections References et Quotes (ajout, détail, ouverture du document — écrits immédiatement, hors Undo du formulaire ; fonctionnalité documents, dépendance).
- **Résultat** : les champs puis les lignes de sourcing sont écrits en un commit ; « PN Level updated. ». Projet et pièce ne se changent qu'à la création. Formulaire verrouillé de lui-même en lecture seule. « PN Level not found. » s'il a disparu.
- **Sources** : Sch_Transitions.bas (`EditTransition`, `StoredValues`, `WriteFields`, `EceInformation`, `TransitionReferenceRows`, `TransitionQuoteRows`).

### F-SCH-26 — Liste PN Levels (All Transitions...)
- **Déclencheur** : Home > Data > PN Levels > liste.
- **Ce que fait l'utilisateur** : voit les PN Levels vivants (colonnes `Project`, `Part`, `From Supplier`, `Other Current`, `To Supplier`, `Status`, `Priority`) ; Add, Edit (exactement un : « Select exactly one PN Level. »), Remove (au moins un : « Select at least one PN Level. »).
- **Résultat** : chaque geste s'exécute puis la liste est relue ; le Schedule est redessiné une fois à la fermeture si quelque chose a changé. Add et Edit sont des entrées Undo (« New PN Level », « Edit PN Level »), pas Remove.
- **Sources** : Sch_Transitions.bas (`OpenList`, `RunListGesture`, `TransitionListRows`, `OtherCurrentSuppliers`).

### F-SCH-27 — Delete PN Level
- **Déclencheur** : Schedule > PN Level > Delete PN Level ; Home > Data > PN Levels > Delete ; Remove de la liste.
- **Ce que fait l'utilisateur** : confirme « Delete PN Level <P / PN>? » avec l'impact chiffré : « It leaves every view and list with: » (activités, tâches) et « These stay in the workbook, hidden with it: » (role assignment(s), document(s), quote(s), supplier line(s), purchase order line(s), budget row(s), ECE row(s)) + « Nothing is erased: Setup > Restore Deleted... brings it back. ». Plusieurs à la fois : une seule question « Delete the N selected PN Levels? » avec le nombre de ceux qui cachent quelque chose.
- **Résultat** : le PN Level, ses activités vivantes et leurs tâches sont marqués supprimés sous un même horodatage ; le reste est conservé, caché avec lui.
- **Sources** : Sch_Transitions.bas (`DeleteTransitionDialog`, `DeletionImpact`, `DeleteSelected`, `DeleteCascade`).

### F-SCH-28 — Création rapide de PN Levels (guide Getting Started)
- **Déclencheur** : étape PN Levels du guide Getting Started (`QuickCreateLevels`).
- **Ce que fait l'utilisateur** : choisit un projet, des pièces et, facultativement, un Substantiation Type commun.
- **Résultat** : un PN Level par pièce, `Status` `OPEN`, sans ligne fournisseur, avec les activités PN Level du Phase Template du projet que son type admet ; un commit, un geste Undo « New PN Level » (retiré de la liste Undo si le gabarit a créé des activités) ; note « N PN Level(s) created in <projet>. ». Ce qui n'a pas pu être créé est rendu avec sa raison.
- **Sources** : Sch_Transitions.bas (`QuickCreateLevels`, `OfferedSubstantiation`).

### F-SCH-29 — Saisie d'un champ du PN Level dans la grille du Schedule
- **Déclencheur** : frappe dans une colonne fixe du PN Level Schedule (champ du formulaire PN Level ou colonne du catalogue de la grille).
- **Ce que fait l'utilisateur** : tape la valeur dans la cellule.
- **Résultat** : la valeur (déjà vérifiée par la vue Schedule) est écrite dans le PN Level ; `Project Number` et `Part Number` ne sont jamais modifiables ainsi ; un `Status` inconnu est refusé (« Unknown PN Level Status: '<x>' (accepted: OPEN, IN PROGRESS, BLOCKED, COMPLETED, CANCELLED). Nothing was changed. ») — jamais remplacé en silence par OPEN.
- **Sources** : Sch_Transitions.bas (`SetTransitionField`, `AcceptsField`, `FormHeaders`).

### F-SCH-30 — Suppliers... (lignes fournisseurs d'un PN Level)
- **Déclencheur** : Schedule > PN Level > Suppliers... ; clic droit ; section Sourcing du formulaire PN Level.
- **Ce que fait l'utilisateur** : dans la fenêtre « Suppliers - <P / PN> » (colonnes `Role`, `Supplier` « numéro - nom », `USM/VSM`, `Plant`, `Cur.`, `Unit Cost`, `Quota` « 50 % », `Quote` ; sous-titre « The suppliers of the PN Level, one row per supplier: each change is saved at once. »), Add, Edit (exactement une ligne : « Select exactly one supplier line. »), Remove (« Select at least one supplier line. » ; question « Delete the N selected supplier line(s)? »).
- **Résultat** : depuis la fenêtre Suppliers, **chaque geste est écrit immédiatement** (lignes + façade du PN Level, un commit) ; dans le formulaire PN Level, les lignes sont des copies écrites toutes ensemble au Save du PN Level (Cancel abandonne tout). PN Level non enregistré : « Save the PN Level first: its suppliers are added once it exists. ».
- **Sources** : Sch_Sourcing.bas (`EditLines`, `RunLineGesture`, `LineListRow`, `WriteLines`).

### F-SCH-31 — Formulaire Sourcing Line (une ligne fournisseur)
- **Déclencheur** : Add / Edit d'une ligne fournisseur.
- **Ce que fait l'utilisateur** : choisit `Sourcing Role` (`CURRENT` / `FUTURE`), le fournisseur (liste : « (none) », puis les fournisseurs actifs « numéro - nom », plus celui de la ligne même s'il est inactif « (inactive) » ou disparu « - (not in the supplier list) »), `Material Supply Mode` (USM/VSM), `Plant`, `Raw Material`, `Casting Forging PN`, `Currency`, `Dual Source %`, `Unit Cost`, `NRE`, `Tooling Cost`, `Substantiation Cost`, `Buffer Stock (days)`, `Commercial Delay (days)`, `Comments`, et la quote désignée (liste : « (none) », puis les quotes du PN Level pour ce fournisseur « libellé (Valid | Expired | No expiry) » ; une quote disparue reste sous « (quote no longer available) »).
- **Résultat** : la ligne tapée est rendue après contrôle (un refus rouvre le formulaire). Choisir une quote copie son `Unit Price`, son `NRE` et sa `Currency` dans la ligne (un champ vide de la quote ne touche pas le champ de la ligne). Un texte « Quote State » décrit l'état : « Valid until <date> », « Expired on <date> », « No expiry date », suivi de « - Unit Cost, NRE differ from the quote » / « - Currency differs from the quote » ; « The designated quote no longer exists: choose another one. ». Formulaire verrouillé en lecture seule.
- **Sources** : Sch_Sourcing.bas (`EditLine`, `MapTyped`, `SupplierChoiceRows`, `QuoteChoiceRows`, `QuoteAmounts`, `QuoteStateDetail`, `QuoteDetail`).

### F-SCH-32 — Changer le fournisseur ou l'USM/VSM depuis la grille du Schedule
- **Déclencheur** : frappe dans les colonnes fournisseur courant / futur du PN Level Schedule.
- **Ce que fait l'utilisateur** : tape un numéro de fournisseur existant, ou un mode USM/VSM.
- **Résultat** : la première ligne `CURRENT` (ou la ligne `FUTURE`) change de fournisseur (le nom suit, la quote désignée est abandonnée) ou de mode ; sans ligne de ce rôle, un fournisseur en crée une avec les défauts (rôle, devise USD) ; un mode exige une ligne avec fournisseur (« This PN Level has no <current|future> supplier: choose the supplier first (type its number or name, or right-click > Suppliers...). Nothing was changed. »). Mêmes contrôles et même écriture que la fenêtre Suppliers. Refus : « Supplier '<x>' does not exist. Nothing was changed. », « The <role> supplier line: <problème> Nothing was changed. ».
- **Sources** : Sch_Sourcing.bas (`ChangeRoleLine`).

### F-SCH-33 — Set suppliers... : fournisseurs d'un rôle sur plusieurs PN Levels (guide)
- **Déclencheur** : étape Suppliers du guide Getting Started (`SetRoleSuppliers`).
- **Ce que fait l'utilisateur** : pour une liste de PN Levels, donne par rôle (current, future) la liste ordonnée des fournisseurs avec leur part (`Dual Source Percent`) ; liste vide = retirer tous les fournisseurs du rôle ; rôle non fourni = laissé tel quel. Un premier appel « plan seulement » rend les lignes qui seraient effacées (« P-100 / 123: current 12 - Acme ») pour poser la question, puis le même appel écrit.
- **Résultat** : un commit, un geste « Set Suppliers » (annulable seulement si aucune ligne n'est effacée) ; note « Suppliers set for N PN Level(s). » ; un PN Level dont les lignes ne changent pas n'est pas écrit.
- **Sources** : Sch_SourcingRoles.bas (`SetRoleSuppliers`, `PlanRole`, `ReadRole`).

### F-SCH-34 — Fenêtre Dependencies... (lecture seule)
- **Déclencheur** : Schedule > Dates > Dependencies... ; clic droit du Schedule. S'ouvre sur l'activité de la cellule sélectionnée, sinon sur la ligne de la rangée, sinon sur la liste des lignes.
- **Ce que fait l'utilisateur** : (vue « Choose a line ») choisit une ligne parmi celles des projets vivants — « Project steps » de chaque projet puis « PN Level <pièce> » — avec le nombre d'activités, puis `Open line >` ; (vue ligne « Project steps of <P> » / « PN Level <P> / <PN> ») sélectionne une activité (colonnes `Activity`, `Code`, `Status`, `Due`, `Float`, `Critical`) et lit dessous ses liens (colonnes `Link` [avant/après], `Activity`, `Code`, `Source`, `Due`, `Float`, `Note`). Boutons : `Show in Schedule` (sélectionne l'activité dans son Schedule), `Refresh` (relit les données), `Go to linked activity` (le lien sélectionné devient l'activité montrée, dans sa propre ligne), `< Lines`, `Close`.
- **Résultat** : la fenêtre ne modifie rien (non modale, reste ouverte). Elle marque le dernier prédécesseur (« Latest: drives the date »), les notes « Completed », « Cancelled: … », « Inactive type: … », « …: the dates pass through it » (type sans activité), et signale ce que le calcul refuse : « The dates of this line are not calculated (<raison>): its links are shown, no date is marked as the one that drives another. », « The project line is not calculated (<raison>): no activity of the project follows F. ». Aide intégrée : « Source: Type, the links of its activity type; Own, the activity's own links, which replace its type's; Project step, the links of the project line, the same on every PN Level; Follows F, an open activity with no link follows F, the first activity of the project. A cancelled activity is ignored. A type a PN Level does not plan takes the date of the project line, and the project line the latest of the PN Levels: their activities are shown, with their line in Note. A Completed activity of the line keeps its own date. ». Les liens d'un type se modifient dans Home > Data > Activity Types.
- **Sources** : Sch_Dependencies.bas (`ShowFromSchedule`, `Sch_DependenciesClicked`, `AddLinesView`, `AddLineView`, `GoToLinked`, `LineRows`) ; Sch_DependencyRows.bas (`ReadDependencyLine`, `DependencyActivityRows`, `DependencyNotes`, `LinkPreview`).

### F-SCH-35 — Add Parts Activities (assistant de création en lot), étape 1 : PN Levels
- **Déclencheur** : Schedule > Activity > Add Parts Activities ; menu d'en-tête de colonne du Schedule (type pré-sélectionné) ; lancement sur un PN Level (pré-sélectionné) ou sur un projet (filtre posé).
- **Ce que fait l'utilisateur** : fait passer des PN Levels de `Available` à `Selected` (filtre `Project` « numéro - nom », trié par numéro ; `Search`). Seuls les PN Levels vivants (non supprimés, projet non supprimé) sont offerts.
- **Résultat** : la sélection alimente l'étape 2. Sans PN Level : « There is no PN Level to add activities to: create a PN Level first. ».
- **Sources** : Sch_Batch.bas (`RunWizard`) ; Sch_BatchLists.bas (`TargetRows`, `PartListRows`, `ProjectChoices`).

### F-SCH-36 — Add Parts Activities, étape 2 : types et valeurs communes
- **Déclencheur** : Next de l'étape 1.
- **Ce que fait l'utilisateur** : choisit des Activity Types (uniquement les types **actifs de niveau PN Level**, dans l'ordre du catalogue ; filtre `Stage` : étapes des types offerts dans l'ordre du catalogue des stages, puis les autres, « (no stage) » en dernier ; indicateur `Already On` : paires PN Level × type déjà présentes, vivantes ou supprimées) ; `New Activity Type...` ouvre l'ajout d'un type (référentiels) et le nouveau type rejoint la sélection s'il est offrable (sinon : « The new type is saved in Activity Types, but it is not offered here: this wizard creates activities for parts, with active part-level types only. ») ; saisit les valeurs pour toutes les nouvelles activités : `Status` (vide = statut par défaut de chaque type), `Start Date`, `Forecasted Completion Date`, `Completed On`, `Forecasted Total Cost` (dans la Budget Currency du projet ; champ verrouillé si les PN Levels choisis relèvent de projets de plusieurs devises), `Comments`.
- **Résultat** : Next valide ces valeurs (un refus est montré sur son champ) et construit un brouillon par paire PN Level × type.
- **Sources** : Sch_Batch.bas (`OpenReview`, `DefaultsProblem`, `AddNewActivityType`, `NewDraft`) ; Sch_BatchLists.bas (`OfferedTypeRows`, `TypeListRows`, `StageChoices`, `ExistingPairs`, `PartCurrencies`, `CostCurrencies`).

### F-SCH-37 — Add Parts Activities, étape 3 : Review et Create
- **Déclencheur** : Next de l'étape 2.
- **Ce que fait l'utilisateur** : relit une ligne par activité (colonnes `Result`, `Project`, `Part Number`, `Stage`, `Activity Type`, `Status`, `Start Date`, `Forecasted Completion`, `Deadline`, `Lead Time`), triée : `Refused` d'abord, puis `New`, `New (edited)`, `Exists: skipped` ; le « pourquoi » de chaque ligne est affiché ; peut **éditer** une ligne (éditeur de brouillon : statut, dates, lead time, coût dans la devise du projet, commentaires) ou la **retirer** ; Back puis Next conserve les brouillons édités et les lignes retirées (message de fusion) ; `Create`.
- **Résultat** : toutes les lignes `New` / `New (edited)` non retirées sont créées en **un commit** (« N activities created. ») ; les activités déjà présentes ne sont jamais modifiées ni écrasées ; tant qu'une ligne est refusée rien n'est créé (« The activities cannot be created: » + au plus 50 erreurs puis « - ... and N more validation errors. ») ; « There are no activities left to create. » s'il ne reste rien. Le Schedule et la vue active sont rafraîchis.
- **Sources** : Sch_Batch.bas (`ShowReview`, `ReviewRow`, `EditDraft`, `MergeDrafts`, `CreateDrafts`, `SaveDrafts`, `CreateFromDraft`).

### F-SCH-38 — Appliquer un Phase Template à un projet (Apply To Project)
- **Déclencheur** : `ApplyTemplate`, appelé par le référentiel des Phase Templates (Apply To Project, Ref_Phases), par le guide Getting Started (étape Templates, Set_Guide*) et par la saisie du champ Phase Template du projet dans la grille du Schedule (Smx_Fields) — interfaces hors périmètre.
- **Ce que fait l'utilisateur** : choisit un projet et un Phase Template.
- **Résultat** : le projet **suit** désormais ce gabarit (`Phase Template` du projet) et reçoit ce qui lui **manque** : les activités des types de niveau projet sur le projet, celles des types de niveau PN Level sur chacun de ses PN Levels vivants non fermés, avec leurs tâches ; un seul commit ; un rapport est rendu (gabarit, « project <n> », nombre d'activités et de tâches créées, nombre en attente, liste des créations limitée à 60 lignes puis « ... and N more. », notes). Rien d'existant n'est modifié. Refus : classeur en lecture seule ; « This tracker has no Phase Template tables yet: open it writable with this add-in once, so that they are added. » ; « The project no longer exists. » ; « The Phase Template '<id>' no longer exists. ».
- **Sources** : Sch_PhaseApply.bas (`ApplyTemplate`, `StagePlan`, `Shortened`).

### F-SCH-39 — Vue « PN Level Fields » du formulaire PN Level
- **Déclencheur** : bouton de pied de formulaire `PN Level Fields` (l'autre vue est `General`) dans le formulaire PN Level.
- **Ce que fait l'utilisateur** : saisit, en 4 colonnes et 10 groupes, tous les champs « métier » du PN Level sous leur nom de liste : *Identification* (Part number [lecture], PN Description [lecture], PN Engine Model, Project Space, ECE #, PN NHA, PN Purchase organisation) ; *Team and status* (PN Status (DVP/CR/CRAM), MA name [miroir], PCE name [miroir], STO name [miroir], PN Actionnees) ; *Numbers* (NNPO #, PN NNPO Date, DVPM / CRAM / CR #, PN Shopping cart #) ; *RFA and QN* (PN RFA #, PN RFA Status, PN QN #, PN QN # Status) ; *Quantities* (Development part QTY, Contingency part QTY, PN yearly demand [lecture]) ; *Current supplier* (PN Current supplier name, PN current supplier code, PN VSM - USM (current), PN Plant location (current) [tous en lecture], Current supplier coverage end date [miroir]) ; *Future supplier* (PN future supplier name, PN future Supplier code, PN VSM - USM (future), PN Plant location (future), PN Supplier Country, Unit Price (future source), Tooling cost [tous en lecture]) ; *PPAP and tooling* (PPAP PN Flag, PPAP PN Status (Interim D to Full), PPAP PN Quantity of pces @ PWC, PN Tooling - Go- Nogo, PN NRE status (Payed)) ; *Raw material* (PN RM (To be review) [lecture], RM information) ; *Comments* (PN Comments [miroir]).
- **Résultat** : les champs tapés sont écrits avec les autres champs au Save du PN Level ; les champs « miroir » sont les mêmes que sur la vue General ; les champs gris sont en lecture seule avec leur provenance en infobulle. Légende : « Grey boxes are read only. The suppliers come from the Sourcing list of the General view (Add..., Edit...); PN Description from the part; PN yearly demand from the WATS import (current year); PN Supplier Country from the future supplier. MA name, PCE name, STO name, the coverage end date and PN Comments are the same fields as on the General view. ».
- **Sources** : Sch_LevelFields.bas (`Layout`, `LayOutPanel`, `AddFields`, `LookedUp`, `TakeTyped`, `StageTyped`) ; catalogue des colonnes : Smx_Columns.bas (dépendance).

### F-SCH-40 — Set type : Substantiation Type de plusieurs PN Levels à la fois (guide)
- **Déclencheur** : étape PN Levels du guide Getting Started (`SetLevelTypes`).
- **Ce que fait l'utilisateur** : choisit des PN Levels et un Substantiation Type offert (ou vide pour l'effacer).
- **Résultat** : le type est écrit sur chaque PN Level vivant qui ne l'a pas déjà ; un commit, un geste Undo « Set Substantiation Type » ; note « N PN Level(s) set to <type|no type>. » ; les PN Levels supprimés entre-temps sont nommés (« Some PN Levels were left out (deleted meanwhile): … »). Rien d'autre ne change (les activités restent telles quelles).
- **Sources** : Sch_LevelTypes.bas (`SetLevelTypes`, `GoneLabel`, `TypeWord`).

### F-SCH-41 — Changer le niveau d'un type d'activité (Project ↔ PN Levels)
- **Déclencheur** : modification du champ `Level` d'un Activity Type dans Home > Data > Activity Types (référentiels, dépendance), quand des activités de ce type existent.
- **Ce que fait l'utilisateur** : répond à la question à quatre issues — `Convert` (convertir les activités vers le nouveau niveau), `Delete` (supprimer celles qui quittent le niveau), `Leave` (les laisser, signalées hors niveau), `Cancel`.
- **Résultat** : voir les règles de changement de niveau (fusion PN Levels → Project, éclatement Project → PN Levels, passé conservé sur les anciennes activités, notes ajoutées aux commentaires).
- **Sources** : Dom_LevelChange.bas, Dom_LevelConvert.bas, Dom_LevelPast.bas, Dom_Leaving.bas.

### F-SCH-42 — Journal des événements d'un projet (Project Events)
- **Déclencheur** : fenêtre « Project Events » ouverte depuis les rubans Budget et Variance (interface dans Bud_Events, hors périmètre).
- **Ce que fait l'utilisateur** : ajoute, modifie, supprime (suppression douce) un événement daté rattaché à un projet, avec facultativement un mois de budget, une pièce et une catégorie de dépense, et une description ; filtre la liste.
- **Résultat** : les événements servent d'annotations (indicateur et note par mois dans le Budget).
- **Sources** : Dom_ProjectEvent.bas (règles de validation, ordre, filtres, textes).

## 2. Règles et logique métier

### R-SCH-01 — Clé de comparaison des valeurs de liste (`ValueKey`)
Deux écritures d'une valeur de liste sont la même valeur lorsque, après mise en majuscules et suppression des espaces, des tirets `-` et des soulignés `_`, elles sont identiques (`MDCRAM` = `MD-CRAM`, `New Source` = `NEW_SOURCE`). Une valeur reconnue est toujours restituée avec l'orthographe de la liste. Une liste fermée (`TryResolveClosed`) : une saisie vide donne la première valeur de la liste ; une valeur inconnue est refusée.

**Sources** : Dom_Rules.bas : `ValueKey`, `TryMatchValue`, `IsAmong`, `TryResolveClosed`.

### R-SCH-02 — Ajout et désactivation d'une valeur de liste configurable
Ajout (`CheckAddValue`) : valeur vide → refus « Type the value to add. » ; valeur déjà présente (au sens de `ValueKey`) et inactive → refus « '<existante>' is already in the list, inactive: select it and click Activate to offer it again. » ; déjà présente et active → refus « '<saisie>' is already in the list, as '<existante>'. Case, spaces and hyphens do not count. ». Désactivation (`CheckDeactivateValue`) : refusée si c'est la dernière valeur active (« '<valeur>' is the last active value of the list: the forms would have nothing to offer. Activate another value first. »). Une valeur n'est jamais supprimée, seulement désactivée (elle reste lisible sur les enregistrements existants, n'est plus proposée).

**Sources** : Dom_Rules.bas : `CheckAddValue`, `CheckDeactivateValue`.

### R-SCH-03 — Refus d'une valeur hors liste (`ListValueProblem`)
Pour un champ à liste fermée (formulaire projet, grille Schedule) : vide = pas de refus (le formulaire prend la première valeur, la grille décide par colonne) ; valeur reconnue = orthographe de la liste ; sinon message « Unknown <champ>: '<valeur>' (accepted: v1, v2, …). » ou « … (the list is empty). ».

**Sources** : Dom_Rules.bas : `ListValueProblem`.

### R-SCH-04 — Code d'un type d'activité formé à partir du nom
Le code est calculé une fois à la création et **ne change jamais** ensuite (même si le nom change). Algorithme : nom en majuscules, accents retirés (lettres Latin-1 192..255 ramenées à leurs lettres simples : `Æ`→`AE`, `Þ`→`TH`, `ß`→`SS`, `Œ`→`OE`, `Š`→`S`, `Ÿ`→`Y`, `Ž`→`Z` ; `×` et `÷` sont des séparateurs), seuls `0-9` et `A-Z` sont gardés, toute autre suite de caractères devient un seul `_`, aucun `_` en tête ni en fin ; longueur maximale 30 caractères (coupé, jamais terminé par `_`). Un nom sans caractère utile donne `TYPE`. Un code qui commencerait par `CUSTOM_` reçoit `TYPE_` devant (préfixe réservé). Unicité : si le code est pris, suffixe `_2`, `_3`, … (la base est recoupée pour tenir dans 30 caractères). Le nom d'un type est unique « casse et espaces à part » (`SameTypeName`).

**Sources** : Dom_Rules.bas : `TypeCodeFromName`, `MakeUniqueCode`, `FitCode`, `SameTypeName`.

### R-SCH-05 — Prédécesseurs d'un type : format et normalisation
Les prédécesseurs d'un type d'activité sont une liste de codes de types. Lecture : séparateur `;` (la virgule est acceptée aussi), codes en majuscules, espaces retirés, doublons retirés, ordre de saisie conservé. Forme stockée : `LAUNCH_ECE;GA_QCE` ; forme affichée : `LAUNCH_ECE, GA_QCE`.

**Sources** : Dom_Rules.bas : `SplitCodes`, `NormalizePredecessors`, `DisplayPredecessors`, `CitesCode`.

### R-SCH-06 — Validation des prédécesseurs (auto-référence, code inconnu, boucle)
À l'enregistrement des prédécesseurs d'un type, dans l'ordre : (1) le type se cite lui-même → refus « <CODE> cannot be its own predecessor: nothing was saved. … Remove it from its Predecessors list. » ; (2) un code n'est pas un type du catalogue → « Predecessor <code> is not an activity type of the catalogue: nothing was saved. … » ; (3) la proposition fermerait une boucle dans le graphe (recherche en profondeur en remontant les prédécesseurs de chaque prédécesseur proposé jusqu'à retomber sur le type) → refus avec le chemin de la boucle dans l'ordre du travail « A -> B -> C -> A » et le conseil « Remove <avant-dernier du chemin> from the predecessors of <CODE>, or change one of the other links. ». Rien n'est enregistré en cas de refus.

**Sources** : Dom_Rules.bas : `PredecessorProblem`, `FindPredecessorLoop`, `ReachesBack`, `LoopPath`, `FormatPath`.

### R-SCH-07 — Lead Time : valeur admise
Un Lead Time est un nombre entier de jours **calendaires**, ≥ 0, au plus 9 chiffres en saisie texte (`TryParseLeadTime`) ; vide n'est pas un lead time. (La lecture utilisée par les dates, `Dom_Cpm.ParseLeadTime`, plafonne à 36500 jours — dépendance : sous-système calcul de dates/CPM.)

**Sources** : Dom_Rules.bas : `TryParseLeadTime` ; Dom_StartDate.bas : `LeadFromStart`.

### R-SCH-08 — Niveau d'un type d'activité (`Level`)
Deux niveaux : `PROJECT` (étape du projet, sans Part Number) et `TRANSITION` (étape d'un PN Level = projet + pièce). Toute valeur autre que `PROJECT` se lit `TRANSITION`. À l'écran le niveau `TRANSITION` est libellé « PN Level ».

**Sources** : Dom_Rules.bas : `NormalizeLevel`, `ClosingProblem`.

### R-SCH-09 — Gabarit de tâches d'un type (`Task Template`) : normalisation
Le gabarit de tâches est une liste de titres : séparateurs `|` ou saut de ligne ; titres « trimés », vides retirés, doublons retirés (casse ignorée), stockés joints par `|`.

**Sources** : Dom_Rules.bas : `NormalizeTaskTemplate`.

### R-SCH-10 — Clés composées : activité et transition
Clé d'une activité : `PROJECT|PART||TYPE` (chaque partie normalisée : majuscules, espaces retirés ; `PART` vide pour une activité de projet). Clé d'une transition (PN Level) telle que portée par les affectations : `PROJECT|PART`. Deux numéros (pièce, projet, fournisseur, employé) désignent la même chose casse et espaces à part, et aussi lorsqu'un zéro de tête a été perdu (`SameNumber`).

**Sources** : Dom_Rules.bas : `ActivityKey`, `TransitionKey`, `SameNumber`.

### R-SCH-11 — Rôles : portée (`Scope`) et affectations
Portée d'un rôle : `PROJECT`, `TRANSITION` ou `BOTH` (vide = `BOTH` ; autre valeur refusée). Une affectation dont la clé de transition est vide est de niveau `PROJECT`, sinon `TRANSITION`. Un rôle accepte une affectation si sa portée est `BOTH` ou égale au niveau de l'affectation.

**Sources** : Dom_Rules.bas : `TryResolveRoleScope`, `AssignmentScope`, `RoleAcceptsScope`.

### R-SCH-12 — Statut Active/Inactive, employés, courriels
Statut d'un référentiel : `Active` ou `Inactive` (insensible à la casse en lecture, autre valeur refusée). Employé : prénom ou nom obligatoire (« A first name or a last name is required. ») ; courriel vide ou contenant `@` (« Email '<x>' is not an address. »). Nom affiché : « Last, First » ou celui des deux qui est renseigné.

**Sources** : Dom_Rules.bas : `TryResolveStatus`, `EmployeeProblem`, `IsValidEmail`, `DisplayName`.

### R-SCH-13 — Vocabulaires fermés du projet et de l'activité
Statuts de projet : `ACTIVE`, `ON_HOLD`, `COMPLETED`, `CANCELLED`. Phases de projet : `INITIATING`, `DEFINING`, `PLANNING`, `LAUNCHING`, `EXECUTING`, `CLOSING`. Statuts de gate GWT : `NOT_STARTED`, `IN_PROGRESS`, `PASSED`, `ON_HOLD`. Statuts d'activité qu'un type peut donner à ses nouvelles activités : `OPEN`, `IN PROGRESS`, `BLOCKED`, `COMPLETED`, `CANCELLED`.

**Sources** : Dom_Rules.bas : `ProjectStatuses`, `ProjectPhases`, `GwtGateStatuses`, `ActivityStatuses`.

### R-SCH-14 — Devise du budget d'un projet verrouillée dès qu'il y a des écritures
La devise du budget d'un projet ne peut plus changer dès qu'il existe au moins une écriture de budget comptée dans la devise du projet : écritures `BASELINE` et `ACTUAL`, et écritures `FORECAST` dont la source est un ajustement (`ADJUSTMENT`). Les autres lignes `FORECAST` stockées sont ignorées (le forecast est calculé à partir des activités, chacune dans sa devise). Refus : « Validation failed: the budget currency of project <n> cannot change from <old> to <new>: the project already has <k> budget entr(y|ies) in <old>, and the tracker converts nothing. ». Une devise stockée vide se lit `USD`.

**Sources** : Dom_Rules.bas : `CurrencyChangeProblem`, `CountsInBudgetCurrency`, `StoredCurrency`.

### R-SCH-15 — Colonnes « (USD) » de la façade fournisseur d'une transition
Un montant d'une ligne de sourcing n'est recopié dans les colonnes « (USD) » de `tb_transition` que si sa devise est vide (lue USD) ou `USD` ; toute autre devise laisse ces colonnes vides (contrat ETL / Power BI en USD).

**Sources** : Dom_Rules.bas : `CountsAsUsd`.

### R-SCH-16 — Drapeaux « Yes » ou vide
Les drapeaux `On Transitions` (stages) et `Parallel With Previous` (types d'activité) s'écrivent `Yes` ou vide (jamais `No`).

**Sources** : Dom_Rules.bas : `YesOrBlank`.

### R-SCH-17 — Stages de projet : identifiants, couleur, libellé
Identifiant d'un stage ajouté : `S` + (plus grand numéro existant, au minimum 6) + 1 sur deux chiffres — donc au moins `S07` : un identifiant déjà livré (S01..S06, dont S03 « Execution » retiré) n'est jamais réattribué. Couleur : `#RRGGBB` (6 chiffres hexadécimaux ; le `#` est ajouté s'il manque ; stockée en minuscules). Problèmes : « The stage has no name. » ; « <nom>: the colour must read #RRGGBB, got '<x>'. ». Libellé d'un stage : `NN - Nom` (rang sur deux chiffres, ex. « 01 - Sourcing Strategy »). Choix « sans stage » : `NONE`, affiché `(none)`.

**Sources** : Dom_Rules.bas : `NextStageId`, `NormalizeHexColor`, `IsHexColor`, `StageProblem`, `StageLabel`, `NormalizeStageChoice`.

### R-SCH-18 — Gabarits de Milestones (gate templates) : identifiants, noms, codes requis
Identifiant d'un gabarit : `TPL-NN` (un de plus que le plus grand numéro portant le préfixe) ; identifiant d'un gate : `<gabarit>-NN`. Gabarit par défaut : id `DEFAULT`, nom « Default (from catalogue) ». Nom libre : si le nom est pris (casse ignorée) → « nom (2) », « nom (3) »… Les codes requis d'un Milestone sont normalisés (majuscules, uniques, joints par `;`) et le **Closing Activity est toujours le premier des requis** (`RequiredWithMilestone`). Seuls sont gardés les codes qui sont des types actifs du niveau du Milestone (`KeepCodesOfLevel`).

**Sources** : Dom_Rules.bas : `NextPrefixedId`, `FreeName`, `NormalizeGateCodes`, `RequiredWithMilestone`, `KeepCodesOfLevel`.

### R-SCH-19 — Validation d'un Milestone (gate)
Un Milestone doit avoir un nom (« The Milestone has no name. »), un niveau `PROJECT` ou `TRANSITION` (« the level must be Project or PN Level, got '<x>'. ») et un Closing Activity soit vide (le Milestone ne se ferme alors jamais de lui-même et ne bloque rien), soit un type **actif du même niveau** (« the Closing Activity must be an active type of level <niveau>, got '<code>'. »).

**Sources** : Dom_Rules.bas : `GateProblem`, `ClosingProblem`.

### R-SCH-20 — Voisin dans un ordre d'affichage (monter / descendre)
Pour déplacer un élément d'une liste ordonnée : le voisin est l'élément précédent (direction −1) ou suivant (+1) dans l'ordre d'affichage ; aucun aux extrémités.

**Sources** : Dom_Rules.bas : `NeighbourIndex`.

### R-SCH-21 — Lecture d'une date saisie
Ordre d'interprétation : (1) `yyyy-mm-dd` (éventuellement suivi de ` hh:mm[:ss]` ou `Thh:mm[:ss]`) ; (2) numéro de série ; (3) textes structurés à trois parties numériques séparées par `-`, `/` ou `.` : année en tête sur 4 chiffres → `yyyy/mm/dd` ; sinon **jour d'abord** (`dd-mm-yyyy`), mois d'abord uniquement si le 2ᵉ nombre > 12 et le 1ᵉʳ ≤ 12 ; année sur 2 chiffres : < 30 → 20xx, sinon 19xx (fenêtre 1930-2029) ; (4) sinon ce que reconnaissent les paramètres régionaux (noms de mois : « 05-Nov-2026 », « November 5, 2026 »). Une date structurée à année sur 4 ou 2 chiffres qui ne forme pas une vraie date du calendrier est refusée, jamais devinée dans un autre ordre (`2026-02-30` et `31/02/26` refusés, pas de report). Année admise 1900..9999. Pour les fichiers importés (`TryParseInvariant`) : seulement un numéro de série, une date native ou `yyyy-mm-dd[ hh:mm[:ss]]`.

**Sources** : Dom_Dates.bas : `TryParse`, `TryParseIso`, `TryParseStructured`, `TryBuildDate`, `TryParseInvariant`.

### R-SCH-22 — Date plausible en saisie de grille
Une date tapée ou collée dans la grille Schedule ou dans Mass Update est refusée si elle est antérieure au **2000-01-01** (un simple « 15 » ou « 2026 » lu comme numéro de série est donc refusé). Une date stockée, importée ou venant d'un formulaire garde le plancher 1900-01-01.

**Sources** : Dom_Dates.bas : `TryParseEntry`, `IsPlausibleEntry` (constante `MIN_ENTRY_SERIAL = 36526`).

### R-SCH-23 — Semaines, mois, jours ouvrés
Semaines : commencent le **lundi**, numéros ISO 8601 (la semaine 1 contient le premier jeudi de l'année), libellé `yyyy-Www`. Jours ouvrés : **lundi à vendredi, aucun jour férié**. `AddWorkdays(date, n)` : n jours ouvrés après (n<0 : avant) la date, le jour de départ ne compte pas ; un départ en fin de semaine compte comme le vendredi précédent (vers l'avant) ou le lundi suivant (vers l'arrière) — comportement de `WORKDAY` d'Excel. `WorkdaysBetween(a, b)` : jours ouvrés de a à b bornes incluses, négatif si b < a (`NETWORKDAYS`). `AddMonths` : même jour n mois plus tard, ramené au dernier jour du mois (31 janv. + 1 → 28/29 févr.). Clé de mois `yyyy-mm`.

**Sources** : Dom_Dates.bas : `WeekStart`, `IsoWeek`, `IsoWeekYear`, `AddWorkdays`, `WorkdaysBetween`, `AddMonths`, `MonthsBetween`.

### R-SCH-24 — Start Date dérivée d'une activité ouverte
Deux valeurs sont « vraies » : la **Forecasted Completion Date** (la fin) et le **Lead Time** (propre à l'activité ; vide = suit le `Default Lead Time` de son type). La Start Date d'une activité **ouverte** n'est pas saisie : `Start = Forecasted Completion Date − lead time effectif`, en jours calendaires, sans +1 (début le 1ᵉʳ janvier, fin le 10 janvier = lead time 9 ; lead time 0 → début = fin). Lead time effectif = le propre s'il se lit, sinon celui du type, sinon 0. Pas de fin → pas de Start Date dérivée. Une activité **fermée** (statut `COMPLETED` ou `CANCELLED`) ou **supprimée** garde la Start Date qu'elle porte.

**Sources** : Dom_StartDate.bas : `IsOpenRow`, `TryStartOf`, `EffectiveLead`, `DerivedStartText`.

### R-SCH-25 — Saisir une Start Date règle le Lead Time ou la fin, jamais le début lui-même
Taper une Start Date sur une activité ouverte : (a) **avec une fin** : le lead time devient `fin − début` (la fin ne bouge pas) ; un début après la fin est refusé (« Start Date must be on or before the Forecasted Completion Date. »), plus de 36500 jours avant la fin aussi (« Start Date is more than 36500 days before the Forecasted Completion Date: the Lead Time would be too long. ») ; (b) **sans fin** : la fin devient `début + lead time effectif` (refus « Start Date plus the Lead Time is not a valid date. » si hors calendrier) ; (c) sans fin et sans aucun lead time lisible (ni propre ni par défaut) : le lead time **0** est écrit et la fin est le début (activité de quelques heures finie le même jour). Si le lead time trouvé est égal à celui par défaut du type alors que le lead time propre est vide, il **reste vide** (l'activité continue de suivre son type).

**Sources** : Dom_StartDate.bas : `LeadFromStart`, `EndFromStart`, `LeadToWrite`.

### R-SCH-26 — Une fin saisie seule garde la Start Date affichée
Lorsqu'on tape seulement une nouvelle Forecasted Completion Date (grille, Select Date, Mass Update, ou formulaire sans toucher début ni lead time) sur une activité ouverte qui affichait une Start Date : le lead time devient `nouvelle fin − début affiché` (afin qu'un recalcul de dates redonne la fin tapée). Une fin antérieure au début donne lead time 0 (le début suit la fin). Rien ne change si : pas de début affiché, lead time propre en texte illisible, écart > 36500 jours, lead time identique, ou lead time propre vide sans défaut lisible et écart 0. Le lead time écrit reste vide s'il égale le défaut du type.

**Sources** : Dom_StartDate.bas : `LeadKeepingStart`.

### R-SCH-27 — Arbitrage à l'enregistrement entre Start Date, fin et Lead Time (règle « G2 »)
La décision est prise à l'enregistrement, par rapport à la valeur de chaque champ **à l'ouverture du formulaire**, et non selon le dernier champ quitté. Un champ est « donné » quand l'utilisateur l'a tapé (il diffère de ce que le code y a affiché en dernier) **et** qu'il diffère de sa valeur d'ouverture. Une fin est « fixe » si elle se lit et est donnée ou encore à sa valeur d'ouverture (une fin que le formulaire a calculée depuis un début tapé ne l'est pas). Résultat (`ResolveEntry`) :
- activité **fermée** : garde sa Start Date ; une Start Date donnée est stockée telle que tapée ; fin et lead time écrits tels quels ;
- **fin seule donnée** (ni début ni lead time tapés, activité existante) : règle « une fin saisie seule garde la Start Date » ;
- **début non donné** : fin et lead time écrits tels que tapés, le début suit ;
- **début donné, fin fixe** : lead time = fin − début ; si le lead time est aussi donné et que le lead time effectif ≠ fin − début → refus « Start Date, Forecasted Completion Date and Lead Time do not agree (Start Date = Forecasted Completion Date - Lead Time): change two of them only. » ;
- **début donné, fin non fixe** : fin = début + lead time effectif ; lead time 0 écrit si aucun ne se lit ; si le champ lead time contient un texte illisible → « Lead Time must be a whole number of calendar days, zero or more. » ;
- fin en texte illisible → « Forecasted Completion Date is not a date. ».
En cas de refus rien n'est écrit. Les formulaires appliquent la même règle en direct à la sortie de chaque champ (`ShownDates`) : seuls les textes affichés changent ; un champ illisible est laissé tel quel pour que l'enregistrement le refuse.

**Sources** : Dom_StartDate.bas : `IsGiven`, `IsFixedEnd`, `ResolveEntry`, `ShownDates`, `SameDate`, `SameLead`.

### R-SCH-28 — Activité ouverte sans fin : la Start Date portée est conservée
Réglage (a) `CONVERSION_CREATES_ENDS = False` : une activité ouverte **sans** Forecasted Completion Date garde la Start Date qu'elle porte (formulaires, copie à l'enregistrement et import WATS la laissent) ; dès qu'elle reçoit une fin, sa Start Date suit. (À `True` : la fin serait créée = début + lead time, et une activité ouverte sans fin n'aurait pas de Start Date.) Réglage (b) `CONVERSION_REPLACES_LEADS = False` : lors de la conversion des anciennes Start Dates tapées, un lead time propre déjà tapé qui contredit `fin − début` est **gardé** (conflit compté ; la Start Date devient fin − lead time) ; un lead time propre vide devient toujours fin − début.

**Sources** : Dom_StartDate.bas : constantes `CONVERSION_CREATES_ENDS`, `CONVERSION_REPLACES_LEADS`, `KeepsStartWithoutEnd`.

### R-SCH-29 — Copie de la Start Date dérivée dans la colonne stockée (pour Power BI)
À chaque enregistrement du classeur, la colonne `Start Date` de chaque activité **ouverte** est réécrite avec la valeur dérivée si elle en diffère ; une activité fermée ou supprimée garde la sienne ; une activité sans fin garde la sienne (réglage (a)) ; une activité dont le lead time propre est un texte illisible garde la sienne jusqu'à correction.

**Sources** : Dom_StartDate.bas : `CopyTarget`, `TryWrittenStart`, `HasTextLead` (appelé par Dat_StartDates — hors périmètre).

### R-SCH-30 — Conversion des Start Dates tapées avant (migration de schéma 19 / import d'anciennes archives)
Pour chaque activité ouverte portant une Start Date tapée : `SAME` si elle égale déjà fin − lead time ; `LEAD` : lead time := fin − début ; `END` (seulement si réglage (a) vrai) : fin := début + lead time ; `CONFLICT` : lead time propre tapé qui contredit, gardé ; `NO_END` : pas de fin, laissée ; `TEXT` : fin ou lead time propre en texte illisible, ligne laissée ; `REFUSED` : début après la fin, > 36500 jours avant, ou début illisible sur une ligne avec fin (recalculée au prochain enregistrement). Un avis récapitulatif (`ConversionNotice`) compte chaque cas et nomme au plus N lignes (« P-100 / 123 - Type ») par liste ; il rappelle que la copie faite avant la mise à jour garde toutes les valeurs.

**Sources** : Dom_StartDate.bas : `ConvertRow`, `ConversionNotice`.

### R-SCH-31 — Start Date apportée par l'import WATS
L'import WATS « ferme » une étape quand le fichier apporte une date d'achèvement différente du `Completed On` stocké. Une Start Date apportée par l'import (WATS « Gate A Created Date ») n'est stockée que sur une ligne fermée, une ligne que l'import ferme maintenant, ou une ligne ouverte sans fin (réglage (a)) ; sur une ligne ouverte avec fin, l'import n'écrit rien (il ne règle jamais un lead time ni une fin).

**Sources** : Dom_StartDate.bas : `ImportClosesStep`, `ImportStoresStart`.

### R-SCH-32 — Réseau des types d'activité : un nœud par type, liens fin-début sans délai
Chaque type d'activité nomme ses **prédécesseurs** : les codes des types qui doivent être finis avant qu'il commence (finish-to-start, sans décalage). On cite le **code**, jamais le nom (renommer un type garde ses liens). Le réseau (`Build`) : un nœud par type dans l'ordre des colonnes du Schedule ; un code inconnu du catalogue est ignoré ; un type ne se précède pas lui-même ; doublons ignorés ; ordre topologique de Kahn amorcé dans l'ordre des colonnes (ordre stable). Si une boucle subsiste : aucun ordre, message « The predecessors of the activity types make a loop: A -> B -> A. Remove one of these links in Activity Types (Edit, Predecessors), then recalculate. ».

**Sources** : Dom_TypeGraph.bas : `Build`, `OrderNodes`, `DescribeLoop`.

### R-SCH-33 — Réseau de repli : ordre des colonnes et « Parallel With Previous »
Quand **aucun** type du catalogue ne porte de prédécesseur, le réseau est la chaîne des colonnes (`ChainPredecessors`) : le premier type n'a pas de prédécesseur ; un type coché `Parallel With Previous` reçoit les **mêmes** prédécesseurs que le type au-dessus de lui (il rejoint son groupe) ; tout autre type suit **tout le groupe** qui le précède. Dès qu'un seul type porte un prédécesseur, les cases `Parallel With Previous` ne comptent plus.

**Sources** : Dom_TypeGraph.bas : `ChainPredecessors`, `Build`.

### R-SCH-34 — Prédécesseurs propres d'une activité (« Own ») : ils remplacent ceux du type
Une activité peut porter ses propres prédécesseurs (`tb_activities.Predecessors`). Pour **une ligne** (les étapes de projet d'un projet, ou un PN Level), le texte de prédécesseurs de chaque nœud est le texte propre de l'activité s'il est non vide, sinon celui de son type (`MergePredecessors`). Si aucun type n'a de lien, la base est la chaîne des colonnes (ainsi un seul texte propre ne coupe pas la chaîne) (`GroupTexts`).

**Sources** : Dom_TypeGraph.bas : `MergePredecessors`, `GroupTexts`.

### R-SCH-35 — Étape de projet dans le réseau d'un PN Level
Une étape de projet est un nœud du réseau de chaque PN Level (prédécesseur fixe de ses étapes PN Level). Dans un PN Level, une étape de projet sans texte propre prend le **texte propre de son activité sur la ligne projet** (`FillProjectStepTexts`), afin que la ligne projet et ses PN Levels donnent à une étape de projet les mêmes prédécesseurs.

**Sources** : Dom_TypeGraph.bas : `FillProjectStepTexts`, `LineLinks`.

### R-SCH-36 — Refus d'une boucle créée par des prédécesseurs propres
Avant d'écrire les prédécesseurs propres d'une activité, on vérifie dans les réseaux réellement utilisés par les dates (`LineLinks`) qu'aucune boucle ne se ferme : sur un PN Level, dans le réseau de ce PN Level ; sur la ligne projet, dans le réseau de la ligne projet **puis**, si le type est une étape de projet, dans chaque PN Level du projet qui n'a pas de texte propre pour ce type (il hériterait du texte). La boucle est rendue sous forme « A -> B -> A » avec la clé de la ligne qui boucle.

**Sources** : Dom_TypeGraph.bas : `OwnTextLoop`, `FindLoop`.

### R-SCH-37 — Acceptation groupée de prédécesseurs propres (application d'un Phase Template)
Quand plusieurs activités à créer portent des prédécesseurs propres, tous sont lus ensemble (l'ordre du gabarit ne compte pas). En cas de boucle, la **dernière** proposition qui boucle est refusée, puis on recommence jusqu'à ce que plus rien ne boucle ; une proposition refusée est ensuite reprise si les textes gardés ne bouclent plus avec elle. Les refusées sont rendues avec le chemin de la boucle et la ligne concernée.

**Sources** : Dom_TypeGraph.bas : `AcceptOwnTexts`.

### R-SCH-38 — Tri par clé d'ordre
Tri des types/éléments (`SortedPositions`) : clé numérique croissante d'abord ; clé vide ou texte en dernier ; à égalité par nom (casse ignorée) ; tri stable.

**Sources** : Dom_TypeGraph.bas : `SortedPositions`.

### R-SCH-39 — Origine de chaque lien d'une activité (fenêtre Dependencies)
Pour une activité B, la source de sa liste de prédécesseurs est : `Own` (texte propre non vide — « Its predecessors are its own: they replace those of its type. ») ; `Project step` (dans un PN Level, étape de projet sans texte propre dont l'activité de la ligne projet en porte un — « A project step: its predecessors are those of the project line, the same on every PN Level. ») ; sinon `Type` si au moins un type du catalogue a un prédécesseur (« Its predecessors are those of its activity type. »), sinon `Column order` (« No type has predecessors: each activity follows the columns before it. »). Les successeurs viennent du même réseau inversé ; la source d'un lien « After » est celle de la liste du successeur. Liens listés : prédécesseurs (`Before`) puis successeurs (`After`), chacun dans l'ordre des colonnes.

**Sources** : Dom_Links.bas : `BuildLinks`, `NodeLinks`, `SourceSentence`.

### R-SCH-40 — « Follows F » : une activité sans prédécesseur suit la première activité du projet
F = la première activité du projet : le plus petit nœud (ordre des colonnes) que la **ligne projet** porte (activité ouverte d'un type actif, ou Completed avec une date), sinon le plus petit que la ligne elle-même porte. Une activité ouverte sans **aucun** prédécesseur dans le réseau de sa ligne suit F (lien jamais écrit), sauf F lui-même et les nœuds que F attend (ses ancêtres). Une activité annulée ou supprimée n'est jamais « portée » : elle n'est ni F ni prédécesseur déterminant.

**Sources** : Dom_Links.bas : `FirstNode`, `FollowsFirst`, `FirstFollowers` ; Dom_TypeGraph.bas : `Ancestors`.

### R-SCH-41 — Prédécesseur déterminant et dates lues par les liens
Le prédécesseur qui pilote la date d'une activité est celui dont la date est la plus tardive (le premier en cas d'égalité ; un prédécesseur sans date, annulé ou sans activité ne compte pas). Un nœud que la ligne ne planifie pas et qu'aucune date ne fixe (pas d'activité, activité annulée, activité ouverte d'un type inactif) **laisse passer les dates** : il finit quand finit le plus tardif de ses prédécesseurs. Un type que la ligne ne planifie pas mais qu'une date fixe (date de l'autre niveau : ligne projet pour un PN Level, PN Levels pour la ligne projet) lit cette date selon la règle du calcul : une date Completed de la ligne est « tenue » (aucun prédécesseur ne la déplace) même si l'autre niveau est plus tardif, sauf si l'autre niveau est tenu aussi (Completed dans toutes les lignes qui datent le type) : alors la plus tardive des deux ; une date fixée non tenue ne finit pas avant ses prédécesseurs. (Dépendance : Dom_CpmPlan / Dom_CpmAnchors / Dom_CpmGroups — sous-système calcul des dates.)

**Sources** : Dom_Links.bas : `LatestPosition`, `FixedDates`, `EffectiveDates`, `GivesTypeDate`.

### R-SCH-42 — En-tête d'une activité dans la fenêtre des liens
Texte : « <Nom du type> (<CODE>): <STATUT>, due <yyyy-mm-dd>, float <n> d, critical. » puis la phrase de source ; pour une activité annulée : « Cancelled: the dates ignore it. ». Le float s'affiche arrondi à l'entier (« 3 d », « -2 d »).

**Sources** : Dom_Links.bas : `Heading`, `FloatText`.

### R-SCH-43 — Fournisseurs d'un rôle d'un PN Level (multi-source)
Deux rôles de sourcing : `CURRENT` (fournisseur actuel) et `FUTURE` (fournisseur futur). Un rôle peut avoir plusieurs fournisseurs : (1) le même numéro deux fois dans un rôle → refus « The <current|future> suppliers name <n> twice: keep it once. » ; (2) un seul fournisseur : pas de part (`Dual Source Percent` vide ; une part tapée est ignorée) ; (3) plusieurs : chacun a une part obligatoire (« With several <rôle> suppliers, give each one its share in % (they add up to 100): <n> has none. »), entre 0 et 100 (« The share of <n> must be between 0 and 100 (got x). »), et la somme vaut 100 à ±0,001 (« The <rôle> shares add up to x%: they must make 100%. »). Une part tapée accepte un `%` final. Une part s'affiche avec au plus 4 décimales, toujours avec un point. Texte d'un mix : « A 60%, B 40% » (nom, sinon numéro ; part si elle existe).

**Sources** : Dom_Sourcing.bas : `RoleProblem`, `RolePercents`, `ReadPercent`, `ShareText`, `MixText`, `MixKey`.

### R-SCH-44 — Devenir des lignes de sourcing existantes quand on réécrit les fournisseurs d'un rôle
`tb_sourcing` porte une ligne par fournisseur et rôle (un même fournisseur peut avoir plusieurs lignes, p. ex. deux usines). Quand le guide réécrit un rôle : un fournisseur qui reste garde **toutes** ses lignes ; une ligne dont le fournisseur quitte le rôle est effacée ; une ligne sans fournisseur reste. Part d'une ligne gardée : fournisseur unique déjà seul → intacte ; fournisseur unique qui ne l'était pas → part vidée ; plusieurs fournisseurs : une seule ligne → la part demandée est écrite ; plusieurs lignes dont toutes ont une part et dont la somme égale la part demandée → intactes ; sinon refus (« it has N <rôle> lines for <n> (one per plant, for instance): the guide does not split a share between them. Give <n> the share they already make (x%), or set their shares with Suppliers... on the PN Level Schedule. »). Vue « distincte » d'un rôle : chaque fournisseur une fois, sa part = somme des parts de ses lignes (vide si l'une n'en a pas).

**Sources** : Dom_Sourcing.bas : `PlanRoleShares`, `ErasedCount`, `DistinctRole`, `ShareValue`.

### R-SCH-45 — Détection d'un changement des lignes de sourcing dans un formulaire
L'état des lignes (pour savoir si une ligne a été ajoutée, changée ou retirée depuis l'ouverture) compare : `Sourcing Role`, `Supplier Number`, `Material Supply Mode`, `Plant`, `Raw Material`, `Casting Forging PN`, `Currency`, `Comments`, `Quote ID` (texte « trimé », rôle et devise sans casse) et `Dual Source Percent`, `Unit Cost`, `NRE`, `Tooling Cost`, `Substantiation Cost`, `Buffer Stock Days`, `Commercial Delay Days` (par valeur numérique). `Supplier Name` et `Supplier ID` ne comptent pas (ils suivent le numéro).

**Sources** : Dom_Sourcing.bas : `LinesState`.

### R-SCH-46 — Façade fournisseur de `tb_transition` : en-têtes
La première ligne `CURRENT` et la ligne `FUTURE` sont recopiées dans des colonnes de `tb_transition` : côté actuel « PN current supplier code », « PN Current supplier name », « PN VSM - USM (current) », « PN Plant location (current) », « Actual Supplier ID », « Actual Cost (USD) », « Actual NRE (USD) » ; côté futur « PN future Supplier code », « PN future supplier name », « PN VSM - USM (future) », « PN Plant location (future) », « Future Supplier ID », « Future Cost (USD) », « Future NRE (USD) ».

**Sources** : Dom_Sourcing.bas : `FacadeHeader`.

### R-SCH-47 — Rétrécir la portée d'un rôle utilisé par des affectations
On ne peut pas passer un rôle à `PROJECT` s'il est affecté sur un PN Level, ni à `TRANSITION` s'il est affecté sur un projet (l'affectation nommerait un rôle qui n'accepte plus son niveau). Refus : « The Role Scope of '<code>' cannot become <libellé>: the role is assigned on N PN Level(s)|project(s): » + au plus **5** lieux nommés (« P1 / 123 » pour un PN Level, « P1 » pour un projet, « (deleted) » si masqué par une suppression ; les vivants d'abord), « - and k more (d deleted) », puis « Delete these assignments first (Setup > Role Assignments...), or keep the scope. » et, s'il y a des supprimés, « A deleted PN Level|project must first be brought back with Setup > Restore Deleted... ». Aucune affectation n'est modifiée ni supprimée. Une affectation qui ne convenait déjà pas n'empêche rien.

**Sources** : Dom_Roles.bas : `ScopeLoses`, `PlaceText`, `ScopeRefusal`.

### R-SCH-48 — Listes de tâches par défaut livrées puis retirées (mise à jour de données 10)
Jusqu'à la version V-292, dix types d'activité étaient livrés avec une checklist (`Task Template`), recopiée dans les éléments du Phase Template eSync (`Task Titles`). Depuis, aucune n'est livrée ; la mise à jour de données 10 vide dans les trackers existants **seulement** les listes encore identiques à la liste livrée (comparaison après `NormalizeTaskTemplate`, casse des titres comptée) ; une liste modifiée par l'équipe est gardée et comptée ; les tâches déjà créées restent. Note : « default task lists removed: N activity type(s), M Phase Template activity(ies); K list(s) changed by the team were kept; tasks already created are kept ».

**Sources** : Dom_TaskLists.bas : `DeliveredTaskList`, `IsDeliveredTaskList`, `IsChangedTaskList`, `RemovalNote`.

### R-SCH-49 — Import WATS : le fournisseur d'un PN Level existant n'est jamais écrit
L'import WATS ne modifie jamais les fournisseurs d'un PN Level existant (ses lignes portent prix, devis et quotas). Les fournisseurs se comparent par **numéro normalisé**, jamais par nom. Pour un rôle : cellule vide du rapport → rien ; numéro déjà présent parmi ceux du PN Level → identique ; sinon (ou PN Level sans fournisseur) → différence signalée : « <Current|Future> supplier differs, not changed: the import never changes the supplier of an existing PN Level. » puis « P1|A1 (tracker: 0100, 0200; file: 0900) » (« none » si aucun).

**Sources** : Dom_WatsRules.bas : `AddSupplier`, `SupplierOutcome`, `SupplierHead`, `SupplierGap`.

### R-SCH-50 — Import WATS interrompu : conseils
Écriture arrêtée à mi-chemin (tracker en lecture seule) : « This import is incomplete and cannot be completed in the open tracker. Close the tracker WITHOUT saving it and open it again…, then import the same file again. » ; enregistrements écrits mais suite en échec : « The projects, suppliers, parts and PN Levels of this import are in the tracker, but Gate A or IPT activities may be missing. Save the tracker (Ctrl+S), then import the same file again: it brings only what is missing. » ; rien d'écrit : « Nothing of the file was written in the tracker… ». Les lignes de fournisseur et les activités du Phase Template ne sont créées **qu'avec un nouveau PN Level**. (Détail de l'import : sous-système imports.)

**Sources** : Dom_WatsRules.bas : `InterruptedAdvice`, `StepsNotWritten`.

### R-SCH-51 — Avertissement en quittant un tracker dont des changements n'ont pas pu être écrits
Quand un autre classeur tracker devient actif alors que le précédent avait des changements non écrits : « Your last changes in the tracker <nom> (<données>) could not be saved: go back to it and make them again. » (ou « …, and it takes no more changes: <raison> » s'il est passé en lecture seule). Les tables sont nommées dans les mots de l'utilisateur (`tb_activities` → « activities », `tb_transition`/`tb_sourcing` → « PN Levels », `tb_tasks` → « tasks », etc. ; `tb_log` exclu).

**Sources** : Dom_Leaving.bas : `UnwrittenTables`, `NoticeText`, `DataNames`, `DataName`.

### R-SCH-52 — Le niveau est une donnée du type ; une activité « quitte son niveau »
Une activité d'une étape de projet vit sur la ligne projet (pas de Part Number) ; une activité d'une étape PN Level vit sur son PN Level (Part Number renseigné). Une activité « n'est pas à son niveau » (`LeavesLevel`) quand le type est `PROJECT` et qu'elle a un Part Number, ou quand le type est `TRANSITION` et qu'elle n'en a pas : le Schedule ne la montre pas, mais son coût compte encore dans le forecast. Une activité est « du type » si sa cellule `Activity Type` vaut le code du type, sinon son nom (espaces et casse à part).

**Sources** : Dom_LevelChange.bas : `LeavesLevel`, `IsOfType`, `LevelChanges`, `LevelLabel`.

### R-SCH-53 — Changer le niveau d'un type : question Convert / Delete / Leave / Cancel
Quand on enregistre un type dont le niveau change (ou qui garde son niveau mais a encore des activités vivantes sur l'autre niveau), une question liste projet par projet ce qui se passera, avec quatre réponses : « Convert the activities (recommended) », « Delete the activities », « Leave them as they are » (proposé seulement quand le niveau ne change pas), Cancel (rien n'est enregistré). La question dit aussi : le nombre de tâches que Delete emporte, les lignes de budget et lignes ECE qui restent masquées, les Milestones du vieux niveau qui citent le type (ils le liront « Missing », ou « Completed » là où Convert garde une vieille activité), le nombre d'éléments de Phase Template qui réservent le type à des Substantiation Types (« a project step ignores them »), le nombre d'activités dont les prédécesseurs propres citent le type (« they keep it »). Ni Convert ni Delete ne peuvent être annulés par Undo ; un rapport par projet suit.

**Sources** : Dom_LevelConvert.bas : `QuestionHead`, `QuestionFoot`, `OtherFacts`, `ChoiceOf`, `MergeLine`, `SplitLine` ; Dom_LevelChange.bas : `NeedsWarning`, `MilestoneCitesAtLevel`, `LevelChangeQuestion`.

### R-SCH-54 — Delete lors d'un changement de niveau
Les activités vivantes du type sur l'ancien niveau sont supprimées (suppression douce, avec leurs tâches) ; rien n'est effacé : `Setup > Restore Deleted...` les ramène, mais seulement après avoir remis le niveau du type. Leurs lignes de budget et lignes ECE restent dans le classeur, masquées avec elles ; le forecast ne compte plus leur coût. Journal : « Activity type '<nom>' moved from <A> to <B>: N activity(ies) on <lieu> deleted (Setup > Restore Deleted... brings them back); by project: P-100: 3, … ».

**Sources** : Dom_LevelChange.bas : `LevelChangeLog` ; Dom_LevelConvert.bas : `LeftDeletedLog`.

### R-SCH-55 — Convert, sens PN Levels → Project (fusion)
Par projet, les activités PN Level du type deviennent **une** activité de projet (celle déjà là est complétée, sinon créée ; une activité supprimée par une conversion antérieure qui tient la place est restaurée). Statut fusionné (annulées mises à part) : `BLOCKED` si l'une l'est, sinon `IN PROGRESS` si l'une l'est, sinon `OPEN` si l'une l'est (statut vide ou inconnu = OPEN), sinon `COMPLETED` ; `CANCELLED` seulement si toutes le sont ; `OPEN` s'il n'y en a aucune. Dates : Start Date la plus précoce des non annulées (de toutes si toutes annulées) ; Forecasted Completion Date la plus tardive des non annulées (à défaut, le Completed On d'une Completed) ; Completed On le plus tardif si le statut est COMPLETED ; Cancelled On le plus tardif si CANCELLED. Commentaires : ceux de l'activité cible d'abord, puis une ligne par commentaire des membres « <part>: <commentaire> » (un même commentaire porté par plusieurs PN Levels une seule fois : « P1, P2: … » ; commentaires vides ou déjà présents omis), plafonnés à 30000 caractères (dernière ligne « (more comments: on the deleted activities) »). Les tâches sont déplacées vers l'activité de projet. Coût : le forecast à partir du mois courant, additionné, seulement si « ça s'additionne » : toutes les activités avec coût (non annulées) partagent devise, Expense Category et Budget Type retenus et aucune n'est en spread `MANUAL`.
Refus par projet (le projet garde ses activités telles quelles) : activité de projet du type supprimée à la main qui tient la place ; coûts qui ne s'additionnent pas ; activité de projet déjà là, Cancelled, avec un coût propre ; activités sans Project Number ; lignes de budget sans Activity ID en attente sous la clé de l'activité à créer (« … please send the log … to the support »).

**Sources** : Dom_LevelConvert.bas : `MergedStatus`, `MergedStart`, `MergedDates`, `MergedComments`, `MergeRefusal`, `NoProjectRefusal`, `OrphanRefusal` ; Dom_LevelChange.bas : `MergedStep`, `MergedCost`.

### R-SCH-56 — Convert, sens Project → PN Levels (répartition)
Par projet, l'activité de projet est copiée sur **chaque PN Level ouvert** du projet (vivant, ni Completed ni Cancelled) : dates, statut, commentaires, lead time, prédécesseurs ; son forecast à partir du mois courant est partagé en parts égales qui totalisent au centime (part égale tronquée au centime, reste sur la dernière) ; ses tâches vont au **premier** PN Level. Une activité du type déjà présente sur un PN Level prend sa part si elle peut « partager un coût » : ni l'une ni l'autre Cancelled ni en spread MANUAL, même devise, même Expense Category, même Budget Type. Refus par projet : plusieurs activités de projet du type sur la ligne projet ; aucun PN Level ouvert ; spread manuel ; activité du type supprimée à la main tenant la place sur un PN Level ; activité déjà sur un PN Level qui ne peut pas prendre de part.

**Sources** : Dom_LevelConvert.bas : `EqualParts`, `PartsTotal`, `SplitRefusal`, `CanShareCost`, `IsManualMode`.

### R-SCH-57 — Conversion de niveau : le passé reste sur les anciennes activités
Le « passé » = les mois avant le mois courant. Le forecast d'une activité est **coupé** : la part de ses mois passés reste sur l'ancienne activité (elle devient son `Forecasted Total Cost`, sa fenêtre est bornée à la fin du mois dernier en gardant son début — lead time = fin du mois dernier − début, 0 si le début est plus tard) ; le reste (total − passé) est converti vers la nouvelle activité, dont la fenêtre démarre au mois courant si elle commençait avant (lead time = date de fin − 1ᵉʳ du mois courant) ; une nouvelle activité dont toute la fenêtre est passée prend d'abord la date de forecast de la source si elle est dans le mois courant ou plus tard. Une ancienne activité qui a un passé (une ligne ACTUAL ou BASELINE, une correction d'un mois clos, ou un forecast dans un mois passé) est **gardée et fermée** (Completed à la fin du mois dernier, sauf si déjà fermée), jamais supprimée ni Cancelled (Cancelled, elle ne compterait plus de forecast) : la note « Change of level (V-299): closed[ (already Cancelled|Completed)], converted to <cibles>; it keeps, in the totals, its forecast of the months before yyyy-mm (x), its actual (y) and its baseline shown (z); a baseline revision brings <cibles> into the baseline. » est mise en tête de ses Comments. Sans passé, elle est supprimée avec la note « Change of level (V-298): converted to <cible>; its forecast cost x moved there. ». La nouvelle activité reçoit « Change of level (V-299): takes the forecast from yyyy-mm of <sources>; its|their past (actual x, baseline y) stays on it|them. ». La baseline n'est jamais touchée, aucune ligne de budget n'est déplacée, l'Estimated Cost n'est pas converti (les lignes ECE restent où elles sont). Trois totaux du type dans le projet sont vérifiés égaux avant/après au centime (forecast — total et mois passés —, actual, baseline) ; s'ils diffèrent, le projet est remis en l'état (« the totals of the type did not agree once converted … nothing was changed for this project, for safety »). Refus supplémentaires : la cible a déjà un forecast dans les mois passés, ou a été gardée Cancelled par un changement antérieur ; un lead time propre en texte illisible dont la fenêtre commence avant le mois courant.

**Sources** : Dom_LevelPast.bas : `ThisMonth`, `PastEnd`, `PastAmount`, `CutCost`, `BoundWindow`, `LeadFromMonth`, `LaterEnd`, `TextLeadBlocks`, `HasPast`, `KeptNote`, `IsKept`, `TargetNote`, `TargetRefusal`, `TextLeadRefusal`, `CommentsWithLine` ; Dom_LevelConvert.bas : `ConvertedNote`, `DeletedByConversion`, `ReopenedNote`, `TotalsAgree`, `TotalsRefusal`, `CheckedText`, `MergeReport`, `SplitReport`, `RefusedReport`, `ReportHead`.

### R-SCH-58 — Activité gardée par un changement de niveau (`IsKept`) et retour arrière
Une activité « gardée » (statut fermant + Comments commençant par « Change of level (V-299): closed ») est considérée à sa place : un enregistrement ultérieur du type ne la propose plus comme « laissée », `Restore Deleted` et `Import Archive` l'acceptent sur son ancien niveau. Rouverte à la main, elle redevient une activité laissée sur l'autre niveau. Une activité supprimée dont les Comments **finissent** par la note de conversion (`DeletedByConversion`) peut être restaurée par une conversion inverse. Une activité de projet Cancelled que la fusion rouvre voit ses `Cancelled On`, `Cancelled By`, `Cancellation Justification` vidés et reçoit « Change of level (V-298): reopened; it was Cancelled on <date> by <qui>: <justification>. ».

**Sources** : Dom_LevelPast.bas : `IsKept`, `ReopenedLine` ; Dom_LevelConvert.bas : `DeletedByConversion`, `ReopenedNote`.

### R-SCH-59 — Restauration d'une activité dont le type a changé de niveau
`Setup > Restore Deleted...` refuse de ramener une activité supprimée qui ne serait plus à son niveau (« <label> cannot come back: its activity type is now a project step|PN Level step, and this activity is on PN Levels|the project rows. Set the level of the type back first (Home > Data > Activity Types > Edit). »), sauf si elle a été gardée (`IsKept`). En restaurant un projet ou un PN Level, les activités supprimées avec lui dont le type a changé de niveau **restent supprimées** avec leurs tâches (« N activity(ies) deleted with it stay deleted … re-create them on the right row instead, if needed. »).

**Sources** : Dom_LevelChange.bas : `RestoreLevelProblem`, `StayDeletedNote`.

### R-SCH-60 — Import d'archive : activités hors niveau signalées, jamais converties
Après `Import Archive`, les activités importées qui sont sur un niveau que leur type n'a pas dans ce tracker sont listées par type (« WARNING: N activity(ies) of this project are on a level their activity type does not have in this tracker… ») ; aucune n'est convertie, déplacée ni supprimée ; pour les convertir : ouvrir le type dans Activity Types, Edit, Save sans rien changer (la fenêtre Change of level les propose). Exclues : celles supprimées dans l'archive, celles d'un type absent du catalogue, celles gardées (`IsKept`).

**Sources** : Dom_LevelChange.bas : `OffLevelGroups`, `OffLevelNote`.

### R-SCH-61 — Mise à jour de données 8 (migration ponctuelle) : types devenus étapes de projet
Dans les trackers existants, « CRAM/CR Approval » et « Gate B Completion (NNPO Placed) » deviennent des étapes de projet : par projet, leurs activités PN Level sont supprimées et **une** activité de projet par type est créée, datée comme la plus tardive (`MergedStep` : Completed seulement si toutes les non annulées le sont ; toutes annulées → Cancelled ; aucune → OPEN sans date) et portant leur coût forecast s'il s'additionne (`MergedCost`). Leurs lignes de budget suivent l'activité de projet : identité d'une ligne = `ENTRY TYPE|BUDGET TYPE|CATEGORY|ACTIVITY KEY|PN LEVEL KEY|yyyy-mm|v<version>` ; les lignes d'une même cellule sont additionnées en **une** ligne quel que soit leur PO Number (la ligne gardée : celle de l'activité de projet, sinon celle du PO dont le total net est le plus grand en valeur absolue ; la liste des bons est gardée dans les Comments ; la ligne absorbée passe à 0 avec la note « Data update 8 (V-251): added to the line … »). Rejouer la mise à jour ne change rien. (Migration propre à l'historique du Tracker.)

**Sources** : Dom_LevelChange.bas : `MergedStep`, `MergedCost`, `LineIdentity`, `MergePlan`, `KeptPoKey`, `AbsorbedNote`, `KeptNote`, `AdoptionNote`, `AdoptionLabel`, `CommentsWithNote`, `SamePurchaseOrder`.

### R-SCH-62 — Avertissement de suppression d'activités ayant un budget
Quand on supprime une ou plusieurs activités ayant des lignes ACTUAL/BASELINE ou un forecast compté : « Deleting it|them also takes its|their budget out of the totals, actual and baseline included. To keep it, cancel the activity instead (Status = Cancelled): the actual and the baseline stay; the forecast no longer counts, its past months included. » (la seconde phrase est omise si elles sont déjà toutes annulées ; remplacée par « To keep it, choose Convert: the past stays on the old activities. » dans la fenêtre de changement de niveau).

**Sources** : Dom_LevelPast.bas : `DeleteWarning`.

### R-SCH-63 — Phase Template : définition
Un Phase Template est un gabarit de **création d'activités** : une liste d'éléments, chacun = un type d'activité du catalogue avec ses tâches (`Task Titles`), son lead time, ses prédécesseurs et, facultativement, les Substantiation Types auxquels il est réservé. La « phase » d'un élément est le stage de son type dans le catalogue : le gabarit n'a pas de phase propre. Identifiants : gabarit `PTPL-NN`, élément `<gabarit>-NN` (un de plus que le plus grand). Gabarit livré : « eSync ».

**Sources** : Dom_Phases.bas : en-tête, `NewTemplateId`, `NewItemId`, constantes `TEMPLATE_ID_PREFIX`, `ESYNC_TEMPLATE_NAME`.

### R-SCH-64 — Nom et suppression d'un Phase Template
Nom obligatoire (« A Phase Template needs a name. »), unique casse à part (« A Phase Template is already named '<x>'. Choose another name. »), et ne doit pas avoir la forme d'un identifiant `PTPL-` + chiffres (« '<x>' reads as a Phase Template id (PTPL-nn). Choose another name. »). Suppression refusée si des projets vivants le suivent (`tb_projects.Phase Template`) : « '<nom>': N project(s) follow it. Give them another Phase Template, or none, first (project form, or Phase Template column of the Project Schedule). » ; ou si des projets **supprimés** le suivent : « … it is followed by N deleted project(s): restore them (Setup > Restore Deleted...) and give them another Phase Template, or keep this one. ».

**Sources** : Dom_Phases.bas : `NameProblem`, `LooksLikeId`, `DeleteProblem`.

### R-SCH-65 — Élément réservé à des Substantiation Types
Un élément peut être réservé à des Substantiation Types : valeurs de la liste `SUBSTANTIATION_TYPE` séparées par `;` (la virgule aussi), vide = tous. Les valeurs sont vérifiées contre la liste du classeur (comparaison `ValueKey`) et stockées dans l'orthographe de la liste, une fois chacune, jointes par `; `. Valeur inconnue → « Substantiation Types: 'x' not in the list of Substantiation Types (a, b, …). Separate the values with ';', or leave it empty for all. ». Un élément d'un type de niveau `PROJECT` ne peut pas avoir de liste : « A Project activity is created once, for the project: leave its Substantiation Types empty. ».

**Sources** : Dom_Phases.bas : `SubstTypeValues`, `SubstTypesProblem`, `AllowedSubstTypesText`, `ResolvedSubstTypes`.

### R-SCH-66 — Un type au plus une fois par ensemble de Substantiation Types qui se recouvrent
Deux éléments du même type sont refusés dans un gabarit si leurs listes de Substantiation Types se recouvrent (une valeur commune ; une liste vide recouvre tout) : « '<CODE>' is already in the template for <liste|every Substantiation Type>: a type comes once per Substantiation Type. Give each activity of this type its own Substantiation Types, that do not overlap (empty means all). ». Un élément a besoin d'un type (« An activity of a Phase Template needs an activity type. »). Un type reste « ouvert à l'ajout » tant qu'aucun de ses éléments n'est « pour tous ».

**Sources** : Dom_Phases.bas : `AddTypeProblem`, `SubstTypesOverlap`, `TypeOpenToAdd`, `HeldSubstTypes`, `OtherItems`.

### R-SCH-67 — Valeurs d'un élément stockées vides tant qu'elles égalent celles du type
Un élément ajouté part du `Task Template` de son type. Son lead time et ses prédécesseurs sont stockés **vides** tant qu'ils égalent ceux du type : un vide se lit comme la valeur **actuelle** du type, donc un changement du catalogue atteint le gabarit ; seule une valeur réellement différente reste. Lead time : vide ou entier ≥ 0 de jours calendaires (« Lead Time must be a whole number of calendar days, zero or more. Leave it empty for the default of the activity type. »). Titres de tâches : saisis un par ligne, stockés `A|B|C` (trimés, vides retirés, uniques).

**Sources** : Dom_Phases.bas : `StoredLeadTime`, `LeadTimeProblem`, `OwnPredecessors`, `TaskTitlesFromLines`, `TaskLines`, `TaskCount`.

### R-SCH-68 — Prédécesseurs d'un élément de gabarit : validation par PN Level atteint
Les prédécesseurs d'un élément obéissent à la règle du catalogue (pas lui-même, codes du catalogue, pas de boucle), vérifiée sur les liens du catalogue où les **autres éléments** du gabarit ayant des prédécesseurs propres et qui le rencontrent sur un PN Level remplacent ceux de leur type. La vérification est faite pour chaque « variante » de PN Level atteinte : une par valeur de la liste de l'élément ; pour une liste vide : un PN Level sans Substantiation Type et un par valeur des listes des autres éléments. Le PN Level du refus est nommé quand il y en a plusieurs (« On a PN Level <type>|a PN Level without Substantiation Type: … »).

**Sources** : Dom_Phases.bas : `ItemPredecessorProblem`, `CheckedVariants`, `GroupVariants`, `PnLevelLabel`, `ApplicationLoopProblem`, `ApplicationLoopPosition`.

### R-SCH-69 — Changer les prédécesseurs d'un type : boucle dans un groupe à prédécesseurs propres
Enregistrer les prédécesseurs d'un type du catalogue est refusé s'ils fermeraient une boucle dans un groupe (ligne projet ou PN Level) dont des activités portent des prédécesseurs propres (les textes propres y remplacent ceux des types) : « These predecessors would make a loop on <P-100 / 0332417130>, whose activities have predecessors of their own (from a Phase Template), so nothing was saved: A -> B -> A ». Un groupe où une activité de ce type a ses propres prédécesseurs n'est pas atteint par le changement.

**Sources** : Dom_Phases.bas : `GroupLoopProblem`.

### R-SCH-70 — Appliquer un Phase Template : plan de création (seulement ce qui MANQUE)
Entrées : éléments du gabarit (dans leur ordre), catalogue (code → nom, niveau, actif), PN Levels du projet avec leur Substantiation Type, drapeau « avec le projet », activités déjà là (clé `PART#CODE`). Pour chaque élément : type absent du catalogue → ignoré et noté « <CODE>: not in the activity catalogue. » ; type `PROJECT` alors que l'application se fait sans le projet (nouveau PN Level) → omis en silence ; type inactif → noté « <Nom> (<CODE>): inactive in the catalogue. » ; type `PROJECT` → une activité sur le projet (part vide) ; type `TRANSITION` → une activité sur **chaque PN Level dont le Substantiation Type est admis** par l'élément (liste vide : tous les PN Levels ; un PN Level sans Substantiation Type ne reçoit que les éléments à liste vide). Rien n'est planifié deux fois pour une même clé. Une activité déjà existante du type n'est **jamais touchée**, ni ses tâches (elle est seulement marquée « exists »). Chaque entrée du plan porte les tâches, le lead time et les prédécesseurs de l'élément choisi.

**Sources** : Dom_Phases.bas : `PlanApplication`, `PlanKey`, `ItemAppliesTo`, `VariantItems`, `IsProjectItem`, `CountToCreate`.

### R-SCH-71 — Valeurs de l'activité créée depuis un élément
Prédécesseurs propres de l'activité créée : ceux du gabarit, normalisés, s'ils sont donnés **et** diffèrent de ceux du type ; sinon vide (l'activité suit son type). Lead time : celui du gabarit s'il se lit, sinon le défaut du type.

**Sources** : Dom_Phases.bas : `OwnPredecessors`, `TryLeadTime`.

### R-SCH-72 — Rapport et notes d'une application de Phase Template
Rapport : « Phase Template '<nom>' applied to <cible>. » ; « Nothing was missing: no activity or task was created. » ou « N activity(ies) created, with M task(s). » ; « K PN Level activity(ies) will be created with each new PN Level. » (projet sans PN Level) ; « Existing activities are left as they are. » ; liste « Created: » ; liste « Skipped or adjusted: ». Notes : PN Level sans Substantiation Type alors que des éléments sont réservés : « no Substantiation Type, so N activity(ies) of the template reserved to Substantiation Types (a, b) wait(s) for one. Give the PN Level its Substantiation Type, then Apply To Project again. » ; projet sans PN Level : « N PN Level activity(ies) is/are reserved to Substantiation Types (a, b): each new PN Level receives those of its Substantiation Type. ».

**Sources** : Dom_Phases.bas : `ApplicationReport`, `UntypedPartNote`, `ReservedNote`, `CountPnLevelTypes`, `CountReservedTypes`, `ReservedValuesText`.

### R-SCH-73 — Phase Template suivi par un projet (formulaire projet)
`tb_projects.Phase Template` porte l'identifiant du gabarit suivi. Après OK du formulaire projet : la valeur stockée reste telle quelle si rien n'est choisi ou si le choix est le gabarit qu'elle nomme déjà (un id inconnu ou une autre graphie n'est jamais réécrit) ; sinon l'id choisi, vide pour « (none) ». Case « Create the missing activities now » : exige un gabarit existant (« Choose a Phase Template to apply, or untick 'Create the missing activities now'. » ; « The Phase Template '<id>' does not exist: choose another one to apply, or untick … »).

**Sources** : Dom_Phases.bas : `FollowedTemplateValue`, `ApplyChoiceProblem`.

### R-SCH-74 — Project Events : enregistrement et validation
Un événement de projet explique un écart de budget ; il ne compte dans aucun total. Champs : `Event Date` (obligatoire : « Enter the date of the event. » ; lisible : « The date of the event does not read: type it as yyyy-mm-dd or choose it in the calendar. »), `Budget Month` (1ᵉʳ du mois, ou aucun ; doit se lire : « The budget month '<x>' does not read: choose one in the list. »), `Part Number` (vide = niveau projet), `Expense Category` (vide ou l'une des sept catégories de dépense : « '<x>' is not an expense category: choose one in the list. »), `Description` (obligatoire, pas seulement le texte pré-rempli : « Describe the event. » ; au plus 4000 caractères : « The description holds N characters: 4000 at most. »), `Created By`, `Created On`, `Updated On`. La description est nettoyée (sauts de ligne normalisés, espaces/sauts/tabulations retirés aux deux bouts). Un événement supprimé est marqué (`Deleted On`, `Deleted By`), jamais effacé ni affiché.

**Sources** : Dom_ProjectEvent.bas : `NewRecord`, `EventProblem`, `CleanDescription`.

### R-SCH-75 — Project Events : appartenance, ordre, filtre
Un événement appartient au projet vivant si son `Project ID` est vide (ligne tapée à la main) ou égal à celui du projet (une ligne d'un ancien projet de même numéro est écartée). Ordre chronologique : `Event Date`, puis `Created On`, puis `Event ID`. Filtre par mois de budget (0 = tous).

**Sources** : Dom_ProjectEvent.bas : `BelongsToProject`, `IsBefore`, `SortRecords`, `MonthRecords`.

### R-SCH-76 — Project Events : listes de choix du formulaire
Mois : premier item « (no budget month) » (filtre : « (every budget month) »), puis les mois de 36 mois avant aujourd'hui à 24 mois après, du plus ancien au plus récent, format « Nov 2026 » ; le mois de l'événement est ajouté à sa place s'il est hors plage. Un mois se lit depuis « Nov 2026 », « 2026-11 » ou une date. PN Level : « (project level) », puis les Part Numbers des PN Levels vivants du projet, puis celui de l'événement s'il a été supprimé depuis. Catégorie : « (no category) », puis les sept Expense Categories (dépendance : Dom_BudgetTree.ExpenseCategories), stockée en majuscules.

**Sources** : Dom_ProjectEvent.bas : `MonthChoices`, `FilterMonthChoices`, `TryParseMonth`, `TryChoiceMonth`, `PartChoices`, `ChoicePart`, `CategoryChoices`, `ChoiceCategory`, `IsCategoryChoice`, `IsNoneChoice`.

### R-SCH-77 — Project Events : textes de liste et indicateur mensuel
Colonnes de la liste : `Event Date`, `Budget Month`, `PN Level` (« Project » si vide), `Category`, `Description` (sur une ligne, sauts remplacés par « / », coupée à 160 caractères avec « ... »), `Created By`. Ligne de contexte : « Project <x> - budget month Nov 2026 only, the oldest event first. » ou « Project <x> - every event, the oldest first. ». Question de suppression : « Delete the selected event? » / « Delete the N selected events? ». Dans la vue mensuelle du Budget Variance, la cellule Events d'un mois affiche « 1 event » / « N events » et sa note liste « yyyy-mm-dd - description » du plus ancien au plus récent (coupée à une longueur maximale).

**Sources** : Dom_ProjectEvent.bas : `ListHeaders`, `ListRow`, `OneLine`, `ContextLine`, `DeleteQuestion`, `MonthIndicator`, `MonthNote`.

### R-SCH-78 — Ce qu'une cellule du Schedule désigne
Une ligne est un projet (Project Schedule : pas de pièce) ou un PN Level = projet + pièce (PN Level Schedule) ; une colonne est un type d'activité (ou, en mode Tasks, une tâche d'un type). Une cellule d'activité désigne « l'activité de ce type sur cette ligne » (la **première** activité vivante de la clé `PROJET|PIÈCE#TYPE` dans l'ordre de la table). Le groupe d'activités d'une ligne pour les dates est le `Project ID` (étapes de projet) ou le `Transition ID` (PN Level). Une cellule de tâche n'est pas son activité : les gestes d'activité la refusent (« The selected activity cell could not be resolved. »), seuls Add Task, Edit Task et Tasks l'acceptent. La zone libre à droite du tableau n'est le contexte d'aucune ligne.

**Sources** : Sch_Context.bas : `Resolve`, `ResolveActive`, `ActiveActivityId`, `ActiveTransitionId`, `ActiveGroupId`, `ActiveIsTaskCell`, `RefusedOnTaskCell` ; Sch_Data.bas : `ActivityRowOfType`.

### R-SCH-79 — Activation des commandes du ruban Schedule (et du clic droit)
État lu sur la cellule active : *resolves* (ligne de données d'un Schedule), *partSheet* (PN Level Schedule avec pièce), *projectSheet*, *activityColumn* (colonne d'activité, pas de tâche), *activityExists*, *activityClosed* (statut fermant), *taskCell*, *taskExists*, *taskActivityExists*.
| Commande | Activée quand |
|---|---|
| Edit Activity, Delete Activity (Schedule et Home) | activityExists |
| Close Activity | activityExists et non activityClosed |
| Tasks... | activityExists ou taskActivityExists |
| Add Task... | sur cellule de tâche : taskActivityExists et non taskExists ; ailleurs : activityExists |
| Edit Task... | taskCell et taskExists |
| Create Here | activityColumn et non activityExists |
| Add Project Activity | projectSheet et non taskCell |
| Add Parts Activities | non taskCell et pas sur la Project Schedule |
| Edit PN Level (Home), Edit Part, Suppliers..., Delete PN Level | partSheet |
| Edit Project, Open Budget | resolves |
| Select Date... | activityColumn et la vue servie n'affiche pas un champ d'activité (pas en vues Comments, Lead Time, Forecasted Cost) |
| Update Line / Update All > From Selected Date... | activityColumn, vue servie = Dates, classeur non en lecture seule |
| Update Line > From First Date... / From Last Date... | resolves, vue = Dates, non lecture seule |
| Update All > From First Date... / From Last Date... | vue = Dates, non lecture seule |
| Mass Update... | classeur non en lecture seule |
| Dependencies... et toute autre commande | toujours |

**Sources** : Sch_RibbonState.bas : `Sch_RibbonEnabled`, `ReadState`.

### R-SCH-80 — Vues du Schedule qui refusent les gestes de dates
Les calculs de dates (Update Line / Update All) sont refusés avec message dans les vues Comments (`Tracker_ScheduleCommentsMode`), Lead Time, Forecasted Cost et Next Deadline (`Tracker_ScheduleDeadlineMode`) ; le sélecteur de date dans les trois premières. Messages : « The matrix shows comments|lead times|Forecasted Costs, not dates: nothing was changed. To work on dates, choose View > Dates in the Schedule tab. » ; « The matrix shows Next Deadline dates, not the activity dates a calculation changes: nothing was changed. Switch 'Next Deadline Date' off in the Schedule tab to calculate dates. ».

**Sources** : Sch_Context.bas : `RefusedForDates`.

### R-SCH-81 — Statuts d'activité et statuts « fermants »
Cinq statuts : `OPEN`, `IN PROGRESS`, `BLOCKED`, `COMPLETED`, `CANCELLED` (reconnus sans tenir compte de la casse ni des blancs, réécrits dans cette orthographe). Les graphies historiques `COMPLETE` et `CANCELED` sont lues comme Completed / Cancelled. Un statut **fermant** = Completed ou Cancelled. Sur les tâches, seul le statut fermant canonique est écrit.

**Sources** : Sch_Data.bas : `StatusList`, `IsCompleted`, `IsCancelled`, `IsClosing`, `TryResolveStatus`, `CanonicalClosing`.

### R-SCH-82 — Résolution d'un type d'activité, ordre des colonnes, stage
Une activité nomme son type par son **nom** (`tb_activities.Activity Type`) ; la clé du catalogue est le **code**. Un type se retrouve par code, sinon par nom normalisé (majuscules, sans espaces). `Is Active` vide se lit actif. Ordre des types (= ordre des colonnes du Schedule) : `Sort Order` croissant, puis nom. Libellé du stage d'un type : le `Stage Name` du stage ; « (no stage) » pour `NONE`, vide, inconnu ou sans nom. Les libellés de stages sont ordonnés par `Sort Order` puis nom, chacun une fois.

**Sources** : Sch_Data.bas : `TypeRow`, `TypeIsActive`, `TypeLevel`, `TypeRowsInOrder`, `StageLabel`, `StageLabelsInOrder`, `ActiveTypeNames`.

### R-SCH-83 — Recherches par numéro et éléments supprimés
Projet, pièce, fournisseur se retrouvent par numéro normalisé (majuscules, sans espaces). Un élément supprimé (marqué `Deleted On`) n'est pas trouvé par les recherches courantes, mais il **garde son numéro pris** (l'unicité le voit). Un PN Level se retrouve par `Transition ID` ou par la paire projet + pièce (le premier vivant gagne). Libellés : PN Level « P-100 / 0332417130 » ; activité « P-100 / 0332417130 - Pre-Gate A Meeting ».

**Sources** : Sch_Data.bas : `ProjectRowByNumber`, `PartRowByNumber`, `SupplierRowByNumber`, `TransitionRow`, `TransitionRowOf`, `TransitionLabel`, `ActivityRow`, `ActivityLabel`, `ActivityRowsOf`.

### R-SCH-84 — Valeurs d'une liste configurable servies aux formulaires
Valeurs actives d'une liste de `tb_value_lists` (`Is Active` vide = actif) triées par `Sort Order` puis valeur. Si aucune n'est active : toutes les valeurs de la liste ; si la table n'en contient aucune : les valeurs de départ codées (`Dom_Rules.DefaultValues`).

**Sources** : Sch_Data.bas : `ActiveValues`, `ListValues`.

### R-SCH-85 — Nombre tapé dans un formulaire
Un nombre accepte le point ou la virgule décimale, les milliers groupés par des espaces (y compris insécables), un `$`. Vide = pas de valeur. Illisible : « '<champ>' must be a number. » ; ambigu (ex. `1,250`) : « '<champ>' 1,250 is ambiguous: type 1250 for one thousand two hundred fifty, or 1.25 for the decimal. ». (Lecture : Dom_Text.TryParseInput — dépendance.)

**Sources** : Sch_Data.bas : `TypedNumber`.

### R-SCH-86 — Conditions de création d'une activité (`CheckNew`)
Dans l'ordre : (1) le projet existe (« Validation failed: The selected Project '<n>' does not exist. ») ; (2) s'il y a une pièce, le PN Level projet + pièce existe (« Part no longer in its project (PN Level removed): <P / PN> ») ; (3) le type est dans le catalogue (« Activity type not in the catalogue: <texte> ») ; (4) le type est actif (« The activity catalogue has no active type '<nom>'. ») ; (5) le niveau concorde : type `PROJECT` avec une pièce → « Validation failed: '<nom>' is a project step. Create it on the Project Schedule, on the row of its project (without a part). » ; type `TRANSITION` sans pièce → « Validation failed: '<nom>' is a part step. Create it on the PN Level Schedule, on the row of the part it belongs to. » ; (6) **une seule activité par type et par ligne** : s'il en existe une vivante → « Existing activity cannot be overwritten: <P / PN> - <type> » ; s'il en existe une supprimée, le type reste pris (sa clé nomme aussi ses lignes de budget, ses lignes ECE et son forecast) : elle se restaure, elle ne se recrée pas.

**Sources** : Sch_Activities.bas : `CheckNew`, `CreateActivity`.

### R-SCH-87 — Valeurs initiales d'une activité créée
Nouvelle ligne `tb_activities` : `Project Number`, `Project Name`, `Project ID` du projet ; `Part Number`, `Part ID` de la pièce (le cas échéant) ; `Activity Type` = nom du type ; `Status` = `Default Status` du type s'il est l'un des cinq statuts, sinon `OPEN` ; `Lead Time` = `Default Lead Time` du type **copié** (s'il se lit) ; `Forecasted Total Cost` = 0 (une activité sans estimé coûte 0 ; l'import ECE, un formulaire ou le lot lui donnent ensuite sa valeur) ; `Created On` = `Updated On` = maintenant ; pas de date. La checklist du type (`Task Template`) est semée en tâches. Création par un Phase Template : les tâches sont celles de l'élément (à la place de celles du type), le lead time de l'élément remplace celui du type, et les prédécesseurs propres de l'élément sont écrits dans `Predecessors`. Si l'activité est créée fermée (statut par défaut ou choisi fermant) : `Completed On` = aujourd'hui s'il est vide et sa checklist est fermée.

**Sources** : Sch_Activities.bas : `AddActivityRow`, `AddTemplateActivityRow`, `AddRowWith`, `FinishNew`.

### R-SCH-88 — Changement de statut d'une activité (`ApplyStatus`)
Un statut fermant écrit la date du jour dans `Completed On` **si elle est vide** (jamais par-dessus une date) ; un statut ouvert n'efface rien. Lors de la **transition** vers un statut fermant (elle ne l'était pas) : la Start Date qu'elle avait ouverte (fin − lead time) est écrite dans la colonne (une activité fermée garde sa Start Date) et ses tâches en cours sont fermées. Tout statut autre que `CANCELLED` efface `Cancellation Justification`, `Cancelled By`, `Cancelled On`. `Updated On` est mis à jour.

**Sources** : Sch_Activities.bas : `ApplyStatus`, `Touch`, `ClearJustification`.

### R-SCH-89 — Justification d'annulation
Seule une activité `CANCELLED` garde une justification. Quand le texte change : `Cancellation Justification` = texte trimé, `Cancelled By` = nom d'utilisateur Office courant, `Cancelled On` = aujourd'hui. Texte vidé ou statut non Cancelled : les trois champs sont effacés. Texte inchangé : rien n'est réécrit (auteur et date conservés).

**Sources** : Sch_Activities.bas : `ApplyJustification`.

### R-SCH-90 — Une date de forecast rouvre une activité fermée
Écrire une Forecasted Completion Date (Select Date, date tapée dans la grille, Mass Update) : la date est stockée sans heure ; si l'activité était fermée elle repasse `IN PROGRESS`, sa justification d'annulation est effacée, son `Completed On` est **conservé**. Pour une date tapée par l'utilisateur (jamais pour une date calculée), la Start Date affichée est conservée et le Lead Time suit (règle « une fin saisie seule garde la Start Date ») ; une activité fermée ou supprimée garde son lead time.

**Sources** : Sch_Activities.bas : `ApplyForecastDate`, `LeadKeepingStart`, `KeepStartForEnd`.

### R-SCH-91 — Activité requise par un Milestone : suppression refusée
Une activité ne peut pas être supprimée si un Milestone du `Milestone Template` de son projet (≠ vide, ≠ « (none) ») la requiert : même niveau (Milestone `PROJECT` pour une étape de projet, sinon PN Level) et code de son type parmi les `Required Type Codes`. Message : « This activity is required by the Milestone "<nom>" of its project: it cannot be deleted. If it is not needed, set it to Cancelled with a justification (the Milestone counts it as closed), or set the project's Milestone Template to (none) first. ». En suppression multiple, les activités requises ou disparues vont dans la liste des échecs (« <label>: required by the Milestone "<nom>" », « <id>: the activity no longer exists »), les autres sont supprimées sous **un seul** horodatage.

**Sources** : Sch_Activities.bas : `RequiringGate`, `RequiredMessage`, `DeleteActivityRow`, `DeleteActivityRows`.

### R-SCH-92 — Suppression douce d'une activité
Supprimer marque l'activité et ses tâches vivantes (`Deleted On`, même horodatage) ; rien n'est effacé ; ses lignes de budget restent dans le classeur, masquées avec elle ; `Setup > Restore Deleted...` la ramène. L'avertissement budget est ajouté à la question quand l'activité a un forecast compté ou des lignes non calculées (ACTUAL/BASELINE) rattachées par `Activity ID` ou, sans ID, par sa clé d'activité.

**Sources** : Sch_Activities.bas : `DeleteActivityDialog`, `DeleteWarningOf`, `WarningLine` (Dat_Deleted — dépendance).

### R-SCH-93 — Reprise après échec d'un geste
Si un geste échoue en cours d'écriture : les changements en attente sont annulés (les tables sont relues), le Schedule est redessiné d'après ce que contiennent réellement les tables, l'erreur est rapportée.

**Sources** : Sch_Data.bas : `RecoverAfterError` ; Sch_Ribbon.bas : `Sch_OnRibbon`.

### R-SCH-94 — Formulaire d'activité : ordre des contrôles à l'enregistrement
(1) Le `Forecasted Cost` est validé en premier : doit être un nombre (« 'Forecasted Cost' must be a number. », ou pour un texte ambigu comme un séparateur de milliers : « 'Forecasted Cost' <texte> is ambiguous: type 1250 for one thousand two hundred fifty, or 1.25 for the decimal. ») ; jamais négatif (« Forecasted Cost cannot be negative. »), sauf un montant négatif déjà stocké laissé tel quel (le budget le compte 0) ; en spread `MANUAL`, les mois (montants et/ou pourcentages) ne doivent pas dépasser le Forecasted Cost tapé (un Forecasted Cost 0, vide ou négatif accepte n'importe quels mois). (2) En création : `Activity Type` obligatoire (« Activity Type is required. ») puis conditions de création. (3) Champs : `Status` obligatoire parmi les cinq (« Status is required. ») ; `Lead Time` vide ou entier ≥ 0 (« Lead Time must be a whole number of calendar days, zero or more. ») ; `Start Date`, `Forecasted Completion Date`, `Completed On`, `Next follow-up` vides ou dates lisibles (une date mal tapée est refusée, jamais effacée en silence) ; `Currency` doit être une devise connue, ou la devise déjà stockée, ou celle du projet (« Currency: choose one of the list (…). ») ; puis arbitrage Start/End/Lead (règle G2). (4) Questions de report (`Next follow-up`) si la date a changé : chaque avertissement (date déjà passée, date après la Forecasted Completion Date — Dom_Agenda.PostponementWarnings, dépendance) est une question Oui/Non ; un Non rend le formulaire.

**Sources** : Sch_ActivityForm.bas : `AmountAccepted`, `CheckFields`, `DateProblem`, `ResolveDates`, `ConfirmFollowUp` ; Sch_ActivityBudget.bas : `SpreadSaveProblem`.

### R-SCH-95 — Formulaire d'activité : ce qui est écrit
`Forecasted Completion Date` et `Lead Time` : valeurs décidées par l'arbitrage ; en création, un lead time laissé vide **hérite** du défaut du type (copié). `Completed On`, `Postponed Until` (libellé « Next follow-up ») : la date tapée ou vide ; un texte stocké illisible que le formulaire montrait vide est laissé tel quel (jamais remplacé). `Next Milestone Date` : la colonne stockée est **vidée** à chaque enregistrement (valeur calculée ailleurs). `Forecasted Total Cost` : le nombre tapé, 0 si vide. `Comments` : texte nettoyé. `Status` : s'il change (ou en création) → règle de changement de statut ; s'il ne change pas mais est fermant et que `Completed On` est vide → aujourd'hui. `Start Date` : jamais écrite pour une activité ouverte (dérivée) ; pour une activité fermée, une Start Date donnée est stockée telle que tapée. `Cancellation Justification` : règle de justification. `Updated On` = maintenant. En modification, projet, pièce et type ne sont jamais réécrits.

**Sources** : Sch_ActivityForm.bas : `WriteFields`, `WriteDate`.

### R-SCH-96 — `Next follow-up` (Postponed Until) ne déplace aucune date
La date de prochain suivi indique quand revoir l'activité dans l'Agenda ; vide = pas de report. Elle n'intervient dans aucun calcul de dates, ni dans le Schedule ni dans le Gantt. Rien ne l'efface à l'achèvement, à l'annulation ou à un changement de date.

**Sources** : Sch_ActivityForm.bas (en-tête, `ConfirmFollowUp`, `WriteFields`).

### R-SCH-97 — Devise d'une activité
Devise affichée : celle de l'activité si elle en a une, sinon la `Budget Currency` de son projet, sinon la devise par défaut. À l'enregistrement, la colonne `Currency` n'est écrite que si l'activité a déjà une devise propre, **ou** si une devise autre que celle du projet est choisie, **ou** si elle porte un montant (Forecasted Cost ≠ 0 ou un Estimated Cost) : un montant garde ainsi sa devise quand le défaut ou le projet change plus tard ; sinon elle reste vide (suit le projet). (Dom_Currency.CurrencyToWrite — dépendance.)

**Sources** : Sch_ActivityForm.bas : `WriteCurrency`, `NewActivity`, `StoredValues` ; Sch_ActivityBudget.bas : `StageForecastCost`.

### R-SCH-98 — Expense Category, Budget Type, Spread Mode : un vide suit le type
Le formulaire présélectionne la valeur retenue : celle de l'activité, sinon le défaut de son type (`Default Expense Category`, `Default Budget Type` ; type inconnu : catégorie déduite du nom, `MANAGED`), et `EQUAL` (« Even ») pour le spread. Un choix n'est écrit que si l'activité porte déjà une valeur ou si le choix diffère du défaut : un vide continue de suivre le type. Une valeur stockée hors liste (tapée dans la feuille de données) est laissée telle quelle si le défaut est choisi. En création, changer le type resélectionne les défauts du nouveau type.

**Sources** : Sch_ActivityBudget.bas : `TypeDefaults`, `AddNewChoices`, `AddStoredChoices`, `WriteChoices`, `WriteChoice`, `SelectTypeDefaults`.

### R-SCH-99 — Montant retenu, écart à l'estimé et ventilation ECE
Le montant retenu par le budget est le **Forecasted Cost** seul (`Forecasted Total Cost`) ; l'`Estimated Cost` est affiché, jamais compté (seul l'import ECE l'écrit). `Gap to Estimate` = Forecasted Cost − Estimated Cost. Un Forecasted Cost négatif compte 0. Ventilation ECE : lignes de `tb_ece` de l'activité (même projet normalisé et même clé d'activité projet/pièce/type, tous dossiers confondus), sommées par catégorie de coût : Labour, Direct services, Material, Tooling (les lignes Information ne portent pas de coût).

**Sources** : Sch_ActivityBudget.bas : `GapTexts`, `TargetOf`, `EceBreakdownText`, `EceText`, `AddEceRow`.

### R-SCH-100 — Spread manuel depuis le formulaire d'activité
Total = mois + Unallocated (non daté), jamais < 0 ; le Total **est** le Forecasted Cost (tapé dans le formulaire ou dans la fenêtre Spread) ; le changer ne déplace aucun mois, seulement l'Unallocated. Si les mois en montants dépassent le Forecasted Cost stocké, le formulaire affiche à l'ouverture le total relevé. En passant à `Manual` depuis un autre mode (ou en tapant un montant sur une activité Manual sans ligne qui portait encore son montant de départ), les mois sont pré-remplis avec ce que le mode précédent répartissait sur la fenêtre de l'activité, et suivent montant et dates jusqu'à confirmation dans la fenêtre. Le bouton `Spread...` n'est actif qu'en mode Manual (infobulle « Choose Spread = Manual to spread the Forecasted Cost month by month. ») ; la fenêtre s'ouvre verrouillée en lecture seule. Les lignes sont écrites dans `tb_activity_spread` (lignes réutilisées, vidées, ajoutées ; jamais supprimées, pour rester annulable) dans le commit du formulaire ; Cancel du formulaire les abandonne.

**Sources** : Sch_ActivityBudget.bas : `EditSpread`, `PrefillLines`, `TryRaisedOverride`, `IsInitialCost`, `WriteSpread`, `ShowSpreadState`, `PutSpread`.

### R-SCH-101 — Tâche : validation et écriture
Titre obligatoire (« Validation failed: The task title is required. ») et **unique sur son activité** (casse et blancs de bord à part ; une tâche supprimée ne « tient » pas son titre) : « Validation failed: this activity already has a task titled '<x>'. A task title must be unique on its activity. ». `Forecast Date` et `Completed On` vides ou dates lisibles. Statuts = ceux des activités ; vide ou inconnu = `OPEN`. Un statut `COMPLETED` écrit aujourd'hui dans `Completed On` s'il est vide (jamais par-dessus une date) ; une annulation n'écrit aucune date. `Created On` à la création, `Updated On` à chaque écriture. `Postponed Until` n'est pas dans le formulaire de tâche (seul « Postpone follow-up » de l'Agenda l'écrit — dépendance).

**Sources** : Sch_Tasks.bas : `SaveTask`, `SiblingWithTitle`.

### R-SCH-102 — Fermer une activité ferme ses tâches en cours
Lors de la transition d'une activité vers un statut fermant, chacune de ses tâches vivantes non fermées prend le statut fermant canonique de l'activité (`COMPLETED` ou `CANCELLED`), `Completed On` = le `Completed On` de l'activité (aujourd'hui si elle n'en a pas), `Updated On` = maintenant. Une tâche déjà fermée garde son propre statut. Aucune règle de ce périmètre ne rouvre les tâches quand l'activité est rouverte.

**Sources** : Sch_Tasks.bas : `CloseTasksOf` ; Sch_Activities.bas : `ApplyStatus`, `FinishNew`.

### R-SCH-103 — Tâches semées à la création d'une activité
À la création d'une activité, chaque titre du gabarit (`Task Template` du type, ou `Task Titles` de l'élément de Phase Template ; titres séparés par `|`, trimés, vides et doublons retirés) devient une tâche `OPEN` (`Title`, `Status`, `Activity ID`, `Created On`, `Updated On`). Pour une activité existante, les titres déjà présents sont sautés.

**Sources** : Sch_Tasks.bas : `SeedFromTemplate`, `SplitTemplate`.

### R-SCH-104 — Next Milestone / Next Deadline Date : valeur calculée
La prochaine échéance d'une activité = la `Forecast Date` la plus précoce de ses tâches vivantes **non fermées** (jour entier) ; aucune si aucune tâche en cours n'a de date. Elle n'est pas saisie (la colonne stockée `Next Milestone Date` est vidée à chaque enregistrement du formulaire d'activité).

**Sources** : Sch_Tasks.bas : `NextMilestoneSerial` ; Sch_ActivityForm.bas : `WriteFields`.

### R-SCH-105 — Suppression douce d'une tâche
Supprimer une tâche la marque supprimée (rien n'est effacé ; `Setup > Restore Deleted...` la ramène) ; plusieurs tâches sont marquées sous un même horodatage, un seul commit. Une tâche supprimée n'apparaît ni dans la checklist, ni dans la fenêtre Tasks, ni dans la fermeture, ni dans la prochaine échéance, et ne s'ouvre pas.

**Sources** : Sch_Tasks.bas : `DeleteTask`, `DeleteTasks`, `TaskRowsOf`, `EditTaskDialog`.

### R-SCH-106 — Calculs de dates : portée et garde-fous
Les calculs ne touchent que la `Forecasted Completion Date`. Ils sont refusés d'emblée sur un classeur en lecture seule (avec la raison), dans les vues qui ne montrent pas les dates, et (From Selected Date) hors d'une cellule d'activité ou sur une cellule de tâche. Rien n'est écrit avant l'accord de l'utilisateur ; tout l'aperçu est aussi consigné au journal (tronqué à 30000 caractères). Trois modes : `From Selected Date` (ancre = l'activité de la cellule / le type de la colonne, date gardée ; depuis une cellule Completed, le départ est son `Completed On`, gardé), `From First Date` (calcul vers l'avant depuis la première date), `From Last Date` (les mêmes dates, déplacées ensemble pour que la dernière activité ouverte tombe sur la dernière date). Update Line = tout le projet de la ligne active ; Update All = tous les projets. Comptes de la question : dates d'étapes de projet, dates de PN Levels, nombre de PN Levels et de projets touchés.

**Sources** : Sch_DatesCalc.bas : `UpdateLine`, `UpdateAll`, `RefusedReadOnly`, `LevelCounts`, `LogPreview`, `ModeName` (Dom_Cpm.PlanLine / PlanAll / ApplyUpdates / QuestionText — dépendance).

### R-SCH-107 — Lead Time en masse sur un projet (guide)
Refus (rien n'est écrit) : classeur en lecture seule ; lead time illisible (« The lead time is a whole number of days, 0 or more. ») ; projet disparu ou supprimé (« The project no longer exists. ») ; type disparu (« The activity type '<code>' no longer exists. ») ; aucun type (« No activity type was chosen. ») ; un type sans activité ouverte dans le projet (« <projet> has no open '<type>' activity. »). Sont visées les activités du projet dont la cellule `Activity Type` vaut le nom ou le code du type, non fermées, non supprimées ; un code donné deux fois compte une fois ; une ligne visée par deux types est écrite une fois. Une activité n'est réécrite que si son lead time diffère : une cellule vide « dit déjà » N jours quand N est le défaut du type ; demander « vide » n'écrit que les cellules non vides. Retour : nombre d'activités écrites (0 si toutes l'avaient déjà) et nombre de types touchés.

**Sources** : Sch_Dates.bas : `SetProjectLeadTimes`, `OpenRowsOfType`, `SameLeadTime`, `TypeDefaultLead`, `ProjectNumberOf`.

### R-SCH-108 — Date d'ancre et calcul du projet (guide)
Refus : lecture seule ; pas de date (« Choose the date of the anchor activity. ») ; projet ou type disparu. Chaque activité ouverte du type dans le projet est une ancre et reçoit la date (elle rouvre une ancre fermée ; le lead time n'est pas ajusté : la Start Date suit la fin, contrairement à une date tapée). Si le projet n'a aucune activité ouverte du type : on part de son étape de projet `COMPLETED` datée (son `Completed On`, sinon son forecast ; la plus tardive s'il y en a plusieurs ; une activité gardée par un changement de niveau ne compte pas) — la date demandée doit être exactement cette date, qui n'est jamais écrite (« '<type>' of <projet> is completed on <date>: that date is kept. Calculate from it, or choose an open activity. ») ; sinon « <projet> has no open '<type>' activity, nor a completed project step with a date, to start from. ». Question : « N forecast date(s) will be written in <projet>: the anchor and M calculated. … Continue? » (ou « …calculated from '<type>' completed on <date>. »). Non → tout est annulé.

**Sources** : Sch_Dates.bas : `DateFromAnchor`, `CompletedStepDate`, `DaySerial`.

### R-SCH-109 — Création d'un PN Level : validations
Dans l'ordre : erreurs de lecture du formulaire ; projet obligatoire (« Please select a Project. ») et vivant (un projet supprimé donne le refus « supprimé le … par … », sinon « Validation failed: The selected Project '<n>' does not exist. ») ; au moins une pièce (« Please select at least one Part. ») ; chaque ligne de sourcing doit avoir un fournisseur. Par pièce : le couple projet × pièce doit être libre — un PN Level existant **vivant ou supprimé garde sa place** (« The PN Level <P / PN> already exists. » ou le refus disant quand et par qui il a été supprimé et comment le restaurer) ; une pièce supprimée est refusée de même. En modification : exactement une pièce (« Please select a Part. », « You can only edit one Part at a time. »).

**Sources** : Sch_Transitions.bas : `NewTransition`, `TakenProblem`, `EditTransition`.

### R-SCH-110 — Valeurs écrites dans un PN Level
À la création : `Transition ID` (UUID), `Project Number`, `Project Name`, `Project ID` copiés du projet, `Part Number` et `Part ID` copiés de la pièce. Champs du formulaire : `Status` (un statut vide ou inconnu devient `OPEN` — uniquement depuis le formulaire), `Substantiation Type`, `New Part Number` (écrit seulement quand une seule pièce est créée/éditée), `Project Coordinator`, `MA name`, `PCE name`, `STO name`, `Current Supplier Coverage End Date`, `PN Comments`, `Priority` (texte libre, trimé ; vide l'efface), puis les champs tapés de la vue PN Level Fields. Changer le statut d'un PN Level n'écrit que la valeur (aucune cascade vers les activités) ; le « Current Step » est recalculé à l'affichage.

**Sources** : Sch_Transitions.bas : `AddTransitionRow`, `WriteFields`, `BlankValues`, `SetTransitionField`.

### R-SCH-111 — Choix de Substantiation Type offerts
Les valeurs **actives** de la liste `SUBSTANTIATION_TYPE` ; toutes les valeurs quand aucune n'est active ; les valeurs de départ livrées tant que le classeur n'en contient aucune ; plus la valeur propre du PN Level si elle est inactive ou hors liste (conservée plutôt que perdue). La création rapide refuse un type non offert (« Unknown Substantiation Type: '<x>'. Nothing was created. ») ; la comparaison ignore casse/espaces (clé de valeur) et rend l'orthographe de la liste.

**Sources** : Sch_Transitions.bas : `SubstantiationChoices`, `OfferedSubstantiation`.

### R-SCH-112 — Un nouveau PN Level reçoit les activités du Phase Template de son projet
Si le projet suit un Phase Template, chaque PN Level créé (formulaire, création rapide, lot) reçoit dans le même commit les activités de niveau PN Level du gabarit admises par son Substantiation Type ; sans Substantiation Type, il ne reçoit que les activités communes (information, pas un refus). Un problème du gabarit n'empêche pas la création : il est signalé après (« The Phase Template of the project could not give everything to the new PN Levels: … »). Quand le gabarit a créé des activités, le geste sort de la liste Undo.

**Sources** : Sch_Transitions.bas : `NewTransition`, `QuickCreateLevels` ; Sch_PhaseApply.bas : `StageNewTransition`.

### R-SCH-113 — Suppression d'un PN Level : cascade et ce qui reste
Marque supprimés, sous un seul horodatage : le PN Level, ses activités vivantes, leurs tâches. Restent dans les données, cachés avec lui : affectations de rôles (`tb_assignments`, par `Transition Key`), références externes (`tb_external_refs`), quotes (`tb_quotes`), lignes fournisseurs (`tb_sourcing`), lignes de commandes (`tb_po_lines`), lignes de budget des activités (hors lignes de type calculé FORECAST) et lignes ECE. La question n'est sautée que si l'appelant ne la demande pas **et** que l'impact est vide. Un PN Level supprimé garde son couple projet × pièce (une recréation est refusée).

**Sources** : Sch_Transitions.bas : `DeleteTransitionDialog`, `DeletionImpact`, `DeleteCascade`, `CountBudgetRows`.

### R-SCH-114 — Liste PN Levels : colonnes dérivées
`From Supplier` = façade `PN current supplier code` (première ligne CURRENT) ; `Other Current` = numéros fournisseurs des lignes CURRENT suivantes, dans l'ordre de la table, joints par « , » ; `To Supplier` = façade `PN future Supplier code`. Les PN Levels supprimés ou cachés par un parent supprimé ne sont pas listés.

**Sources** : Sch_Transitions.bas : `TransitionListRows`, `OtherCurrentSuppliers`.

### R-SCH-115 — Information ECE d'un PN Level (lecture seule)
Six colonnes de `tb_transition` écrites uniquement par l'import ECE (quantité nouvelle, quantité ancienne, change request, new PN, consommé, commentaires — constantes Dom_EceInfo, dépendance) sont montrées en lecture seule dans le formulaire ; jamais écrites ici.

**Sources** : Sch_Transitions.bas : `EceInformation`.

### R-SCH-116 — Ligne de sourcing : validations
Dans l'ordre : (1) nombres lisibles (`Dual Source %`, `Unit Cost`, `NRE`, `Tooling Cost`, `Substantiation Cost`, `Buffer Stock (days)`, `Commercial Delay (days)` ; le premier illisible est nommé) ; (2) la ligne doit dire quelque chose (« The line says nothing: choose a supplier or enter a value. ») ; (3) rôle `CURRENT` ou `FUTURE` (« Unknown sourcing role '<x>' (accepted: CURRENT, FUTURE). ») ; (4) `Dual Source Percent` entre 0 et 100 ; (5) devise connue du tracker (`tb_currencies`) : « Unknown currency '<x>' (accepted: …). » ; (6) `Buffer Stock Days` et `Commercial Delay Days` entiers ≥ 0 (« … must be a whole number of days, zero or more. ») ; (7) le fournisseur, s'il est donné, doit exister (« Validation failed: The <current|future> supplier '<n>' does not exist. ») ; (8) un même fournisseur une seule fois par rôle sur un PN Level — seul un doublon **apporté** par la ligne est refusé (ligne nouvelle, ou dont le fournisseur ou le rôle a changé) : « This PN Level already has the <role> supplier <n>: edit that line instead. » ; une ligne déjà doublée reste modifiable ; (9) la quote désignée, si elle existe encore, doit être une quote du fournisseur de la ligne (même numéro, jamais vide) : « The quote <libellé> is a quote of another supplier: choose a quote of this line's supplier, or none. » ; un lien vers une quote disparue passe (affiché `Missing`). Un fournisseur est facultatif.

**Sources** : Sch_Sourcing.bas : `MapTyped`, `CheckLine`, `SupplierProblem`, `BringsSupplier`, `QuoteIsForSupplier`, `MissingSupplier`.

### R-SCH-117 — Ligne de sourcing : défauts et normalisation
Nouvelle ligne : rôle `CURRENT`, devise `USD`. Rôle et devise sont mis en majuscules. Changer le fournisseur d'une ligne abandonne l'ancien lien (`Supplier ID`) ; à chaque écriture, `Supplier ID` et `Supplier Name` de **chaque** ligne sont relus de la table des fournisseurs à partir du numéro (vide si pas de numéro). Tous les montants d'une ligne sont dans sa devise ; rien n'est converti.

**Sources** : Sch_Sourcing.bas : `NewLine`, `MapTyped`, `StampSupplier`.

### R-SCH-118 — Écriture des lignes de sourcing : remplacement complet
Écrire les lignes d'un PN Level = effacer physiquement toutes ses lignes dans `tb_sourcing` puis les réécrire dans l'ordre donné (le `Sourcing ID` existant est conservé, les nouvelles en reçoivent un), puis synchroniser la façade du PN Level. Une ligne retirée est donc **réellement effacée** (pas de suppression douce).

**Sources** : Sch_Sourcing.bas : `StageLines`, `DeleteLinesOf`, `DeleteRowsWhere`.

### R-SCH-119 — Façade fournisseurs du PN Level
Après chaque écriture des lignes, les colonnes de façade de `tb_transition` sont recopiées : côté « Actual » depuis la **première** ligne `CURRENT`, côté « Future » depuis la **première** ligne `FUTURE` : numéro, nom, USM/VSM, plant (en-têtes : Dom_Sourcing.FacadeHeader), `Actual Supplier ID` / `Future Supplier ID`, et `<side> Cost (USD)` / `<side> NRE (USD)` — ces deux montants **seulement si la devise de la ligne compte comme USD** (vide = USD) ; sinon ils sont vidés. Sans ligne du rôle, toute la façade du côté est vidée.

**Sources** : Sch_Sourcing.bas : `SyncFacade`, `WriteFacade`.

### R-SCH-120 — État de la quote désignée (colonne Quote)
Vide sans quote ; `Missing` si la quote n'existe plus ; sinon l'état de la quote à aujourd'hui : `No expiry` (pas de `Expires On`), `Expired` (aujourd'hui > `Expires On`), `Valid` ; si la ligne diffère de la quote : `Changed`, ou `Expired, changed`. Différences comparées : `Unit Cost` vs `Unit Price` et `NRE` vs `NRE` de la quote (uniquement quand la quote porte le montant ; écart ≥ 0.005 ou montant illisible = différent), et `Currency` (seulement si la quote porte au moins un montant). Libellé d'une quote : son `Quote Number`, sinon « <fournisseur> <Received On> », sinon « Quote ».

**Sources** : Sch_Sourcing.bas : `DesignationStatus`, `QuoteState`, `Differences`, `AmountsDiffer`, `QuoteLabel`.

### R-SCH-121 — Fournisseurs d'un rôle en masse : plan par PN Level
Refus global (rien n'est écrit, « … Nothing was changed. ») : lecture seule ; fournisseur inconnu (« The <role> supplier '<x>' does not exist. ») ; règles de parts du rôle (plusieurs fournisseurs : une part chacun, total 100 ; un seul : pas de part exigée ; un fournisseur une seule fois) ; PN Level disparu (« A PN Level of the list no longer exists. ») ; un fournisseur **inactif** nouveau dans le rôle (« the <role> supplier <n> is inactive: activate it first (Home > Data > Suppliers), or choose another one. ») — accepté seulement si le PN Level l'a déjà dans ce rôle ; plusieurs lignes d'un même fournisseur qui exigeraient une nouvelle part ; une ligne nouvelle ou modifiée refusée par les contrôles de ligne. Plan : un fournisseur qui reste garde **toutes** ses lignes du rôle (coûts, plant, quote, devise, commentaires) ; sa part est écrite s'il a une seule ligne et qu'elle diffère ; un nouveau fournisseur reçoit une ligne neuve (défauts) avec sa part ; une ligne dont le fournisseur quitte le rôle est **effacée** ; une ligne sans fournisseur reste ; l'autre rôle n'est pas touché. Ordre final : les fournisseurs du rôle dans l'ordre donné (le premier alimente la façade), puis les lignes sans fournisseur du rôle, puis les autres lignes. Tous les PN Levels sont planifiés et vérifiés avant toute écriture.

**Sources** : Sch_SourcingRoles.bas : `SetRoleSuppliers`, `ReadRole`, `PlanRole`, `CheckLines`, `LinesKey` (Dom_Sourcing.RoleProblem, RolePercents, PlanRoleShares).

### R-SCH-122 — Dépendances : l'activité qui représente un type dans une ligne
Dans une ligne (étapes de projet ou un PN Level), chaque type est représenté par une seule activité vivante : une activité **ouverte** l'emporte sur une `COMPLETED`, qui l'emporte sur une `CANCELLED` ; entre deux `COMPLETED`, la plus tardive. Une activité « gardée avec son passé » par un changement de niveau n'est pas lue. Date lue d'une activité : `Completed On` pour une activité fermée, sinon sa `Forecasted Completion Date`. Deux activités ouvertes d'un même type dans une ligne : le calcul refuse la ligne (« two open activities of the type <x> »). Une activité correspond à son type par le **nom** (normalisé).

**Sources** : Sch_DependencyRows.bas : `IndexLine`, `Stands`, `RowRank`, `EndOf`, `NodeOfRow`.

### R-SCH-123 — Dépendances entre les deux niveaux (projet ↔ PN Levels)
Dans un PN Level, un type qu'il ne planifie pas (pas d'activité ouverte d'un type actif) prend la date de l'activité de ce type sur la ligne projet ; sur la ligne projet, un type non planifié prend la **date la plus tardive** de ce type parmi les PN Levels, et les activités des PN Levels qui suivent une étape de projet en sont les successeurs. Un type `COMPLETED` dans la ligne est tenu à sa propre date (l'autre niveau ne le date plus, sauf s'il y est aussi Completed, plus tard). Un type qu'aucune ligne ne date laisse passer les dates (de ses prédécesseurs à ses successeurs). Un PN Level lit, pour ses étapes de projet, les prédécesseurs propres de la ligne projet.

**Sources** : Sch_DependencyRows.bas : `FixLine`, `ReadEffective`, `AddPredecessor`, `AddAfter`, `TakesOther`, `CarriedElsewhere` (Dom_Links.FixedDates, EffectiveDates).

### R-SCH-124 — F, première activité du projet
F = le premier type (ordre du catalogue) que porte la ligne projet — porté = activité ouverte d'un type actif, ou `COMPLETED` datée —, sinon le premier que porte la ligne montrée ; aucun si la ligne projet est refusée par le calcul. Toute activité ouverte sans prédécesseur suit F, dans chaque PN Level quand la ligne projet le porte.

**Sources** : Sch_DependencyRows.bas : `ReadFirst`, `CarriedOf`, `AddFirstFollowers` (Dom_Links.FirstNode).

### R-SCH-125 — Dépendances : marge et chemin critique affichés
`Float` (jours) et `Critical` d'une activité viennent du calcul CPM de son groupe (Dom_Cpm.ActivityFloats / CriticalActivities — dépendance) ; vides pour une activité fermée, non datée ou d'une ligne non calculable. Le « dernier prédécesseur » n'est marqué que pour une activité ouverte d'une ligne que le calcul accepte, sur les dates effectives de la ligne.

**Sources** : Sch_DependencyRows.bas : `FloatOf`, `IsCritical`, `LinkPreview`, `LinkLine`.

### R-SCH-126 — Lot : validation des valeurs communes (étape 2)
Dans l'ordre, la première erreur est montrée sur son champ : `Start Date` lisible (« Start Date is not a valid date. ») ; `Forecasted Completion Date` lisible ; les deux tapées doivent donner un lead time (début après la fin, ou trop loin avant : refus de Dom_StartDate.LeadFromStart) ; `Completed On` lisible ; `Forecasted Cost` numérique (« Forecasted Cost must be numeric. ») et jamais négatif ; un montant tapé alors que les PN Levels choisis relèvent de projets de plusieurs Budget Currencies est refusé (« The selected parts belong to projects in USD, CAD: a Forecasted Cost cannot be in all of them. Leave it blank, or add the activities of each currency separately. »).

**Sources** : Sch_Batch.bas : `DefaultsProblem`, `StartEndProblem`, `DateProblem`.

### R-SCH-127 — Lot : contenu d'un brouillon
Clé `TransitionID|TypeCode`. Valeurs : projet, pièce, type (code, stage, nom) ; `Status` = celui tapé à l'étape 2, sinon le `Default Status` du type ; `Start Date`, `Forecasted Completion Date`, `Completed On`, `Forecasted Total Cost`, `Comments` = valeurs de l'étape 2 (vides si non tapées) ; `Lead Time` = `Default Lead Time` du type (conservé aussi comme référence « Type Lead Time » ; « Type Status » garde le statut par défaut). Un brouillon garde les dates **telles que tapées** ; elles sont résolues à la création.

**Sources** : Sch_Batch.bas : `NewDraft`.

### R-SCH-128 — Lot : fusion des brouillons après Back / Next
Pour l'ensemble des paires PN Level × type sélectionnées maintenant : un brouillon édité en Review est gardé tel quel ; un brouillon non édité reprend les valeurs courantes de l'étape 2 ; une nouvelle paire est ajoutée ; une paire désélectionnée disparaît (et son marquage « édité ») ; une ligne retirée en Review reste retirée tant que sa paire reste sélectionnée. Un message dit ce qui a été ajouté / retiré / conservé (Dom_Batch.MergeKeys, MergeMessage — dépendance).

**Sources** : Sch_Batch.bas : `MergeDrafts`.

### R-SCH-129 — Lot : verdict d'un brouillon
Contrôles, dans l'ordre : (1) doublon dans le lot (même libellé « P / PN - Type » déjà rencontré) ; (2) conditions de création d'une activité (`CheckNew`) ; (3) valeurs : statut connu s'il est donné (« Unknown status '<x>'. »), trois dates lisibles, coût numérique et non négatif, `Lead Time` vide ou entier ≥ 0 (« Lead Time must be a whole number of calendar days, zero or more. »), puis résolution des dates (début après la fin, ou début + fin + lead time tapés en désaccord : refus). Verdict : `Exists: skipped` si l'activité de cette paire existe déjà, **vivante ou supprimée** (jamais écrite ; le pourquoi est le refus de `CheckNew`) ; sinon `Refused` s'il y a un problème ; sinon `New (edited)` si le brouillon a été édité, sinon `New`. À Create, les mêmes contrôles sont rejoués sur l'ensemble (filet de sécurité).

**Sources** : Sch_Batch.bas : `DraftVerdict`, `DraftValueProblem`, `DraftIsTaken`, `LeadTimeProblem`, `SaveDrafts` (Dom_Batch.VerdictOf, VerdictOrder, DuplicateProblem — dépendance).

### R-SCH-130 — Lot : résolution des dates d'un brouillon
Comme une activité neuve du formulaire (règle G2) : une `Start Date` ou une `Forecasted Completion Date` non vide est « donnée » ; un `Lead Time` différent du défaut du type est « donné » ; le statut vide est celui du type. Avec début et fin : Lead Time = fin − début (remplace le défaut du type). Avec un début seul : fin = début + lead time du brouillon (0 écrit si aucun ne se lit). Sinon la Start Date suit (fin − lead time). La Review et l'éditeur montrent les dates ainsi résolues ; colonne `Deadline` = la fin résolue, « Missing » si elle ne se lit pas. Dans l'éditeur, un lead time vidé redevient celui du type ; la Start Date n'est retenue que si l'utilisateur l'a tapée.

**Sources** : Sch_Batch.bas : `ResolveDraft`, `DraftDates`, `DraftShownTexts`, `PutEditedDates`, `EditedDatesProblem`, `DeadlineText`.

### R-SCH-131 — Lot : création d'une activité à partir d'un brouillon
Création standard de l'activité (valeurs initiales, checklist du type), puis : `Forecasted Completion Date` et `Lead Time` résolus ; `Completed On` tapé ; `Forecasted Total Cost` (vide = 0) ; si elle porte un montant, `Currency` = devise de l'activité (celle de son projet) ; `Comments` ; statut via la règle de changement de statut (si connu) ; fin de création commune. Une activité **fermée** stocke sa `Start Date` : celle tapée, sinon fin − lead time.

**Sources** : Sch_Batch.bas : `CreateFromDraft`.

### R-SCH-132 — Application d'un Phase Template : périmètre
Reçoivent des activités : le projet (types de niveau `PROJECT`) et chacun de ses PN Levels **vivants et non fermés** (statut ni `COMPLETED` ni `CANCELLED`) ayant un `Part Number` (types de niveau PN Level). Chaque PN Level reçoit les éléments que son `Substantiation Type` admet : ceux « pour tous » et ceux réservés à son type ; un PN Level sans Substantiation Type ne reçoit que ceux pour tous, et le rapport le dit (une note par PN Level concerné ; pour un projet sans PN Level, le rapport compte les types PN Level « en attente » et signale les éléments réservés). Les éléments sont lus dans l'ordre de leur `Sort Order` (illisible = 0, stable). Un type absent du catalogue ou inactif est sauté et signalé. Une activité déjà présente (même projet/pièce/type, vivante) n'est **jamais** touchée : ni date, ni statut, ni stage, ni lead time, ni prédécesseur, ni tâche.

**Sources** : Sch_PhaseApply.bas : `ApplyTemplate`, `PartsOf`, `TemplateItems`, `ItemOfRow`, `ExistingKeys`, `AddUntypedNotes`, `CatalogueTypes` (Dom_Phases.PlanApplication).

### R-SCH-133 — Application d'un Phase Template : activité créée
Chaque activité créée passe les conditions de création (`CheckNew` ; un refus va dans les notes « <libellé>: <raison> » et l'activité n'est pas créée). Elle reçoit : les **tâches de l'élément du gabarit à la place** de la checklist de son type ; le `Lead Time` du gabarit (vide : celui du type ; illisible : aucun) ; et, quand ils diffèrent de ceux de son type, les prédécesseurs du gabarit comme prédécesseurs **propres** de l'activité (colonne `Predecessors` de l'activité).

**Sources** : Sch_PhaseApply.bas : `CreateEntry` ; Sch_Activities.bas : `AddTemplateActivityRow`.

### R-SCH-134 — Application d'un Phase Template : prédécesseurs propres refusés
Les prédécesseurs propres de toutes les activités à créer sont vérifiés **ensemble**, avant la première création, sur le réseau que le calcul des dates utilise (chaîne des colonnes quand aucun type n'a de prédécesseur ; dans un PN Level, les prédécesseurs propres des étapes de projet), tel qu'il sera une fois tout le gabarit appliqué et quel que soit l'ordre. Sont refusés : un code inconnu du catalogue ou le propre code de l'activité (première ligne du refus du catalogue), et ceux qui fermeraient une boucle (« they would make a loop: <boucle> », suivi de « , in the PN Level <pièce> » quand la boucle est dans une autre ligne). L'activité est alors créée **avec les prédécesseurs de son type** et le rapport le note : « <libellé>: created with the predecessors of its type; those of the template were refused (<raison>) ». Les prédécesseurs propres déjà présents lus sont ceux de la première activité de chaque type par ligne, ni supprimée ni gardée par un changement de niveau.

**Sources** : Sch_PhaseApply.bas : `ReadOwnTexts`, `OwnLinksOfProject`, `ProjectLineLinks`, `CatalogueNetwork` (Dom_TypeGraph.AcceptOwnTexts).

### R-SCH-135 — Phase Template et nouveau PN Level
Un PN Level tout juste créé dans un projet qui suit un gabarit reçoit, dans le commit de sa création, les activités PN Level qui lui manquent. Il ne reçoit rien s'il est créé fermé, si le projet ne suit aucun gabarit, ou en lecture seule. Si le gabarit du projet n'existe plus : problème « <P / PN>: the Phase Template '<id>' of the project no longer exists; no activity was created from it. ». Note de succès : « <P / PN>: N activities and M tasks of the Phase Template '<nom>'. ». Sans Substantiation Type alors que le gabarit réserve des activités : information (jamais un avertissement) « N activity(ies) of '<nom>' wait(s) for a Substantiation Type. ».

**Sources** : Sch_PhaseApply.bas : `StageNewTransition`, `TemplateOfProject`, `TemplateNameOf`.

### R-SCH-136 — PN Level Fields : trois sortes de champs
Chaque champ est un code du catalogue de colonnes du Schedule (libellé = en-tête du catalogue). **Tapé** (sans suffixe) : colonne de `tb_transition`, chargée, validée avec les règles de la grille (texte libre ; date ; quantité = entier ≥ 0, vide = inconnu) et écrite au Save ; une colonne absente des données (classeur non migré) n'est jamais écrite. **Miroir** (`;M`) : même valeur que la zone dessinée de la vue General (MA name, PCE name, STO name, date de fin de couverture, PN Comments). **Lecture seule** (`;R`) : la/les pièce(s) choisie(s) (jointes par « , ») ; pour une pièce unique sa description et sa demande de l'année courante (première ligne de `tb_part_demand` de l'année en cours) ; les fournisseurs de la **première** ligne CURRENT et de la **première** ligne FUTURE que le formulaire détient (nom lu dans la table fournisseurs, sinon copie de la ligne ; numéro ; USM/VSM ; plant) ; pays du fournisseur futur ; `Unit Price (future source)` et `Tooling cost` de la ligne future avec sa devise (« 12.5 USD ») ; `Raw Material` de la ligne future. Un refus de validation nomme le champ et rend le formulaire avec ce qui était tapé.

**Sources** : Sch_LevelFields.bas : `Layout`, `TypedCodes`, `TakeTyped`, `AddStored`, `StageTyped`, `LookedUp`, `CurrentDemand`, `AmountText`, `TipOf`, `SourceNote`.

### R-SCH-137 — Substantiation Type en masse
Refus (rien n'est écrit) : lecture seule ; type non offert par le formulaire (« Unknown Substantiation Type: '<x>'. Nothing was changed. ») ; colonne absente. Le type est écrit avec l'orthographe de la liste, ou vide ; un PN Level qui a déjà ce type (clé de valeur égale) n'est pas réécrit ; un PN Level supprimé ou disparu est laissé de côté et nommé ; un PN Level fermé accepte le type. Aucune activité n'est créée ni retirée par ce geste (le Phase Template n'est pas ré-appliqué).

**Sources** : Sch_LevelTypes.bas : `SetLevelTypes`.

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
|---|---|---|---|---|---|
| C-SCH-01 | Catalogue des types d'activité | Table : code (unique, ≤ 30 car.), nom, `Level` (`PROJECT` / `TRANSITION`), `Stage`, `Sort Order`, `Is Active`, `Default Status`, `Default Lead Time` (jours), `Task Template`, `Predecessors`, `Parallel With Previous`, `Default Expense Category`, `Default Budget Type`, `Reference Type` | Contenu livré non lu dans ce périmètre (semé par Set_Catalog — voir « Non couvert ») | table `tb_activity_types`, Home > Data > Activity Types | Définit les colonnes des deux Schedules, les valeurs initiales d'une activité, le réseau de dépendances |
| C-SCH-02 | Statuts d'activité, de tâche et de PN Level | Liste fermée ordonnée | `OPEN`, `IN PROGRESS`, `BLOCKED`, `COMPLETED`, `CANCELLED` (orthographes historiques lues : `COMPLETE`, `CANCELED`) | codé en dur (Sch_Data, Dom_Rules) | Choix des formulaires ; vide = `OPEN` |
| C-SCH-03 | Statuts « fermants » | Sous-ensemble des statuts | `COMPLETED`, `CANCELLED` | codé en dur (Sch_Data.IsClosing) | Ferme les tâches, fige la Start Date, exclut l'activité des calculs et des gabarits |
| C-SCH-04 | Statut de réouverture | Statut | `IN PROGRESS` | codé en dur (Sch_Activities.ApplyForecastDate) | Statut donné à une activité fermée qui reçoit une date de forecast |
| C-SCH-05 | Statut par défaut d'un type | Un des cinq statuts | `Default Status` du type ; à défaut `OPEN` | `tb_activity_types.Default Status` | Statut d'une activité créée sans statut choisi |
| C-SCH-06 | Niveaux d'un type d'activité | Liste fermée | `PROJECT` (étape de projet), `TRANSITION` (affiché « PN Level ») ; vide ou inconnu lu `TRANSITION` | codé en dur (Dom_Rules.LEVEL_*) ; valeur par type dans `tb_activity_types.Level` | Sur quelle feuille Schedule le type est une colonne ; qui porte l'activité |
| C-SCH-07 | Longueur maximale et forme d'un code de type | Entier ; préfixes | 30 caractères ; code vide → `TYPE` ; préfixe réservé `CUSTOM_` remplacé par `TYPE_` ; séparateur `_` ; suffixes d'unicité `_2`, `_3`… | codé en dur (Dom_Rules.TYPE_CODE_MAX_LENGTH, EMPTY_NAME_CODE, CUSTOM_CODE_PREFIX, RESERVED_PREFIX_GUARD) | Génération du code à partir du nom |
| C-SCH-08 | Séparateurs de listes dans les champs texte | Caractères | Prédécesseurs `;` ; codes requis d'un Milestone `;` ; titres de tâches `\|` ; Substantiation Types d'un élément `;` (affiché « ; ») ; affichage « , » ; chemin de boucle « -> » | codé en dur (Dom_Rules, Dom_Phases, Dom_TypeGraph) | Format de stockage des listes multi-valeurs |
| C-SCH-09 | Lead Time : bornes | Entier de jours calendaires | ≥ 0 ; au plus 9 chiffres saisis ; plafond 36500 jours dans les calculs | codé en dur (Dom_Rules.MAX_LEAD_TIME_DIGITS ; Dom_Cpm) | Validation des délais |
| C-SCH-10 | Date minimale plausible en saisie de grille | Date | 2000-01-01 | codé en dur (Dom_Dates.MIN_ENTRY_SERIAL = 36526) | Refuse une date manifestement erronée tapée en cellule |
| C-SCH-11 | Fenêtre des années sur 2 chiffres et ordre jour/mois | Règle | < 30 → 20xx, sinon 19xx (1930–2029) ; jour d'abord ; années admises 1900..9999 | codé en dur (Dom_Dates) | Lecture des dates saisies |
| C-SCH-12 | Calendrier de travail | Règle | Semaine commençant le lundi, numéros ISO 8601 ; jours ouvrés lundi–vendredi ; aucun jour férié | codé en dur (Dom_Dates) | Semaines de l'Agenda / Gantt, calculs en jours ouvrés |
| C-SCH-13 | Unité du Lead Time et type de lien | Règle | Jours **calendaires** ; liens fin → début sans délai (ni lag ni autre type de lien) | codé en dur (Dom_TypeGraph, Dom_StartDate) | Start Date = fin − lead time ; cascade des dates |
| C-SCH-14 | Réglages de la conversion des Start Dates (migration schéma 19) | 2 booléens | `CONVERSION_CREATES_ENDS = False` (ne crée pas de fin à partir d'un début) ; `CONVERSION_REPLACES_LEADS = False` (un lead time propre contradictoire est gardé) | codé en dur (Dom_StartDate) | Comportement de la migration ponctuelle des anciennes Start Dates tapées |
| C-SCH-15 | Messages de refus des dates | Textes | « Start Date must be on or before the Forecasted Completion Date. » ; « Start Date is more than 36500 days before the Forecasted Completion Date: the Lead Time would be too long. » ; « Start Date plus the Lead Time is not a valid date. » ; « Forecasted Completion Date is not a date. » ; « Lead Time must be a whole number of calendar days, zero or more. » ; « Start Date, Forecasted Completion Date and Lead Time do not agree (Start … » | codé en dur (Dom_StartDate) | Messages utilisateur |
| C-SCH-16 | Liste de valeurs `PROJECT_TYPE` (« Project Types ») | Liste configurable (valeur, ordre, actif) | TRANSFER ; RESOURCING ; INSOURCING ; NEW_SOURCE ; OTHER ; P&WC Strategic Transition ; Supplier Initiated - T1 Subtier Resourcing ; Low Level Spares Transition ; Supplier Initiated - T1 Relocation ; Supplier Initiated - T1 Subtier Relocation ; Non-WT/ Distributor VC Change (Add, Remove, Change) ; Unknown | `tb_value_lists` (List = `PROJECT_TYPE`), Setup > Value Lists... ; valeurs de départ dans Dom_Rules.DefaultValues | Choix du champ Project Type |
| C-SCH-17 | Liste de valeurs `SUBSTANTIATION_TYPE` (« Substantiation Types ») | Liste configurable (valeur, ordre, actif) | CR ; CRAM ; MD-CRAM ; QS ; MID-TRACK ; REMOVED ; REJECT ; LLS-NPI-MRP | `tb_value_lists` (List = `SUBSTANTIATION_TYPE`), Setup > Value Lists... ; valeurs de départ dans Dom_Rules.DefaultValues | Choix du PN Level ; réservation d'éléments de Phase Template |
| C-SCH-18 | Règle d'une liste de valeurs | Règle | Comparaison par clé (casse et espaces ignorés) ; valeurs actives offertes ; toutes si aucune n'est active ; valeurs de départ tant que la liste est vide ; la valeur déjà stockée reste offerte même inactive | codé en dur (Dom_Rules, Sch_Data.ListValues, Sch_Transitions.SubstantiationChoices) | Désactiver au lieu de supprimer |
| C-SCH-19 | Statuts de projet | Liste fermée | `ACTIVE`, `ON_HOLD`, `COMPLETED`, `CANCELLED` | codé en dur (Dom_Rules) | Champ Project Status |
| C-SCH-20 | Phases de projet | Liste fermée | `INITIATING`, `DEFINING`, `PLANNING`, `LAUNCHING`, `EXECUTING`, `CLOSING` | codé en dur (Dom_Rules) | Champ Project Phase |
| C-SCH-21 | Statuts de gate GWT | Liste fermée | `NOT_STARTED`, `IN_PROGRESS`, `PASSED`, `ON_HOLD` | codé en dur (Dom_Rules) | Champ GWT Gate Status du projet |
| C-SCH-22 | Stages de projet | Table : id `Snn`, nom, couleur `#rrggbb`, `On Transitions` (Yes/No), ordre | S01 Sourcing Strategy `#1f2a44`, pas sur les PN Levels, ordre 1 ; S02 Project Launch `#22a7d6`, non, 2 ; S04 Development `#f2c500`, oui, 3 ; S05 Substantiation `#9b3f73`, oui, 4 ; S06 Project Take over `#3dbf9a`, oui, 5 (S03 Execution retiré ; nouveaux ids à partir de S07) | `tb_project_stages`, référentiel des stages ; défauts dans Dom_Rules | Regroupe et colore les colonnes de types ; libellé « NN - Nom » ; « (no stage) » pour un type sans stage ; choix « (none) » (`NONE`) |
| C-SCH-23 | Gabarit de Milestones par défaut | Gabarit (id, nom) + Milestones (nom, niveau, type de clôture, types requis, ordre) | id `DEFAULT`, « Default (from catalogue) », 7 Milestones : Initiating / PROJECT / `INIT_TRANSITION_REQUEST` / requis `INIT_TRANSITION_REQUEST;INIT_SOURCE_SELECTION` ; Pre-Gate A / PROJECT / `LAUNCH_PRE_GATE_A` ; Gate A / PROJECT / `LAUNCH_GATE_A` / requis `LAUNCH_GATE_A;LAUNCH_ECE;LAUNCH_BC;LAUNCH_MAM;LAUNCH_ECAR` ; Gate B / PROJECT / `LAUNCH_GATE_B` ; Gate C / TRANSITION / `TAKEOVER_GCA` / requis `TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;TAKEOVER_PPAPIA` ; Post-Gate C - Transition Completed / TRANSITION / `TAKEOVER_SAPPC` ; Post-Gate C - Project Closing / PROJECT / sans clôture ni requis | `tb_milestone_templates`, `tb_milestone_template_milestones` ; défaut dans Dom_Rules | Gates d'approbation d'un projet ; une activité requise par un Milestone ne peut pas être supprimée |
| C-SCH-24 | Préfixes d'identifiants lisibles | Textes | Stages `S` + 2 chiffres ; gabarits de Milestones `TPL-NN` (et `DEFAULT`) ; Milestone `<gabarit>-NN` ; Phase Templates `PTPL-NN` ; élément `<gabarit>-NN` | codé en dur (Dom_Rules, Dom_Phases) ; `key_prefix` du schéma | Numérotation séquentielle, jamais réattribuée |
| C-SCH-25 | Phase Templates | Table gabarit (id, nom unique) + éléments (type, `Task Titles`, `Lead Time`, `Predecessors`, `Sort Order`, `Substantiation Types`) | Nom livré reconnu : « eSync » (Dom_Phases.ESYNC_TEMPLATE_NAME) ; contenu créé par l'utilisateur / mises à jour de données | `tb_phase_templates`, `tb_phase_template_items`, référentiel Phase Templates ; `tb_projects.Phase Template` par projet | Ensemble d'activités et de tâches donné à un projet et à ses PN Levels |
| C-SCH-26 | Listes de tâches livrées par type (retirées des types par la mise à jour de données 10, conservées dans les éléments de gabarit) | Titres séparés par `\|` pour 10 types | `LAUNCH_PRE_GATE_A` : Pre-Gate A IO obtained from the BU accountant \| RSG project number obtained from the GWT analyst \| Form 12157 - Pre-Gate A checklist uploaded \| NHA / Functionality package received \| Substantiation decisions entered in WATS. `LAUNCH_ECAR` : Business Case Excel file attached (10317) \| Approved Business Case summary attached (signed PDF) \| Business write-up attached \| Executive summary attached (project over 1 M USD) \| MAM form attached \| Approved Gate A sent to the last eCAR approver. `LAUNCH_GATE_A` : Form 11568 - Gate A approval (11703 without business case) \| Form 11341 - ITC Export Review \| Form 11615 - STO Cost Estimate \| Form 11164 - Quality Resourcing Memo \| Form 12112 - QCE (if required by the 11164) \| Form 10317 - Business Case \| Form 10311 - Produceability Checklist \| Form 10314 - Buyer Checklist \| Form 10316 - NDT Technology Checklist \| Form 10315 - Supplier Metallurgical Development Checklist \| A&T projects only - Forms 11144, 11143, 11145 \| Form 11467 - Gate A Presentation (optional). `GB_GATE_B` : Gate B approvers assigned in WATS \| Form 11568 - Gate B approval \| Form 10317 - Business Case (only if changed since Gate A) \| Form 10312 - PCE Checklist (if design job) \| Form 10314 - Buyer Checklist \| Form 10311 - Produceability Checklist (optional). `GB_SUPPLIER_KICKOFF` : Technical drawing review with STO, MA, TQE and Quality \| Substantiation hardware delivery dates confirmed \| Contingency delivery dates confirmed. `LAUNCH_5012_APPROVAL` : Gate A approved \| eCAR approved \| MAM approved \| Contract Passport 4 approved (LTPA / PA signed) \| Communication plan completed \| Valid quotation attached \| 5012 form emailed to the Transition Buyer. `LAUNCH_GATE_B` : 5012 approved \| NNPO request table sent to the Material Planner \| NNPO number received. `SUBSTANTIATION_SXS` : Parts received in the transition crib (934) \| Side by side requested (RSG WI 014.0612). `TAKEOVER_GCA` : Form 11568 - Gate C approval \| Form 10311 - Produceability Checklist \| Form 10312 - PCE Checklist (if design job) \| Form 10314 - Buyer Checklist (partial). `PGC_BUYER_CHECKLIST` : Form 10314 requested to the future source Account Specialist \| Signed copy sent to GP PWC MasterData Procurement \| Signed copy sent to GP.PWC.Resourcing.gate | codé en dur (Dom_TaskLists, figé) ; valeur vivante : `tb_activity_types.Task Template` et `tb_phase_template_items.Task Titles` | Checklist semée à la création d'une activité |
| C-SCH-27 | Origines et sens des liens (fenêtre Dependencies) | Libellés | Sources : `Type`, `Column order`, `Own`, `Project step`, `Follows F` ; sens : `Before`, `After` ; note « Latest: drives the date » | codé en dur (Dom_Links, Sch_DependencyRows) | Explique d'où vient chaque dépendance |
| C-SCH-28 | Réseau de repli | Règle + drapeau par type | Quand aucun type n'a de prédécesseur : chaîne dans l'ordre des colonnes ; `Parallel With Previous` = Yes met le type en parallèle du précédent | `tb_activity_types.Parallel With Previous` ; règle codée en dur (Dom_TypeGraph) | Dépendances par défaut sans configuration |
| C-SCH-29 | Une seule activité par type et par ligne | Règle | Clé `PROJET\|PIÈCE\|\|TYPE` ; une activité supprimée garde la place | codé en dur (Sch_Activities.CheckNew, Dom_Rules) | Empêche les doublons ; le modèle matriciel du Schedule en dépend |
| C-SCH-30 | Rôles de sourcing | Liste fermée | `CURRENT`, `FUTURE` | codé en dur (Sch_Data, Dom_Sourcing) | Rôle d'une ligne fournisseur ; façade « Actual » / « Future » |
| C-SCH-31 | Défauts d'une nouvelle ligne fournisseur | Valeurs | Rôle `CURRENT`, devise `USD` | codé en dur (Sch_Sourcing.NewLine) | Pré-remplissage |
| C-SCH-32 | Tolérances numériques | Nombres | Somme des parts d'un rôle = 100 à 0.001 près ; écart montant quote / ligne ≥ 0.005 = « différent » ; contrôle des totaux de conversion 0.005 | codé en dur (Dom_Sourcing.SUM_TOLERANCE, Sch_Sourcing.AMOUNT_TOLERANCE, Dom_LevelPast) | Comparaisons de montants et de pourcentages |
| C-SCH-33 | Bornes d'une ligne fournisseur | Règles | `Dual Source Percent` 0..100 ; `Buffer Stock Days`, `Commercial Delay Days` entiers ≥ 0 ; devise parmi `tb_currencies` | codé en dur (Sch_Sourcing.CheckLine) | Validation |
| C-SCH-34 | États d'une quote désignée | Libellés | (vide), `Missing`, `Valid`, `Expired`, `No expiry`, `Changed`, `Expired, changed` ; « (none) », « (quote no longer available) » | codé en dur (Sch_Sourcing) | Colonne Quote des lignes fournisseurs |
| C-SCH-35 | Colonnes de façade fournisseur du PN Level | En-têtes | `PN current supplier code`, `PN Current supplier name`, `PN VSM - USM (current)`, `Actual Cost (USD)`, `Actual NRE (USD)`, `PN Plant location (current)`, `PN future Supplier code`, `PN future supplier name`, `PN VSM - USM (future)`, `Future Cost (USD)`, `Future NRE (USD)`, `PN Plant location (future)`, `Actual Supplier ID`, `Future Supplier ID` | codé en dur (Dom_Sourcing.FacadeHeader, Sch_Sourcing.WriteFacade) | Copie dénormalisée de la 1ʳᵉ ligne CURRENT / FUTURE pour l'ETL / Power BI ; montants seulement si la devise compte comme USD |
| C-SCH-36 | Devise « comptée USD » | Règle | `USD` ou vide | codé en dur (Dom_Rules.CountsAsUsd) | Alimente ou non les colonnes « (USD) » |
| C-SCH-37 | Devise par défaut du tracker | Code devise | `USD` | réglage `Tracker_DefaultCurrency` (Setup > Settings > Currencies...) | Devise d'une activité sans devise ni projet ; Budget Currency d'un nouveau projet |
| C-SCH-38 | Champs du formulaire PN Level (vue General) | Liste de champs | `Project Number`, `Part Number`, `Status`, `Substantiation Type`, `New Part Number`, `Project Coordinator`, `MA name`, `PCE name`, `STO name`, `PN Comments`, `Current Supplier Coverage End Date`, `Priority` | codé en dur (Sch_Transitions.FormHeaders) | Champs saisis et modifiables aussi depuis la grille |
| C-SCH-39 | Disposition de la vue PN Level Fields | 4 colonnes, 10 groupes, codes du catalogue avec rôle (tapé / `;M` miroir / `;R` lecture) | 1 : Identification (PART;R, PDESC;R, T.ENGINE, T.SPACE, T.ECENO, T.NHA, T.PURCH), Team and status (T.PNSTAT, T.MAME;M, T.PCE;M, T.STOPE;M, T.ACTION) ; 2 : Numbers (T.NNPO, T.NNPODT, T.DVPM, T.CART), RFA and QN (T.RFA, T.RFAST, T.QN, T.QNST), Quantities (T.DEVQTY, T.CONTQTY, T.DEMAND;R) ; 3 : Current supplier (ASNAME;R, ASNO;R, AUSM;R, T.APLANT;R, T.COVEND;M), Future supplier (FSNAME;R, FSNO;R, FUSM;R, T.FPLANT;R, FSCTRY;R, T.UPRICE;R, T.TOOLING;R) ; 4 : PPAP and tooling (T.PPAP, T.PPAPST, T.PPAPQTY, T.TOOLGO, T.NRE), Raw material (T.RM;R, T.RMINFO), Comments (T.COM;M) | codé en dur (Sch_LevelFields.Layout) ; libellés et types dans le catalogue Smx_Columns | Champs personnalisés du PN Level — candidat direct à des « champs configurables » |
| C-SCH-40 | Colonnes ECE du PN Level (lecture seule) | 6 colonnes | `ECE QTY New HW`, `ECE QTY Old HW`, `ECE Change Request`, `ECE New PN Required`, `ECE Consumed Material Qty`, `ECE Comments` | codé en dur (Dom_EceInfo, lu par Sch_Transitions.EceInformation) ; écrites par l'import ECE | Section d'information du formulaire PN Level |
| C-SCH-41 | Colonnes des listes (fenêtres de liste) | Listes de colonnes | Tasks : Title, Status, Forecast Date, Completed On, Comments ; PN Levels : Project, Part, From Supplier, Other Current, To Supplier, Status, Priority ; Suppliers : Role, Supplier, USM/VSM, Plant, Cur., Unit Cost, Quota, Quote ; Dependencies (lignes) : Project, Line, Activities ; (activités) : Activity, Code, Status, Due, Float, Critical ; (liens) : Link, Activity, Code, Source, Due, Float, Note ; Review du lot : Result, Project, Part Number, Stage, Activity Type, Status, Start Date, Forecasted Completion, Deadline, Lead Time | codé en dur (Sch_Tasks, Sch_Transitions, Sch_Sourcing, Sch_Dependencies, Sch_Batch) | Colonnes affichées |
| C-SCH-42 | Verdicts de l'assistant de lot | Libellés ordonnés | `Refused`, `New`, `New (edited)`, `Exists: skipped` ; échéance illisible : « Missing » | codé en dur (Dom_Batch, Sch_Batch.BATCH_MISSING_TEXT) | Tri et lecture de la Review |
| C-SCH-43 | Types offerts par l'assistant de lot | Filtre | Types actifs de niveau PN Level uniquement | codé en dur (Sch_BatchLists.OfferedTypeRows) | Le lot ne crée pas d'étapes de projet |
| C-SCH-44 | Limites d'affichage | Entiers | 50 erreurs montrées à la création en lot ; 60 lignes de créations dans le rapport d'un Phase Template ; aperçu des calculs consigné jusqu'à 30000 caractères ; 8 pièces nommées dans une note de changement de niveau ; 5 endroits nommés dans un refus de portée de rôle | codé en dur (MAX_ERRORS_SHOWN, MAX_LINES_SHOWN, MAX_LOGGED, MAX_NAMED_PARTS, PLACES_NAMED) | Tronque les messages longs |
| C-SCH-45 | Longueur maximale des commentaires | Entier | 30000 caractères (une cellule en tient 32767) ; au-delà : « (more comments: on the deleted activities) » / « Data update 8 (V-251): more lines absorbed, see the log. » | codé en dur (Dom_LevelPast, Dom_LevelChange.MAX_COMMENTS) | Notes ajoutées aux commentaires lors d'une conversion |
| C-SCH-46 | Modes de calcul des dates | 3 modes × 2 portées | `From Selected Date`, `From First Date`, `From Last Date` ; portées Update Line (projet de la ligne), Update All (tous les projets) ; titre « Update Schedule Dates » | codé en dur (Sch_DatesCalc, ruban) | Recalcul en cascade des Forecasted Completion Dates |
| C-SCH-47 | Vues du Schedule qui bloquent les gestes de dates | Réglages booléens | `Tracker_ScheduleCommentsMode` = false ; `Tracker_ScheduleLeadTimeMode` = false ; `Tracker_ScheduleForecastCostMode` = false ; `Tracker_ScheduleDeadlineMode` = false (bloque seulement les calculs) ; priorité Comments > Lead Time > Forecasted Cost > Next Deadline | réglages `tb_settings` (posés par le groupe View du ruban) | Une vue qui ne montre pas les dates refuse Select Date / Update |
| C-SCH-48 | Mode Tasks du Schedule | Booléen | `Tracker_ScheduleTasksMode` = false | réglage (groupe View) | Ajoute une colonne par tâche ; active Add Task / Edit Task sur les cellules de tâche |
| C-SCH-49 | Projet montré par le Budget | Texte (Project Number) | `Tracker_BudgetProject` = "" | réglage, posé par Open Budget | Open Budget ouvre le Budget filtré sur le projet de la ligne |
| C-SCH-50 | Activation des commandes du ruban Schedule | Table commande → condition | Voir la règle « Activation des commandes du ruban Schedule » (toutes actives par défaut ; dépend de la cellule : activité existante, cellule vide, cellule de tâche, feuille Project vs PN Level, lecture seule) | codé en dur (Sch_RibbonState ; ruban ribbon/base.xml) | Grise les commandes non applicables |
| C-SCH-51 | Libellés du ruban Schedule | Libellés | Groupes : Activity (Add Parts Activities, Add Project Activity, Create Here, Edit Activity, Delete Activity, Close Activity) ; Task (Add Task..., Edit Task..., Tasks...) ; Dates (Select Date..., Update Line > From Selected Date... / From First Date... / From Last Date..., Update All > idem, Dependencies...) ; View ; PN Level (Suppliers..., Delete PN Level) ; Update (Mass Update...) | codé en dur (ribbon/base.xml) | Navigation |
| C-SCH-52 | Libellés des gestes Undo | Libellés | « New PN Level », « Edit PN Level », « Change Lead Time », « Set Start Date », « Set Suppliers », « Set Substantiation Type » | codé en dur (Sch_Transitions, Sch_Dates, Sch_SourcingRoles, Sch_LevelTypes) | Entrées de la liste Undo |
| C-SCH-53 | Changement de niveau d'un type : choix et notes | Libellés | « Convert the activities (recommended) », « Delete the activities », « Leave them as they are » (+ Cancel) ; têtes de notes « Change of level (V-298) », « Change of level (V-298): converted to … », « Change of level (V-299) », « Change of level (V-299): closed » | codé en dur (Dom_LevelChange, Dom_LevelConvert, Dom_LevelPast) | Question et traçabilité dans les commentaires |
| C-SCH-54 | Types visés par la mise à jour de données 8 | 2 types | « CRAM/CR Approval », « Gate B Completion (NNPO Placed) » → étapes de projet ; marque « Data update 8 (V-251): added to the line … » | codé en dur (Dom_LevelChange) | Migration ponctuelle des trackers existants |
| C-SCH-55 | Project Events : limites et libellés | Entiers et textes | Description ≤ 4000 caractères ; mois offerts : 36 avant à 24 après ; description de liste coupée à 160 caractères ; « (no budget month) », « (project level) », « (no category) », « (every budget month) » ; titres « Project Events », « Add Project Event », « Edit Project Event », « Project Events - Filter » ; mois `Jan`…`Dec` | codé en dur (Dom_ProjectEvent) | Formulaire et liste des événements |
| C-SCH-56 | Portées des rôles | Liste fermée | `PROJECT`, `TRANSITION`, `BOTH` (vide = `BOTH`) | codé en dur (Dom_Rules, Dom_Roles) ; valeur par rôle dans `tb_roles` | Où un rôle peut être affecté |
| C-SCH-57 | Statuts Active / Inactive | Liste fermée | `Active`, `Inactive` (vide = actif) | codé en dur (Dom_Rules.STATUS_ACTIVE / STATUS_INACTIVE) | Fournisseurs, employés : un inactif n'est plus offert, sauf s'il est déjà en place |
| C-SCH-58 | Choix budgétaires d'une activité | 3 listes | `Expense Category` : sept catégories (Dom_Forecast, non lu) ; `Budget Type` : `MANAGED`, `CAPITAL` ; `Spread` : `Start`, `End`, `Even` (`EQUAL`, défaut), `Manual` (`MANUAL`) | codé en dur (Dom_Forecast, Dom_Spread — dépendance) ; défauts par type dans `tb_activity_types.Default Expense Category` / `Default Budget Type` | Section Budget du formulaire d'activité |
| C-SCH-59 | Catégories de coût ECE | 4 catégories comptées | Labour, Direct services, Material, Tooling (Information : sans coût) | codé en dur (Dom_EceRules — dépendance) | Ventilation ECE affichée dans le formulaire d'activité |
| C-SCH-60 | Textes d'absence | Libellés | « -- » (pas de montant), « negative, counted 0 », « (none) » (pas de date / pas de choix), « (no stage) », « (not in the parts list) », « - (not in the supplier list) », « (inactive) », « no type », « no PO » | codé en dur | Affichage |
| C-SCH-61 | Suppression douce et restauration | Règle | Projets, pièces, PN Levels, activités, tâches, événements : marqués `Deleted On` / `Deleted By`, restaurables par Setup > Restore Deleted... ; lignes de sourcing : effacées réellement | codé en dur (Dat_Deleted — dépendance ; Sch_Sourcing.StageLines) | Rien n'est effacé ; une clé supprimée reste prise |

## 4. Données

Toutes les tables sont des tables nommées du classeur de données ; les identifiants `… ID` sont des UUID v4 en minuscules sauf mention contraire. Les dates sont stockées en numéro de série (jour entier pour les dates métier ; date + heure pour les colonnes « … On »). Sauf mention contraire, les colonnes `Deleted On` / `Deleted By` portent la suppression douce.

### 4.1 `tb_activities` — activité (étape planifiée d'un projet ou d'un PN Level)
Clé : `Activity ID`. Unicité métier : une activité par (`Project Number`, `Part Number`, `Activity Type`), une activité supprimée gardant la place.

| Colonne | Type | Sens / règle |
|---|---|---|
| `Activity ID` | id | Clé |
| `Project Number`, `Project Name`, `Project ID` | texte, texte, id | Projet (copie dénormalisée du numéro et du nom + clé étrangère vers `tb_projects`) |
| `Part Number`, `Part ID` | texte, id | Pièce ; **vides pour une étape de projet** (c'est ce qui distingue les deux niveaux) |
| `Activity Type` | texte | **Nom** du type (rapproché de `tb_activity_types` par le nom, ou le code) |
| `Status` | texte | `OPEN`, `IN PROGRESS`, `BLOCKED`, `COMPLETED`, `CANCELLED` |
| `Start Date` | date | Activité ouverte : **dérivée** = fin − lead time effectif (copie stockée pour Power BI) ; activité fermée : valeur propre conservée |
| `Forecasted Completion Date` | date | Fin prévue ; seule date écrite par les calculs |
| `Completed On` | date | Date de clôture (aujourd'hui par défaut à la fermeture) |
| `Next Milestone Date` | date | Colonne héritée, **vidée** à chaque enregistrement ; la valeur est calculée (plus proche tâche en cours) |
| `Lead Time` | nombre | Jours calendaires ; vide = suit le `Default Lead Time` du type |
| `Postponed Until` | date | « Next follow-up » (Agenda) ; n'influence aucune date |
| `Forecasted Total Cost` | nombre | « Forecasted Cost » : montant retenu par le budget (0 par défaut) |
| `Estimated Cost`, `Cost Source`, `Source Type`, `Source Reference` | nombre, texte | Estimé et provenance, écrits par les imports (ECE) ; lus seulement ici |
| `Currency` | texte | Devise propre ; vide = celle du projet |
| `Expense Category`, `Budget Type`, `Spread Mode` | texte | Choix budgétaires ; vide = suit le type (`Spread Mode` vide = `EQUAL`) |
| `Comments` | texte | Commentaires ; reçoit les notes de changement de niveau |
| `Cancellation Justification`, `Cancelled By`, `Cancelled On` | texte, texte, date | Traçabilité d'une annulation |
| `Predecessors` | texte | Prédécesseurs **propres** (codes séparés par `;`) qui remplacent ceux du type |
| `Created On`, `Updated On` | date-heure | Horodatages |
| `Deleted On`, `Deleted By` | date-heure, texte | Suppression douce |

Valeurs dérivées (non stockées ou recalculées) : lead time effectif (propre, sinon défaut du type) ; Start Date d'une activité ouverte ; prochaine échéance (tâches) ; stage (via le type) ; marge et criticité (calcul CPM) ; total et répartition budgétaires.

### 4.2 `tb_activity_types` — catalogue des types d'activité
Clé : `Activity Type Code` (saisi/généré, jamais modifié). Colonnes : `Activity Type Name` (texte, sert de lien avec les activités), `Is Active` (booléen), `Sort Order` (nombre, ordre des colonnes), `Default Status` (texte), `Default Lead Time` (nombre de jours), `Level` (`PROJECT` / `TRANSITION`), `Reference Type` (texte, type de document attendu — dépendance documents), `Task Template` (titres séparés par `|`), `Parallel With Previous` (texte Yes/No/vide), `Predecessors` (codes séparés par `;`), `Stage` (id de `tb_project_stages`), `Default Expense Category`, `Default Budget Type`.

### 4.3 `tb_tasks` — tâches (checklist) d'une activité
Clé : `Task ID` ; clé étrangère `Activity ID`. Colonnes : `Title` (unique par activité, casse ignorée), `Status` (statuts des activités ; vide = OPEN), `Forecast Date`, `Completed On`, `Postponed Until` (écrit par l'Agenda seulement), `Comments`, `Created On`, `Updated On`, `Deleted On`, `Deleted By`. Dérivé : prochaine échéance de l'activité = min des `Forecast Date` des tâches non fermées.

### 4.4 `tb_transition` — PN Level (projet × pièce)
Clé : `Transition ID`. Unicité métier : (`Project Number`, `Part Number`), un PN Level supprimé gardant sa place. Clés étrangères : `Project ID`, `Part ID`, `Actual Supplier ID`, `Future Supplier ID`.
- Identité (copies) : `Project Number`, `Project Name`, `Part Number`.
- Champs du formulaire : `Status`, `Substantiation Type` (valeur de liste), `New Part Number`, `Project Coordinator`, `MA name`, `PCE name`, `STO name`, `PN Comments`, `Current Supplier Coverage End Date` (date), `Priority` (texte libre).
- Façade fournisseurs (dérivée de `tb_sourcing`, 1ʳᵉ ligne CURRENT et 1ʳᵉ ligne FUTURE) : `PN current supplier code`, `PN Current supplier name`, `PN VSM - USM (current)`, `Actual Cost (USD)`, `Actual NRE (USD)`, `PN Plant location (current)`, `PN future Supplier code`, `PN future supplier name`, `PN VSM - USM (future)`, `Future Cost (USD)`, `Future NRE (USD)`, `PN Plant location (future)`.
- Champs « PN Level Fields » tapés : `PN Engine Model`, `Project Space`, `ECE #`, `PN NHA`, `PN Purchase organisation`, `PN Status (DVP/CR/CRAM)`, `PN Actionnees`, `NNPO #`, `PN NNPO Date` (date), `DVPM / CRAM / CR #`, `PN Shopping cart #`, `PN RFA #`, `PN RFA Status`, `PN QN #`, `PN QN # Status`, `Development part QTY` (nombre), `Contingency part QTY` (nombre), `PPAP PN Flag`, `PPAP PN Status (Interim D to Full)`, `PPAP PN Quantity of pces @ PWC` (nombre), `PN Tooling - Go- Nogo`, `PN NRE status (Payed)`, `RM information`.
- Information ECE (import seulement) : `ECE QTY New HW`, `ECE QTY Old HW`, `ECE Change Request`, `ECE New PN Required`, `ECE Consumed Material Qty`, `ECE Comments`.
- Autres colonnes présentes, non écrites par ce sous-système : `Planning Parameters`, `Transition Decision`, `Contingency Cost`, `Contingency Hardware Required`, `Tooling Required`, `Substantiation Requirements`, `Engineering Requirement`, `Risk Release Status`.
- `Deleted On`, `Deleted By`.
Dérivé : « Current Step » (calculé à l'affichage par la vue Schedule — dépendance).

### 4.5 `tb_sourcing` — lignes fournisseurs d'un PN Level
Clé : `Sourcing ID` ; clés étrangères `Transition ID`, `Supplier ID`, `Quote ID`. Colonnes : `Sourcing Role` (`CURRENT` / `FUTURE`), `Supplier Number`, `Supplier Name` (copie), `Material Supply Mode` (USM/VSM), `Plant`, `Raw Material`, `Casting Forging PN`, `Currency`, `Dual Source Percent` (0..100), `Unit Cost`, `NRE`, `Tooling Cost`, `Substantiation Cost`, `Buffer Stock Days`, `Commercial Delay Days`, `Comments`. Pas de suppression douce : les lignes d'un PN Level sont effacées et réécrites à chaque écriture ; l'ordre des lignes a un sens (la première de chaque rôle alimente la façade).

### 4.6 Tables lues (référentiels et voisins)
| Table | Clé | Colonnes utilisées ici | Usage |
|---|---|---|---|
| `tb_projects` | `Project ID` | `Project Number`, `Project Name`, `Budget Currency`, `Phase Template` (écrit par l'application d'un gabarit), `Project Start date (Handoff de WATS)`, `Project End Date`, `Deleted On` | Parent des PN Levels et activités ; devise ; gabarit suivi ; ancres des calculs |
| `tb_parts` | `Part ID` | `Part Number`, `PN Description`, `Deleted On` | Pièce d'un PN Level |
| `tb_suppliers` | `Supplier ID` | `Supplier Number`, `Supplier Name`, `Country`, `Status` (Active/Inactive) | Fournisseurs des lignes de sourcing |
| `tb_quotes` | `Quote ID` | `Transition ID`, `Supplier Number`, `Quote Number`, `Received On`, `Expires On`, `Unit Price`, `NRE`, `Currency` | Quote désignée d'une ligne |
| `tb_value_lists` | (`List`, `Value`) | `Sort Order`, `Is Active` (Yes/No/vide) | Listes `PROJECT_TYPE`, `SUBSTANTIATION_TYPE` |
| `tb_project_stages` | `Stage ID` (`Snn`) | `Stage Name`, `Color`, `On Transitions`, `Sort Order` | Stage des types |
| `tb_milestone_templates` / `tb_milestone_template_milestones` | `Template ID` (`DEFAULT`, `TPL-nn`) / `Milestone ID` (`<gabarit>-nn`) | `Template Name` ; `Milestone Name`, `Level`, `Milestone Type Code`, `Required Type Codes`, `Sort Order` | Gates : une activité requise ne se supprime pas |
| `tb_phase_templates` / `tb_phase_template_items` | `Template ID` (`PTPL-nn`) / `Item ID` (`<gabarit>-nn`) | `Template Name` ; `Activity Type Code`, `Task Titles`, `Lead Time`, `Predecessors`, `Sort Order`, `Substantiation Types` | Gabarits de phases appliqués |
| `tb_project_events` | `Event ID` | `Project ID`, `Project Number`, `Event Date`, `Budget Month` (1ᵉʳ du mois ou vide), `Part Number`, `Expense Category`, `Description`, `Created By`, `Created On`, `Updated On`, `Deleted On`, `Deleted By` | Journal des événements du projet |
| `tb_roles` / `tb_assignments` | `Role ID` / `Assignment ID` | `Role Code`, `Role Scope`, `Is Active` ; `Project Number`, `Transition Key`, `Role Code`, `Employee Number` | Portée des rôles ; comptés à la suppression d'un PN Level |
| `tb_part_demand` | `Demand ID` | `Part ID`, `Year`, `Quantity` | Demande annuelle affichée (année courante) |
| `tb_currencies` | `Currency` | `Rate` | Devises admises |
| `tb_activity_spread` | `Spread Line ID` | `Activity ID`, `Project ID`, `Period Month`, `Amount`, `Percent` | Lignes du spread manuel, écrites avec le formulaire d'activité |
| `tb_ece` | — | `Project Number`, clé d'activité, catégorie de coût, coût | Ventilation ECE (lecture) |
| `tb_budget_entries`, `tb_external_refs`, `tb_po_lines` | — | `Activity ID` / `Transition ID` | Comptés dans l'impact d'une suppression ; déplacés lors d'une conversion de niveau |
| `tb_settings` | clé | `Tracker_Schedule*Mode`, `Tracker_BudgetProject`, `Tracker_DefaultCurrency` | Réglages |

### 4.7 Relations
Projet 1—n PN Level (projet × pièce, unique) ; Projet 1—n Activité de niveau projet (pièce vide) ; PN Level 1—n Activité de niveau PN Level (reliée par numéro de projet + numéro de pièce, **pas** par `Transition ID`) ; Activité 1—n Tâche ; Type 1—n Activité (par le nom) ; Type n—n Type (prédécesseurs, par codes) ; PN Level 1—n Ligne de sourcing n—1 Fournisseur, 0..1 Quote ; Projet n—1 Phase Template 1—n Élément n—1 Type ; Projet n—1 Gabarit de Milestones 1—n Milestone n—n Type ; Type n—1 Stage.

## 5. Points d'attention pour le portage

**Propre à Excel / VBA (à ne pas reproduire tel quel)**
- La « cellule active » comme contexte de toutes les commandes (balayage des en-têtes, modèle de grille mis en cache, redessin « The Schedule was out of date… select the cell again ») : dans une application web, chaque action porte directement l'identifiant de l'activité, du PN Level ou du projet.
- Le cache d'activation du ruban (0,5 s), l'index des activités, les gardes de réentrance, `Application.StatusBar`, les fenêtres non modales rattachées à un classeur, les formulaires `.frx` qu'on ne peut pas modifier (d'où la vue « PN Level Fields » construite à l'exécution).
- Les dates en numéros de série, les colonnes ajoutées « en fin de table », les « colonnes absentes d'un classeur non migré » (tous les `HasColumn`), les mises à jour de données ponctuelles 8 et 10 et la conversion de schéma 19 : ce sont des migrations de l'existant, pas des fonctionnalités — mais les **données** converties doivent être importables.
- La façade fournisseurs de `tb_transition` et la copie stockée de la Start Date n'existent que pour l'ETL / Power BI : dans le nouveau modèle ce sont des valeurs calculées (vues), à exposer à l'export si le reporting en a besoin.
- Le « commit » table par table avec avertissement « The tracker may be half changed… Close the tracker WITHOUT saving it » : à remplacer par une transaction atomique.
- Le nom d'utilisateur Office comme auteur (`Cancelled By`, `Deleted By`, `Created By`).

**Vrais besoins métier à conserver**
- Deux niveaux de planification (étapes de projet et étapes par PN Level) avec dépendances **entre niveaux** (un PN Level suit l'étape de projet ; la ligne projet suit le PN Level le plus tardif) : c'est le cœur de la logique ; un modèle générique à tâches récursives doit pouvoir l'exprimer (types « partagés » vs « par sous-élément »).
- Start Date dérivée (fin − lead time), avec les trois gestes d'arbitrage (début tapé, fin tapée seule, lead time tapé) et le lead time vide qui « suit le type ».
- Héritage « vide = suit le type » pour lead time, prédécesseurs, catégorie, type de budget : à modéliser comme surcharge facultative, pas comme copie.
- Une activité par type et par ligne (modèle matriciel) ; un PN Level par projet × pièce ; un élément supprimé garde sa place.
- Suppression douce avec restauration, cascade PN Level → activités → tâches sous un même horodatage ; exception : lignes de sourcing effacées réellement.
- Phase Templates « n'ajoute que ce qui manque, ne modifie jamais l'existant », réservation par Substantiation Type, application automatique aux nouveaux PN Levels.
- Changement de niveau d'un type avec conversion (fusion / répartition) qui conserve le passé et laisse une trace dans les commentaires.
- Clôture d'une activité qui clôt ses tâches ; date de forecast qui rouvre une activité fermée ; justification d'annulation.
- Aperçu complet avant tout recalcul de dates, sans annulation possible ensuite.
- Listes de valeurs « désactiver plutôt que supprimer », valeur en place conservée même inactive.
- Multi-source : plusieurs fournisseurs par rôle avec parts totalisant 100, un fournisseur une fois par rôle.

**Hypothèses mono-utilisateur / concurrence**
- Un seul éditeur à la fois : le classeur est soit modifiable, soit en lecture seule pour tous les autres (chaque formulaire « se verrouille de lui-même ») ; aucun verrou par enregistrement, aucune détection de conflit. Les messages « no longer exists » ne couvrent que le cas d'une donnée supprimée pendant qu'une fenêtre est ouverte dans la même session.
- Les contrôles d'unicité (titre de tâche, projet × pièce, type par ligne, fournisseur par rôle) sont faits en mémoire avant écriture : sur un serveur ils doivent devenir des contraintes d'unicité en base.
- L'écriture des lignes de sourcing par « tout effacer puis tout réécrire » et l'importance de l'**ordre** des lignes (la première de chaque rôle est « le » fournisseur) supposent un seul auteur ; prévoir un rang explicite ou un indicateur « principal ».
- Les identifiants lisibles séquentiels (`S07`, `TPL-02`, `PTPL-03`, `<gabarit>-NN`) sont calculés par « max + 1 » : source de collisions en multi-utilisateur.
- Undo par « geste » en mémoire de session, interrompu par certaines opérations (gabarits appliqués, lignes effacées) : à repenser (journal d'audit / versions).

**Surprises et pièges**
- Les activités référencent leur type par le **nom** (et les types se référencent entre eux par le **code**) ; les activités référencent leur PN Level par numéro de projet + numéro de pièce, pas par identifiant : renommer un type, un projet ou une pièce est donc délicat. Le portage devrait passer à des clés étrangères tout en gardant les libellés.
- Statuts en libellés anglais stockés tels quels (`IN PROGRESS` avec espace) ; anciennes orthographes `COMPLETE` / `CANCELED` encore lues.
- `Next Milestone Date` est une colonne stockée mais toujours vidée ; `Postponed Until` s'appelle « Next follow-up » à l'écran ; `Forecasted Total Cost` s'appelle « Forecasted Cost » ; `TRANSITION` s'affiche « PN Level » ; « Actual » dans la façade veut dire « current ».
- Changer le `Status` d'un PN Level ne touche pas ses activités, mais un PN Level fermé ne reçoit plus d'activités de gabarit et sort du périmètre d'application.
- Définir en masse le Substantiation Type ne ré-applique pas le Phase Template (les activités réservées « en attente » ne sont créées qu'à une nouvelle application).
- Le lot (Add Parts Activities) ne crée que des activités de niveau PN Level ; les étapes de projet se créent une à une ou par gabarit.
- Les montants « (USD) » de la façade restent vides pour une ligne dans une autre devise : aucune conversion n'est faite dans le sourcing.
- Le calendrier n'a aucun jour férié et les lead times sont en jours calendaires ; les liens sont tous fin → début sans délai.
- Beaucoup de vocabulaire est propre au métier d'origine (PN Level, Substantiation Type, USM/VSM, NNPO, PPAP, ECE, WATS, Gate A/B/C) et vit dans des constantes : dans l'application générique ce sont des libellés et des champs personnalisés configurables.
- Plusieurs fonctions n'ont pas d'interface dans ce périmètre et sont appelées par le guide Getting Started (création rapide de PN Levels, fournisseurs par rôle, type en masse, lead times, date d'ancre) : ce sont des opérations en masse à offrir comme actions de liste.

## 6. Non couvert

- **Manuels** : `docs/manuel/04-sop-schedule.md` et `docs/manuel/08-rules.md` — seuls les titres ont été parcourus ; `docs/architecture.md` et `docs/dictionnaire-de-donnees.md` non lus. Le code a servi de source ; les désaccords éventuels entre manuel et code n'ont donc pas été relevés.
- **Schéma** : `schema/tables.yaml` et `schema/settings.yaml` consultés seulement pour les tables et les clés de réglage de ce périmètre.
- **Mode de lecture des sources** : les 35 fichiers du périmètre ont été lus dans une copie filtrée (déclarations de variables, lignes vides, fins de blocs et gestion d'erreur retirées ; lignes coupées vers 200–230 caractères). Quelques textes de messages très longs peuvent donc être tronqués en fin de phrase ; ils sont cités avec « … ».
- **`Sch_DependencyRows.bas`** : commentaires, signatures et lignes principales lus ; le détail de certains corps de boucles (construction des lignes de liens) n'a pas été lu ligne à ligne. Les règles citées viennent des commentaires du module et de `Dom_Links`.
- **Tests** (`src/tests`) : non consultés.
- **Formulaires** (`frm_activity`, `frm_transition`, `frm_task`, `frm_sourcing_line`, `frm_activity_draft_edit`, `Frm_BatchWizard`, `Frm_Spread`, `Frm_Guide`, `frm_entity_manager`) : dispositions et code des formulaires non lus ; les champs listés sont ceux que les modules du périmètre leur fournissent ou en reçoivent.
- **Formulaire de projet et référentiels** (création / modification d'un projet, d'une pièce, d'un fournisseur, d'un type d'activité, des stages, des gabarits de Milestones et des Phase Templates, des listes de valeurs) : l'interface est dans `Ref_*` / `Set_*`, hors périmètre ; seules les règles pures (`Dom_Rules`, `Dom_Phases`) sont couvertes ici.
- **Contenu livré du catalogue des types d'activité** (`Set_Catalog`) : non lu.
- **Dépendances nommées mais non explorées** : `Dom_Cpm`, `Dom_CpmGroups`, `Dom_CpmLevels`, `Dom_CpmAnchors` (algorithme de calcul des dates, marges, chemin critique, textes de la question) ; `Dom_Forecast`, `Dom_Spread`, `Dom_ManualSpread`, `Dom_Currency`, `Dat_Currencies`, `Dat_Forecast`, `Dat_Spread`, `Dom_BudgetTree` (budget) ; `Dom_Batch` (verdicts et fusion du lot) ; `Dom_Agenda` (questions de report) ; `Dom_EceInfo`, `Dom_EceRules`, `Dom_ImportDiff` (ECE) ; `Dat_Deleted`, `Dom_Deleted` (suppression douce et restauration) ; `Dom_Undo`, `App_Undo`, `App_Gesture` (Undo) ; `Dom_Choices`, `Dom_Text`, `Dom_Guide` ; `Smx_*` (grille du Schedule, vues, Mass Update, catalogue des colonnes — consulté seulement pour les libellés des champs PN Level Fields) ; `Doc_*` (références et quotes) ; `Imp_*` (imports) ; `Set_LevelBudget` (déplacement des lignes de budget lors d'une conversion de niveau).
