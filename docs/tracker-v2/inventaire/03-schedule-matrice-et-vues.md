# Schedule Matrix (SMX) — grille éditable « Project Schedule » / « PN Level Schedule », vues, menus et saisie en place

Convention de lecture : les termes d'interface, identifiants, clés de réglage, noms de tables et de colonnes sont cités tels quels (en anglais). Les couleurs VBA (entiers BGR) sont converties en hexadécimal RGB. « Dépendance : » désigne une règle détenue par un autre sous-système.

## 1. Fonctionnalités

### F-SMX-01 — Ouvrir la feuille « Project Schedule »
- **Déclencheur** : ruban Home > Navigate > Project Schedule (control id `Smx_OpenProjectSchedule`).
- **Ce que fait l'utilisateur** : clique le bouton.
- **Résultat** : la feuille est (re)dessinée en mode « patch » (seules les lignes dont les valeurs ont bougé sont réécrites, sauf si la structure a changé), amenée au premier plan ; une ligne par projet.
- **Sources** : Smx_Menu.bas, Smx_View.bas, 04-sop-schedule.md.

### F-SMX-02 — Ouvrir la feuille « PN Level Schedule »
- **Déclencheur** : ruban Home > Navigate > PN Level Schedule (`Smx_OpenPartSchedule`).
- **Ce que fait l'utilisateur** : clique le bouton.
- **Résultat** : idem F-SMX-01 ; une ligne par PN Level (couple projet + part number de `tb_transition`).
- **Sources** : Smx_Menu.bas, Smx_View.bas, Smx_ModelRows.bas.

### F-SMX-03 — Rafraîchir la matrice
- **Déclencheur** : Home > View > Refresh Schedule ; clic droit cellule > Refresh Schedule ; clic droit en-tête > Refresh Table (même id `Smx_RefreshMatrix`) ; automatiquement à l'activation de la feuille si ses données ont changé.
- **Ce que fait l'utilisateur** : lance la commande.
- **Résultat** : redessin complet de la feuille affichée (sinon de la dernière feuille modélisée, sinon de la PN Level Schedule) ; « Last refreshed: » + horodatage `yyyy-mm-dd hh:mm` mis à jour ; filtre Excel remis (R-SMX-40) ; zone libre préservée.
- **Sources** : Smx_Menu.bas, Smx_View.bas.

### F-SMX-04 — Lire la grille (titre, ligne d'information, bandes, en-têtes, corps)
- **Déclencheur** : affichage de l'une des deux feuilles.
- **Ce que fait l'utilisateur** : lit ; ligne 1 titre (nom de la feuille), ligne 2 « Last refreshed: », horodatage et repère « View: … », ligne 3 bandes de stage (ou bande du type en mode Tasks), ligne 4 en-têtes, ligne 5 et suivantes le corps.
- **Résultat** : colonnes fixes à gauche (catalogue C-SMX-01), puis une colonne par type d'activité (et par tâche en mode Tasks), puis « Total Forecasted Cost » en vue Forecasted Cost.
- **Sources** : Smx_View.bas, Smx_Model.bas, Smx_Style.bas.

### F-SMX-05 — Choisir la vue « Dates »
- **Déclencheur** : onglet Schedule > menu View (libellé « Showing: … ») > Dates ; clic droit cellule > View > Dates (`Smx_ViewDates`).
- **Ce que fait l'utilisateur** : choisit l'entrée (cochée quand elle est servie).
- **Résultat** : les cellules d'activité montrent date prévue, état ou « Missing » ; redessin complet.
- **Sources** : Smx_Menu.bas, Smx_MenuSpec.bas, Smx_Logic.bas.

### F-SMX-06 — Choisir la vue « Next Deadline »
- **Déclencheur** : menu View > « Next Deadline Date » (ruban) / « Next Deadline » (clic droit) (`Smx_ViewNextMilestone`).
- **Ce que fait l'utilisateur** : choisit l'entrée ; grisée quand le mode Tasks est actif (clic droit) / désactivée (ruban).
- **Résultat** : chaque cellule d'activité ouverte montre la plus proche échéance entre sa date prévue et celle de ses tâches en cours ; si le mode Tasks était actif il est coupé avec l'avertissement « The Next Deadline view is not shown with the task columns: the task columns have been turned off. »
- **Sources** : Smx_Menu.bas, Smx_Logic.bas.

### F-SMX-07 — Choisir la vue « Comments »
- **Déclencheur** : menu View > Comments (`Smx_ViewComments`).
- **Ce que fait l'utilisateur** : choisit l'entrée.
- **Résultat** : les cellules d'activité et de tâche montrent le commentaire (ou « (no comment) ») ; cellules en retour à la ligne, lignes ajustées en hauteur, colonnes élargies à 30.
- **Sources** : Smx_Menu.bas, Smx_Logic.bas, Smx_View.bas.

### F-SMX-08 — Choisir la vue « Lead Time »
- **Déclencheur** : menu View > Lead Time (`Smx_ViewLeadTime`).
- **Ce que fait l'utilisateur** : choisit l'entrée.
- **Résultat** : les cellules d'activité montrent le Lead Time propre (jours entiers) ou, à défaut, le Default Lead Time du type en gris italique ; cellules de tâche vides.
- **Sources** : Smx_Menu.bas, Smx_LeadTime.bas, Smx_Logic.bas.

### F-SMX-09 — Choisir la vue « Forecasted Cost »
- **Déclencheur** : menu View > Forecasted Cost (`Smx_ViewForecastCost`).
- **Ce que fait l'utilisateur** : choisit l'entrée.
- **Résultat** : chaque cellule d'activité montre le total budgétaire de l'activité dans la devise de son projet ; dernière colonne « Total Forecasted Cost » ; légende « grey: locked, yellow: converted » dans la ligne d'information.
- **Sources** : Smx_Menu.bas, Smx_CostView.bas, Dom_CostView.bas.

### F-SMX-10 — Activer / couper le mode « Tasks »
- **Déclencheur** : menu View > Tasks (`Smx_ToggleTasks`, entrée cochée quand actif).
- **Ce que fait l'utilisateur** : bascule.
- **Résultat** : une colonne par titre de tâche est ajoutée devant la colonne de chaque type ; le mode se combine avec Dates, Comments, Lead Time et Forecasted Cost, jamais avec Next Deadline.
- **Sources** : Smx_Menu.bas, Smx_Model.bas.

### F-SMX-11 — Choisir les colonnes fixes (« Columns... » / « Choose Columns... »)
- **Déclencheur** : menu View > Columns... ; clic droit cellule > View > Columns... ; clic droit en-tête > Choose Columns... (`Smx_ChooseColumns`).
- **Ce que fait l'utilisateur** : dans la fenêtre « Schedule Columns » (liste Available columns groupée par famille, liste Shown columns) : Add >, < Remove, double-clic, Move Up, Move Down, Default, OK, Cancel. Les colonnes clés ne peuvent pas être retirées.
- **Résultat** : le choix et l'ordre sont enregistrés pour la feuille ACTIVE (réglage par feuille, partagé par tous les utilisateurs du classeur), la matrice est redessinée. Sans feuille Schedule active : « Activate the Project Schedule or the PN Level Schedule first: Columns... sets the fixed columns of the Schedule sheet shown. »
- **Sources** : Smx_Menu.bas (ChooseColumns), Smx_Logic.bas, 04-sop-schedule.md.

### F-SMX-12 — Masquer une colonne fixe (« Hide This Column »)
- **Déclencheur** : clic droit sur l'en-tête d'une colonne fixe non clé > Hide This Column (`Smx_HdrHide`).
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : la colonne sort du choix stocké de la feuille ; barre d'état « <Header> is hidden: Choose Columns... shows it again. » ; redessin.
- **Sources** : Smx_HeaderMenu.bas, Dom_HeaderMenu.bas, Smx_Logic.bas.

### F-SMX-13 — Masquer / réafficher un stage
- **Déclencheur** : menu View (ruban) section « Stages » : Hide Stage, Show Stage (sous-menu des stages cachés), Show All Stages ; clic droit cellule > View > Hide Stage / Show Stage... / Show All Stages ; clic droit en-tête > Hide Stage / Show Stage > <stage> / Show All Stages.
- **Ce que fait l'utilisateur** : place le curseur sur une colonne d'activité (ou clique son en-tête) puis Hide Stage ; choisit un stage à réafficher.
- **Résultat** : les colonnes de tous les types du stage ne sont plus dessinées sur cette feuille ; la ligne d'information dit « Hidden stages: a, b ».
- **Sources** : Smx_Views.bas, Dom_Views.bas, Smx_HeaderMenu.bas.

### F-SMX-14 — Enregistrer une vue nommée (« Save View As... »)
- **Déclencheur** : menu View > Save View As... ; clic droit cellule > View > Save View As... ; clic droit en-tête > Save View As... ; Manage Views... > Add.
- **Ce que fait l'utilisateur** : saisit « View Name » dans la fenêtre « Save View As ».
- **Résultat** : une ligne `tb_schedule_views` est créée pour la feuille (colonnes fixes et ordre, mode, stages cachés, volets figés) ; elle devient la vue active ; barre d'état « View 'X' saved for the <sheet>. »
- **Sources** : Smx_Views.bas, Smx_ViewManager.bas, Dom_Views.bas.

### F-SMX-15 — Remplacer la vue active (« Save View »)
- **Déclencheur** : menu View (ruban) > Save View ; Manage Views... > Save View.
- **Ce que fait l'utilisateur** : confirme « Replace the view 'X' with what the <sheet> shows now? ».
- **Résultat** : la vue active est réécrite avec l'affichage courant ; refusé pour Standard.
- **Sources** : Smx_Views.bas, Smx_ViewManager.bas.

### F-SMX-16 — Appliquer une vue (Standard ou nommée)
- **Déclencheur** : menu View (ruban) section « Views » ; clic droit en-tête > Views > <vue> ; Manage Views... > Apply ou double-clic.
- **Ce que fait l'utilisateur** : clique la vue (l'active est cochée).
- **Résultat** : colonnes, mode, stages cachés et volets sont appliqués d'un coup, la feuille est redessinée ; barre d'état « View 'X' applied. » (+ éléments ignorés).
- **Sources** : Smx_Views.bas, Dom_Views.bas.

### F-SMX-17 — Gérer les vues (« Manage Views... »)
- **Déclencheur** : menu View > Manage Views... ; clic droit cellule > View > Manage Views... ; clic droit en-tête > Manage Views... (`Smx_VwManage`).
- **Ce que fait l'utilisateur** : dans la fenêtre « Schedule Views » (colonnes View, Active, Mode, Hidden Stages, Updated On ; ligne Standard en tête) : Apply, Save View, Add, Edit (renommer, fenêtre « Rename View »), Delete.
- **Résultat** : vues appliquées, remplacées, créées, renommées ou supprimées pour la feuille ; supprimer la vue active ramène la feuille à Standard.
- **Sources** : Smx_ViewManager.bas, Smx_Views.bas.

### F-SMX-18 — Filtrer la grille
- **Déclencheur** : flèches d'en-tête (filtre automatique d'Excel posé sur la ligne 4).
- **Ce que fait l'utilisateur** : filtre par valeur, date, couleur.
- **Résultat** : lignes masquées ; le filtre survit aux redessins quand c'est possible (R-SMX-40) ; les lignes masquées sont exclues de la saisie, du collage, de Delete et de Mass Update.
- **Sources** : Smx_View.bas, Dom_GridKeep.bas, Smx_Paste.bas, 04-sop-schedule.md.

### F-SMX-19 — Figer / libérer les volets
- **Déclencheur** : clic droit en-tête > Freeze Panes Here (si rien n'est figé) ou Unfreeze Panes (si figé).
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : lignes 1 à 4 et colonnes jusqu'à celle cliquée figées, ou tout libéré ; le figeage par défaut n'est plus jamais réappliqué ensuite ; la feuille est rafraîchie (marque « (modified) »).
- **Sources** : Smx_HeaderMenu.bas, Dom_HeaderMenu.bas, Smx_Style.bas.

### F-SMX-20 — Saisir dans une cellule d'activité (vues Dates et Next Deadline)
- **Déclencheur** : frappe ou collage dans une cellule d'une colonne d'activité.
- **Ce que fait l'utilisateur** : tape une date (`yyyy-mm-dd` ou `dd-mm-yyyy`), un statut d'activité, ou vide la cellule.
- **Résultat** : date prévue modifiée, statut appliqué, date effacée, ou activité créée si la cellule était vide ; une seule sauvegarde et un seul redessin par geste.
- **Sources** : Smx_Edit.bas, Smx_Write.bas, Smx_Logic.bas.

### F-SMX-21 — Saisir un commentaire (vue Comments)
- **Déclencheur** : frappe ou collage dans une cellule d'activité ou de tâche en vue Comments.
- **Ce que fait l'utilisateur** : tape le texte ; vider la cellule (ou taper « (no comment) ») efface le commentaire.
- **Résultat** : `Comments` de l'activité ou de la tâche mis à jour.
- **Sources** : Smx_Edit.bas, Smx_Write.bas.

### F-SMX-22 — Saisir un Lead Time (vue Lead Time)
- **Déclencheur** : frappe ou collage dans une cellule d'activité en vue Lead Time.
- **Ce que fait l'utilisateur** : tape un nombre entier de jours calendaires ≥ 0, ou vide la cellule.
- **Résultat** : `Lead Time` de l'activité écrit ou effacé (retour au défaut du type) ; aucune date recalculée ; barre d'état « Lead time updated: run Schedule > Dates > Update Line or Update All (View > Dates) to recalculate the forecast dates. »
- **Sources** : Smx_LeadTime.bas, Smx_Write.bas, Smx_Logic.bas.

### F-SMX-23 — Saisir un Forecasted Cost (vue Forecasted Cost)
- **Déclencheur** : frappe ou collage dans une cellule d'activité en vue Forecasted Cost.
- **Ce que fait l'utilisateur** : tape un montant ≥ 0 (vide = 0).
- **Résultat** : le Forecasted Cost de l'activité est écrit comme le ferait son formulaire ; geste tout ou rien ; plusieurs activités → confirmation ; barre d'état « Forecasted Cost updated. » / « Forecasted Cost of N activities updated. »
- **Sources** : Smx_CostView.bas, Dom_CostView.bas.

### F-SMX-24 — Ajuster l'étalement ou ouvrir l'activité depuis une cellule de coût verrouillée
- **Déclencheur** : saisie refusée sur une cellule de coût verrouillée (manuel, clôturée, convertie).
- **Ce que fait l'utilisateur** : répond Oui à « Adjust the spread? » / « Open the activity? » (ou aux variantes nommant la cellule).
- **Résultat** : fenêtre Spread (étalement manuel) ouverte avec le montant tapé comme Total, ou formulaire de l'activité ouvert ; une entrée Undo.
- **Sources** : Smx_CostView.bas, Dom_CostView.bas.

### F-SMX-25 — Saisir dans une cellule de tâche (mode Tasks)
- **Déclencheur** : frappe ou collage dans une colonne de tâche.
- **Ce que fait l'utilisateur** : tape date, statut, vide ; ou un commentaire en vue Comments.
- **Résultat** : tâche mise à jour ou créée (statut Open, titre = titre de la colonne) si l'activité existe.
- **Sources** : Smx_Edit.bas, Smx_Write.bas.

### F-SMX-26 — Saisir dans une colonne fixe
- **Déclencheur** : frappe ou collage dans une colonne fixe éditable.
- **Ce que fait l'utilisateur** : tape la valeur.
- **Résultat** : la valeur est validée selon le genre de la colonne puis écrite dans l'enregistrement propriétaire (projet, part, PN Level, fournisseur, ligne de sourcing) ; toutes les lignes montrant cet enregistrement sont redessinées ; les colonnes en lecture seule refusent avec un message indiquant où modifier.
- **Sources** : Smx_Edit.bas, Smx_Fields.bas, Smx_Logic.bas.

### F-SMX-27 — Coller un bloc
- **Déclencheur** : Ctrl+V / clic droit > Paste sur le corps de la grille.
- **Ce que fait l'utilisateur** : colle une plage (au plus 2 000 cellules).
- **Résultat** : seules les valeurs sont retenues (formats de la grille remis, règles de couleur réappliquées) ; les valeurs tombant sur des lignes masquées sont abandonnées ; un commit, un redessin, refus regroupés.
- **Sources** : Smx_Paste.bas, Smx_Edit.bas, Dom_GridKeep.bas.

### F-SMX-28 — Touche Delete : effacer des dates, supprimer des activités ou des tâches
- **Déclencheur** : Delete sur une ou plusieurs cellules.
- **Ce que fait l'utilisateur** : sélectionne puis appuie sur Delete ; répond aux questions.
- **Résultat** : cellule montrant une date → date effacée ; cellule montrant un état (Missing, Completed, Cancelled) → l'activité (ou la tâche) elle-même est supprimée (suppression logique, restaurable par Setup > Restore Deleted...) après confirmation ; colonnes fixes vidées.
- **Sources** : Smx_Delete.bas, Smx_Logic.bas, Smx_Edit.bas.

### F-SMX-29 — Mass Update...
- **Déclencheur** : Schedule > Mass Update... ; clic droit cellule > Mass Update... (`Sch_MassUpdate`).
- **Ce que fait l'utilisateur** : sélectionne des cellules d'un seul genre (colonnes fixes ou lignes entières = PN Levels ; cellules d'activité ; cellules de tâche), coche les champs à changer dans le formulaire « Mass Update », saisit les valeurs, confirme.
- **Résultat** : chaque champ coché est écrit sur tous les enregistrements sélectionnés en un seul geste ; barre d'état « N … updated (M values written[, K activities created]). »
- **Sources** : Smx_MassUpdate.bas, Smx_MassPlan.bas.

### F-SMX-30 — Double-clic sur une cellule
- **Déclencheur** : double-clic dans le corps.
- **Ce que fait l'utilisateur** : double-clique une cellule d'activité, de tâche ou de total.
- **Résultat** : formulaire Edit Activity / New Activity (type, projet, part pré-remplis) / Edit Task / Add Task (titre pré-rempli) ; sur Total : rien, note de barre d'état ; colonnes fixes et en-têtes : comportement Excel.
- **Sources** : Smx_Menu.bas.

### F-SMX-31 — Menu contextuel d'une cellule
- **Déclencheur** : clic droit dans le corps de la matrice.
- **Ce que fait l'utilisateur** : choisit une entrée (liste complète en R-SMX-86).
- **Résultat** : actions rapides, sous-menus Activity, Task, PN Level, Part, Project, Baseline, Documents, Dates, View, Lists, puis Mass Update..., Refresh Schedule, Copy, Paste, Undo ….
- **Sources** : Smx_Menu.bas, Smx_MenuSpec.bas.

### F-SMX-32 — Menu contextuel d'un en-tête
- **Déclencheur** : clic droit sur les lignes 2 à 4 (en-tête de colonne, bande de stage, bande de type).
- **Ce que fait l'utilisateur** : choisit une entrée (liste complète en R-SMX-88).
- **Résultat** : groupes Column, Activity, Appearance, View, puis Undo … ; le menu d'Excel est annulé ; le titre, « Last refreshed » et les cellules hors matrice gardent le menu d'Excel.
- **Sources** : Smx_HeaderMenu.bas, Dom_HeaderMenu.bas.

### F-SMX-33 — Ajouter une activité depuis l'en-tête (« Add Activity... »)
- **Déclencheur** : clic droit en-tête d'activité ou de tâche > Add Activity... (`Smx_HdrAddActivity`).
- **Ce que fait l'utilisateur** : sélectionne d'abord une cellule de la ligne voulue, puis clic droit sur l'en-tête.
- **Résultat** : PN Level Schedule → l'assistant Add Parts Activities s'ouvre, le type de la colonne et le PN Level sélectionné cochés ; Project Schedule → formulaire d'activité sur le projet sélectionné, type fixé.
- **Sources** : Smx_HeaderMenu.bas, Dom_HeaderMenu.bas (dépendances : Sch_Batch, Sch_ActivityForm).

### F-SMX-34 — Ajouter une tâche depuis l'en-tête (« Add Task... »)
- **Déclencheur** : clic droit en-tête d'activité ou de tâche > Add Task... (`Smx_HdrAddTask`).
- **Ce que fait l'utilisateur** : a sélectionné auparavant une ligne qui porte l'activité de la colonne.
- **Résultat** : formulaire de tâche sur cette activité, titre de la colonne de tâche pré-rempli.
- **Sources** : Smx_HeaderMenu.bas (dépendance : Sch_Tasks.AddTaskDialog).

### F-SMX-35 — Changer le stage d'un type (« Change Stage... »)
- **Déclencheur** : clic droit en-tête d'activité ou de tâche > Change Stage... (`Smx_HdrChangeStage`).
- **Ce que fait l'utilisateur** : modifie le type dans son formulaire (liste Activity Types).
- **Résultat** : stage du type changé, matrice redessinée. Type disparu : « The activity type '<name>' is no longer in Activity Types: refresh the Schedule. »
- **Sources** : Smx_HeaderMenu.bas (dépendance : Ref_ListView).

### F-SMX-36 — Changer une couleur d'en-tête (« Change Color... »)
- **Déclencheur** : clic droit en-tête > Change Color... (`Smx_HdrChangeColor`).
- **Ce que fait l'utilisateur** : colonne fixe → fenêtre Schedule Colors positionnée sur la famille ; en-tête d'activité, de tâche ou bande de stage → fenêtre Project Stages positionnée sur le stage.
- **Résultat** : couleur de famille ou de stage changée, matrice redessinée. Sans stage : « This activity type has no stage: choose one with Change Stage... first. »
- **Sources** : Smx_HeaderMenu.bas (dépendances : Set_ChooseScheduleColors, Ref_ManageStages).

### F-SMX-37 — Annuler le dernier changement (Undo)
- **Déclencheur** : Schedule > Update > Undo ; Ctrl+Z sur une feuille Schedule ; dernière entrée « Undo … » des deux menus contextuels.
- **Ce que fait l'utilisateur** : annule jusqu'aux dix derniers changements, dans l'ordre inverse.
- **Résultat** : valeurs d'avant remises en une sauvegarde, feuille redessinée, « Undone: … » en barre d'état.
- **Sources** : Smx_Edit.bas, Smx_CostView.bas, Smx_Menu.bas, 04-sop-schedule.md (dépendance : App_Undo / Dom_Undo).

### F-SMX-38 — Lire les couleurs d'état et d'échéance
- **Déclencheur** : affichage.
- **Ce que fait l'utilisateur** : lit bleu = Completed, gris = Cancelled, ambre = Missing, rouge = date passée, jaune = dans les 14 jours, blanc sinon.
- **Résultat** : repérage visuel des retards et échéances proches.
- **Sources** : Smx_View.bas, Smx_Style.bas.

### F-SMX-39 — Utiliser la zone libre à droite de la table
- **Déclencheur** : l'utilisateur écrit à droite de la matrice (une colonne vide puis la zone libre).
- **Ce que fait l'utilisateur** : y met notes, formules, formats.
- **Résultat** : rien n'y est jamais écrit, effacé ni formaté par un redessin ; la zone glisse avec la table quand celle-ci change de largeur ; mention en ligne 1 « Free area: your notes and calculations, kept by every refresh; it moves with the table ».
- **Sources** : Dom_FreeZone.bas, Smx_Model.bas.

### F-SMX-40 — Travailler en lecture seule
- **Déclencheur** : classeur ouvert en lecture seule (raison donnée par le magasin de données).
- **Ce que fait l'utilisateur** : consulte, applique des vues, change de mode, fige les volets.
- **Résultat** : toute écriture est refusée avant d'écrire ; les entrées de menu marquées « écrit » sont grisées sous une ligne « Read-only: <raison> ».
- **Sources** : Smx_Edit.bas, Smx_MassUpdate.bas, Smx_HeaderMenu.bas, Smx_Menu.bas, Smx_Views.bas.

### F-SMX-41 — Créer des activités en lot (règles de l'assistant Add Parts Activities)
- **Déclencheur** : clic droit cellule > Activity > Add Parts Activities... ; Add Activity... d'un en-tête de la PN Level Schedule.
- **Ce que fait l'utilisateur** : choisit des PN Levels (étape 1), des Activity Types et des valeurs (étape 2), révise (étape 3), puis « Create N Activities ».
- **Résultat** : une activité par couple PN Level × type marqué New ou New (edited) ; les existantes sont ignorées, les refusées bloquent la création. Seules les règles pures et les textes (Dom_Batch) sont dans ce périmètre.
- **Sources** : Dom_Batch.bas (dépendance : Sch_Batch, Frm_BatchWizard — autre sous-système).

### F-SMX-42 — Filtres des feuilles Agenda et Milestones (règles pures)
- **Déclencheur** : Agenda Filters... ; Milestones > View > Milestone Filters....
- **Ce que fait l'utilisateur** : règle « Weeks shown » (Agenda) ; « Show » et « Project » (Milestones).
- **Résultat** : lignes filtrées et ligne en lecture seule rappelant les filtres. Seules les règles pures (Dom_ViewFilters) sont dans ce périmètre ; ce ne sont PAS des filtres de la Schedule Matrix.
- **Sources** : Dom_ViewFilters.bas (dépendance : Agd_Filters, Gat_Filters — autres sous-systèmes).

## 2. Règles et logique métier

### R-SMX-01 — Deux feuilles, une même grille
Deux feuilles : « Project Schedule » (id 1, lignes = projets, tag PROJECT) et « PN Level Schedule » (id 2, lignes = PN Levels, tag PART). Disposition : ligne 1 titre = nom de la feuille ; ligne 2 « Last refreshed: » (col. A), horodatage `yyyy-mm-dd hh:mm`, libellé d'information (3 colonnes réservées) ; ligne 3 bandes ; ligne 4 en-têtes ; ligne 5+ corps. Les modes d'affichage (R-SMX-26) sont COMMUNS aux deux feuilles ; colonnes fixes, stages cachés et vue active sont PROPRES à chaque feuille.
**Sources** : Smx_View.bas : constantes, Render ; Smx_Logic.bas : FixedColumnsKey.

### R-SMX-02 — Lignes de la PN Level Schedule
Une ligne par ligne de `tb_transition` dont `Project Number` ET `Part Number` sont non vides. Clé = NormalizeCode(projet) | NormalizeCode(part) ; doublon de clé : la première ligne gagne, les suivantes sont écartées. Ordre : groupé par projet dans l'ordre de première apparition du projet dans `tb_transition`, puis ordre de la table. Identifiant de groupe de la ligne = `Transition ID`. Pas de ligne d'en-tête de projet.
**Sources** : Smx_ModelRows.bas.

### R-SMX-03 — Lignes de la Project Schedule
D'abord les projets ayant au moins une transition (ordre de première apparition dans `tb_transition`), puis les projets de `tb_projects` sans transition dont `Project Status` est « ouvert » (tout sauf COMPLETED / CANCELLED ; vide = ouvert), dans l'ordre de `tb_projects`. Clé « PROJECT| » ; identifiant de groupe = `Project ID`. Un projet clos sans transition n'a donc pas de ligne.
**Sources** : Smx_ModelRows.bas.

### R-SMX-04 — Enregistrements supprimés
Les lignes supprimées logiquement (projets, PN Levels, activités, tâches ; Dat_Deleted) ne sont jamais montrées ; les tâches d'une activité cachée sont exclues. Dépendance : Dat_Deleted.
**Sources** : Smx_Model.bas, Smx_ModelRows.bas, Smx_Index.bas.

### R-SMX-05 — Placement des activités et activités sans ligne
Une activité est placée sur la ligne de son `Project Number` (+ `Part Number` sur la PN Level Schedule) et dans la colonne de son `Activity Type`. Pour un même couple (ligne, type), la première activité rencontrée gagne. Les activités sans ligne sur aucune des deux feuilles (type de niveau part sans transition correspondante ; type PROJECT portant un Part Number) sont comptées et journalisées WARN une fois par valeur du compteur ; elles n'apparaissent pas.
**Sources** : Smx_Model.bas : FillActivityCells.

### R-SMX-06 — Résolution du choix de colonnes fixes
Entrée : texte du réglage (codes joints par « | »), vide = défaut. Algorithme (ResolveLayout) : les codes inconnus, répétés ou non offerts par la feuille sont ignorés ; les colonnes clés manquantes sont remises en tête, dans l'ordre du catalogue ; l'ordre stocké est l'ordre d'affichage. Un choix égal au défaut est stocké vide.
**Sources** : Smx_Logic.bas : ResolveLayout, LayoutCodes, DefaultLayoutCodes ; Smx_Menu.bas : ChooseColumns.

### R-SMX-07 — Colonnes offertes et colonnes clés par feuille
Project Schedule : offre les colonnes de famille PROJECT + `STEP`. PN Level Schedule : offre tout le catalogue sauf `PSTEP`. Colonne clé (flag K) offerte par la feuille = toujours affichée, non masquable : `PN` sur la Project Schedule ; `PN` et `PART` sur la PN Level Schedule.
**Sources** : Smx_Logic.bas : CatalogueInView, CatalogueIsKeyIn.

### R-SMX-08 — Choix par défaut des colonnes fixes
Project Schedule : colonnes offertes non marquées H → PN, PNAME, P.MAM, P.BCM, P.ECAR, PIO (six). PN Level Schedule : des colonnes de famille PROJECT, seule la clé (PN) ; des autres familles, celles non marquées H → PN, T.NNPO, T.DVPM, T.SPACE, PART, PDESC, T.ENGINE, T.PPAP (huit, ordre du catalogue). `STEP` est masquée par défaut. DÉSACCORD documentaire : le README du dossier donne un défaut plus ancien (Project Number, Project Name, Project IO Number, Current Step / Project Number + Project Name) ; le code (V-248, V-261) et le SOP font foi.
**Sources** : Smx_Logic.bas : CatalogueShownByDefaultIn ; Smx_Columns.bas.

### R-SMX-09 — Colonnes d'activité
Une colonne par type d'activité RENCONTRÉ dans `tb_activities` (un type sans aucune activité n'a pas de colonne ; le drapeau `Is Active` du type ne filtre pas). Feuille : `Level` = PROJECT → Project Schedule ; toute autre valeur, y compris un type inconnu de `tb_activity_types` → PN Level Schedule. Ordre : `Sort Order` numérique du type (vide ou type inconnu = 1E+300, donc en dernier), égalité départagée par le nom. Libellé d'en-tête = première graphie rencontrée du nom du type.
**Sources** : Smx_Model.bas : LayColumns ; Smx_Index.bas : TypeIndexes, TypeInView, SortedTypeKeys.

### R-SMX-10 — Stages cachés
Un stage caché (liste de `Stage ID` par feuille) retire du dessin toutes les colonnes des types de ce stage (ce n'est pas un masquage Excel). Un type sans stage (vide, « NONE », id inconnu) n'est jamais caché. Un `Stage ID` qui n'existe plus est ignoré. Les types cachés comptent toujours pour Current Step (R-SMX-28) et pour le total de ligne (R-SMX-24).
**Sources** : Smx_Index.bas : ShownTypeOrder ; Dom_Views.bas : TypeHidden ; Smx_Views.bas.

### R-SMX-11 — Colonnes de tâche (mode Tasks)
Pour chaque type : d'abord ses colonnes de tâche, puis sa colonne d'activité. Titres = union (insensible à la casse, première graphie) des `Title` des tâches des activités de ce type placées sur la feuille. Ordre : d'abord l'ordre du `Task Template` du type (titres séparés par « | »), puis l'ordre de rencontre. En-tête = « Task » + saut de ligne + titre. Cellule = première tâche portant ce titre pour l'activité de la ligne.
**Sources** : Smx_Model.bas : LayColumns, FillTaskCells ; Smx_Index.bas.

### R-SMX-12 — Colonne de total
En vue Forecasted Cost uniquement, une colonne est ajoutée après toutes les colonnes d'activité et de tâche, en-tête « Total Forecasted Cost » (kind COL_TOTAL). Zéro colonne dans toute autre vue.
**Sources** : Smx_CostView.bas : TotalColumns ; Dom_CostView.bas : TOTAL_HEADER.

### R-SMX-13 — Troncature par la zone libre
Largeur d'un type = 1 + nombre de ses colonnes de tâche. On affiche, dans l'ordre, les types tant que colonnes fixes + cumul ≤ limite de table ; le premier type qui ne tient pas et TOUS les suivants sont omis (jamais de type coupé). Limite = colonnes de la feuille − 2, ou colonnes − 1 − (dernière colonne occupée de la zone libre − colonne de séparation) si la zone libre contient des valeurs ; jamais < 3. Types omis → note en ligne d'information : « N activity type(s) not shown: the free area right of the table leaves no more room in the sheet (clear its last columns) ».
**Sources** : Dom_FreeZone.bas : TypesThatFit, TableLimit, CutNote ; Smx_Model.bas.

### R-SMX-14 — En-têtes et bandes
Hors mode Tasks : ligne 3 = nom du stage, une fois par série de colonnes voisines du même stage ; « (no stage) » sans stage. En mode Tasks : ligne 3 = bande du nom du type au-dessus de ses colonnes de tâche et de sa propre colonne ; la bande de stage passe en ligne 2, à droite de la ligne d'information (colonne > 3 et > nombre de colonnes fixes). Libellé de stage = `Stage Name` sans son numéro d'ordre. Les bandes sont centrées sur la sélection, jamais fusionnées.
**Sources** : Smx_Model.bas ; Smx_Index.bas : StageLabelsById ; Smx_Style.bas : StyleGroups, StyleStageBands.

### R-SMX-15 — Redessin complet ou patch de lignes
Signature du modèle = id de feuille / mode / mode Tasks / clé des couleurs + en-têtes et bandes + clés de lignes. Signature changée → redessin complet ; sinon seules les lignes dont une valeur a changé sont réécrites (en vue Forecasted Cost, aussi celles dont l'état d'une cellule a changé sans que la valeur bouge). Tables surveillées : `tb_projects`, `tb_parts`, `tb_suppliers`, `tb_transition`, `tb_activities`, `tb_tasks`, `tb_activity_types`, `tb_project_stages`, `tb_sourcing`, `tb_part_demand` ; en vue Forecasted Cost s'ajoutent les sources de prévision (devises, étalements manuels) et la devise par défaut.
**Sources** : Smx_Model.bas ; Smx_View.bas : Render, Resync ; Smx_CostView.bas : SourcesStamp, AddStateRows.

### R-SMX-16 — Modèle périmé au moment d'un geste
Avant un double-clic, un clic droit, Mass Update ou une action de menu d'en-tête, on vérifie que le modèle décrit encore le classeur. Sinon la feuille est redessinée, le geste annulé et l'utilisateur prévenu : « The Schedule was out of date and has been refreshed: double-click the cell again. » / « …right-click the cell again. » / « …right-click the header again. » / (Mass Update) « The Schedule was out of date and has been refreshed. Nothing was changed: select the cells again, then Mass Update... ». Lignes qui ne correspondent plus aux PN Levels : « The rows of the Schedule no longer matched its PN Levels (a row inserted, deleted, moved or sorted): the matrix has been redrawn, <again>. » Exception : pendant un copier en attente de coller, une feuille périmée n'est pas réécrite (cela annulerait la copie).
**Sources** : Smx_Menu.bas : ModelFor ; Smx_HeaderMenu.bas : ModelReady ; Smx_MassUpdate.bas.

### R-SMX-17 — Familles de statut
COMPLETED ou COMPLETE → famille « Completed » ; CANCELLED ou CANCELED → famille « Cancelled » ; statut « fermant » = l'une des deux. Statuts d'activité et de tâche acceptés (dépendance Sch_Data.StatusList) : OPEN, IN PROGRESS, BLOCKED, COMPLETED, CANCELLED.
**Sources** : Smx_Logic.bas : ClosedFamily, IsClosingStatus.

### R-SMX-18 — Cellule d'activité en vue Dates
Pas d'activité → cellule vide. Activité fermée → mot d'état « Completed » ou « Cancelled ». Sinon `Forecasted Completion Date` (jour entier). Sinon « Missing ».
**Sources** : Smx_Logic.bas : ActivityCellValue.

### R-SMX-19 — Cellule d'activité en vue Next Deadline
Pour une activité ouverte : valeur = la plus ancienne entre (a) la date prévue de l'activité et (b) la `Forecast Date` la plus proche parmi ses tâches en cours datées. La tâche « possède » la date quand elle a une date et l'activité aucune, ou quand la date de tâche est STRICTEMENT antérieure (égalité → l'activité). Activité fermée → mot d'état. Vue jamais servie avec le mode Tasks.
**Sources** : Smx_Logic.bas : CombineDeadline ; Smx_Model.bas.

### R-SMX-20 — Cellule en vue Comments
Activité ou tâche : son `Comments`, ou « (no comment) » si vide. Pas d'enregistrement → vide. Les cellules d'enregistrements fermés sont peintes directement en bleu / gris (l'état n'est pas lisible dans la valeur). Taper « (no comment) » équivaut à un commentaire vide.
**Sources** : Smx_Logic.bas : CommentCellValue, CommentFromCell ; Smx_View.bas : StyleBody.

### R-SMX-21 — Cellule en vue Lead Time
`Lead Time` propre lisible (entier 0..36500) → ce nombre. Valeur propre non vide mais illisible → montrée telle quelle (texte). Valeur propre vide → `Default Lead Time` du type s'il est lisible, affiché en gris italique (#595959 ; une cellule fermée garde ses couleurs d'état, en italique). Sinon vide. Cellules de tâche vides. Type retenu pour le défaut : première ligne de `tb_activity_types` portant ce nom.
**Sources** : Smx_Logic.bas : LeadTimeCellValue, IsDefaultLeadTime ; Smx_LeadTime.bas : StyleDefaults, DefaultsByType.

### R-SMX-22 — Cellule en vue Forecasted Cost : valeur
Valeur = somme des lignes FORECAST de l'activité dans le budget de son projet, exprimée dans la devise du projet (devise propre du projet, sinon devise par défaut), arrondie au cent (nombre). Activité exclue du budget faute de taux de change → texte « no rate (<DEVISE>) » à la place du montant. Pas d'activité → vide. Cellules de tâche vides. Dépendances : Dat_Forecast (ProjectEntries, ActivityTotal, CostOf), Dat_Currencies.
**Sources** : Smx_CostView.bas : CellValue, ProjectTotals, NoRateOf ; Dom_CostView.bas : CellValue.

### R-SMX-23 — État d'une cellule de coût et note
État, par priorité : (1) CONVERTED si la devise de l'activité (propre, sinon celle du projet) ≠ devise du projet ; (2) CLOSED si l'activité est Completed / Cancelled ; (3) MANUAL si `Spread Mode` = MANUAL ; (4) EDITABLE. Seule une cellule EDITABLE accepte un montant. Note sous le montant (seconde ligne via le format numérique, la valeur reste un nombre) : CONVERTED → « (USD) » ou « (USD, Completed) » ; CLOSED → « (Completed) » / « (Cancelled) » ; aucune note sur « no rate ». Ligne portant une note : hauteur doublée.
**Sources** : Dom_CostView.bas : CellState, CellNote, NoteFormat ; Smx_CostView.bas : StateOf, StyleCells.

### R-SMX-24 — Total de ligne (Total Forecasted Cost)
Somme, au cent, des montants montrés par TOUTES les activités placées sur la ligne, que leur colonne soit affichée ou non (stage caché, type coupé par la zone libre). Un « no rate » est exclu de la somme et compté ; note sous le total « (no rate: N) ». Ligne sans activité → vide. Cellule grise, gras, jamais saisissable.
**Sources** : Smx_CostView.bas : FillTotals, AddToTotal, TotalKey ; Dom_CostView.bas : AddToTotal, TotalValue, TotalNote.

### R-SMX-25 — Cellule de tâche
Vues Dates : tâche fermée → mot d'état ; sinon `Forecast Date` ; sinon « Missing » ; pas de tâche → vide. Vue Comments : commentaire ou « (no comment) ». Vues Lead Time et Forecasted Cost : toujours vide.
**Sources** : Smx_Model.bas : FillTaskCells ; Smx_Logic.bas.

### R-SMX-26 — Priorité des modes et libellés
Cinq réglages booléens. Mode servi : Comments > Lead Time > Forecasted Cost > Next Deadline (seulement si Tasks est coupé) > Dates. Libellé du bouton de ruban : « Showing: Dates | Next Deadline | Comments | Lead Time | Forecasted Cost » + « + Tasks ». Libellé de la ligne d'information (ModeLabel) : « Showing: Next Deadline date », « Showing: Comments », « Showing: Lead Time », « Showing: Forecasted Cost », « Showing: Dates » seulement avec Tasks, suffixe « + Tasks » ; en mode Tasks le préfixe « Showing: » est retiré. Texte de mode d'une vue enregistrée : « Dates », « Next Deadline », « Comments », « Lead Time », « Forecasted Cost », + « + Tasks » (jamais avec Next Deadline).
**Sources** : Smx_Logic.bas : ServedViewMode, ModeLabel ; Smx_Menu.bas : Smx_RibbonLabel ; Dom_Views.bas : ModeText.

### R-SMX-27 — Écritures de réglages par commande de mode
Dates : Comments=False, Deadline=False, LeadTime=False, ForecastCost=False. Next Deadline : Comments=False, Deadline=True, LeadTime=False, ForecastCost=False, et si Tasks=True → Tasks=False + avertissement. Comments : Comments=True, LeadTime=False, ForecastCost=False (Deadline inchangé). Lead Time : Comments=False, Deadline=False, LeadTime=True, ForecastCost=False. Forecasted Cost : Comments=False, Deadline=False, LeadTime=False, ForecastCost=True. Tasks : inverse le booléen. Puis redessin complet de la feuille affichée.
**Sources** : Smx_Menu.bas : Smx_OnRibbon.

### R-SMX-28 — Current Step (colonne STEP)
Ligne PN Level : `Status` de la transition completed → « Completed » ; cancelled → « Cancelled » ; sinon libellé « <stage> - <type> » de l'activité OUVERTE de la ligne dont le type a le plus petit `Sort Order` (première rencontrée en cas d'égalité) ; toutes fermées → « All steps closed » ; aucune activité → vide. Ligne projet : même règle sans le test de statut. Les types de stages cachés comptent.
**Sources** : Smx_Logic.bas : CurrentStep, ActivityHeader ; Smx_Model.bas.

### R-SMX-29 — Project Status (Current Step) (colonne PSTEP)
« <PROJECT STATUS> (<step>) » ; statut seul si pas d'étape ; étape seule si pas de statut. Offerte uniquement sur la Project Schedule. Lecture seule.
**Sources** : Smx_Logic.bas ; Smx_Model.bas.

### R-SMX-30 — Other Current Suppliers (colonne OCS)
Nombre de lignes de sourcing de rôle CURRENT de la transition − 1 ; affiché seulement si > 0.
**Sources** : Smx_Index.bas ; Smx_Logic.bas.

### R-SMX-31 — Colonnes recherchées en lecture seule
`T.UPRICE`, `T.TOOLING`, `T.RM` : `Unit Cost`, `Tooling Cost`, `Raw Material` de la PREMIÈRE ligne `tb_sourcing` de rôle FUTURE de la transition (ordre de la table). `T.DEMAND` : `Quantity` de la première ligne `tb_part_demand` du `Part ID` pour l'année civile courante (Year(aujourd'hui)).
**Sources** : Smx_Index.bas ; Smx_Logic.bas : ensemble LOOKED_UP.

### R-SMX-32 — Colonnes importées ECE
`T.EQNEW`, `T.EQOLD`, `T.ECR`, `T.ENEWPN`, `T.ECONS`, `T.ECECOM`, `P.ECECOM` sont en lecture seule (alimentées par l'import ECE). Les commentaires ECE (`T.ECECOM`, `P.ECECOM`) sont ramenés sur une ligne, sauts de ligne remplacés par « | », coupés à 255 caractères (252 + « ... »).
**Sources** : Smx_Logic.bas ; Smx_Columns.bas.

### R-SMX-33 — Fournisseurs affichés
Nom, pays et commentaires du fournisseur actuel / futur : recherchés dans `tb_suppliers` par `PN current supplier code` / `PN future Supplier code` de la transition ; le nom retombe sur la copie portée par la transition si le fournisseur est introuvable. `PNAME` retombe sur la copie `Project Name` de la transition si le projet manque dans `tb_projects`.
**Sources** : Smx_Model.bas ; Smx_Index.bas.

### R-SMX-34 — Formats et largeurs
Formats : colonnes fixes date `yyyy-mm-dd`, nombre `General`, texte `@` ; cellules d'activité / tâche `yyyy-mm-dd` (Dates, Next Deadline), `@` (Comments), `0` (Lead Time), `#,##0.00;[Red]-#,##0.00` (Forecasted Cost). Largeurs : activité 15 (30 en Comments), tâche 12 (30 en Comments), PN / PART 16, PNAME / ASNAME / FSNAME 24, STEP 30, en-tête finissant par « COMMENTS » 32, par « DESCRIPTION » 28, sinon 18.
**Sources** : Smx_View.bas ; Smx_Style.bas ; Dom_CostView.bas : COST_FORMAT.

### R-SMX-35 — Couleurs d'état et d'échéance
Règles appliquées aux seules cellules d'activité et de tâche, dans cet ordre, la première vraie arrête : (1) « Completed » fond #C0E6F5 texte #153D64 ; (2) « Cancelled » fond #D9D9D9 texte #595959 ; (3) « Missing » fond #FAEABE texte #BE5014 ; (4) « (no comment) » texte #595959 italique ; (5) date < aujourd'hui : fond #FFCDCE texte #9E0000 ; (6) aujourd'hui ≤ date ≤ aujourd'hui + 14 : fond #FFFFCC texte #706D00. Les règles (5) et (6) ne s'appliquent pas en vues Lead Time et Forecasted Cost. « Aujourd'hui » = le repère du jour (R-SMX-38), pas l'horloge.
**Sources** : Smx_View.bas : AddRules.

### R-SMX-36 — Couleurs et style des en-têtes
Police Aptos ; titre 16 pt gras bleu marine #1F2D3D, hauteur 26 ; ligne d'information 9 pt, hauteur 16 (20 en mode Tasks), gris #5C666A ; ligne de bandes hauteur 6 (simple séparation) / 20 / 28 (Tasks) ; ligne d'en-têtes 42 (58 en Tasks), blanc gras centré avec retour à la ligne. Fond d'un en-tête de colonne fixe = couleur de sa famille. Fond d'un en-tête d'activité = couleur du stage (`tb_project_stages.Color`, « #RRGGBB »), texte blanc ou marine selon le contraste ; marine si pas de stage. En-tête de tâche : fond #CBD5E1, texte marine non gras ; corps des colonnes de tâche teinté #F1F5F9. Bordure des bandes #BEC3C8 ; groupes Tasks encadrés à gauche et à droite d'un trait marine moyen. Corps centré verticalement, cellules d'activité centrées ; en Comments : retour à la ligne, aligné haut-gauche, lignes auto-ajustées.
**Sources** : Smx_Style.bas ; Smx_View.bas ; Smx_Logic.bas : FamilyColor.

### R-SMX-37 — Familles de colonnes fixes
Familles : PROJECT → libellé « Project » ; PART → « Part » ; TRANSITION → libellé « Transition », légende « PN Level » ; ACTUAL_SUPPLIER et FUTURE_SUPPLIER → « Supplier » ; DERIVED → « Computed ». Rang 1 à 5 (ordre des groupes dans la fenêtre de colonnes). Couleur d'en-tête par famille, défaut identique #305496 ; toute famille inconnue prend la couleur « Computed ».
**Sources** : Smx_Logic.bas : FamilyLabel, FamilyCaption, FamilyRank, FamilyColor.

### R-SMX-38 — Repère du jour (today marker)
Un nom de classeur visible `Tracker_ScheduleToday` contient le numéro de série du jour ; il est réécrit à chaque rafraîchissement et vérifié à l'ouverture, à l'activation et à la sélection (une fois par jour et par classeur ; reporté tant que des cellules sont en cours de copie). Les règles de couleur comparent les dates à ce nom : au changement de jour, les couleurs basculent dès que le nom est remis à jour, sans redessin.
**Sources** : Smx_Today.bas ; Dom_GridKeep.bas : DayFormula, DayMoved.

### R-SMX-39 — Figeage par défaut
Une seule fois dans la vie de la feuille (et de nouveau après application de Standard) : 4 lignes d'en-tête + colonnes fixes figées ; les colonnes ne sont PAS figées si elles laisseraient moins de la moitié de la fenêtre défilable (seuil 0.5). Un figeage posé par l'utilisateur (ou Freeze Panes Here / Unfreeze Panes) n'est jamais écrasé.
**Sources** : Smx_Style.bas : ColumnsFit, MIN_SCROLLABLE_SHARE ; Smx_HeaderMenu.bas.

### R-SMX-40 — Filtre conservé au redessin
Filtre automatique posé sur la ligne 4. À un redessin complet, chaque critère est remis sur la colonne qui porte le MÊME en-tête (jamais par position ; en-tête en double → seulement si les en-têtes sont exactement les mêmes qu'avant), à condition que la colonne montre toujours le même genre de chose (famille de format : text, date, amount, number). Opérateurs remis : critère seul, AND, OR, liste de valeurs, couleur de cellule, couleur de police, filtre dynamique, sans remplissage, police automatique ; Top 10 et icônes non remis. Une comparaison de date est remise sous forme de numéro de série (indépendant des paramètres régionaux). Un critère par jours / mois / années cochés n'est pas lisible et est perdu. Critères perdus → barre d'état « The filter on 'X' was removed when the <sheet> was redrawn: set it again if you need it. » (pluriel : « The filters on 'X', 'Y', 'Z' and N more were removed … set them again if you need them. », 3 noms au plus).
**Sources** : Dom_GridKeep.bas : CanPutBack, TargetColumn, FormatFamily, SerialCriterion, RemovedNote ; Smx_View.bas.

### R-SMX-41 — Ordre des contrôles d'un geste de saisie
1. Lignes ou colonnes entières modifiées → redessin complet + « The rows and columns of the Schedule cannot be inserted, deleted, moved, sorted or typed over: nothing was changed, and the matrix has been redrawn. » 2. Saisie sur les lignes d'en-tête → redessin + « The headers of the Schedule are not typed: they come from the activity types and the columns chosen in the settings. The matrix has been redrawn. » 3. Plus de 2 000 cellules → « Too many cells changed at once (N, at most 2000). Nothing was changed: paste in smaller blocks. » 4. Les colonnes clés ne correspondent plus au modèle → message 1. 5. Lignes masquées retirées du geste ; toutes masquées → « Every row changed is hidden (filtered out): show the rows to change, then do it again. Nothing was changed. » 6. Classeur en lecture seule → « What is typed in the Schedule is not saved: nothing was changed. » + raison. 7. Effacement sur données périmées → « Schedule refreshed: its data had changed. Nothing was deleted: press Delete again. » 8. Vue Forecasted Cost : le geste sur des cellules d'activité / tâche / total est traité à part (R-SMX-48). 9. Une entrée Undo est ouverte (« change of <adresse> (<feuille>) » ou « change of N cells (<feuille>) »). 10. Toutes les cellules vidées hors vue de champ → traitement Delete (R-SMX-63 à 67). 11. Sinon chaque cellule est appliquée ; contrôle Start / End ; copie des noms ; UN commit ; resynchronisation des lignes touchées ; refus affichés groupés.
**Sources** : Smx_Edit.bas : HandleChange.

### R-SMX-42 — Cellule laissée telle quelle
Quitter une édition (F2, double-clic, liste) sans rien changer ne déclenche aucun traitement ni refus : même formule lettre pour lettre ET même valeur de même type (un nombre n'égale jamais un texte, vide n'égale jamais « » ; une erreur n'égale que la même erreur) ET même empreinte de format. Exception : une cellule d'activité de la vue Lead Time est toujours traitée (retaper le défaut du type doit garder l'activité sur le défaut). Par ailleurs, une valeur égale à ce que la cellule montrait ne change rien.
**Sources** : Dom_CellEdit.bas ; Smx_LeadTime.bas : Smx_KeepsSameEdit ; Smx_Edit.bas : ApplyCell.

### R-SMX-43 — Classification d'une saisie date / statut
Ordre : valeur d'erreur → refus ; vide ; statut (correspondance insensible à la casse dans la liste des statuts → graphie canonique) AVANT date ; date analysée en `yyyy-mm-dd` ou `dd-mm-yyyy` ; toute date antérieure au 2000-01-01 est invalide ; sinon invalide. Dépendance : Dom_Dates.TryParseEntry.
**Sources** : Smx_Logic.bas : ClassifyEntry, TryResolveStatus.

### R-SMX-44 — Saisie dans une cellule d'activité (Dates / Next Deadline)
Valeur d'erreur : « Excel error values cannot be stored in the Schedule. Nothing was changed. » Cellule périmée : « This cell had changed and now shows its current value: nothing was changed, type again if needed. » Pas d'activité : vide → rien ; statut ou date → création de l'activité (contrôle de création, ajout de la ligne, puis statut ou date prévue, finalisation — le type sème sa checklist de tâches) ; invalide → « This cell has no activity yet: nothing was changed.\nType a date or an activity status to create it, or use Create Here. » Activité existante : vide → `Forecasted Completion Date` effacée ; statut → appliqué avec ses effets (clôture des tâches ouvertes, etc.) ; date → date prévue appliquée, ce qui ROUVRE une activité fermée ; invalide → « Enter either a valid activity status or a date using yyyy-mm-dd or dd-mm-yyyy. Nothing was changed. » `Updated On` mis à jour. Dépendances : Sch_Activities (CheckNew, AddActivityRow, ApplyStatus, ApplyForecastDate, FinishNew, Touch).
**Sources** : Smx_Edit.bas : ApplyActivityCell ; Smx_Write.bas.

### R-SMX-45 — Saisie sur une échéance de tâche (Next Deadline)
Si la cellule montrait la date d'une tâche et que la saisie n'est pas un statut : la saisie modifie la `Forecast Date` de CETTE tâche (vide l'efface). Tâche fermée entre-temps : « The task shown in this cell is closed: nothing was changed.\n\nRefresh the Schedule to see the current deadline. » Tâche disparue : « The task whose deadline this cell showed no longer exists. Nothing was changed. » Un statut saisi s'applique à l'activité.
**Sources** : Smx_Edit.bas.

### R-SMX-46 — Saisie d'un commentaire d'activité
Activité existante : `Comments` écrit (vide ou « (no comment) » = vide). Pas d'activité et texte non vide : « No activity exists for this cell (<type>): create it first (right-click > Create Here), then type its comment. Nothing was changed. » Rien n'est créé depuis la vue Comments.
**Sources** : Smx_Edit.bas ; Smx_Write.bas : ActivityComment.

### R-SMX-47 — Saisie d'un Lead Time
Entrée valide : nombre entier, 0 ≤ n ≤ 36500, jours calendaires ; vide = effacer (l'activité suit de nouveau le défaut du type). Invalide : « Lead Time must be a whole number of calendar days, zero or more (empty: the default of the activity type). Nothing was changed. » Pas d'activité : vide → rien ; sinon « No activity exists for this cell (<type>): create it first (right-click > Create Here), then type its lead time. Nothing was changed. » Rien à écrire si la valeur est celle déjà tenue, ou si l'activité n'a pas de valeur propre et que la saisie égale le défaut du type. Cellule de tâche : « A task has no lead time: its cells stay empty in the Lead Time view. Nothing was changed. » Aucune date n'est recalculée.
**Sources** : Smx_LeadTime.bas : ApplyActivityEntry ; Smx_Logic.bas : LeadTimeEntry ; Smx_Write.bas : ActivityLeadTime.

### R-SMX-48 — Saisie d'un Forecasted Cost (tout ou rien)
Geste mêlant colonnes fixes et cellules de grille : « In the Forecasted Cost view, type the amounts apart from the other columns: nothing was changed. » Geste sur colonnes fixes seules : chemin normal (R-SMX-51). Sinon chaque cellule est contrôlée, rien n'est écrit si UNE seule est refusée (les cellules reprennent leur valeur). Contrôles par cellule, dans l'ordre : colonne Total → « The Total Forecasted Cost is the sum of the row's activities: type the amounts of the activities. Nothing was changed. » ; valeur identique à l'affichée (au demi-cent ; vide = 0) → rien ; cellule périmée → message de R-SMX-44 ; date tapée → « A date is not an amount. Nothing was changed. » ; format pourcentage → « A percentage is not an amount: type the Forecasted Cost itself. Nothing was changed. » ; cellule de tâche → « A task has no Forecasted Cost: its cells stay empty in the Forecasted Cost view. Nothing was changed. » ; pas d'activité → « No activity exists for this cell (<type>): create it first (right-click > Create Here), then type its Forecasted Cost. Nothing was changed. » ; état verrouillé (R-SMX-49) ; cellule éditable : nombre requis (« The Forecasted Cost must be a number, 0 or more. Nothing was changed. » ; nombre ambigu : « '<v>' is ambiguous: type 1250 for one thousand two hundred fifty, or 1.25 for the decimal. Nothing was changed. »), jamais négatif (un négatif déjà stocké et retapé est conservé), vide = 0, inchangé au cent → rien. Plusieurs activités à écrire → confirmation « Change the Forecasted Cost of N activities?\n\nEach amount becomes the Forecasted Cost of its activity, as in its form; Undo takes them all back. ». Une activité n'est écrite qu'une fois par geste. Un commit, une entrée Undo. Dépendances : Sch_ActivityBudget.StageForecastCost, Dom_Forecast.
**Sources** : Smx_CostView.bas : TakesGesture, HandleCells, CheckCell, WriteCosts ; Dom_CostView.bas : CostEntry, SameShown, FormatRefusal.

### R-SMX-49 — Cellule de coût verrouillée : refus et outil proposé
CONVERTED : si fermée → « This activity is <Completed|Cancelled>: its Forecasted Cost is not changed here. Nothing was changed. » ; sinon si étalement manuel → refus MANUAL ; sinon « The amounts of this activity are in <ACT>: the cell shows its Forecasted Cost converted to <PROJ>, the currency of its project, and is changed in its form. Nothing was changed. » CLOSED : refus de clôture ci-dessus. MANUAL : « The spread of this activity is manual: its Forecasted Cost is the sum of its months. Nothing was changed. » Outil : MANUAL → fenêtre Spread ; CLOSED → formulaire ; CONVERTED → Spread si non fermée et manuelle, sinon formulaire. Si le geste est cette seule cellule : question courte = refus dont « Nothing was changed. » est remplacé par « Adjust the spread? » ou « Open the activity? » ; sinon liste des refus + « Adjust the spread of <label>? » / « Open the activity <label>? » pour la PREMIÈRE cellule verrouillée (label « P-100 / 0332417130 - Type »). Le montant tapé n'est transmis à la fenêtre Spread (comme Total à répartir) que depuis une cellule seule, à étalement manuel, dans la devise du projet ; si les mois dépassent déjà le montant tapé : « The months of this activity already add up to <X>, more than the <Y> typed: the Spread window opens with a Total of <X>. Lower the months there to reach your amount. Continue? ». OK de Spread enregistre mois + Forecasted Cost (entrée Undo « Adjust Spread », barre d'état « Spread saved. ») ; Cancel n'écrit rien.
**Sources** : Smx_CostView.bas : CheckCell, AdjustSpread, OpenActivity ; Dom_CostView.bas : ToolOf, SingleQuestion, ToolQuestion, RaisedQuestion.

### R-SMX-50 — Saisie dans une cellule de tâche
Vue Lead Time : refus (R-SMX-47). Vue Forecasted Cost : refus (R-SMX-48). Pas de tâche : vide ou commentaire vide → rien ; pas d'activité non plus → « This PN Level has no '<type>' activity, so its task '<title>' cannot be created: nothing was changed.\nCreate the activity first, then type the entry again. » ; sinon création d'une tâche `Status` Open, `Title` = titre de la colonne, `Created On` / `Updated On` = maintenant. Puis : vide → `Forecast Date` effacée ; statut → `Status` (fermant : `Completed On` = aujourd'hui si vide ; non fermant : une activité fermée est rouverte en In Progress) ; date → `Forecast Date`, une tâche fermée repasse In Progress et l'activité fermée est rouverte. Commentaire : seule une tâche CRÉÉE par le commentaire rouvre son activité.
**Sources** : Smx_Edit.bas : ApplyTaskCell ; Smx_Write.bas : TaskEntry, TaskComment.

### R-SMX-51 — Colonnes fixes : éditable, lecture seule, chemin d'écriture
Éditable = flag E. Non éditable → « <Header> is read-only in the Schedule. Nothing was changed. » + où modifier : formulaire projet (« Home tab, Data, Projects »), formulaire part, formulaire fournisseur, « right-click > Suppliers... », « right-click > Edit PN Level. », « The Schedule computes it: it cannot be typed. », note d'import ECE, note de colonne recherchée. Chemin d'écriture : famille TRANSITION → champ de `tb_transition` par le propriétaire du formulaire PN Level ; projet / part / fournisseur → enregistrement partagé écrit directement ; colonnes à sourcing (AUSM, FUSM, ASNO, ASNAME, FSNO, FSNAME) → ligne de sourcing du rôle (CURRENT / FUTURE), champ `Supplier Number` ou `Material Supply Mode`. Sur la Project Schedule une colonne à sourcing répond « <Header> belongs to the PN Levels: type it in the PN Level Schedule. Nothing was changed. » Dépendances : Sch_Transitions.SetTransitionField, Sch_Sourcing.ChangeRoleLine.
**Sources** : Smx_Edit.bas : ApplyFixedCell ; Smx_Logic.bas : CatalogueWriteKind, ReadOnlyMessage.

### R-SMX-52 — Genres de champ et validation des colonnes fixes
LIST : T.STAT, SUBST, P.TYPE, P.STAT, P.PHASE, P.GWT, P.CUR, PT.STAT. RECORD : P.REL, P.PTPL, ASNO, ASNAME, FSNO, FSNAME. DATE : flag D. QUANTITY : flag N (entier ≥ 0). Sinon TEXT. Obligatoires (vide refusé) : PNAME, PDESC, T.STAT, P.TYPE, P.STAT, P.PHASE, P.GWT, P.CUR, PT.STAT, ASNO, ASNAME, FSNO, FSNAME. Messages : « <Header>: '<v>' is not a date. Enter it as yyyy-mm-dd, or empty the cell. Nothing was changed. » ; « … is not a quantity. Enter a whole number (0 or more), or empty the cell. » ; « <Header> cannot be empty (accepted: A, B). » ; « <Header> is required. » ; « <Header> cannot be emptied in the Schedule: remove the supplier in Suppliers... (right-click > Suppliers...). »
**Sources** : Smx_Fields.bas : KindOf, ValidateFixed.

### R-SMX-53 — Listes fermées : sources et correspondance
T.STAT ← statuts d'activité (R-SMX-17) ; P.STAT ← Dom_Rules.ProjectStatuses() ; P.PHASE ← Dom_Rules.ProjectPhases() ; P.GWT ← Dom_Rules.GwtGateStatuses() ; P.CUR ← Dat_Currencies.Codes() (devises configurées ; DÉSACCORD : le README dit « USD / CAD ») ; PT.STAT ← Active, Inactive ; SUBST ← liste de valeurs LIST_SUBSTANTIATION_TYPE, valeurs ACTIVES seulement ; P.TYPE ← LIST_PROJECT_TYPE, toutes les valeurs. Correspondance : casse, espaces, tirets et soulignés ignorés ; valeur stockée dans la graphie de la liste ; inconnue ou réduite à des séparateurs → refus.
**Sources** : Smx_Fields.bas ; Smx_Edit.bas : AcceptedValues.

### R-SMX-54 — Colonnes pointant un enregistrement (P.REL, P.PTPL, fournisseurs)
P.REL : numéro d'un projet existant (tolère les zéros de tête), stocké dans la graphie enregistrée ; sinon « <Header>: no project has the number '…'. » P.PTPL : Phase Template par id puis par nom (`tb_phase_templates` : Template ID, Template Name) ; stocke l'id ; vide efface ; ne fait que désigner le modèle suivi (ne crée aucune activité) ; sinon « …no Phase Template is named '…' (Home > Phase Templates lists them; accepted: …). » Fournisseur : par numéro (ASNO / FSNO) → « …supplier '…' does not exist (Setup > Suppliers lists them). » ; par nom (ASNAME / FSNAME, insensible à la casse) → homonymes : « 'x' is the name of several suppliers (n1, n2): type the supplier number in <header> instead. » ; inconnu : « …no supplier is named '…' (Setup > Suppliers lists them; a name typed here chooses another supplier, it never renames one). » On stocke toujours le NUMÉRO du fournisseur ; taper un nom ne renomme jamais.
**Sources** : Smx_Fields.bas.

### R-SMX-55 — Commentaires fournisseur sans fournisseur
ASCOM / FSCOM sur un PN Level qui n'a pas encore ce fournisseur : « This PN Level has no such supplier yet, so <Header> cannot be typed: nothing was changed.\nChoose the supplier first (right-click > Suppliers...). »
**Sources** : Smx_Edit.bas.

### R-SMX-56 — Conflits dans un même geste
Enregistrement partagé (même projet, part ou fournisseur montré sur plusieurs lignes) recevant plusieurs valeurs différentes pour la même colonne : « The same project P-100 receives several values for <Header> in one gesture ('a', 'b'): it keeps its value. Nothing was changed. » Sourcing : « The same PN Level (…) receives two values for its current|future supplier in one gesture ('x' kept, 'y' refused). »
**Sources** : Smx_Edit.bas.

### R-SMX-57 — Ordre Project Start / Project End
Contrôlé en fin de geste sur le couple final : si Start > End, les DEUX dates sont remises et chaque cellule est refusée avec « Project <n>: Project Start Date (yyyy-mm-dd) cannot be after Project End Date (yyyy-mm-dd). Nothing was changed. »
**Sources** : Smx_Edit.bas : CheckDateOrders ; Smx_Fields.bas : DateOrderProblem.

### R-SMX-58 — Changement de devise du projet
`P.CUR` est refusé quand le projet a déjà des écritures de budget. Dépendance : Dom_Rules.CurrencyChangeProblem.
**Sources** : Smx_Edit.bas.

### R-SMX-59 — Copie du nom de projet
Un `Project Name` renommé dans la grille est recopié dans les copies dénormalisées des PN Levels et des activités du projet. Dépendance : Dat_NameCopies.
**Sources** : Smx_Edit.bas : CopyNames.

### R-SMX-60 — Regroupement des refus
Chaque texte de refus distinct est montré une fois, préfixé « N cells: » quand il concerne plusieurs cellules ; au plus 5 textes, puis « ... and N more. »
**Sources** : Smx_Edit.bas : AddProblem, ProblemText (MAX_TOLD).

### R-SMX-61 — Lignes masquées exclues
Les lignes masquées par un filtre ou à la main sont retirées de la saisie, du collage et de Delete ; un bloc collé garde chaque valeur sur sa propre ligne (les valeurs tombant sur une ligne masquée sont abandonnées). Barre d'état : « 1 hidden row ignored: it was left unchanged. » / « N hidden rows ignored: they were left unchanged. » ; les questions du geste portent « (N hidden rows ignored) ».
**Sources** : Smx_Paste.bas ; Dom_GridKeep.bas : ShownRuns, HiddenText, LeftUnchangedNote.

### R-SMX-62 — Collage : valeurs seules
Un collage n'apporte que des valeurs. Les formats des cellules modifiées sont remis quand : Excel était en mode copie, OU plusieurs cellules ont changé sans être simplement vidées, OU la première cellule ne ressemble plus à une cellule de la grille. Une seule valeur tapée ou un Delete n'apporte aucun format. Les règles de couleur sont reposées.
**Sources** : Dom_GridKeep.bas : NeedsRepair ; Smx_Paste.bas.

### R-SMX-63 — Ce que vise Delete
Décidé d'après ce que la cellule MONTRAIT : pas d'enregistrement → rien ; une date (ou l'échéance d'une tâche) → effacer la date ; un état (Missing, Completed, Cancelled) → supprimer l'enregistrement. Une cellule d'état dont l'activité est devenue ouverte et datée depuis l'affichage est traitée comme une date à effacer. Dans les vues de champ (Comments, Lead Time, Forecasted Cost) Delete vide seulement le champ, jamais de suppression.
**Sources** : Smx_Logic.bas : ClearedCellKind, ShowsDate ; Smx_Delete.bas.

### R-SMX-64 — Blanc collé sur un état
Un blanc COLLÉ sur une cellule montrant Completed / Cancelled ne change rien : « A blank pasted on a cell showing a state (Completed, Cancelled) changes nothing. To delete the activity|task, select that cell alone and press Delete. »
**Sources** : Smx_Logic.bas : BlankKeepsRecord ; Smx_Edit.bas.

### R-SMX-65 — Delete sur une seule cellule d'état d'activité
Activité requise par un Milestone → refus d'abord (dépendance Sch_Activities.RequiredMessage). Activité fermée → « This activity is Completed|Cancelled: pressing Delete removes the ACTIVITY itself, not a date.[note lignes masquées]\n\nContinue? ». Puis dialogue de suppression d'activité (dépendance Sch_Activities.DeleteActivityDialog).
**Sources** : Smx_Delete.bas.

### R-SMX-66 — Delete sur une sélection
Activités requises par un Milestone : mises de côté comme échecs « <label>: required by the Milestone "<name>" ». Les tâches d'une activité supprimée partent avec elle. Question tâches — une tâche : « This cell shows the task '<title>' (<state>).\n\nPressing Delete removes the TASK itself, not a date. » ; plusieurs : « These cells show N tasks without a date to clear: » + liste (10 au plus, puis « ... ») + « Pressing Delete removes these TASKS, not dates. » ; avec d'autres cellules : Oui / Non / Annuler « Yes: delete the tasks and clear the other cells. / No: clear the other cells only, keep the tasks. / Cancel: change nothing. ». États seuls : « Delete N activity(ies)?\n\nThe selected cells show a STATE, not a date: pressing Delete removes the ACTIVITIES themselves. » + texte d'impact. Mélange : « The selection mixes <d> cell(s) carrying a date[, <f> other cell(s) to empty] and <s> activity(ies) showing a state.\n\n  Yes    -- delete the <s> activity(ies) AND clear the <d> date(s)[ and <f> other cell(s)]\n  No     -- clear the <d> date(s)[…] only, no activity deleted\n  Cancel -- change nothing » + impact, défaut = Cancel. Texte d'impact (1) : « Its tasks leave the views with it; its budget rows stay in the workbook, hidden with it. Nothing is erased: Setup > Restore Deleted... brings it back. » ; (n) : « Their tasks leave the views with them; their budget rows stay in the workbook, hidden with them. Nothing is erased: Setup > Restore Deleted... brings each of them back. » Ordre d'application : dates et cellules fixes, puis tâches, puis activités ; un seul tampon de suppression, un commit, un redessin.
**Sources** : Smx_Delete.bas : TryHandleClear, MixedMessage, ImpactText.

### R-SMX-67 — Compte rendu de Delete
« N activity(ies) deleted, M date(s) cleared. » [+ « K task(s) deleted. »] ; « Failures: » + 5 au plus, puis « ... and N more. » ; tâches disparues : « N task(s) could not be deleted.\n\nThey no longer exist: the Schedule has been redrawn. »
**Sources** : Smx_Delete.bas (MAX_FAILURES, MAX_LISTED_TASKS).

### R-SMX-68 — Mass Update : lecture de la sélection
Seules comptent les lignes ET colonnes VISIBLES (filtre, masquage manuel) ; sélection multi-zones admise. Une ligne entière, ou une zone couvrant de la colonne 1 à la dernière colonne de la matrice, vaut « le PN Level de la ligne ». Limite : plus de 50 000 cellules → « Too many cells selected (more than 50000): select the rows or the columns to update. Nothing was changed. » Toutes les colonnes masquées : « Every selected column is hidden: show the columns to update, then select the cells again. Nothing was changed. » Lignes déplacées : « The rows of the Schedule were moved, sorted or typed over: nothing was changed, and the matrix has been redrawn.\n\nSelect the cells again. » Préalables : feuille Schedule active (« Mass Update works on the Project Schedule and on the PN Level Schedule: select the cells to update there first. »), classeur inscriptible (« Mass Update cannot save anything: nothing was changed. » + raison), sélection de cellules (« Select the cells to update in the Schedule first. »).
**Sources** : Smx_MassUpdate.bas : RunGesture, ReadSelection.

### R-SMX-69 — Mass Update : famille de la sélection
Ligne entière ou colonne fixe → PN Levels ; cellule d'activité → activités ; cellule de tâche → tâches ; colonne Total → ignorée. Refus : rien de visible (« Every selected row is hidden (filtered out): show the rows to update, then select them again. Nothing was changed. » ou « Select the cells to update in the body of the Schedule first: fixed columns or whole rows for PN Levels, activity cells for activities, task cells (Tasks mode) for tasks. Nothing was changed. ») ; mélange (« The selection mixes <…>: Mass Update changes one kind of item at a time. Select only fixed columns or whole rows (PN Levels), only activity cells, or only task cells. Nothing was changed. ») ; PN Levels sur la Project Schedule (« On the Project Schedule a row is a project: it has no PN Level. Select activity cells (or task cells in the Tasks mode), or select the PN Levels on the PN Level Schedule. Nothing was changed. ») ; ligne sans identifiant (« A selected row has no PN Level ID: Mass Update cannot tell which PN Level to change. Refresh the Schedule, or leave that row out of the selection. Nothing was changed. ») ; tâches toutes vides (« None of the selected task cells shows a task (N empty task cells): Mass Update changes existing tasks only. Add the tasks first (Add Task...). Nothing was changed. »). Chaque enregistrement est compté une fois ; les cellules d'activité sans activité sont comptées à part ; les cellules de tâche vides sont ignorées et comptées. Ligne d'en-tête du formulaire : « 12 PN Levels selected (3 hidden rows ignored[, 2 hidden columns ignored]) » ; « N activities selected[, M cells without an activity] (…) » ; « N tasks selected (… hidden rows ignored[, M empty task cells ignored]) ».
**Sources** : Smx_MassPlan.bas : ResolveSelection, FamilyOfKind, SelectionText.

### R-SMX-70 — Mass Update : champs offerts
PN Levels : Status (T.STAT), Substantiation Type (SUBST), Priority (T.PRIO), Project Coordinator (T.PC), MA name (T.MAME), PCE name (T.PCE), STO name (T.STOPE), Current Supplier Coverage End Date (T.COVEND), Comments (T.COM). Activités : Status (A.STAT), Forecasted Completion Date (A.FCST), Lead Time (A.LEAD), Comments (A.COM). Tâches : Status (K.STAT), Forecast Date (K.FCST), Comments (K.COM). Non offerts : New Part Number, clés, colonnes calculées, colonnes fournisseur. Genres : listes (T.STAT, SUBST, A.STAT, K.STAT ; les statuts n'offrent pas de blanc), texte (T.PRIO, T.PC, T.MAME, T.PCE, T.STOPE, A.LEAD), date (T.COVEND, A.FCST, K.FCST), commentaire (T.COM, A.COM, K.COM, avec choix Append / Replace, défaut Append). DÉSACCORD : le README omet Lead Time ; le code et le SOP l'incluent.
**Sources** : Smx_MassPlan.bas : FieldCodes, FieldCaption, FieldKindOf, FieldRequired ; Smx_MassUpdate.bas : BuildForm.

### R-SMX-71 — Mass Update : formulaire et validation
Formulaire « Mass Update » : note d'en-tête, note « Tick each field to change: its value goes to every selected item. A ticked field left empty is cleared. », une case à cocher + une valeur par champ ; pour les activités avec cellules vides, liste OBLIGATOIRE « Selected cells without an activity (N) » : « Update the existing activities only » ou « Create the missing activities ». Aucun champ coché : « Tick at least one field to update (the box on the left of the field). » Un refus rend le formulaire avec ce qui était saisi. Validation : champ PN Level → même validateur que la grille (R-SMX-52/53) ; statut vide → « Status cannot be empty (accepted: …). » ; statut inconnu → « Status: '<v>' is not a status (accepted: …). » ; date → vide = effacer, sinon règle R-SMX-43 (« <Caption>: '<v>' is not a date. Enter it as yyyy-mm-dd, or leave it empty to clear it. ») ; Lead Time → règle R-SMX-47 ; commentaire en Append vide → « Comments: type the text to append, or choose Replace to empty the comments. » ; valeur non stockable → « <Caption>: this value cannot be stored. ». Tous les refus se terminent par « Nothing was changed. »
**Sources** : Smx_MassUpdate.bas : AskValues, CheckValues ; Smx_MassPlan.bas : CheckField.

### R-SMX-72 — Mass Update : format Append
Nouveau texte (rogné), saut de ligne, date du jour `yyyy-mm-dd`, puis, s'il existe un ancien commentaire : saut de ligne, `__________` (10 soulignés), saut de ligne, ancien commentaire. Sans ancien commentaire : nouveau texte + date seulement.
**Sources** : Smx_MassPlan.bas : AppendText.

### R-SMX-73 — Mass Update : plan d'écriture
Par enregistrement et par champ coché : valeur déjà tenue → sautée (égalité : deux blancs ; deux nombres ou dates au jour près ; deux textes exacts hors blancs de bord) ; enregistrement inexistant (cellule d'activité vide) → créé si « Create the missing activities » et si le contrôle de création passe (sinon refus « <label>: not created: <raison> »), laissé vide sinon ; un blanc n'est pas écrit sur une activité nouvelle ; texte résultant > 32 767 caractères → enregistrement laissé intact, refus « <label>: <Caption> would exceed 32767 characters (the limit of a cell): left as is ». Statut fermant déjà tenu + date écrite : le statut est réécrit après la date pour que la date ne rouvre pas l'enregistrement. Rien à écrire : « Nothing to change: the selected items already hold these values. » ou « Nothing to change. » (+ « N cells without an activity left empty. », + « Left as is: » liste de 10 au plus puis « ... and N more »).
**Sources** : Smx_MassPlan.bas : BuildPlan, SameValue, KeepsClosingStatus, NoChangeText.

### R-SMX-74 — Mass Update : clôtures et réouvertures comptées
Activités : statut fermant écrit sur une activité ouverte → elle est fermée ET ses tâches ouvertes aussi (pour une activité créée : les tâches du Task Template du type) ; date non vide écrite sur une activité fermée sans statut fermant → réouverture. Tâches : statut fermant sur tâche ouverte → fermée ; date sur tâche fermée → rouverte ; date sans statut, ou statut non fermant → l'activité parente fermée est rouverte (comptée une fois par activité).
**Sources** : Smx_MassPlan.bas : CountClosing, CountParentReopen.

### R-SMX-75 — Mass Update : confirmation, écriture, résultat
Question « Update N PN Levels|activities|tasks? » avec détails : « Fields: Status, Comments (Append) », « Values that change: N (M values already held, left as is) », « Activities created: N », « Cells without an activity left empty: N », « Closing: N activities closed, and M open tasks closed with them », « Reopened by the new date: N closed activities », (tâches) « Closing: N tasks closed », « Reopened by the new date: N closed tasks », « Activities reopened by their tasks: N », « Left as is: … », « Everything is saved at once. ». Ordre d'écriture d'une activité : (création), date prévue [vide → effacée ; avec statut fermant → date seule, sans réouverture, Start Date conservée si aucun Lead Time n'est écrit ; sinon date appliquée avec ses effets], Lead Time, statut, commentaire, finalisation, `Updated On`. Ordre d'une tâche : date, statut, commentaire. PN Level : chaque champ par le propriétaire du formulaire PN Level. Enregistrement disparu : « <label>: this PN Level|activity|task no longer exists. Nothing was changed. » Un commit, un redessin des lignes touchées. Résultat : « N … updated (M values written[, K activities created]). » [+ « Failures: » …] ; si un Lead Time a été écrit, ajout de la note de R-SMX-47 (aucune date recalculée). Tout le Mass Update = une entrée Undo.
**Sources** : Smx_MassUpdate.bas : ApplyPlan, WriteTransition, WriteActivity, WriteTask ; Smx_MassPlan.bas : ConfirmQuestion, ConfirmDetails, ResultText.

### R-SMX-76 — Vue Standard
Standard = colonnes par défaut de la feuille, mode Dates sans Tasks, aucun stage caché, figeage par défaut (dû de nouveau). Jamais stockée, renommée, remplacée ni supprimée. Vue active vide, absente ou inconnue = Standard. « Standard is the default view: it cannot be replaced. Use Save View As... to keep these settings under a name. » ; « Standard is the default view: it cannot be renamed or replaced. »
**Sources** : Dom_Views.bas ; Smx_Views.bas ; Smx_ViewManager.bas.

### R-SMX-77 — Nom d'une vue
Obligatoire (« A view needs a name. ») ; ≠ « Standard » sans tenir compte de la casse (« 'Standard' is the default view of the sheet: choose another name. ») ; 60 caractères au plus (« A view name has 60 characters at most. ») ; sans « | » (« A view name cannot hold the character '|'. ») ; unique par feuille sans tenir compte de la casse (« A view of this sheet is already named 'X'. Choose another name. »). Le même nom peut exister sur les deux feuilles.
**Sources** : Dom_Views.bas : NameProblem.

### R-SMX-78 — Contenu d'une vue
Une vue garde, pour UNE feuille : colonnes fixes et leur ordre (format du réglage), texte de mode (R-SMX-26), stages cachés (`Stage ID` séparés par « ; »), `Freeze Row` et `Freeze Column` (0..16384 ; 0 = pas de figeage), `Updated On`. Elle ne garde ni couleurs, ni filtre, ni tri. Identifiant `VW-NN` séquentiel. Note du formulaire : « A view of the <sheet> keeps its fixed columns and their order, the mode, the hidden stages and the frozen panes. The whole team sees it. »
**Sources** : Dom_Views.bas ; Smx_Views.bas.

### R-SMX-79 — Appliquer une vue
Écrit : colonnes fixes (vide si égal au défaut), les 5 drapeaux de mode, les stages cachés (seulement ceux qui existent encore), l'id de vue active. Volets : Standard → libérer puis figeage par défaut dû ; sinon figer à ligne / colonne enregistrées, ou libérer si 0. Redessin complet. Barre d'état : « View 'X' applied. » + « Ignored, no longer in the workbook: column(s) …; stage(s) …. » Le mode étant commun aux deux feuilles, appliquer une vue sur l'une peut faire dire « (modified) » à l'autre.
**Sources** : Smx_Views.bas : ApplyView ; Dom_Views.bas ; Smx_Logic.bas : LayoutDropped.

### R-SMX-80 — Marque « (modified) » et ligne d'information
Modifiée = les colonnes (ordre compris), OU le mode, OU l'ensemble des stages cachés diffèrent de la vue active, OU les volets diffèrent quand ils sont lisibles (Standard accepte « colonnes fixes figées » ou 0). Ligne d'information : « View: <name>[ (modified)] - Hidden stages: a, b - <mode> » ; + « - grey: locked, yellow: converted » en vue Forecasted Cost ; + « - <note de types coupés> » (R-SMX-13).
**Sources** : Smx_Views.bas : InfoLabel ; Dom_Views.bas.

### R-SMX-81 — Masquer / montrer un stage : règles et messages
Hide Stage exige une colonne dont le type a un stage et un classeur inscriptible ; sinon « The activity type of this column has no stage: there is no stage to hide. Choose one with Change Stage... (right-click the column header). » Barre d'état : « Stage 'X' is hidden on the <sheet>: Show Stage shows it again. » ; « Stage 'X' is shown again on the <sheet>. » ; « Every stage is shown on the <sheet>. » ; « No stage is hidden on the <sheet>. » Show Stage... du menu de cellule ouvre une petite fenêtre (liste « Stage »).
**Sources** : Smx_Views.bas ; Smx_HeaderMenu.bas.

### R-SMX-82 — Vues en lecture seule et activation des commandes
Lecture seule : appliquer une vue est permis ; Hide Stage, Show Stage, Show All Stages, Save View, Save View As... sont grisés / refusés (« The workbook is read only: <reason> »). Show Stage / Show All Stages exigent au moins un stage caché. Save View exige une vue active non Standard.
**Sources** : Smx_Views.bas : ActionEnabled, RunAction.

### R-SMX-83 — Fenêtre Manage Views : règles
Apply et Edit exigent exactement une ligne (« Select exactly one view. ») ; Delete au moins une (« Select at least one view. ») et confirme « Delete N view(s) of the <sheet>? » ; Standard ne peut être supprimée (« … cannot be deleted. Nothing was deleted. »). Supprimer la vue active applique Standard.
**Sources** : Smx_ViewManager.bas.

### R-SMX-84 — Menu View du ruban (onglet Schedule)
Contenu reconstruit à chaque ouverture : Dates ; Next Deadline Date (désactivé si Tasks) ; Comments ; Lead Time ; Forecasted Cost ; séparateur ; Tasks ; séparateur ; Columns... ; séparateur « Stages » : Hide Stage, Show Stage (sous-menu des stages cachés), Show All Stages ; séparateur « Views » : Standard puis les vues de la feuille (l'active cochée), Save View, Save View As..., Manage Views.... Identifiants : `Smx_ViewDates`, `Smx_ViewNextMilestone`, `Smx_ViewComments`, `Smx_ViewLeadTime`, `Smx_ViewForecastCost`, `Smx_ToggleTasks`, `Smx_ChooseColumns`, `Smx_VwHideStage`, `Smx_VwShowStage`, `Smx_VwShow_<n>`, `Smx_VwShowAll`, `Smx_VwApply_<n>` (0 = Standard), `Smx_VwSave`, `Smx_VwSaveAs`, `Smx_VwManage`.
**Sources** : Smx_Menu.bas : Smx_RibbonContent ; Smx_Views.bas : RibbonItems ; Dom_Views.bas.

### R-SMX-85 — Menu de cellule : règles d'affichage des entrées
Chaque entrée porte des drapeaux : W = écrit, grisée en lecture seule ; C = cochable ; E = montrée seulement si activée (actions rapides) ; O:<tag> = montrée seulement dans ce contexte ; X:<tag> = cachée dans ce contexte. Contexte du clic = feuille (PROJECT ou PART) + genre de colonne (ACTIVITY, TASK, FIXED ; la colonne Total compte comme FIXED). La cellule visée est la cellule active si le clic tombe dans la sélection, sinon la première cellule cliquée. Activation : ids `Sch_*` → règle du ruban Schedule (dépendance Sch_RibbonState) ; `Doc_References` et `Doc_ProjectReferences` → comme Edit Project ; `Doc_Quotes` → comme Edit Part ; Next Deadline → désactivé si Tasks ; stages et vues → R-SMX-82. En lecture seule, une ligne « Read-only: <raison> » coiffe le menu.
**Sources** : Smx_Menu.bas : RightClick, MenuCell ; Smx_MenuSpec.bas : Smx_MenuEnabled, Smx_MenuPressed.

### R-SMX-86 — Menu de cellule : liste complète des entrées (ordre du code)
Actions rapides (racine) : Edit Activity... (`Sch_EditActivity`, E, colonne d'activité) ; Dependencies... (`Sch_Dependencies`, colonne d'activité) ; Create Activity Here... (`Sch_CreateHere`, W E, colonne d'activité) ; Edit Task... (`Sch_EditTask`, E, colonne de tâche) ; Add Task... (`Sch_AddTask`, W E, colonne de tâche) ; séparateur.
Activity : Edit Activity... ; Dependencies... ; Create Activity Here... (W) ; Close Activity (`Sch_CloseActivity`, W) ; Delete Activity... (`Sch_DeleteActivity`, W) ; séparateur ; Add Project Activity... (`Sch_AddProjectActivity`, W, caché sur PN Level Schedule) ; Add Parts Activities... (`Sch_AddPartsActivities`, W, caché sur Project Schedule).
Task : Edit Task... ; Add Task... (W) ; Tasks of Activity... (`Sch_Tasks`).
PN Level (caché sur Project Schedule) : Edit PN Level... (`Sch_EditTransition`) ; Suppliers... (`Sch_Suppliers`) ; Delete PN Level... (`Sch_DeleteTransition`, W).
Part (caché sur Project Schedule) : Edit Part... (`Sch_CellEditPart`).
Project : Edit Project... (`Sch_CellEditProject`) ; Open Budget (`Sch_CellOpenBudget`).
Baseline : Take Schedule Baseline... (`Bsl_TakeBaseline`, W) ; Compare Baselines... (`Bsl_CompareBaselines`).
Documents : Documents... (`Doc_References`) ; Project Documents... (`Doc_ProjectReferences`, caché sur Project Schedule) ; Quotes... (`Doc_Quotes`, caché sur Project Schedule).
Dates : Select Date... (`Sch_SelectDate`, W) ; sous-menu Update Line : From Selected Date... (`Sch_UpdateDates`, W), From First Date... (`Sch_UpdateLineFromFirst`, W), From Last Date... (`Sch_UpdateLineFromLast`, W) ; sous-menu Update All : From Selected Date... (`Sch_UpdateWholeColumn`, W), From First Date... (`Sch_UpdateAllFromFirst`, W), From Last Date... (`Sch_UpdateAllFromLast`, W).
View : Dates (C) ; Next Deadline (C) ; Comments (C) ; Lead Time (C) ; Forecasted Cost (C) ; séparateur ; Tasks (C) ; Columns... ; séparateur ; Hide Stage (W, caché sur colonne fixe) ; Show Stage... (W) ; Show All Stages (W) ; séparateur ; Save View As... (W) ; Manage Views....
Lists : All Projects... (`Ref_Projects`) ; All Parts... (`Ref_Parts`) ; All PN Levels... (`Sch_HomeTransitionList`) ; All Activities... (`Sch_ActivityList`).
Racine : séparateur ; Mass Update... (`Sch_MassUpdate`, W) ; Refresh Schedule (`Smx_RefreshMatrix`) ; séparateur ; Copy (commande Excel 19) ; Paste (commande Excel 22, W) ; puis Undo … (dépendance Dom_Undo).
DÉSACCORDS : le README nomme la catégorie « Transition » (code : « PN Level ») ; l'en-tête de Smx_MenuSpec annonce un sous-menu « Budget » qui n'existe pas (Open Budget est sous Project).
**Sources** : Smx_MenuSpec.bas : BuildRows.

### R-SMX-87 — Ce qui est un en-tête (clic droit)
Ligne 4 : en-tête de colonne fixe, d'activité ou de tâche. Ligne 3 : au-dessus d'une colonne fixe → cette colonne ; au-dessus d'une colonne d'activité / tâche → bande de stage (hors Tasks) ou bande du groupe du type (Tasks, traitée comme en-tête d'activité). Ligne 2 : en mode Tasks seulement, bande de stage, à droite des 3 colonnes de la ligne d'information et des colonnes fixes. Titre, ligne d'information, colonne Total et cellules hors matrice : menu d'Excel.
**Sources** : Smx_Logic.bas : HeaderKindAt ; Smx_HeaderMenu.bas : RightClick.

### R-SMX-88 — Menu d'en-tête : liste complète, activation et gestes
Entrées, dans l'ordre, séparées par un trait entre groupes :
Column — Hide This Column (`Smx_HdrHide`, W ; seulement colonne fixe non clé) ; Choose Columns... (`Smx_ChooseColumns`).
Activity (seulement en-tête d'activité ou de tâche, pas la bande de stage) — Add Activity... (`Smx_HdrAddActivity`, W) ; Add Task... (`Smx_HdrAddTask`, W) ; Change Stage... (`Smx_HdrChangeStage`).
Appearance — Change Color... (`Smx_HdrChangeColor`, W).
View — Freeze Panes Here (`Smx_HdrFreeze`) OU Unfreeze Panes (`Smx_HdrUnfreeze`) selon l'état de la fenêtre ; Refresh Table (`Smx_RefreshMatrix`).
Puis — Hide Stage (`Smx_HdrHideStage`, W ; pas sur colonne fixe) ; sous-menu Show Stage > un item par stage caché (W ; absent si aucun) ; Show All Stages (W ; seulement si un stage est caché) ; sous-menu Views > Standard puis les vues de la feuille (C, l'active cochée) ; Save View As... (W) ; Manage Views... ; Undo ….
Activation : Add Task → une ligne de données était sélectionnée et porte l'activité de la colonne ; Add Activity → toujours sur la PN Level Schedule, sur la Project Schedule seulement si une ligne est connue et n'a PAS encore cette activité ; Change Color → toujours sur colonne fixe, sinon le type doit avoir un stage ; Hide Stage → le type a un stage. Messages : « Select a cell on the project's row first, then right-click the header again. » ; « This project already has this activity: double-click its cell to open it. » ; « Select a cell on a row that holds this activity first, then right-click the header again. » ; feuille changée : « The Schedule sheet changed since the menu opened: right-click the header again. » ; lecture seule : « The workbook is read only: <raison> ». Les formulaires Add Activity (Project Schedule) et Add Task ouvrent une entrée Undo (« New Activity », « Add Task »).
**Sources** : Dom_HeaderMenu.bas : HeaderMenuRows, HeaderActionEnabled, HeaderGesture ; Smx_HeaderMenu.bas : RunAction.

### R-SMX-89 — Ligne sélectionnée mémorisée pour le menu d'en-tête
Par feuille, la dernière ligne de DONNÉES sélectionnée est retenue (numéro de ligne + clé projet / PN Level + classeur). Un clic droit sur un en-tête sélectionne la cellule d'en-tête mais ne change pas la ligne retenue. La ligne est retrouvée par sa clé si les lignes ont bougé ; perdue si le projet ou PN Level a disparu ou si le classeur est autre.
**Sources** : Smx_HeaderMenu.bas : NoteSelection, SelectedRow.

### R-SMX-90 — Double-clic
Colonne de tâche : tâche présente → Edit Task ; absente et activité présente → Add Task avec le titre de la colonne (lecture seule : « This cell holds no task yet, and the workbook is read only: <raison> ») ; pas d'activité → « This cell holds no activity yet: create the activity first (double-click its activity cell). » Colonne d'activité : activité présente → Edit Activity ; absente → New Activity (projet, part et type de la cellule). Colonne Total : rien, barre d'état « The Total Forecasted Cost is the sum of the row's activities: it is not typed. » Colonnes fixes et en-têtes : double-clic d'Excel. Chaque formulaire = une entrée Undo (« Edit Task », « Add Task », « Edit Activity », « New Activity ») ; après enregistrement la feuille est rafraîchie et le ruban réévalué.
**Sources** : Smx_Menu.bas : DoubleClick.

### R-SMX-91 — Le ruban suit la cellule
Les commandes grisées de l'onglet Schedule et des menus sont réévaluées seulement quand change : la feuille, le genre de colonne, la présence d'une activité, d'une tâche, l'état fermé de l'activité (Close Activity grisé sur une activité fermée), ou, pour une colonne de tâche, l'existence de l'activité parente.
**Sources** : Smx_Menu.bas : SelectionChanged, SelectionKey.

### R-SMX-92 — Undo : périmètre vu de la grille
Une entrée par geste : frappe / collage / Delete (libellé « change of B7 (Project Schedule) » ou « change of 12 cells (…) »), un Mass Update entier, chaque formulaire ouvert depuis la grille, un geste de Forecasted Cost, « Adjust Spread ». Liste des 10 derniers changements, durée de la session seulement. Ne sont pas annulables : suppressions, imports, l'assistant Add Parts Activities, les six calculs de dates Update Line / Update All. L'annulation ne recalcule rien et est refusée si une valeur a changé depuis. Dépendance : App_Undo, Dom_Undo, App_Gesture.
**Sources** : Smx_Edit.bas ; Smx_CostView.bas ; Smx_Menu.bas ; 04-sop-schedule.md.

### R-SMX-93 — Zone libre : frontière et déplacement
La table (colonnes clés cachées comprises) finit en colonne T ; T+1 reste vide (séparation) ; la zone libre commence en T+2 et va jusqu'au bord de la feuille. Quand la largeur de la table change, des colonnes entières sont insérées ou supprimées juste avant la séparation, dans les colonnes de la table : tout ce que l'utilisateur a mis dans la zone (valeurs, formules, formats, largeurs, notes, objets) glisse d'autant. Seule une feuille jamais dessinée est effacée en entier. La table minimale fait 3 colonnes. Rien de ce qui est tapé, double-cliqué ou cliqué-droit dans la zone libre n'est transmis à la vue. Pendant un événement de feuille, un redessin qui déplacerait la frontière est différé juste après l'événement. Autres vues à zone mobile : Budget, Gantt ; vues à zone fixe : Variance (col. 8), Agenda (12), Milestones (14), Baseline Comparison (11).
**Sources** : Dom_FreeZone.bas : KnownGap, ResolveGap, PlanBoundary, BoundaryAction, FirstColumn, MovesWithTable.

### R-SMX-94 — Assistant Add Parts Activities : résumé, libellés, fusion, verdicts (règles pures)
Résumé : « No PN Level selected. » ; étape 1 sans type « N PN Levels selected: choose Activity Types next. » ; étape 2 sans type « N PN Levels selected, no Activity Type yet: add at least one from Available Activity Types. » ; sinon « 4 PN Levels x 3 Activity Types = 12 activities: 10 to create[, 2 already exist (not changed)][, n removed][, n refused] » où à créer = total − existants − refusés − retirés (≥ 0) et « refused » n'est dit qu'à l'étape 3. Libellés : bouton « Create Activities » / « Create N Activities » ; « Remove » / « Remove N Rows » ; colonne Already On « 3 of 12 » ; listes « Titre (37 of 412) » ou « Titre (412) » ; « Selected PN Levels (4 in 2 projects) » ; coût « Forecasted Cost (CAD) » quand une seule devise ; plusieurs devises : « Several currencies (USD, CAD): enter the cost per row in Review. » et « The Forecasted Cost was cleared: the PN Levels are in several currencies (…). Enter the cost per row in Review. » ; « N activities edited in Review keep their values; the values here apply to the others. » ; bannières « N activities are refused: fix them with Edit... or remove them, then Create. », « Nothing to create: every activity already exists. », « Nothing to create. ». Fusion Back puis Next (clé « TransitionID|TypeCode ») : nouvelle paire → ajoutée ; brouillon non édité → reconstruit avec les valeurs courantes ; brouillon édité en Review → conservé ; ligne retirée en Review → reste retirée tant que sa paire reste sélectionnée ; paire désélectionnée → abandonnée ; message « 2 activities added, 1 removed; your edits were kept. » / « Your edits were kept. » (seulement si des éditions ont été conservées). Verdict, par priorité : « Exists: skipped » (activité déjà là, vivante ou supprimée : jamais écrite) > « Refused » > « New (edited) » > « New » ; ordre d'affichage Refused, New, New (edited), Exists ; seuls New et New (edited) sont créés ; doublon dans le lot : « Duplicate in current batch: <label> ».
**Sources** : Dom_Batch.bas (dépendance : Sch_Batch, Frm_BatchWizard).

### R-SMX-95 — Filtres Agenda / Milestones (règles pures)
Agenda « Weeks shown » : entier de 1 à 26, vide = 4 ; sinon « Type a whole number of weeks between 1 and 26. » ; ligne « Weeks shown: 4 ». Milestones « Show » : All Milestones (ALL), Late (LATE), Due in 4 Weeks (SOON), Missing Required (MISSING), Cancelled Without Justification (UNJUSTIFIED), Done (DONE) ; réglage stocké par code, vide ou inconnu = ALL ; « Choose what the Milestones sheet shows from the list. » ; choisir depuis le menu le filtre déjà en vigueur revient à ALL. Ligne conservée : LATE / SOON / DONE = État de la ligne ; MISSING = au moins un type requis manquant ; UNJUSTIFIED = au moins une annulation sans justification. « Project » : numéro de projet (comparé comme code), vide = « All ». Lignes d'information : « Show: Late  |  Project: All  |  12 of 45 Milestone(s) » et compteurs « Late | Due in 4 weeks | Missing required | Cancelled without justification | Done ».
**Sources** : Dom_ViewFilters.bas (dépendance : Dom_Agenda, Dom_Gates, Dom_BudgetFilters).

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-SMX-01 | Catalogue des colonnes fixes | Liste de 94 colonnes : code, en-tête, famille, table, colonne, drapeaux (K clé, E éditable, H masquée par défaut, D date, N nombre), sourcing | Voir table « Catalogue » ci-dessous | codé en dur (Smx_Columns) | Définit ce que chaque feuille peut montrer et éditer |
| C-SMX-02 | Colonnes fixes de la PN Level Schedule | Texte : codes joints par « | » ; vide = défaut | "" → PN, T.NNPO, T.DVPM, T.SPACE, PART, PDESC, T.ENGINE, T.PPAP | Réglage `Tracker_ScheduleFixedColumns` ; fenêtre Schedule Columns ; Hide This Column ; vue appliquée | Colonnes et ordre |
| C-SMX-03 | Colonnes fixes de la Project Schedule | idem | "" → PN, PNAME, P.MAM, P.BCM, P.ECAR, PIO | Réglage `Tracker_ProjectScheduleFixedColumns` | Colonnes et ordre |
| C-SMX-04 | Colonnes clés | PN (les deux feuilles), PART (PN Level Schedule) | — | codé en dur (flag K) | Toujours affichées, non masquables, non éditables |
| C-SMX-05 | Colonnes offertes par feuille | Project Schedule : famille PROJECT + STEP ; PN Level Schedule : tout sauf PSTEP | — | codé en dur | Limite la fenêtre de colonnes |
| C-SMX-06 | Mode Tasks | bool | false | Réglage `Tracker_ScheduleTasksMode` (menu View > Tasks) | Colonnes de tâche ; commun aux deux feuilles |
| C-SMX-07 | Mode Comments | bool | false | Réglage `Tracker_ScheduleCommentsMode` | Vue Comments (prioritaire) |
| C-SMX-08 | Mode Next Deadline | bool | false | Réglage `Tracker_ScheduleDeadlineMode` | Vue Next Deadline (jamais avec Tasks) |
| C-SMX-09 | Mode Lead Time | bool | false | Réglage `Tracker_ScheduleLeadTimeMode` | Vue Lead Time |
| C-SMX-10 | Mode Forecasted Cost | bool | false | Réglage `Tracker_ScheduleForecastCostMode` | Vue Forecasted Cost + colonne Total |
| C-SMX-11 | Priorité des modes | Comments > Lead Time > Forecasted Cost > Next Deadline > Dates | — | codé en dur | Mode servi quand plusieurs drapeaux sont vrais |
| C-SMX-12 | Stages cachés, PN Level Schedule | Texte : `Stage ID` séparés par « ; » | "" | Réglage `Tracker_ScheduleHiddenStages` | Colonnes des types de ces stages non dessinées |
| C-SMX-13 | Stages cachés, Project Schedule | idem | "" | Réglage `Tracker_ProjectScheduleHiddenStages` | idem |
| C-SMX-14 | Vue active, PN Level Schedule | Texte : `View ID` ; vide = Standard | "" | Réglage `Tracker_ScheduleView` | Repère « View: » et « (modified) » |
| C-SMX-15 | Vue active, Project Schedule | idem | "" | Réglage `Tracker_ProjectScheduleView` | idem |
| C-SMX-16 | Vues nommées | Table : View ID (VW-NN), Sheet (PROJECT / PART), View Name, Fixed Columns, Mode, Hidden Stages, Freeze Row, Freeze Column, Updated On | Table livrée vide | Table `tb_schedule_views` (feuille `_ScheduleViews`) ; Save View As..., Manage Views... | Affichages rappelables, partagés par l'équipe |
| C-SMX-17 | Nom réservé de la vue par défaut | « Standard » | — | codé en dur | Vue par défaut non stockée |
| C-SMX-18 | Longueur maximale d'un nom de vue | entier | 60 | codé en dur | Validation |
| C-SMX-19 | Caractère interdit dans un nom de vue | « | » | — | codé en dur | Validation |
| C-SMX-20 | Bornes des volets figés d'une vue | 0..16384 (0 = aucun) | — | codé en dur | Validation |
| C-SMX-21 | Textes de mode d'une vue | « Dates », « Next Deadline », « Comments », « Lead Time », « Forecasted Cost », suffixe « + Tasks » | — | codé en dur | Colonne `Mode` de `tb_schedule_views` |
| C-SMX-22 | Couleur d'en-tête famille Project | nombre 0..16777215 (BGR) | 9851952 (#305496) | Réglage `Tracker_ScheduleColor_Project` ; Setup > Settings > Schedule Colors... ; Change Color... | Fond des en-têtes de la famille |
| C-SMX-23 | Couleur famille Part | idem | 9851952 (#305496) | Réglage `Tracker_ScheduleColor_Part` | idem |
| C-SMX-24 | Couleur famille Transition (PN Level) | idem | 9851952 (#305496) | Réglage `Tracker_ScheduleColor_Transition` | idem |
| C-SMX-25 | Couleur famille Supplier | idem | 9851952 (#305496) | Réglage `Tracker_ScheduleColor_Supplier` | idem (fournisseur actuel et futur) |
| C-SMX-26 | Couleur famille Computed | idem | 9851952 (#305496) | Réglage `Tracker_ScheduleColor_Computed` | idem + toute famille inconnue |
| C-SMX-27 | Familles de colonnes | PROJECT « Project », PART « Part », TRANSITION « Transition » / « PN Level », ACTUAL_SUPPLIER et FUTURE_SUPPLIER « Supplier », DERIVED « Computed » ; rangs 1..5 | — | codé en dur | Groupes de la fenêtre de colonnes, couleurs |
| C-SMX-28 | Couleur d'un stage | « #RRGGBB » | contenu de `tb_project_stages` (autre sous-système) | Table `tb_project_stages.Color` ; Project Stages ; Change Color... | Fond des en-têtes d'activité et des bandes |
| C-SMX-29 | Stage d'un type, ordre, niveau, checklist, délai par défaut | `Stage`, `Sort Order` (nombre), `Level` (PROJECT ou autre), `Task Template` (titres séparés par « | »), `Default Lead Time` (jours) | contenu de `tb_activity_types` (autre sous-système) | Liste Activity Types ; Change Stage... | Feuille, ordre, bande, colonnes de tâche, défaut de Lead Time |
| C-SMX-30 | Mots d'état affichés | « Completed », « Cancelled », « Missing », « (no comment) », « All steps closed », « (no stage) » | — | codé en dur | Valeurs de cellule, base des règles de couleur |
| C-SMX-31 | Statuts d'activité / tâche / PN Level | OPEN, IN PROGRESS, BLOCKED, COMPLETED, CANCELLED (+ graphies historiques COMPLETE, CANCELED lues) | — | codé en dur (Sch_Data, autre sous-système) | Saisie, listes, familles d'état |
| C-SMX-32 | Statut de part | Active, Inactive | — | codé en dur (Dom_Rules) | Liste de PT.STAT |
| C-SMX-33 | Listes P.STAT, P.PHASE, P.GWT | listes fermées | fournies par Dom_Rules (autre sous-système) | codé en dur côté Dom_Rules | Validation des colonnes |
| C-SMX-34 | Liste P.TYPE | liste de valeurs | LIST_PROJECT_TYPE (toutes valeurs) | Liste configurable (autre sous-système) | Validation |
| C-SMX-35 | Liste SUBST | liste de valeurs | LIST_SUBSTANTIATION_TYPE (valeurs actives) | Liste configurable (autre sous-système) | Validation |
| C-SMX-36 | Liste P.CUR | codes de devise | Dat_Currencies.Codes() | Devises configurées (autre sous-système) | Validation |
| C-SMX-37 | Colonnes obligatoires | PNAME, PDESC, T.STAT, P.TYPE, P.STAT, P.PHASE, P.GWT, P.CUR, PT.STAT, ASNO, ASNAME, FSNO, FSNAME | — | codé en dur | Vide refusé |
| C-SMX-38 | Colonnes importées ECE (lecture seule) | T.EQNEW, T.EQOLD, T.ECR, T.ENEWPN, T.ECONS, T.ECECOM, P.ECECOM | — | codé en dur | Non éditables |
| C-SMX-39 | Colonnes recherchées (lecture seule) | T.UPRICE, T.TOOLING, T.RM, T.DEMAND | — | codé en dur | Valeurs lues ailleurs |
| C-SMX-40 | Longueur maximale d'un commentaire ECE affiché | entier | 255 (252 + « ... »), lignes jointes par « | » | codé en dur | Affichage |
| C-SMX-41 | Date minimale acceptée | date | 2000-01-01 | codé en dur (Dom_Dates) | Saisie de dates |
| C-SMX-42 | Formats de date acceptés | `yyyy-mm-dd`, `dd-mm-yyyy` | — | codé en dur | Saisie |
| C-SMX-43 | Lead Time : bornes | entier 0..36500 jours calendaires | — | codé en dur (Dom_Cpm) | Saisie et lecture |
| C-SMX-44 | Seuil « échéance proche » | jours | 14 | codé en dur | Règle jaune |
| C-SMX-45 | Couleur Completed | fond / texte | #C0E6F5 / #153D64 | codé en dur | Règle 1 |
| C-SMX-46 | Couleur Cancelled | fond / texte | #D9D9D9 / #595959 | codé en dur | Règle 2 |
| C-SMX-47 | Couleur Missing | fond / texte | #FAEABE / #BE5014 | codé en dur | Règle 3 |
| C-SMX-48 | Style « (no comment) » | texte | #595959 italique | codé en dur | Règle 4 |
| C-SMX-49 | Couleur date passée | fond / texte | #FFCDCE / #9E0000 | codé en dur | Règle 5 |
| C-SMX-50 | Couleur échéance proche | fond / texte | #FFFFCC / #706D00 | codé en dur | Règle 6 |
| C-SMX-51 | Style Lead Time par défaut | texte | #595959 italique | codé en dur | Distingue le défaut du type |
| C-SMX-52 | Couleurs vue Forecasted Cost | converti fond #FFF2CC italique ; fermé / manuel fond #D9D9D9 texte #595959 italique ; total fond #D9D9D9 gras | — | codé en dur | États de cellule de coût |
| C-SMX-53 | Légende vue Forecasted Cost | texte | « grey: locked, yellow: converted » | codé en dur | Ligne d'information |
| C-SMX-54 | Format des montants | format numérique | `#,##0.00;[Red]-#,##0.00` | codé en dur | Vue Forecasted Cost |
| C-SMX-55 | Tolérance d'égalité des montants | nombre | 0.005 (demi-cent) | codé en dur | « inchangé » |
| C-SMX-56 | En-tête du total | texte | « Total Forecasted Cost » | codé en dur | Dernière colonne |
| C-SMX-57 | Charte des en-têtes | police Aptos ; marine #1F2D3D ; gris #5C666A ; bordure #BEC3C8 ; en-tête tâche #CBD5E1 ; teinte tâche #F1F5F9 ; titre 16 pt ; info 9 pt | — | codé en dur | Aspect |
| C-SMX-58 | Hauteurs de ligne | titre 26 ; info 16 (20 Tasks) ; bandes 6 / 20 / 28 ; en-têtes 42 (58 Tasks) | — | codé en dur | Aspect |
| C-SMX-59 | Largeurs de colonne | activité 15 (30 Comments) ; tâche 12 (30) ; PN / PART 16 ; PNAME / ASNAME / FSNAME 24 ; STEP 30 ; « …COMMENTS » 32 ; « …DESCRIPTION » 28 ; autres 18 | — | codé en dur | Aspect |
| C-SMX-60 | Seuil du figeage par défaut | part de fenêtre défilable | 0.5 | codé en dur | Colonnes fixes figées ou non |
| C-SMX-61 | Repère du jour | date (numéro de série) | dérivé, réécrit à chaque rafraîchissement | Nom de classeur / réglage `Tracker_ScheduleToday` | Base des couleurs rouge / jaune |
| C-SMX-62 | Plafond de cellules par geste de saisie | entier | 2000 | codé en dur | Refus au-delà |
| C-SMX-63 | Plafond de refus affichés | entier | 5 | codé en dur | « ... and N more. » |
| C-SMX-64 | Delete : tâches listées / échecs listés | entiers | 10 / 5 | codé en dur | Longueur des listes |
| C-SMX-65 | Mass Update : plafond de cellules | entier | 50000 | codé en dur | Refus au-delà |
| C-SMX-66 | Mass Update : longueur maximale d'un texte | entier | 32767 | codé en dur (limite de cellule Excel) | « left as is » |
| C-SMX-67 | Mass Update : champs par famille | PN Level : T.STAT, SUBST, T.PRIO, T.PC, T.MAME, T.PCE, T.STOPE, T.COVEND, T.COM ; activité : A.STAT, A.FCST, A.LEAD, A.COM ; tâche : K.STAT, K.FCST, K.COM | — | codé en dur | Formulaire |
| C-SMX-68 | Mass Update : modes de commentaire | « Append », « Replace » | Append | codé en dur | Écriture des Comments |
| C-SMX-69 | Mass Update : séparateur Append | texte | `__________` | codé en dur | Mise en forme |
| C-SMX-70 | Mass Update : choix cellules sans activité | « Update the existing activities only », « Create the missing activities » | aucun (choix obligatoire) | codé en dur | Création ou non |
| C-SMX-71 | Mass Update : refus / éléments listés | entier | 10 | codé en dur | « ... and N more » |
| C-SMX-72 | Menu de cellule | liste d'entrées (catégorie, libellé, action, drapeaux) | voir R-SMX-86 | codé en dur (Smx_MenuSpec) | Clic droit cellule |
| C-SMX-73 | Menu d'en-tête | liste d'entrées | voir R-SMX-88 | codé en dur (Dom_HeaderMenu) | Clic droit en-tête |
| C-SMX-74 | Menu View du ruban | liste d'entrées | voir R-SMX-84 | codé en dur | Choix de mode, colonnes, stages, vues |
| C-SMX-75 | Filtre : noms listés quand des filtres sont perdus | entier | 3 | codé en dur | Barre d'état |
| C-SMX-76 | Filtre : opérateurs remis | seul, AND, OR, valeurs, couleur de cellule, couleur de police, dynamique, sans remplissage, police automatique | — | codé en dur | Conservation du filtre |
| C-SMX-77 | Zone libre : séparation et table minimale | 1 colonne vide ; table ≥ 3 colonnes | — | codé en dur | Frontière |
| C-SMX-78 | Zone libre : texte de la marque | texte | « Free area: your notes and calculations, kept by every refresh; it moves with the table » | codé en dur | Ligne 1 de la première colonne libre |
| C-SMX-79 | Zone libre des vues à largeur fixe | colonne de début | Variance 8 ; Agenda 12 ; Milestones 14 ; Baseline Comparison 11 | codé en dur | Autres feuilles |
| C-SMX-80 | Année de la demande annuelle | année | année civile courante | codé en dur | T.DEMAND |
| C-SMX-81 | Agenda : Weeks shown | entier 1..26 | 4 | Fenêtre Agenda Filters... (réglage, autre sous-système) | Semaines montrées |
| C-SMX-82 | Milestones : filtre Show | ALL, LATE, SOON, MISSING, UNJUSTIFIED, DONE (libellés All Milestones, Late, Due in 4 Weeks, Missing Required, Cancelled Without Justification, Done) | ALL | Fenêtre Milestone Filters... (réglage, autre sous-système) | Lignes montrées |
| C-SMX-83 | Milestones : filtre Project | numéro de projet ; vide = « All » | vide | Fenêtre Milestone Filters... | Lignes montrées |
| C-SMX-84 | Assistant de lot : verdicts | « New », « New (edited) », « Exists: skipped », « Refused » | — | codé en dur (Dom_Batch) | Lignes de Review |

### Catalogue des colonnes fixes (C-SMX-01), dans l'ordre du code

Drapeaux : K = clé ; E = éditable ; H = masquée par défaut ; D = date ; N = nombre. « Sourcing » = rôle / champ de la ligne de sourcing écrite.

| Code | En-tête | Famille | Table . colonne | Drapeaux | Sourcing |
| --- | --- | --- | --- | --- | --- |
| PN | Project number (RSG/PID) | PROJECT | tb_projects . Project Number | K | |
| PNAME | Project name | PROJECT | tb_projects . Project Name | E | |
| P.MAM | MAM # | PROJECT | tb_projects . MAM # | E | |
| P.BCM | Business Case # | PROJECT | tb_projects . Business Case # | E | |
| P.ECAR | eCAR # | PROJECT | tb_projects . eCAR # | E | |
| PIO | Project IO # (Budget and Capital) | PROJECT | tb_projects . Project IO # (Budget and Capital) | E | |
| P.SCOPE | Project Scope | PROJECT | tb_projects . Project Scope | H E | |
| P.LEADER | Project Leader name | PROJECT | tb_projects . Project Leader name | H E | |
| P.START | Project Start date (Handoff de WATS) | PROJECT | tb_projects . Project Start date (Handoff de WATS) | H D E | |
| T.NNPO | NNPO # | TRANSITION | tb_transition . NNPO # | E | |
| T.DVPM | DVPM / CRAM / CR # | TRANSITION | tb_transition . DVPM / CRAM / CR # | E | |
| T.SPACE | Project Space | TRANSITION | tb_transition . Project Space | E | |
| PART | Part number | PART | tb_parts . Part Number | K | |
| PDESC | PN Description | PART | tb_parts . PN Description | E | |
| T.ENGINE | PN Engine Model | TRANSITION | tb_transition . PN Engine Model | E | |
| T.PPAP | PPAP PN Flag | TRANSITION | tb_transition . PPAP PN Flag | E | |
| T.UPRICE | Unit Price (future source) | DERIVED | tb_sourcing . Unit Cost | H N | |
| T.NRE | PN NRE status (Payed) | TRANSITION | tb_transition . PN NRE status (Payed) | H E | |
| T.DEVQTY | Development part QTY | TRANSITION | tb_transition . Development part QTY | H E N | |
| T.CONTQTY | Contingency part QTY | TRANSITION | tb_transition . Contingency part QTY | H E N | |
| T.TOOLING | Tooling cost | DERIVED | tb_sourcing . Tooling Cost | H N | |
| T.ECENO | ECE # | TRANSITION | tb_transition . ECE # | H E | |
| T.PNSTAT | PN Status (DVP/CR/CRAM) | TRANSITION | tb_transition . PN Status (DVP/CR/CRAM) | H E | |
| T.PCE | PCE name | TRANSITION | tb_transition . PCE name | H E | |
| T.STOPE | STO name | TRANSITION | tb_transition . STO name | H E | |
| T.MAME | MA name | TRANSITION | tb_transition . MA name | H E | |
| T.NHA | PN NHA | TRANSITION | tb_transition . PN NHA | H E | |
| T.RM | PN RM (To be review) | DERIVED | tb_sourcing . Raw Material | H | |
| T.RMINFO | RM information | TRANSITION | tb_transition . RM information | H E | |
| AUSM | PN VSM - USM (current) | TRANSITION | tb_transition . PN VSM - USM (current) | H E | CURRENT / Material Supply Mode |
| FUSM | PN VSM - USM (future) | TRANSITION | tb_transition . PN VSM - USM (future) | H E | FUTURE / Material Supply Mode |
| T.APLANT | PN Plant location (current) | TRANSITION | tb_transition . PN Plant location (current) | H | |
| T.FPLANT | PN Plant location (future) | TRANSITION | tb_transition . PN Plant location (future) | H | |
| T.PURCH | PN Purchase organisation | TRANSITION | tb_transition . PN Purchase organisation | H E | |
| ASNAME | PN Current supplier name | ACTUAL_SUPPLIER | tb_suppliers . Supplier Name | H E | CURRENT / Supplier Name |
| ASNO | PN current supplier code | TRANSITION | tb_transition . PN current supplier code | H E | CURRENT / Supplier Number |
| FSNAME | PN future supplier name | FUTURE_SUPPLIER | tb_suppliers . Supplier Name | H E | FUTURE / Supplier Name |
| FSNO | PN future Supplier code | TRANSITION | tb_transition . PN future Supplier code | H E | FUTURE / Supplier Number |
| FSCTRY | PN Supplier Country | FUTURE_SUPPLIER | tb_suppliers . Country | H | |
| T.COM | PN Comments | TRANSITION | tb_transition . PN Comments | H E | |
| T.ACTION | PN Actionnees | TRANSITION | tb_transition . PN Actionnees | H E | |
| T.DEMAND | PN yearly demand | DERIVED | tb_part_demand . Quantity | H N | |
| T.NNPODT | PN NNPO Date | TRANSITION | tb_transition . PN NNPO Date | H D E | |
| T.CART | PN Shopping cart # | TRANSITION | tb_transition . PN Shopping cart # | H E | |
| T.TOOLGO | PN Tooling - Go- Nogo | TRANSITION | tb_transition . PN Tooling - Go- Nogo | H E | |
| T.PPAPST | PPAP PN Status (Interim D to Full) | TRANSITION | tb_transition . PPAP PN Status (Interim D to Full) | H E | |
| T.PPAPQTY | PPAP PN Quantity of pces @ PWC | TRANSITION | tb_transition . PPAP PN Quantity of pces @ PWC | H E N | |
| T.RFA | PN RFA # | TRANSITION | tb_transition . PN RFA # | H E | |
| T.RFAST | PN RFA Status | TRANSITION | tb_transition . PN RFA Status | H E | |
| T.QN | PN QN # | TRANSITION | tb_transition . PN QN # | H E | |
| T.QNST | PN QN # Status | TRANSITION | tb_transition . PN QN # Status | H E | |
| T.COVEND | Current supplier coverage end date | TRANSITION | tb_transition . Current Supplier Coverage End Date | H D E | |
| STEP | Current Step | DERIVED | (calculée) | H | |
| PSTEP | Project Status (Current Step) | PROJECT | tb_projects . Project Status | H | |
| ASCOM | Actual Supplier Comments | ACTUAL_SUPPLIER | tb_suppliers . Comments | H E | |
| OCS | Other Current Suppliers | DERIVED | (calculée) | H N | |
| FSCOM | Future Supplier Comments | FUTURE_SUPPLIER | tb_suppliers . Comments | H E | |
| SUBST | PN Level Substantiation Type | TRANSITION | tb_transition . Substantiation Type | H E | |
| P.REL | Project Related Project | PROJECT | tb_projects . Related project | H E | |
| P.COM | Project Comments | PROJECT | tb_projects . Comments | H E | |
| P.DESC | Project Description | PROJECT | tb_projects . Project Description | H E | |
| P.TYPE | Project Type | PROJECT | tb_projects . Project Type | H E | |
| P.STAT | Project Status | PROJECT | tb_projects . Project Status | H E | |
| P.PHASE | Project Phase | PROJECT | tb_projects . Project Phase | H E | |
| P.CAT | Project Category | PROJECT | tb_projects . Project Category | H E | |
| P.BU | Project Business Unit | PROJECT | tb_projects . Business Unit | H E | |
| P.ENG | Project Engine Family | PROJECT | tb_projects . Engine Family | H E | |
| P.GRP | Project Grouping | PROJECT | tb_projects . Project Grouping | H E | |
| P.SPACE | Project Space (project) | PROJECT | tb_projects . Project Space | H E | |
| P.DEPT | Project Department Name | PROJECT | tb_projects . Department Name | H E | |
| P.DEPTNO | Project Department Number | PROJECT | tb_projects . Department Number | H E | |
| P.GWT | Project GWT Gate Status | PROJECT | tb_projects . GWT Gate Status | H E | |
| P.ECE | Project ECE Number | PROJECT | tb_projects . ECE Number | H E | |
| P.WBS | Project WBS Number | PROJECT | tb_projects . WBS Number | H E | |
| P.S200 | Project SAP 200 000000 | PROJECT | tb_projects . SAP 200 000000 | H E | |
| P.S800 | Project SAP 800 000000 | PROJECT | tb_projects . SAP 800 000000 | H E | |
| P.NET | Project Network Number | PROJECT | tb_projects . Network Number | H E | |
| P.EMO | Project EMO Number | PROJECT | tb_projects . EMO Number | H E | |
| P.END | Project End Date | PROJECT | tb_projects . Project End Date | H D E | |
| P.CUR | Project Budget Currency | PROJECT | tb_projects . Budget Currency | H E | |
| P.PTPL | Phase Template | PROJECT | tb_projects . Phase Template | H E | |
| PT.STAT | Part Status | PART | tb_parts . Status | H E | |
| PT.COM | Part Comments | PART | tb_parts . Comments | H E | |
| T.NEWPN | PN Level New Part Number | TRANSITION | tb_transition . New Part Number | H E | |
| T.STAT | PN Level Status | TRANSITION | tb_transition . Status | H E | |
| T.PC | PN Level Project Coordinator | TRANSITION | tb_transition . Project Coordinator | H E | |
| T.PRIO | PN Level Priority | TRANSITION | tb_transition . Priority | H E | |
| T.EQNEW | PN Level ECE QTY New HW | TRANSITION | tb_transition . ECE QTY New HW | H | |
| T.EQOLD | PN Level ECE QTY Old HW | TRANSITION | tb_transition . ECE QTY Old HW | H | |
| T.ECR | PN Level ECE Change Request | TRANSITION | tb_transition . ECE Change Request | H | |
| T.ENEWPN | PN Level ECE New PN Required | TRANSITION | tb_transition . ECE New PN Required | H | |
| T.ECONS | PN Level ECE Consumed Material Qty | TRANSITION | tb_transition . ECE Consumed Material Qty | H | |
| T.ECECOM | PN Level ECE Comments | TRANSITION | tb_transition . ECE Comments | H | |
| P.ECECOM | Project ECE Comments | PROJECT | tb_projects . ECE Comments | H | |

## 4. Données

Clés entre parenthèses ; « L » lu, « E » écrit par ce sous-système (directement ou par le propriétaire désigné).

| Table | Colonnes utilisées | Sens / type | L / E | Relations et valeurs dérivées |
| --- | --- | --- | --- | --- |
| `tb_projects` (Project ID ; clé métier Project Number) | Project ID, Project Number, Project Name, Project Status, Budget Currency, Phase Template, Related project, Project Start date (Handoff de WATS), Project End Date + toutes les colonnes PROJECT du catalogue | Projet ; textes, dates, listes | L ; E pour les colonnes éditables du catalogue | Ligne de la Project Schedule ; PSTEP dérivé ; Project Name recopié vers PN Levels et activités |
| `tb_parts` (Part ID ; clé métier Part Number) | Part ID, Part Number, PN Description, Status, Comments | Part | L ; E (PDESC, PT.STAT, PT.COM) | Jointure par Part Number depuis `tb_transition` ; Part ID vers `tb_part_demand` |
| `tb_transition` (Transition ID) | Transition ID, Project Number, Part Number, Project Name (copie), Status, PN current supplier code, PN future Supplier code + toutes les colonnes TRANSITION du catalogue | PN Level (transition d'une pièce dans un projet) | L ; E via le propriétaire du formulaire PN Level | Ligne de la PN Level Schedule (clé projet + part, dédoublonnée) ; Current Step dérivé |
| `tb_suppliers` (Supplier ID ; clé métier Supplier Number) | Supplier Number, Supplier Name, Country, Comments | Fournisseur | L ; E (Comments via ASCOM / FSCOM) | Jointure par les codes fournisseur de la transition |
| `tb_sourcing` (Sourcing ID) | Sourcing ID, Transition ID, Sourcing Role (CURRENT / FUTURE), Supplier Number, Supplier Name, Material Supply Mode, Unit Cost, Tooling Cost, Raw Material | Lignes de sourcing d'un PN Level | L ; E via Sch_Sourcing (Supplier Number, Material Supply Mode) | OCS = nb CURRENT − 1 ; T.UPRICE / T.TOOLING / T.RM = première ligne FUTURE |
| `tb_part_demand` (Demand ID) | Part ID, Year, Quantity | Demande annuelle | L | T.DEMAND = Quantity de l'année courante |
| `tb_activities` (Activity ID) | Activity ID, Project Number, Part Number, Activity Type, Status, Forecasted Completion Date, Comments, Lead Time, Currency, Spread Mode, Updated On (+ Start Date et Forecasted Cost via les propriétaires) | Activité | L ; E (statut, date prévue, commentaire, lead time, coût prévu, création, suppression logique) | Cellule = (ligne projet / PN Level, colonne type) ; première activité d'un couple gagne |
| `tb_tasks` (Task ID) | Task ID, Activity ID, Title, Status, Forecast Date, Comments, Completed On, Created On, Updated On | Tâche d'une activité | L ; E | Colonne de tâche par Title ; échéance combinée en Next Deadline |
| `tb_activity_types` | Activity Type Name, Activity Type Code, Level, Sort Order, Stage, Task Template, Default Lead Time, Is Active | Type d'activité | L | Feuille (Level), ordre, bande (Stage), colonnes de tâche (Task Template), défaut de Lead Time |
| `tb_project_stages` (Stage ID) | Stage ID, Stage Name, Sort Order, Color | Stage (phase) | L | Bande et couleur d'en-tête ; stages cachés par Stage ID |
| `tb_schedule_views` (View ID « VW-NN ») | View ID, Sheet, View Name, Fixed Columns, Mode, Hidden Stages, Freeze Row, Freeze Column, Updated On | Vues nommées, réglages partagés, hors reporting | L ; E | Une vue par feuille ; nom unique par feuille |
| `tb_phase_templates` | Template ID, Template Name | Modèles de phases | L | Validation de P.PTPL |
| Réglages (Dat_Settings) | `Tracker_ScheduleFixedColumns`, `Tracker_ProjectScheduleFixedColumns`, `Tracker_ScheduleTasksMode`, `Tracker_ScheduleCommentsMode`, `Tracker_ScheduleDeadlineMode`, `Tracker_ScheduleLeadTimeMode`, `Tracker_ScheduleForecastCostMode`, `Tracker_ScheduleHiddenStages`, `Tracker_ProjectScheduleHiddenStages`, `Tracker_ScheduleView`, `Tracker_ProjectScheduleView`, `Tracker_ScheduleColor_<Project|Part|Transition|Supplier|Computed>`, `Tracker_ScheduleToday` | Réglages du classeur (partagés) | L ; E | Voir section 3 |
| Lignes de budget FORECAST, devises, étalements manuels | (Dat_Forecast, Dat_Currencies, Dat_Spread — autre sous-système) | Montants prévus par activité | L ; E via Sch_ActivityBudget | Total par activité en devise du projet ; état converted / manual |

Valeurs dérivées non stockées : Current Step, Project Status (Current Step), Other Current Suppliers, échéance combinée Next Deadline, total de ligne Forecasted Cost, état de cellule de coût, marque « (modified) », horodatage « Last refreshed ».

## 5. Points d'attention pour le portage

- **Propre à Excel, à ne pas reproduire tel quel** : détection des lignes / colonnes insérées, triées ou écrasées et redessin de réparation ; réparation des formats après collage ; plafond de 2 000 cellules par geste et de 50 000 pour Mass Update ; limite de 32 767 caractères ; note de coût portée par le format numérique ; noms de classeur pour le repère du jour et la frontière de la zone libre ; report des redessins pendant un événement de feuille ; règle « cellule laissée telle quelle » (Dom_CellEdit) ; écriture partielle des lignes modifiées et comparaison des clés avant écriture (Dom_RowWrite, plafond de 64 séries) ; conservation du filtre automatique par en-tête ; chunking d'adresses à 240 caractères.
- **Vrai besoin métier derrière ces mécanismes** : un geste = une transaction + un seul rafraîchissement + refus regroupés ; valeurs seules au collage ; lignes filtrées exclues de toute écriture de masse et annoncées ; filtre et figeage de l'utilisateur jamais perdus ; zone de notes personnelles à côté de la grille qui survit aux rafraîchissements ; couleurs d'échéance qui basculent au changement de jour sans action.
- **Delete est contextuel** : il efface une date OU supprime l'enregistrement selon ce que la cellule montrait. Surprenant mais voulu ; les questions Oui / Non / Annuler et le texte d'impact font partie du contrat. La suppression est logique et restaurable.
- **Une colonne d'activité n'existe que si une activité de ce type existe**. Un type neuf sans activité est invisible dans la grille tant qu'on n'a pas créé une première activité ailleurs (assistant, formulaire). À trancher pour l'application générique (colonnes de types configurés mais vides).
- **Niveau PROJECT vs autre** : la répartition des types entre les deux feuilles repose sur une seule valeur (`Level` = PROJECT). Une application générique devra généraliser « niveau de la ligne » (projet, élément de WBS, lot).
- **Le catalogue de 94 colonnes fixes est codé en dur** et très spécifique au métier (PN, PPAP, NNPO, ECE, SAP…). Pour l'application générique : catalogue de champs configurable par entité, avec par champ : entité propriétaire, type (texte, date, quantité, liste, référence), obligatoire, éditable en grille, masqué par défaut, clé.
- **Écritures à travers la grille vers plusieurs entités** : une même ligne édite projet, part, PN Level, fournisseur et sourcing. Un enregistrement partagé montré sur plusieurs lignes reçoit une seule valeur par geste (règle de conflit R-SMX-56).
- **Les modes sont globaux aux deux feuilles et au classeur** (donc à toute l'équipe), alors que colonnes, stages cachés et vue active sont par feuille ; les vues nommées sont partagées. En multi-utilisateur serveur, décider ce qui devient préférence par utilisateur (mode, vue active, filtre, figeage) et ce qui reste partagé (vues nommées).
- **Concurrence** : le modèle suppose un seul rédacteur par classeur ; la « péremption » est détectée localement (modèle vs tables) et résolue par redessin + « refaites le geste ». Aucun verrou ni fusion. Sur serveur : contrôle de version par enregistrement et messages équivalents à « This cell had changed and now shows its current value ».
- **Undo de session** (10 changements, non persisté) refusé si la donnée a bougé ; il ne recalcule rien.
- **Rien n'est recalculé par la saisie d'un Lead Time** : l'utilisateur doit lancer Update Line / Update All. À conserver ou à remplacer par un recalcul explicite.
- **Vue Forecasted Cost** : geste tout ou rien, contrairement aux autres vues (refus cellule par cellule). Les cellules converties, fermées ou à étalement manuel sont verrouillées et proposent un outil.
- **Next Deadline et Tasks sont exclusifs** ; choisir Next Deadline coupe Tasks avec un avertissement.
- **Libellés incohérents à unifier** : « Next Deadline » (menu de cellule, vues), « Next Deadline Date » (ruban), « Next Deadline date » (ligne d'information), identifiants internes `NextMilestone` / `DeadlineMode` ; famille « Transition » affichée « PN Level ».
- **Désaccords documentation / code relevés** (le code fait foi) : colonnes par défaut du README périmées (R-SMX-08) ; liste P.CUR « USD / CAD » du README vs devises configurées (R-SMX-53) ; champs Mass Update du README sans Lead Time (R-SMX-70) ; catégorie « Transition » du README vs « PN Level » ; sous-menu « Budget » annoncé en commentaire mais absent (R-SMX-86) ; commentaire de Smx_HeaderMenu disant « no sub-menu » alors que Show Stage et Views sont des sous-menus ; commentaire de Smx_Style disant que la ligne 1 porte « Schedule Matrix » alors que le code écrit le nom de la feuille.
- **Dom_ViewFilters et Dom_Batch** figurent dans le périmètre demandé mais servent d'autres écrans (Agenda, Milestones, assistant Add Parts Activities) ; seules leurs règles pures sont inventoriées ici (R-SMX-94, R-SMX-95).
- **Lecture seule** : les entrées Choose Columns..., Freeze / Unfreeze, Refresh et l'application d'une vue ne sont pas marquées « écrit » ; l'application d'une vue en lecture seule change l'affichage sans rien enregistrer.

## 6. Non couvert

- `frm_schedule_columns` (fenêtre Schedule Columns) : non lu ; décrit d'après 04-sop-schedule.md et Smx_Menu.bas.
- `04-sop-schedule.md` : lu pour les parties Schedule (lignes 1-345, 436-755, 880-939) ; les sections création en lot, formulaire PN Level, fournisseurs, recalcul de dates, baselines, Gantt et Milestones relèvent d'autres sous-systèmes et n'ont pas été lues en entier.
- Règles d'activation des entrées `Sch_*`, `Doc_*`, `Bsl_*`, `Ref_*` du menu de cellule (Sch_RibbonState, App_Ribbon) : hors périmètre, non lues.
- Dépendances nommées mais non lues : Sch_Activities, Sch_Tasks, Sch_Transitions, Sch_Sourcing, Sch_ActivityBudget, Sch_Batch, Dat_Forecast, Dat_Currencies, Dat_Spread, Dom_Forecast, Dom_ManualSpread, Dom_Undo / App_Undo, Rnd_Filter, Rnd_Zone, Rnd_Menu (seul l'en-tête des drapeaux a été consulté), Dom_Rules (contenu des listes P.STAT, P.PHASE, P.GWT non relevé), Dom_Dates, Dom_Gates, Dom_Agenda.
- `ribbon/base.xml` : non lu ; les emplacements de ruban sont cités d'après les commentaires du code et le SOP.
