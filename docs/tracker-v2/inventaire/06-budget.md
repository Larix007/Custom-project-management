# Budget (BUD) — feuille Budget (Budget Matrix), entrées, BASELINE / FORECAST / ACTUAL, ajustements, mois clos, bons de commande

## 1. Fonctionnalités

### F-BUD-01 — Ouvrir la feuille Budget (Budget Matrix)
- **Déclencheur** : ruban Home > Navigate (contrôle `Bmx_OpenMatrix`) ; « Open Budget » depuis la liste Budget Entries.
- **Ce que fait l'utilisateur** : ouvre la feuille « Budget » (ancien titre « Budget Matrix ») sur le projet mémorisé.
- **Résultat** : grille Projet > PN Level > Budget Type > Expense Category > Activity par colonnes de période, avec titre, notice, deux lignes de filtres, en-têtes, lignes de totaux, colonne Total.
- **Sources** : Bmx_View.bas, Bmx_Sheet.bas, Bmx_Text.bas, Dom_BudgetGrid.bas, Dom_BudgetRows.bas.

### F-BUD-02 — Refresh Budget et redessin automatique
- **Déclencheur** : Home > View > Refresh Budget (`Bmx_RefreshMatrix`), menu contextuel « Refresh Budget », activation de la feuille.
- **Ce que fait l'utilisateur** : demande le recalcul, ou revient simplement sur la feuille.
- **Résultat** : la grille est reconstruite quand un réglage ou une table surveillée a changé ; après une saisie, seules les lignes touchées sont repeintes ; un modèle périmé provoque un redessin et un message demandant de refaire le geste.
- **Sources** : Bmx_View.bas, Bmx_Edit.bas, Bmx_Menu.bas.

### F-BUD-03 — Budget Filters...
- **Déclencheur** : Budget > View > Budget Filters... (`Bmx_OpenFilters`), menu contextuel View > Budget Filters....
- **Ce que fait l'utilisateur** : règle Project, View, Budget Type, Activity Status, Activity Types..., From, To, Detailed Months, Baseline Version, Level, Past Months, Currency, « Show the project total », « Show totals by Budget Type and Expense Category ».
- **Résultat** : tout est validé avant écriture, seuls les réglages modifiés sont enregistrés, la grille est reconstruite.
- **Sources** : Bmx_Filters.bas, Dom_BudgetFilters.bas, Bmx_View.bas.

### F-BUD-04 — Changer de vue
- **Déclencheur** : menu contextuel View > Baseline / Forecast / Actual / Forecast + Actual / All (la vue affichée est cochée) ; champ View de Budget Filters.
- **Ce que fait l'utilisateur** : choisit une des cinq vues.
- **Résultat** : vue mono-type (une ligne par nœud) ou multi-types (libellé de structure + une ligne par type d'entrée) ; réglage `Tracker_BudgetView` mis à jour.
- **Sources** : Bmx_Menu.bas, Bud_Context.bas, Dom_BudgetGrid.bas, Dom_BudgetRows.bas.

### F-BUD-05 — Filtre par activité (Activity Types, Activity Status)
- **Déclencheur** : Budget Filters, champ Activity Status et bouton « Activity Types... ».
- **Ce que fait l'utilisateur** : coche des types d'activité (aucun coché = tous), choisit All / Active / Completed / Cancelled.
- **Résultat** : seules les entrées des activités retenues sont additionnées ; les lignes sans activité sont masquées ; la grille passe en « ACTUAL ONLY » (seul un ACTUAL sur une ligne affichée peut être saisi).
- **Sources** : Bmx_ActivityFilter.bas, Bmx_Filters.bas, Dom_BudgetFilters.bas.

### F-BUD-06 — Afficher ou masquer le total du projet
- **Déclencheur** : case « Show the project total » de Budget Filters.
- **Ce que fait l'utilisateur** : coche ou décoche.
- **Résultat** : les lignes TOTAL (une « TOTAL PROJECT » ou une « TOTAL <type> » par type affiché) sont en tête ou absentes ; sans elles le total FORECAST ne peut pas être tapé.
- **Sources** : Bmx_View.bas, Dom_BudgetGrid.bas (WithProjectTotal), Bmx_Text.bas.

### F-BUD-07 — Totaux par Budget Type et Expense Category (« All PN Levels »)
- **Déclencheur** : case « Show totals by Budget Type and Expense Category » de Budget Filters.
- **Ce que fait l'utilisateur** : coche la case.
- **Résultat** : un bloc « All PN Levels » après les lignes de total : par type d'entrée, une ligne par Budget Type puis une par Expense Category, tous PN Levels confondus.
- **Sources** : Bmx_Groups.bas, Dom_BudgetGroups.bas.

### F-BUD-08 — Devise d'affichage
- **Déclencheur** : champ Currency de Budget Filters.
- **Ce que fait l'utilisateur** : choisit une devise autre que celle du projet.
- **Résultat** : montants convertis, Budget en lecture seule (« READ-ONLY -- amounts converted ... ») ; le choix est mémorisé par projet ; sans taux, retour à la devise du projet avec message.
- **Sources** : Bmx_View.bas, Bmx_Filters.bas, Bmx_Text.bas (dépendance : Dat_Currencies, Dom_Currency).

### F-BUD-09 — Fenêtre de colonnes glissante
- **Déclencheur** : From, To, Detailed Months, Past Months de Budget Filters.
- **Ce que fait l'utilisateur** : fixe la période et le nombre de mois détaillés.
- **Résultat** : mois détaillés à partir du mois courant, puis colonnes annuelles (« Remaining yyyy », « Total yyyy », « yyyy », « (partial) »), « Past yyyy » en mode By Year, puis « Before », « After », « Not dated » si nécessaire, puis « Total ».
- **Sources** : Dom_BudgetGrid.bas, Dom_BudgetOutside.bas, Bmx_Text.bas.

### F-BUD-10 — Niveau d'affichage (Level)
- **Déclencheur** : champ Level de Budget Filters.
- **Ce que fait l'utilisateur** : choisit PN_LEVEL, BUDGET_TYPE, CATEGORY ou ACTIVITY.
- **Résultat** : l'arbre est coupé à cette profondeur (rien n'est construit en dessous) ; les groupes sont pliables (plan Excel).
- **Sources** : Dom_BudgetTree.bas (DisplayDepth), Dom_BudgetRows.bas, Bmx_Sheet.bas.

### F-BUD-11 — Saisir un ACTUAL dans une cellule mensuelle
- **Déclencheur** : frappe dans une cellule bleue d'une ligne ACTUAL (mois ouvert).
- **Ce que fait l'utilisateur** : tape un montant, 0 ou vide.
- **Résultat** : l'entrée du mois est créée, modifiée ou supprimée (vide = suppression, 0 = montant explicite), après la question « Budget Under Purchase Order » le cas échéant ; la ligne est repeinte.
- **Sources** : Bmx_Edit.bas, Bud_Entries.bas, Dom_BudgetCell.bas.

### F-BUD-12 — Coller ou effacer plusieurs cellules ACTUAL
- **Déclencheur** : collage, recopie ou effacement sur plusieurs cellules.
- **Ce que fait l'utilisateur** : colle des valeurs sur une ou plusieurs lignes ACTUAL, dans un seul mois.
- **Résultat** : refus global si plusieurs mois ACTUAL changent ; sinon écriture cellule par cellule et rapport « N cell(s) updated. Cells skipped: ... ».
- **Sources** : Bmx_Edit.bas, Bmx_Text.bas (PasteReport), Dom_BudgetActual.bas.

### F-BUD-13 — Add Entry... (formulaire d'entrée)
- **Déclencheur** : Budget > Entries > Add Entry (`Bud_AddEntry`), menu contextuel Budget > Add Entry....
- **Ce que fait l'utilisateur** : choisit activité ou PN Level, Budget Type, Expense Category, Period Month, montant, PO Number, Source Reference, Comments.
- **Résultat** : une entrée ACTUAL (toujours ACTUAL) est créée pour un mois.
- **Sources** : Bud_EntryForm.bas, Bud_Entries.bas, Dom_BudgetActual.bas, Bud_Period.bas.

### F-BUD-14 — Ouvrir ou modifier l'entrée d'une cellule (Edit Month...)
- **Déclencheur** : double-clic sur un mois d'une ligne ACTUAL ; menu « Edit Month... ».
- **Ce que fait l'utilisateur** : modifie montant, PO Number, Source Reference, Comments, ou la ligne de l'entrée ; choisit l'entrée dans « Entries of this Cell » quand la cellule en tient plusieurs.
- **Résultat** : entrée mise à jour, déplacée de ligne (dans le même mois) ou nouvelle entrée sur la ligne et le mois de la cellule.
- **Sources** : Bud_EntryForm.bas, Dom_BudgetCell.bas, Bmx_Edit.bas.

### F-BUD-15 — Supprimer une entrée depuis le formulaire
- **Déclencheur** : bouton de suppression du formulaire (titre « Delete Budget Line »).
- **Ce que fait l'utilisateur** : confirme.
- **Résultat** : l'entrée est supprimée (y compris dans un mois à venir ; avec raison dans un mois clos).
- **Sources** : Bud_EntryForm.bas, Bud_Corrections.bas.

### F-BUD-16 — Delete Line...
- **Déclencheur** : Budget > Entries > Delete Line (`Bud_DeleteLine`), menu Budget > Delete Line....
- **Ce que fait l'utilisateur** : sélectionne une ligne ACTUAL à entrées directes et confirme.
- **Résultat** : toutes les entrées directes visibles de la ligne sont supprimées, une ligne de journal par mois clos.
- **Sources** : Bud_EntryForm.bas, Bud_Entries.bas (DeleteLineProblem, DeleteLine), Dom_BudgetPeriod.bas (ClosedMonths).

### F-BUD-17 — Close Month...
- **Déclencheur** : Budget > Entries > Close Month... (`Bud_CloseMonth`), menu Budget > Close Month....
- **Ce que fait l'utilisateur** : confirme la clôture du plus ancien mois ouvert.
- **Résultat** : `Tracker_ActualsClosedThrough` avance d'un mois ; ligne dans tb_log ; note « Actuals closed through <Mon yyyy>. ».
- **Sources** : Bud_Period.bas, Dom_BudgetPeriod.bas.

### F-BUD-18 — Reopen Month...
- **Déclencheur** : Budget > Entries > Reopen Month... (`Bud_ReopenMonth`), menu Budget > Reopen Month....
- **Ce que fait l'utilisateur** : confirme la réouverture du dernier mois clos.
- **Résultat** : le réglage recule d'un mois ; ligne dans tb_log ; note « <Mon yyyy> reopened for the actuals. ».
- **Sources** : Bud_Period.bas, Dom_BudgetPeriod.bas.

### F-BUD-19 — Offre de clôture du mois précédent
- **Déclencheur** : automatique à partir du jour 20 du mois, quand le mois précédent est encore ouvert.
- **Ce que fait l'utilisateur** : répond Oui ou Non à « Close <Mon yyyy>? Its actuals will then need a reason to change. ».
- **Résultat** : Oui clôt le mois (journalisé « the offer of the month ») ; l'offre n'est faite qu'une fois par classeur, mois et session, jamais en lecture seule.
- **Sources** : Bud_Period.bas, Dom_BudgetPeriod.bas (TryOffer).

### F-BUD-20 — Corriger un ACTUAL d'un mois clos
- **Déclencheur** : toute modification d'un montant ACTUAL d'un mois clos (cellule, collage, formulaire, Delete Line, ajustement de sous-total).
- **Ce que fait l'utilisateur** : saisit une raison obligatoire dans « Correct a Closed Month » (mémo « Reason for the correction », bouton « Save Correction »).
- **Résultat** : le montant est écrit et une ligne du journal `tb_actual_corrections` est ajoutée dans le même commit.
- **Sources** : Bud_Corrections.bas, Dom_ActualCorrection.bas, Bmx_Edit.bas.

### F-BUD-21 — Consulter le journal des corrections
- **Déclencheur** : menu « Corrections of this Month... » (cellule) ; Budget > Entries > Corrections... (`Bud_Corrections`) (projet).
- **Ce que fait l'utilisateur** : lit la liste.
- **Résultat** : fenêtre en lecture seule (« Corrections of this Month » / « Corrections of the Actuals »), les plus récentes d'abord, lignes supprimées comprises pour le projet.
- **Sources** : Bud_Corrections.bas, Dom_ActualCorrection.bas, Bmx_Menu.bas.

### F-BUD-22 — FORECAST calculé à partir des activités
- **Déclencheur** : tout affichage de la feuille Budget dans une vue qui montre le FORECAST.
- **Ce que fait l'utilisateur** : rien (il renseigne Forecasted Cost, Spread Mode, dates et lead time sur les activités).
- **Résultat** : chaque activité comptée donne des montants par mois (plus un « Not dated ») dans la devise du projet ; aucune entrée FORECAST n'est tapée.
- **Sources** : Dom_Forecast.bas, Dom_Spread.bas (dépendance : Dat_Forecast).

### F-BUD-23 — Taper un mois de FORECAST sur la ligne d'une activité
- **Déclencheur** : frappe dans un mois d'une ligne FORECAST d'activité.
- **Ce que fait l'utilisateur** : tape le montant du mois.
- **Résultat** : si l'activité est en Spread Mode Manual (montants), la ligne du mois de son spread manuel est écrite et son Forecasted Cost ajusté ; sinon la cellule est remise et l'application propose d'ouvrir l'activité ou la liste de la cellule.
- **Sources** : Bmx_ForecastEdit.bas, Dom_ForecastEdit.bas (dépendance : Dat_Spread).

### F-BUD-24 — Coller plusieurs cellules FORECAST
- **Déclencheur** : collage qui ne change aucune cellule ACTUAL et touche des lignes FORECAST d'activités.
- **Ce que fait l'utilisateur** : colle les mois.
- **Résultat** : tout ou rien ; rapport de refus (8 groupes au plus) ; confirmation quand plus d'un mois change (« This cannot be undone. »).
- **Sources** : Bmx_ForecastEdit.bas, Dom_ForecastEdit.bas, Bmx_Edit.bas.

### F-BUD-25 — De la cellule FORECAST aux activités
- **Déclencheur** : double-clic sur une cellule FORECAST ; menu « Open Activity... » (ligne d'une activité) ou « Activities of this cell... » (total, sous-total, colonne annuelle de la ligne ADJUSTMENT).
- **Ce que fait l'utilisateur** : ouvre le formulaire de l'activité, ou la liste « Forecast of the Cell » puis « Open ».
- **Résultat** : liste Activity / Expense Category / Budget Type / Month / Amount / Spread (« to review »), le plus grand montant d'abord ; le Budget est redessiné si quelque chose a été enregistré.
- **Sources** : Bmx_CellList.bas, Dom_BudgetAdjust.bas (CellEntries), Dom_ForecastEdit.bas (ListEntries).

### F-BUD-26 — Taper le total FORECAST d'un mois (ajustement du total)
- **Déclencheur** : frappe dans un mois de la ligne TOTAL du FORECAST (ou d'un total FORECAST par Budget Type du bloc « All PN Levels »).
- **Ce que fait l'utilisateur** : tape le total voulu, choisit le Budget Type de l'ajustement si nécessaire, donne la raison (fenêtre « Forecast Total - <Mon yyyy> »).
- **Résultat** : une ligne ADJUSTMENT porte la différence ; un vide ou le total calculé retire l'ajustement.
- **Sources** : Bmx_Adjust.bas, Dom_BudgetAdjust.bas, Bud_Adjustments.bas.

### F-BUD-27 — Edit Adjustment...
- **Déclencheur** : double-clic ou menu « Edit Adjustment... » sur un mois de la ligne ADJUSTMENT qui tient un ajustement ; « Open » d'une ligne « Adjustment » de la liste de la cellule.
- **Ce que fait l'utilisateur** : change « Total typed (<cur>) », la raison, ou clique « Remove adjustment ».
- **Résultat** : l'ajustement est réécrit vers la cible ou retiré ; en lecture seule / converti / filtré, les faits sont seulement affichés.
- **Sources** : Bmx_Adjust.bas, Dom_BudgetAdjust.bas.

### F-BUD-28 — Ajuster un sous-total (Adjust a Subtotal)
- **Déclencheur** : frappe d'un mois dans un sous-total ACTUAL ou FORECAST (PN Level, Budget Type, Expense Category).
- **Ce que fait l'utilisateur** : tape le nouveau total, donne la raison dans « Adjust a Subtotal - <Mon yyyy> ».
- **Résultat** : une ligne « Adjustment » sous le sous-total porte la différence ; vide ou total de ses lignes = retrait.
- **Sources** : Bmx_GroupAdjust.bas, Dom_GroupAdjust.bas, Bud_Adjustments.bas (StageGroupAdjustment).

### F-BUD-29 — Ajuster un total du projet (« Unknown PN Level »)
- **Déclencheur** : frappe d'un mois dans la ligne TOTAL de l'ACTUAL, ou dans un total par Budget Type / Expense Category du bloc « All PN Levels » (ACTUAL ou FORECAST).
- **Ce que fait l'utilisateur** : tape le nouveau total et la raison.
- **Résultat** : un ajustement sans PN Level (Source Reference TOTAL), dessiné dans le groupe « Unknown PN Level », dernier des PN Levels.
- **Sources** : Bmx_GroupAdjust.bas, Dom_GroupAdjust.bas.

### F-BUD-30 — Voir les faits d'un ajustement de sous-total
- **Déclencheur** : double-clic sur un mois d'une ligne « Adjustment ».
- **Ce que fait l'utilisateur** : lit le message.
- **Résultat** : emplacement, mois, montant, « Total typed », auteur et date, « Reason », et comment le changer ; sans ajustement ce mois : « <Mon yyyy> has no adjustment in this subtotal: nothing to remove. ».
- **Sources** : Bmx_GroupAdjust.bas (TakesDoubleClick, ShowById), Dom_GroupAdjust.bas (FactsText).

### F-BUD-31 — Marques « ADJUSTMENT OFF TARGET »
- **Déclencheur** : automatique à chaque construction de la grille.
- **Ce que fait l'utilisateur** : voit les mois jaunes et la notice.
- **Résultat** : un total tapé qui n'est plus celui affiché marque la ligne d'ajustement et le total concerné, et est nommé dans la notice (4 au plus).
- **Sources** : Dom_BudgetAdjust.bas, Dom_GroupAdjust.bas, Bmx_View.bas, Bmx_Sheet.bas.

### F-BUD-32 — Baseline : Start Revision
- **Déclencheur** : Budget > Baseline > Start Revision (`Bud_StartRevision`), menu Baseline > Start Revision.
- **Ce que fait l'utilisateur** : choisit « Start the draft from » : le forecast du jour, ou vide ; bouton « Start revision ».
- **Résultat** : une version DRAFT est créée ; depuis le forecast, ses lignes sont copiées (vue BASELINE) ; vide, seule la ligne de version est créée (vue ALL).
- **Sources** : Bud_Baseline.bas (dépendance : Dom_Baseline).

### F-BUD-33 — Baseline : taper le brouillon dans la grille
- **Déclencheur** : frappe ou collage sur les lignes BASELINE pendant qu'une révision est ouverte.
- **Ce que fait l'utilisateur** : tape les montants mensuels.
- **Résultat** : les entrées BASELINE du brouillon sont écrites (vide = suppression) ; collage tout ou rien.
- **Sources** : Bmx_BaselineEdit.bas, Bud_Entries.bas (SaveDraft) (dépendance : Dom_BaselineEdit).

### F-BUD-34 — Baseline : Update Draft from Forecast
- **Déclencheur** : Budget > Baseline > Update Draft from Forecast (`Bud_UpdateDraft`).
- **Ce que fait l'utilisateur** : confirme (la question nomme les lignes et montants tapés qui seront perdus).
- **Résultat** : le brouillon est remplacé par le forecast du jour ; vue BASELINE.
- **Sources** : Bud_Baseline.bas.

### F-BUD-35 — Baseline : Apply Revision...
- **Déclencheur** : Budget > Baseline > Apply Revision... (`Bud_ApplyRevision`).
- **Ce que fait l'utilisateur** : saisit l'approbateur (obligatoire), la référence de changement, un commentaire.
- **Résultat** : la version CURRENT devient SUPERSEDED, le brouillon devient CURRENT ; « Baseline v<N> approved. It is now read-only: start a revision to change it again. ».
- **Sources** : Bud_Baseline.bas (formulaire frm_baseline_revision).

### F-BUD-36 — Baseline : Discard Revision...
- **Déclencheur** : Budget > Baseline > Discard Revision... (`Bud_DiscardRevision`).
- **Ce que fait l'utilisateur** : confirme.
- **Résultat** : les lignes du brouillon et sa ligne de version sont supprimées ; « Revision discarded. ».
- **Sources** : Bud_Baseline.bas.

### F-BUD-37 — Baseline : Compare Versions...
- **Déclencheur** : Budget > Baseline > Compare Versions... (`Bud_CompareVersions`) ; même geste sur l'onglet Variance (`Bud_VarianceCompare`).
- **Ce que fait l'utilisateur** : lit la comparaison.
- **Résultat** : différences entre les deux dernières versions, totaux par poste (budget type, catégorie, portée), dans l'ordre de la feuille Budget, avec note sur le non daté.
- **Sources** : Bud_Baseline.bas.

### F-BUD-38 — Consulter une version de baseline
- **Déclencheur** : champ Baseline Version de Budget Filters (vide = version active, sinon 1 à 9999).
- **Ce que fait l'utilisateur** : tape un numéro de version.
- **Résultat** : les lignes BASELINE montrent cette version en lecture seule ; les gestes de révision sont désactivés ; les lignes ACTUAL restent saisissables.
- **Sources** : Bmx_View.bas, Bmx_Text.bas, Bud_Ribbon.bas, Dom_BudgetFilters.bas.

### F-BUD-39 — Purchase Orders : liste
- **Déclencheur** : Home > Data > Purchase Orders > All Purchase Orders... (`Bud_PurchaseOrders`), menu Budget > Purchase Orders....
- **Ce que fait l'utilisateur** : consulte, Add, Edit (Entrée / double-clic), Delete (multi-sélection).
- **Résultat** : colonnes PO Number, Project, Supplier, Description, Amount (« #,##0.00 CUR »), Status, PN Levels (numéros de pièce ou « (no line) »).
- **Sources** : Bud_Orders.bas.

### F-BUD-40 — Purchase Orders : créer ou modifier une commande et ses lignes
- **Déclencheur** : Add... (`Bud_AddPurchaseOrder`), Edit de la liste, « Create PO » du formulaire d'entrée.
- **Ce que fait l'utilisateur** : saisit numéro, projet, fournisseur, description, devise, statut, dates, commentaires ; ajoute des lignes (PN Level + montant).
- **Résultat** : commande enregistrée (« Purchase order saved. »), montant = somme des lignes ; rapport d'impact sur les entrées qui citent le numéro.
- **Sources** : Bud_Orders.bas, Dom_BudgetTree.bas (PoProblem, PoLineProblem, PoAmountProblem).

### F-BUD-41 — Purchase Orders : supprimer
- **Déclencheur** : Delete de la liste.
- **Ce que fait l'utilisateur** : confirme la suppression des N commandes sélectionnées.
- **Résultat** : commandes et lignes supprimées ; les entrées de budget gardent le numéro cité.
- **Sources** : Bud_Orders.bas.

### F-BUD-42 — Check Orders
- **Déclencheur** : File > Tracker > More Commands (`Bud_CheckOrders`), menu Budget > Check Orders.
- **Ce que fait l'utilisateur** : lance le contrôle, accepte ou non la correction.
- **Résultat** : liste des commandes dont le montant ≠ somme des lignes et des lignes orphelines ; offre de remettre le montant à la somme des lignes.
- **Sources** : Bud_Orders.bas.

### F-BUD-43 — Question « Budget Under Purchase Order »
- **Déclencheur** : écriture ou suppression d'un montant sur un PN Level couvert par des commandes ouvertes.
- **Ce que fait l'utilisateur** : répond Continue? (Oui / Non).
- **Résultat** : Non annule l'écriture ; la question n'est posée qu'une fois par PN Level et par session.
- **Sources** : Bud_Entries.bas (ConfirmUnderPo, OpenCommitments), Dom_BudgetTree.bas (UnderPoQuestion).

### F-BUD-44 — Budget Entries (lecture seule)
- **Déclencheur** : Home > Data > Budget Entries > All Budget Entries... (`Bud_BudgetEntries`), menu Budget > Budget Entries....
- **Ce que fait l'utilisateur** : consulte, « Open Budget » (défaut), « Details... ».
- **Résultat** : liste Project, View, Budget Type, Expense Category, Activity, Period, Amount ; Add / Edit / Delete grisés.
- **Sources** : Bud_EntryList.bas.

### F-BUD-45 — Project Events
- **Déclencheur** : Budget > Tools > Project Events... (`Bud_ProjectEvents`) ; ajout pré-rempli depuis la Variance.
- **Ce que fait l'utilisateur** : Add..., Edit..., Delete, Filter... sur les événements d'un projet.
- **Résultat** : événements datés (Event Date, Budget Month, PN Level, Expense Category, Description) enregistrés, suppression logique, gestes annulables (Undo).
- **Sources** : Bud_Events.bas (dépendance : Dom_ProjectEvent).

### F-BUD-46 — Menu contextuel de la feuille Budget
- **Déclencheur** : clic droit sur une ligne de la matrice.
- **Ce que fait l'utilisateur** : choisit une action rapide ou un sous-menu (Budget, Baseline, PN Level, Project, View), Refresh Budget, Copy, Paste.
- **Résultat** : même geste que le ruban ou le double-clic ; entrées d'écriture grisées en lecture seule ou Budget converti.
- **Sources** : Bmx_Menu.bas.

### F-BUD-47 — Edit PN Level..., Edit Project..., Show Variance depuis le Budget
- **Déclencheur** : menu contextuel PN Level > Edit PN Level..., Project > Edit Project..., Project > Show Variance.
- **Ce que fait l'utilisateur** : ouvre le formulaire du PN Level de la ligne, du projet, ou la Variance.
- **Résultat** : la matrice est reconstruite après un enregistrement.
- **Sources** : Bmx_Menu.bas (dépendances : Sch_TransitionGesture, Ref_ListView, Var_ShowVariance).

### F-BUD-48 — Copie DERIVED du forecast (Power BI)
- **Déclencheur** : automatique à l'enregistrement du classeur.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : `tb_budget_entries` reçoit une ligne FORECAST `Source Type = DERIVED` par activité et mois (plus une ligne sans mois pour le non daté), mise à jour en place.
- **Sources** : Dom_ForecastCopy.bas (dépendance : Dat_ForecastCopy).

### F-BUD-49 — Fenêtre Spread (spread manuel d'une activité) — règles
- **Déclencheur** : bouton Spread... de l'activité (fenêtre hors périmètre, règles dans le périmètre).
- **Ce que fait l'utilisateur** : saisit par mois un montant ou un pourcentage, « Spread evenly », change de mode.
- **Résultat** : lignes (mois, valeur, pourcentage oui/non) lues par le calcul du FORECAST.
- **Sources** : Dom_ManualSpread.bas, Dom_Forecast.bas.

## 2. Règles et logique métier

### R-BUD-01 — Types d'entrée et vues
Types d'entrée : `BASELINE`, `FORECAST`, `ACTUAL`. Vues, dans l'ordre : `BASELINE`, `FORECAST`, `ACTUAL`, `FORECAST + ACTUAL`, `ALL`. Une vue illisible vaut `FORECAST`. `FORECAST + ACTUAL` est construite comme `ALL` avec deux lignes typées (FORECAST, ACTUAL) au lieu de trois. Seul `ACTUAL` est un type « tapé » par entrée ; `FORECAST` est calculé ; `BASELINE` n'est tapée que sur le brouillon d'une révision.
**Sources** : Dom_BudgetTree.bas ; Dom_BudgetGrid.bas: ResolveView.

### R-BUD-02 — Budget Types
Valeurs : `MANAGED`, `CAPITAL`. Valeur réservée `UNKNOWN` (uniquement pour les ajustements de sous-total / total quand la cellule ne dit pas le type : « nothing is deduced »). Filtre Budget Type : `ALL` pour vide, ALL ou inconnu. Défaut d'une activité : le sien, sinon le Default Budget Type de son type d'activité, sinon `MANAGED`.
**Sources** : Dom_BudgetTree.bas ; Dom_BudgetGrid.bas: ResolveBudgetTypeFilter ; Dom_Forecast.bas: RetainedBudgetType, DefaultBudgetType.

### R-BUD-03 — Expense Categories
Sept catégories, dans cet ordre : `SUBSTANTIATION`, `QUALITY`, `TRAVEL_EXPENSES`, `TOOLING`, `RAW_MATERIALS`, `ENGINEERING`, `OTHER`. Catégorie réservée `ADJUSTMENT` (jamais acceptée par une saisie d'entrée normale). Catégorie retenue d'une activité : la sienne (si l'une des sept), sinon le Default Expense Category de son type, sinon celle que le nom du type suggère (R-BUD-04), sinon `OTHER`.
**Sources** : Dom_BudgetTree.bas ; Dom_Forecast.bas: RetainedCategory, DefaultCategory.

### R-BUD-04 — Suggestion d'une catégorie à partir d'un libellé (SuggestCategory)
Le libellé est mis en majuscules, espaces et tirets remplacés par `_`. 1) égalité exacte avec une des sept catégories ; 2) sinon, pour chaque catégorie sauf `OTHER` dans l'ordre de R-BUD-03 : inclusion dans un sens ou dans l'autre (4 caractères au moins), y compris avec le singulier du nom de catégorie (« Raw Material Allocation » → `RAW_MATERIALS`). Sinon "".
**Sources** : Dom_BudgetTree.bas: SuggestCategory.

### R-BUD-05 — Clés
`TransitionKey = PROJECT|PART` ; `ActivityKey = PROJECT|PART||TYPE` (4 segments, le 3e vide ; une activité sans pièce garde son segment vide) ; codes normalisés (Dom_Text.NormalizeCode). Ligne d'une entrée (`StructureKey`) = `ENTRYTYPE|BUDGETTYPE|CATEGORY|ACTIVITYKEY|TRANSITIONKEY` en majuscules ; `BusinessKey` = StructureKey + `|yyyy-mm|v<version>`. Libellé de portée : « PART - Type name » pour une clé d'activité, « P/N PART » pour une clé de PN Level. Chemin de ligne (RowPath) : « P/N … / type / catégorie / activité ».
**Sources** : Dom_BudgetTree.bas: ActivityKey, TransitionKey, StructureKey, BusinessKey, ScopeLabel ; Dom_BudgetRows.bas: RowPath.

### R-BUD-06 — Validité d'une entrée (EntryProblem)
Refus, dans l'ordre, avec les messages : « Invalid Entry Type value: '…'. » ; « Budget Type is required. » ; « Invalid Budget Type value… » ; « Invalid Expense Category value… » (ADJUSTMENT refusée ici) ; « A budget entry carries an activity OR a PN Level, not both: the activity already carries its part. » ; « A PN Level entry needs an expense category: it is the amount of a category of its PN Level. » ; « Expense Category is required when an activity is selected. » ; « Period Month is required for all budget entries. » (mois ≤ 0).
**Sources** : Dom_BudgetTree.bas: EntryProblem.

### R-BUD-07 — Un seul niveau par type d'entrée, Budget Type et mois (OverlapProblem)
Niveau d'une entrée (le champ le plus profond gagne) : activité → `ACTIVITY` ; sinon PN Level → `TRANSITION` ; sinon catégorie → `CATEGORY` ; sinon `BUDGET_TYPE`. Deux entrées de même type d'entrée, Budget Type, mois et version de baseline ne coexistent pas si : l'une est au niveau Budget Type (« A budget-type level amount cannot coexist with category or activity amounts for the same entry type, budget type, and period. ») ; même catégorie et l'une au niveau catégorie, l'autre au niveau activité (« Category-level and activity-level amounts cannot coexist for category '<cat>' within the same entry type, budget type, and period. ») ; même catégorie, PN Level contre catégorie ou activité (message de même forme). Le contrôle se fait aussi contre les entrées masquées (activité ou PN Level supprimé) ; le refus ajoute alors : « The amount in the way belongs to a deleted activity or PN Level: it is hidden, not erased. Restore it (Setup > Restore Deleted...) to see it. ».
**Sources** : Dom_BudgetTree.bas: Granularity, OverlapProblem, SameSlot ; Bud_Entries.bas: ConflictProblem ; Dom_BudgetCell.bas: HIDDEN_LEVEL_NOTE.

### R-BUD-08 — Types verrouillés à la saisie
FORECAST : toujours refusé comme entrée (« Forecast amounts come from the activities: open the activity to change one. »). BASELINE : refusée hors écriture de brouillon (« The baseline is typed in the cells of the Budget, on the BASELINE rows of the open revision: Baseline > Start Revision opens one (blank or a copy of the forecast). An approved version is read-only. »). Double-clic sur une cellule BASELINE figée : « This baseline amount is frozen: it is the forecast as it was when the baseline was taken. Baseline > Start Revision takes the forecast of today into a new version; Update Draft from Forecast takes it again into the open revision. ».
**Sources** : Dom_BudgetTree.bas: COMPUTED_REFUSAL, BASELINE_REFUSAL, BASELINE_FROZEN ; Bud_Entries.bas: Save.

### R-BUD-09 — Montant d'une entrée : vide, zéro, arrondi
Un montant vide SUPPRIME l'entrée ; 0 est un montant explicite stocké. Un texte non numérique est refusé : « Budget amounts must be numeric. ». Le nombre stocké est arrondi au cent, demi loin de zéro (RoundCents : `Fix(cents + 0.5)/100` pour ≥ 0, symétrique pour < 0, calcul en décimal exact, pas d'arrondi bancaire). Exceptions : si le montant est exactement celui que la ligne tient déjà, ou le texte que le formulaire montre pour lui (15 chiffres significatifs), le nombre stocké est gardé tel quel (une ancienne valeur à plus de 2 décimales n'est pas réécrite quand seul le PO Number change) ; au-delà de `9e14` en valeur absolue le montant est gardé comme tapé (pas d'arrondi).
**Sources** : Bud_Entries.bas: Save ; Dom_BudgetCell.bas: AmountToStore, FitsCents ; Dom_Forecast.bas: RoundCents.

### R-BUD-10 — Budget Type par défaut d'une écriture
Si l'appelant ne donne pas de Budget Type : celui que la ligne (même catégorie / activité / PN Level) porte déjà dans n'importe quel mois, sinon `MANAGED`.
**Sources** : Bud_Entries.bas: InferBudgetType.

### R-BUD-11 — Ordre des contrôles d'une écriture d'entrée (Upsert / Save)
1) projet existant (« The project '<x>' does not exist. ») ; activité existante et du bon projet (« The budget activity does not exist: <id>. », « The activity <id> belongs to project <p>, not to <q>. », « The activity key '<k>' cannot be read (PROJECT|PART||TYPE expected). ») ; PN Level existant (« The PN Level '<k>' does not exist in project <p>. », « The PN Level key '<k>' cannot be read (PROJECT|PART expected). ») — une ligne orpheline (activité ou PN Level disparu) peut encore être vidée par sa clé ; 2) type verrouillé (R-BUD-08) ; 3) normalisation ; 4) EntryProblem (R-BUD-06) ; 5) refus si une version de baseline choisie est affichée (BASELINE) ; 6) BASELINE : un brouillon doit exister ; 7) garde du filtre par activité (R-BUD-73) ; 8) recherche de la ligne à écrire (par clé, nouvelle entrée, ou ligne précise) ; 9) vide → suppression après la question PO ; 10) numérique ; 11) AmountToStore ; 12) conflit de niveau (R-BUD-07) ; 13) question PO (R-BUD-96) ; 14) écriture. Retour : "" ou la raison en anglais ; « Cancelled. » quand l'utilisateur refuse une question.
**Sources** : Bud_Entries.bas: Upsert, Save, RowToWrite.

### R-BUD-12 — Champs écrits sur une entrée
Nouvelle ligne : Source Type `MANUAL`, Project ID, Project Number, Entry Type, Budget Type, Expense Category, Activity Key, Transition Key, Period Month, Baseline Version (BASELINE seulement). À chaque écriture : Amount, Updated On. Activity ID (minuscules) seulement s'il est vide. PO Number, Comments, Source Reference seulement quand ils sont fournis. Écriture de brouillon : Source Type `MANUAL` + Updated By ; les lignes jumelles de la même clé sont fusionnées en une ; l'Activity ID est vidé quand deux activités partageaient la ligne.
**Sources** : Bud_Entries.bas: Save, DropTwins.

### R-BUD-13 — Plan tout ou rien
Un plan de plusieurs mois (étapes mois / montant / UPSERT ou DELETE) est écrit en entier ou pas du tout ; au premier refus : « Nothing was written.\n\nyyyy-mm: <reason> » et tout est annulé. Chaque geste du Budget se termine par un seul commit.
**Sources** : Bud_Entries.bas: ApplyPlan ; Dom_Spread.bas (OP_UPSERT, OP_DELETE).

### R-BUD-14 — Lecture des entrées d'un projet (LoadEntries)
Ignorées : les lignes FORECAST stockées (copie DERIVED et ajustements FORECAST lus par d'autres voies) ; les ajustements de groupe ACTUAL sauf demande explicite ; les lignes sans mois lisible — sauf le non daté d'une baseline (mois 0). Version `-1` = version active (le brouillon s'il existe, sinon la CURRENT). Un ajustement de portée TOTAL reçoit en mémoire la clé de PN Level `#TOTAL`. `WritableEntries` écarte en plus les ACTUAL d'une activité ou d'un PN Level masqué.
**Sources** : Bud_Entries.bas: LoadEntries, WritableEntries ; Dom_GroupAdjust.bas: EntryLevelKey.

### R-BUD-15 — Entrées masquées (projet, PN Level ou activité supprimé)
Une entrée est masquée quand son activité (l'Activity ID décide, sinon la clé) ou son PN Level est supprimé (suppression logique). Les entrées masquées ne sont ni affichées ni additionnées, ni listées dans Budget Entries, ni supprimées par Delete Line ; elles comptent encore dans le contrôle de niveau (R-BUD-07). Index des clés d'activité : la première ligne vivante d'une clé gagne.
**Sources** : Bud_Context.bas: EntryHidden, ShownEntries (dépendance : Dat_Deleted).

### R-BUD-16 — Plusieurs entrées ACTUAL par cellule
Une cellule (ligne + mois) peut tenir plusieurs entrées ACTUAL (PO différents, etc.). Quand un montant arrive par le formulaire sur une cellule qui en tient déjà (titre « This Month Already Holds an Entry ») : une seule entrée → Yes ajoute une autre entrée, No remplace l'existante (son montant, PO Number, Source Reference et Comments sont perdus), Cancel revient au formulaire ; plusieurs entrées → OK ajoute, Cancel ; entrée qui change de ligne (moving) → OK la déplace à côté de ce que la cellule tient, Cancel ; rien n'est remplacé. Ouvrir une cellule à plusieurs entrées : liste « Entries of this Cell », légende « Entry to open », bouton « Open » ; libellé d'entrée = montant + PO Number ou « no PO Number », commentaire tronqué à 50 caractères. Entrée disparue entre-temps : « This budget entry no longer exists. ».
**Sources** : Dom_BudgetCell.bas: HeldEntries, HeldQuestion, ChoiceIndex ; Bud_EntryForm.bas.

### R-BUD-17 — Cellule à plusieurs entrées dans la grille
La grille affiche la somme. Taper ou coller sur une cellule ACTUAL qui tient plus d'une entrée est refusé (SPLIT_REFUSAL, avec l'adresse de la cellule pour un collage) : la correction passe par le formulaire (double-clic).
**Sources** : Dom_ActualCorrection.bas: EntryCounts, IsSplitCell, SPLIT_REFUSAL ; Bmx_Edit.bas.

### R-BUD-18 — Formulaire d'entrée : séquence d'enregistrement
1) type verrouillé ; 2) l'activité doit exister ; 3) refus « un mois à la fois » (R-BUD-19) ; 4) refus de période (mois à venir, déplacement de ligne en mois clos : R-BUD-22, R-BUD-24) ; 5a) nouvelle entrée : question de cellule occupée (R-BUD-16), écriture, raison si mois clos ; 5b) modification sur la même ligne et le même mois : sa propre ligne est mise à jour ; 5c) changement de ligne : question « Entry Leaves Its Activity » si l'entrée quitte son activité / PN Level pour le niveau catégorie ou budget type (« This entry is on the <activity|PN Level> "<label>". Saving takes it off this <…>: the entry will move to the category level (<CAT>) | the budget type level (<TYPE>). Move the entry? », défaut Non), question de cellule occupée (moving), question PO sur le PN Level QUITTÉ, puis ancienne ligne supprimée et nouvelle écrite dans un seul commit. Un refus réaffiche le formulaire avec ce qui était tapé. Refus PO : « Nothing was saved: the PN Level is covered by open purchase orders. » / « Nothing was deleted: … ».
**Sources** : Bud_EntryForm.bas ; Dom_BudgetCell.bas: LeaveQuestion.

### R-BUD-19 — Un ACTUAL se saisit un mois à la fois
Refus (texte commun : « An ACTUAL amount is entered one month at a time: type it in the cell of its month on the Budget sheet (double-click that cell to add a PO Number, a Source Reference or Comments). ») : colonne non mensuelle sur une ligne ACTUAL (« This column adds up several months. … Show the month (Detailed Months, From / To in Budget Filters...) to type it. ») ; collage qui change des ACTUAL dans plusieurs mois (« Nothing was written: this paste would change ACTUAL amounts in several months. A paste (or a clearing) may change one month, on one line or several. ») ; allocation annuelle du formulaire (« A yearly allocation writes twelve months. … Choose a month in Period Month. ») ; spread du formulaire (« A spread writes several months. … Choose Manual (no spread) in Spread Mode. ») ; changement de mois d'une entrée existante (« An ACTUAL entry keeps its month: the form changes its amount, PO Number, Source Reference or Comments, not its month. … To move the amount, delete this entry and type the amount in the cell of the other month. »).
**Sources** : Dom_BudgetActual.bas: ColumnRefusal, FormRefusal, constantes *_REFUSAL.

### R-BUD-20 — Delete Line
Refusé sous filtre par activité (R-BUD-73). La ligne doit être une ligne d'entrées directes : « This row is a label or a consolidation. Select an ACTUAL row to delete. » ; « The selected row is only an aggregate total. Select a row that contains direct entries. » ; sans sélection « Select the line to delete in the Budget sheet first. » / « Select a line of the Budget sheet (a BASELINE, FORECAST or ACTUAL row) first. » ; modèle périmé : « The Budget sheet was out of date and has been redrawn.\nSelect the line to delete again. ». Question PO, puis confirmation « Delete all direct entries on this line?\n\n<ENTRYTYPE | chemin> ». Les mois clos de la ligne (ordre chronologique) demandent UNE raison pour le geste et écrivent une ligne de journal chacun. Les entrées masquées restent. Échec : « Could not delete the line. ». Une ligne FORECAST est refusée (calculée).
**Sources** : Bud_EntryForm.bas ; Bud_Entries.bas: DeleteLineProblem, DeleteLine ; Dom_BudgetPeriod.bas: ClosedMonths.

### R-BUD-21 — États d'un mois pour les ACTUAL
Avec M = mois courant (date du poste) et S = réglage `Tracker_ActualsClosedThrough` (premier jour d'un mois, `yyyy-mm-01`) : plancher F = M − 2 mois ; dernier mois clos C = max(S, F), plafonné à M − 1 (sans réglage lisible : C = F, et rien n'est écrit). État d'un mois m : `FUTURE` si m > M ; `CLOSED` si m ≤ C ; sinon `OPEN`. Deux mois au plus sont ouverts (constante 2) : le mois courant et le précédent. FORECAST et BASELINE ne sont pas concernés. Les montants déjà présents hors règle restent ; seule une nouvelle saisie par un geste de l'utilisateur est contrôlée (jamais Bud_Entries.Save : imports, migrations, Undo).
**Sources** : Dom_BudgetPeriod.bas: FloorMonth, ClosedThrough, MonthState ; Bud_Period.bas.

### R-BUD-22 — Mois à venir
Un mois FUTURE ne prend aucun nouvel ACTUAL : « <Mon yyyy> has not started: an ACTUAL amount is entered in the current month (<Mon yyyy>) or in a month before it, never in a month to come.\n\nAn amount a month to come already holds can still be deleted. ». La suppression d'un montant existant y reste permise.
**Sources** : Dom_BudgetPeriod.bas: EntryRefusal, FutureRefusal.

### R-BUD-23 — Close Month / Reopen Month
Close Month clôt le plus ancien mois ouvert (C + 1) ; refus si c'est le mois courant : « Nothing to close: the oldest open month is <m>, and a month is closed once it has ended (the current month is <M>). ». Question : « Close <m> for the actuals?\n\nIts ACTUAL amounts will then need a reason to change (cells, paste, entry form, Delete Line): the old and the new amount, the reason, who and when are kept in the journal of corrections. Budget > Entries > Reopen Month... reopens it. ». Reopen Month rouvre C ; refus si C ≤ F : « Nothing to reopen: two months at most are open, the current month and the one before (<M−1> and <M>), and <C> stays closed. » ; question « Reopen <m> for the actuals?\n\nIts ACTUAL amounts can be typed, changed and deleted again without a reason until it is closed again (Close Month...). » ; le réglage devient m − 1. Journal tb_log : « Actuals closed through <m> by <author> (Close Month | the offer of the month). » ; « <m> reopened for the actuals by <author> (Reopen Month): actuals closed through <m−1>. » ; auteur vide = « (unknown) ». Refusés en lecture seule.
**Sources** : Dom_BudgetPeriod.bas: CloseProblem, ReopenProblem, CloseQuestion, ReopenQuestion, CloseLogText, ReopenLogText ; Bud_Period.bas.

### R-BUD-24 — Offre de clôture et entrée d'un mois clos
Offre : à partir du jour 20 du mois (constante `OFFER_FROM_DAY = 20`), si le mois précédent est OPEN : « Close <m>? Its actuals will then need a reason to change. » ; une fois par classeur, mois et session ; jamais en lecture seule. Dans un mois clos, une entrée ne change pas de ligne par le formulaire : « In a closed month, an ACTUAL entry keeps its line. To move the amount, delete this entry, then add it on the other line (each change asks for a reason). ». Une entrée qui garde ligne, mois et montant (seuls PO Number, Source Reference ou Comments changent) n'est jamais refusée.
**Sources** : Dom_BudgetPeriod.bas: TryOffer, OfferQuestion, FormRefusal, MOVE_REFUSAL ; Bud_Period.bas.

### R-BUD-25 — Correction d'un mois clos : raison et journal
Une raison est exigée quand un montant ACTUAL d'un mois CLOSED change réellement : vide contre nombre, ou nombre que l'écriture ne stockerait pas comme l'ancien (comparaison au cent via AmountToStore : 90.004 tapé sur 90 n'est pas un changement) ; une valeur ni vide ni numérique compte comme changement. Fenêtre « Correct a Closed Month », mémo obligatoire « Reason for the correction » (3 lignes), bouton « Save Correction ». Une ligne du journal (Old Amount, New Amount, Reason, Corrected By, Corrected On, Gesture ID commun au geste, identité de la ligne et mois) est écrite dans le même commit que le montant. Refus si le classeur est en lecture seule ou si la table manque (« This tracker has no journal of corrections yet (tb_actual_corrections): … »). Collage : une seule raison pour toutes les cellules closes du geste.
**Sources** : Dom_ActualCorrection.bas: NeedsReason, IsAmountChange ; Bud_Corrections.bas ; Bmx_Edit.bas.

### R-BUD-26 — Listes du journal des corrections
Cellule : « Corrections of this Month », note « The corrections of this line and this month, the most recent first. » ; disponible sur un mois clos d'une ligne ACTUAL, aussi en lecture seule. Projet : « Corrections of the Actuals », note « Project <p>: N correction(s) of a closed month, every line (deleted ones too), the most recent first. ». Mémo « Corrections (read only) » de 16 lignes, bouton « Close ». Les lignes de journal suivent leur ligne de budget quand celle-ci change de clé (renommage de clé d'activité, déplacement de ligne).
**Sources** : Bud_Corrections.bas: ShowCell, ShowProject, IsCorrectionCell ; Dom_ActualCorrection.bas: FollowedKey, RepointedKey.

### R-BUD-27 — FORECAST : montant retenu d'une activité
Seul le Forecasted Cost (colonne `Forecasted Total Cost`) compte, arrondi au cent ; un nombre, 0 compris, est retenu ; vide ou texte illisible = rien (0). Un montant négatif compte 0 (jamais réécrit). L'Estimated Cost n'entre pas dans le calcul : il sert de valeur de départ du Forecasted Cost (InitialCost = estimé au cent, 0 si négatif / vide / illisible) et le Forecasted Cost le suit à chaque import tant qu'il n'a jamais été changé (vide, ou égal au cent à l'InitialCost de l'estimé précédent). Écart affiché sur le formulaire : Forecasted Cost compté − estimé au cent (pas d'écart sans estimé). Saisie d'un Forecasted Cost négatif refusée : « Forecasted Cost cannot be negative. » (sauf valeur négative déjà stockée et inchangée au cent). Un formulaire écrit 0 pour un champ laissé vide. Sur un classeur de schéma < 17 non converti, une cellule sans nombre se lit comme l'estimé.
**Sources** : Dom_Forecast.bas: TryRetainedAmount, TryCountedAmount, InitialCost, TryInitialCost, FollowsEstimate, CostGap, IsRefusedOverride, CostToWrite, CostRead, CostsFilledBy.

### R-BUD-28 — FORECAST : activités comptées
Une activité supprimée, ou de statut `CANCELLED` / `CANCELED`, ne coûte rien. Toute autre compte, y compris une activité terminée (elle garde son spread sur sa date de prévision). Une activité a un montant à compter si son montant retenu ≠ 0 au cent, ou si elle est en mode MANUAL (ses lignes comptent même sans Forecasted Cost).
**Sources** : Dom_Forecast.bas: CountsInBudget, HasBudgetAmount.

### R-BUD-29 — FORECAST : Spread Mode
Valeurs stockées `START`, `END`, `EQUAL`, `MANUAL` ; libellés du formulaire d'activité, dans l'ordre : « Start », « End », « Even », « Manual ». Vide ou texte inconnu = `EQUAL`. Un choix n'est écrit que s'il diffère de la valeur stockée, ou si la colonne est vide et que le choix n'est pas le défaut (une colonne vide continue à suivre le défaut) — même règle pour Expense Category et Budget Type.
**Sources** : Dom_Forecast.bas: RetainedMode, ModeLabels, ModeOfLabel, TryChoiceToWrite.

### R-BUD-30 — FORECAST : fenêtre d'une activité
Fin = date de prévision (jour entier) ; début = fin − lead time en jours calendaires ; lead time vide ou invalide → défaut du type d'activité ; aucun des deux → 0 (fenêtre = le mois de la date de prévision) ; lead time négatif → 0 ; début borné au 1900-01-01. Sans date de prévision : pas de fenêtre (tout est « Not dated »). La fenêtre en mois va du premier jour du mois de début au premier jour du mois de fin.
**Sources** : Dom_Forecast.bas: TryWindowDays, TryWindow (dépendance : Dom_Cpm.TryEffectiveLeadTime).

### R-BUD-31 — FORECAST : spread START et END
Cible = montant retenu arrondi au cent (négatif → 0). START : tout sur le mois de début ; END : tout sur le mois de fin. Sans fenêtre : aucun mois, tout en non daté.
**Sources** : Dom_Forecast.bas: SpreadAmounts ; Dom_Spread.bas: ModeMonths, Shares.

### R-BUD-32 — FORECAST : spread EQUAL (« Even ») pondéré par les jours
Mois = tous les mois de la fenêtre. Un seul mois : tout dessus. Sinon poids : mois entier = 1 ; dernier mois = jour de fin / jours du mois ; premier mois = jours couverts du jour de début au dernier jour du mois inclus / jours du mois (constante `FIRST_MONTH_COUNTS_REMAINING_DAYS = True` ; début le 15 janvier = 17/31). Calcul exact sur dénominateur commun (jours du premier mois × jours du dernier) : part i = troncature vers zéro au cent de `total × poids_i / somme des poids` ; les cents restants sont remis par BalancedParts (sur le dernier mois). Des mois entiers (début le 1er, fin le dernier jour) donnent exactement les parts égales de R-BUD-33. Si le nombre de parts ne correspond pas aux mois, repli sur les parts égales.
**Sources** : Dom_Spread.bas: WeightedShares ; Dom_Forecast.bas: SpreadAmounts, WindowDay.

### R-BUD-33 — Parts égales (Shares) et troncature
Part égale = cents entiers tronqués vers zéro : `Fix(total × 100 / n) / 100` (les cents comptés en exact avant la division) ; les n − 1 premiers mois reçoivent la part, le dernier reçoit `total − part × (n − 1)`. Variante de Dom_BudgetAnnual.EvenShares : `Fix(total × 100 / n + 0.0000001) / 100`, reste sur le dernier.
**Sources** : Dom_Spread.bas: EvenShare, Shares ; Dom_BudgetAnnual.bas: EvenShares.

### R-BUD-34 — BalancedParts : remise des cents d'un arrondi
Pour une liste de parts ordonnées (non daté en premier s'il en fait partie, puis mois croissants) et un total : écart = total − somme. Écart positif → ajouté à la dernière part. Écart négatif → retiré de la dernière part jusqu'à 0, puis de la précédente, etc. (une part à 0 ne donne rien). Résultat : total exact au cent, aucune part sous 0.
**Sources** : Dom_Spread.bas: BalancedParts.

### R-BUD-35 — FORECAST : spread MANUAL
Lignes (mois, valeur, est-un-pourcentage). Une ligne sans mois ou valeur lisible, ou de valeur négative, compte 0. Montant : valeur au cent ; pourcentage : `cible × % / 100` au cent. Deux lignes du même mois s'additionnent. Les cents laissés par les pourcentages (`RoundCents(cible × total% / 100) − somme des parts`) sont remis sur les mois à pourcentage par BalancedParts (le plus tardif d'abord). Chaque mois compte exactement comme tapé, quelle que soit la cible. Non daté = cible − somme des mois, gardé seulement si cible > 0 et reste > 0 (des mois au-delà de la cible laissent 0 : l'activité coûte ses mois). Un mois dont le montant vaut 0 n'est pas émis.
**Sources** : Dom_Forecast.bas: TryManualLine, SpreadAmounts, PercentCents, KeptRemainder.

### R-BUD-36 — FORECAST : « Not dated »
Non daté = cible − somme des mois (START / END / EQUAL : toute la cible sans date de prévision). Stocké en mémoire sur le mois 0 (`NOT_DATED_MONTH = 0` ; tout mois ≤ 0 est non daté). Une entrée FORECAST par mois de montant non nul, plus une entrée non datée si ≠ 0, sur la clé et l'Activity ID de l'activité, sous son Budget Type et sa catégorie retenus.
**Sources** : Dom_Forecast.bas: SpreadAmounts, ActivityEntries, IsNotDated.

### R-BUD-37 — FORECAST : conversion dans la devise du projet
Chaque activité est calculée dans sa devise puis convertie par un facteur : chaque mois et le non daté arrondis au cent ; total converti = `RoundCents((somme des mois + non daté) × facteur)` ; l'écart d'arrondi est remis par BalancedParts sur [non daté, mois croissants] (écart positif sur le dernier mois, ou sur le non daté sans mois ; négatif repris du dernier mois vers le premier, le non daté en dernier). Facteur 1 : inchangé.
**Sources** : Dom_Forecast.bas: ConvertedAmounts.

### R-BUD-38 — FORECAST : activités sans taux
Une activité dont la devise n'a pas de taux vers celle du projet est exclue du forecast et nommée dans la notice : « NOT COUNTED (no rate): <labels séparés par "; ">. Set the rates in <chemin des devises> », 15 activités nommées au plus puis « ... and N other(s) » ; libellé « P/N <part> - <Type> (<codes manquants>) » ou « <Type> (<codes>) » sans pièce. Tant qu'une activité est sans taux, aucun total FORECAST ne peut être ajusté (R-BUD-47, R-BUD-56).
**Sources** : Dom_Forecast.bas: NoRateLabel, NoRateText ; Bmx_Adjust.bas ; Bmx_GroupAdjust.bas: FreshEntries.

### R-BUD-39 — Copie DERIVED du forecast
Une ligne FORECAST `Source Type = DERIVED` par activité et par mois, plus une ligne à mois vide pour le non daté. Les lignes existantes sont réutilisées (mise à jour en place), les manquantes ajoutées, les superflues retirées ; les lignes ADJUSTMENT sont épargnées. Ces lignes stockées ne sont jamais relues par le Budget (R-BUD-14).
**Sources** : Dom_ForecastCopy.bas (dépendance : Dat_ForecastCopy).

### R-BUD-40 — Spread manuel : valeur tapée (fenêtre Spread)
Vide = pas de ligne. Nombre lu indépendamment des réglages régionaux ; ambigu : « "<t>" is ambiguous: type it without a thousands separator (1250 or 1.25). » ; illisible : « "<t>" is not a number. ». Pourcentage (« % » final accepté) : ≥ 0 (« A percentage cannot be negative. »), ≤ 100 (« "<t>" is above 100 %: the months add up to 100 % at most. »), arrondi à 10 décimales. Montant : ≥ 0 (« An amount cannot be negative. »), < 10^12 (« "<t>" is too large: an amount stays below 1,000,000,000,000. »), arrondi au cent. Le premier problème est préfixé du mois (« Mar 2026: … »). La fenêtre tient une valeur par mois, toutes en montants ou toutes en pourcentages ; elle s'ouvre en pourcentages quand toutes les lignes lisibles en sont.
**Sources** : Dom_ManualSpread.bas: EntryProblem, LinesOfEntries, IsPercentLines.

### R-BUD-41 — Spread manuel : mois affichés, totaux, invariants
Mois affichés : tous les mois de la fenêtre de l'activité, plus les mois des lignes hors fenêtre, croissants, une fois chacun (un mois hors fenêtre est marqué). Libellé de mois « Mar 2026 » toujours en anglais. Invariant : Total (la cible) = mois + Unallocated (Not dated), Unallocated jamais négatif. En montants, des mois au-delà du Total le font monter dans la fenêtre et l'enregistrement du formulaire les refuse ; un Total de 0 compte les mois sans refus. En pourcentages, la somme ne dépasse pas 100 (à 10 décimales) à l'enregistrement. Pourcentage affiché d'un montant : 2 décimales. Une ligne négative tapée dans la feuille de données compte 0 et bloque OK jusqu'à correction.
**Sources** : Dom_ManualSpread.bas: EntryMonths, IsOutsideWindow, MonthLabel, Totals, TryAmountTotal (constantes PERCENT_DECIMALS = 10, SHARE_DECIMALS = 2, MAX_AMOUNT = 10^12, MAX_PERCENT = 100).

### R-BUD-42 — Spread manuel : changement de mode, Spread evenly, pré-remplissage
Changement de mode : montant = cible × % / 100 au cent ; % = montant / cible × 100 à 10 décimales ; l'arrondi sur le mois converti le plus tardif, sans mois sous 0. « Spread evenly » : la cible (ou 100 %) en parts égales sur les mois, reste sur le dernier ; en pourcentages, les parts de la cible exprimées en %, pour que le budget compte les mêmes montants dans les deux modes. Quand une activité passe en Manual depuis un autre mode, ses mois de départ sont ce que ce mode répartissait, en montants (depuis Even : pondéré par les jours).
**Sources** : Dom_ManualSpread.bas: ConvertedLines, EvenLines, PrefillLines.

### R-BUD-43 — Taper une cellule FORECAST d'activité : ordre des réponses
Pour une seule cellule changée (changement réel : écart ≥ 0.005 avec ce que la cellule montre) : 1) ligne de consolidation → refus (« This row adds up the forecast of the rows below it: the forecast of an activity is typed on its own line, one month at a time, or changed in its form. ») et offre de la liste (« Open the list of the activities of this cell? ») ; 2) ligne tenant plusieurs activités (même clé) → offre de la liste ; 3) aucune activité ouvrable (« No activity of this line can be opened from the Budget (no Activity ID): open it from the Schedule. ») ; 4) classeur en lecture seule (« Nothing can be changed: <raison> ») ; 5) verrou (conversion, filtre) ; 6) activité non Manual → cellule remise, offre « Open the activity to change its forecast? » ; 7) spread en pourcentages (« This activity spreads its cost in percentages of its Forecasted Cost: the Budget takes amounts only. Change its months in Spread... of the activity. ») ; 8) ligne manuelle négative (« A month of the manual spread of this activity holds a negative amount (typed in the data sheet): the Budget counts it 0. Correct its months in Spread... of the activity. ») ; 9) activité dans une autre devise que le projet ; 10) colonne Not dated (« Not dated is what the months of the manual spread leave of the Forecasted Cost: it follows the months, it is not typed. ») ; 11) colonne non mensuelle (« This column adds up several months: the forecast of an activity is typed one month at a time. Show the month (Detailed Months, From / To in Budget Filters...) to type it. ») ; 12) sinon écriture. Valeur non numérique : « the value is not a number. ».
**Sources** : Dom_ForecastEdit.bas ; Bmx_ForecastEdit.bas.

### R-BUD-44 — Écriture d'un mois de FORECAST (activité Manual en montants)
La ligne du mois du spread manuel est remplacée par le montant tapé (vide ou 0 = plus de ligne). Nouveau Forecasted Cost = `max(0, ancien coût − somme des mois avant le changement) + somme des mois après le changement` (le non daté existant est conservé, les mois comptent comme tapés). Sont écrits : les lignes du spread, Forecasted Cost, Updated On de l'activité, et sa Currency quand le coût part de 0 et qu'elle était vide. Refus si la table du spread manuel manque : « This data workbook has no table of the manual spread yet: open it writable once to update it. ». Pas d'Undo.
**Sources** : Dom_ForecastEdit.bas: MonthWrite, NewForecastCost, IsCellChange ; Bmx_ForecastEdit.bas (dépendance : Dat_Spread.StageLines).

### R-BUD-45 — Geste multi-cellules sur le FORECAST
Tout ou rien : si une cellule changée est refusée, rien n'est écrit et le rapport liste les refus regroupés (8 groupes au plus). Lignes masquées atteintes (groupe plié, ligne filtrée) : « Nothing was changed: this change reaches FORECAST lines that are hidden (a group folded, a row hidden or filtered out). Unfold the groups, or select only the lines shown, then do it again. » (variante ACTUAL : « … select the lines shown one by one (Ctrl + click), then do it again. »). Confirmation quand plus d'un mois change, terminée par « This cannot be undone. ». Un total FORECAST se tape un à la fois (« type one total of the FORECAST at a time (each one asks for its reason). »).
**Sources** : Dom_ForecastEdit.bas: RefusalText, ConfirmText, HIDDEN_TEXT, ACTUAL_HIDDEN_TEXT ; Bmx_ForecastEdit.bas ; Dom_BudgetAdjust.bas: ONE_AT_A_TIME.

### R-BUD-46 — Liste « Forecast of the Cell »
Entrées FORECAST non nulles que la cellule additionne : la ligne (TOTAL : tous les Budget Types du filtre ; sous-total : son PN Level, son Budget Type et sa catégorie s'il en a, jamais l'ajustement du total ; ligne : Budget Type, catégorie et clé exacts ; un ajustement de sous-total uniquement sur sa ligne Adjustment) et la colonne (mois, année, Before / After / Not dated ; colonne 0 = Total de ligne, toutes périodes sauf « Total yyyy »). Tri par montant décroissant, stable. Une cellule mensuelle d'un sous-total ou d'une ligne liste toutes les activités de la ligne, celles sans montant ce mois à 0 après les autres. Colonnes : Activity (« PART - Type »), Expense Category, Budget Type, Month (« Mar 2027 » ou « Not dated »), Amount (« #,##0.00 »), Spread (« to review » quand le spread manuel de l'activité est à revoir) ; un ajustement apparaît comme ligne « Adjustment ». Lu dans la devise du projet, filtré comme la feuille (ajustements exclus sous filtre par activité). Ligne de contexte : « FORECAST - <ligne> - <colonne> - amounts in <CUR> » [+ filtre] [+ « type a new total in the cell to adjust this subtotal »]. Action « Open » (une ligne : « Select one line. ») : formulaire de l'activité ou fenêtre de l'ajustement ; activité sans ID : « This activity has no Activity ID: open it from the Schedule. » ; liste vide : « No activity has a forecast amount in this cell. » ; activité disparue : « This activity is no longer in the forecast of the project: the Budget is redrawn. ». Sur la ligne d'une activité : formulaire direct si une seule activité, liste si plusieurs partagent la clé.
**Sources** : Bmx_CellList.bas ; Dom_BudgetAdjust.bas: CellEntries, RowHolds, EntryInColumn ; Dom_ForecastEdit.bas: ListEntries.

### R-BUD-47 — Ajustement du total FORECAST : ligne stockée et conditions
Une ligne de `tb_budget_entries` : Entry Type FORECAST, Expense Category `ADJUSTMENT`, Source Type `ADJUSTMENT`, un Budget Type (MANAGED ou CAPITAL), Period Month, Amount = la différence, Target Amount = le total tapé, Source Reference = la portée du total (`ALL`, `MANAGED` ou `CAPITAL` : le filtre Budget Type sous lequel il a été tapé), Comments = la raison, Updated By / Updated On ; pas de PN Level ni d'activité. Au plus une par projet, Budget Type et mois (clé `PROJECT|TYPE|yyyy-mm`) ; la ligne est réécrite en place et les doublons supprimés. Elle compte partout où le forecast compte. Conditions pour taper : vue FORECAST, FORECAST + ACTUAL ou ALL, total du projet affiché, devise du projet, classeur ouvert en écriture, pas de filtre par activité — sinon « The FORECAST total takes a month typed in the FORECAST, FORECAST + ACTUAL or ALL view, in the currency of the project, on a tracker open for writing. » ; colonne non mensuelle : « Type the total of one month: this column adds up several months (a year, Before, After or Not dated). Show the month (Detailed Months, From / To) to type its total. » ; refusé tant qu'une activité est sans taux. Refus d'écriture : « An adjustment needs a Budget Type: MANAGED or CAPITAL. », « An adjustment needs its month. », « The total of an adjustment is that of ALL, MANAGED or CAPITAL. », « Give the reason of the adjustment. » (pas de raison pour un retrait).
**Sources** : Dom_BudgetAdjust.bas: UniqueKey, WriteProblem, IsTypedView, MONTHLY_ONLY ; Bmx_Adjust.bas: CLOSED_MESSAGE ; Bud_Adjustments.bas: WriteAdjustment.

### R-BUD-48 — Ajustement du total FORECAST : base, différence, retrait
Total tapé sous le filtre F dans le mois m, pour le Budget Type B de l'ajustement : `base = FORECAST du mois m compté sous F (tous les types si F = ALL), ajustements inclus, MOINS l'ajustement du total de type B de ce mois` (chaque entrée arrondie au cent ; le non daté ne compte jamais) ; `montant de l'ajustement = tapé − base`. Après écriture le total sous F vaut exactement le total tapé. Un vide tapé, ou tapé = base, RETIRE l'ajustement de B (confirmation, pas de raison). Notifications : « <month> has no adjustment to remove: its total is the one computed from the activities. » ; « <month> has no adjustment typed into <scope>: nothing was removed.\n\nAn adjustment typed under MANAGED or CAPITAL is removed under that Budget Type. » ; « <amount> is the total computed for <month>[ as TYPE]: no adjustment is needed. ».
**Sources** : Dom_BudgetAdjust.bas: ScopeTotal, BaseTotal, Difference, Removes ; Bmx_Adjust.bas: TypeTotal.

### R-BUD-49 — Budget Type d'un total tapé sous ALL
Sous F = ALL il y a au plus un ajustement de portée ALL par mois : un total retapé le modifie en gardant son Budget Type. S'il n'y en a pas, le type est choisi dans la fenêtre (liste « Budget Type of the adjustment ») ; défaut : `MANAGED`, ou `CAPITAL` quand seul MANAGED a déjà un ajustement ce mois (tapé sous son propre filtre, il est conservé). Sous un filtre MANAGED ou CAPITAL, B = F.
**Sources** : Dom_BudgetAdjust.bas: AllScopeRecord, TypeUnderAll ; Bmx_Adjust.bas.

### R-BUD-50 — Fenêtre « Forecast Total - <Mon yyyy> »
Notes : « Typed into <the total of both budget types | the total of TYPE> (Budget Type <filtre>) of <month>. », « Amount typed: … », par type possible « If <TYPE> is chosen: the total computed without it is X; the adjustment holds the difference, Y. » (ou « the adjustment is removed. »), notes de remplacement, état actuel (« Now: … typed into … -- reason »), et, sous un filtre de type, la note d'un ajustement de portée ALL qui sortirait de sa cible : « The ALL total then becomes X: the <TYPE> adjustment typed into it (T) shows off target until that total is typed again under ALL. » (nouveau total ALL = total ALL − total du type + nouveau total du type). Mémo « Reason » obligatoire (3 lignes, pré-rempli avec la raison existante). Bouton « Save adjustment » ou « Remove adjustment ». Annuler remet la cellule.
**Sources** : Bmx_Adjust.bas ; Dom_BudgetAdjust.bas: ScopeCaption, PushedOffText, RecordText.

### R-BUD-51 — Ajustement du total FORECAST : hors cible (off target)
Un ajustement est hors cible quand le total de sa portée dans son mois (ajustements inclus : total ALL pour une portée ALL, sinon total de son type) n'est plus son Target Amount au cent ; sans Target Amount lisible, jamais. Indépendant du filtre affiché. La ligne TOTAL du filtre F marque le mois d'un ajustement hors cible dont la portée est F ; la ligne ADJUSTMENT d'un type marque les siens. Notice : « ADJUSTMENT OFF TARGET: Mar 2027 ALL total (2,050.00 USD, typed 2,000.00 USD); … », triée par mois, 4 au plus puis « ; ... and N other(s) ». Sous filtre par activité, pas de marques et préfixe « ADJUSTMENT OFF TARGET in the whole budget, hidden by the filter: ». L'ajustement garde son montant quand les activités changent : c'est le total qui dérive.
**Sources** : Dom_BudgetAdjust.bas: IsOffTarget, OffTargetMonths, OffTargetText, AdjustedRows, MarkFlags ; Dom_BudgetFilters.bas: OFF_TARGET_FILTERED_LEAD ; Bmx_View.bas.

### R-BUD-52 — Fenêtre « Adjustment - <TYPE> - <Mon yyyy> » (Edit Adjustment)
Notes : montant ; « Total typed: X, <scope>. » ou « No total typed is recorded (…). » ; état : « Now <scope caption> is X, the total typed. » ou « …, not the T typed: the activities changed since. Save to bring it back to the target. ». Champ « Total typed (<cur>) » (« The total typed must be a number: nothing was written. »), mémo « Reason », bouton « Remove adjustment » (confirmation « Remove the adjustment of …? » / « The total of <month> comes back to the one computed from the activities. »), OK « Save ». Ajustement disparu : « This adjustment no longer exists. The Budget is redrawn. ». Lecture seule, Budget converti ou filtré : les faits sont montrés dans un simple message. Mois de la ligne ADJUSTMENT sans ajustement : « <month> has no adjustment of <TYPE>.\n\nType the month in the FORECAST total to make one[ (tick Show the project total in Budget Filters... to show it)]. ». Taper dans la ligne ADJUSTMENT : « Type the total in the TOTAL row, or double-click to edit the adjustment. The TOTAL row shows when Show the project total is ticked in Budget Filters... ».
**Sources** : Bmx_Adjust.bas: EditAt, EditAdjustment ; Dom_BudgetAdjust.bas: StateText ; Bmx_Edit.bas: ADJUSTMENT_LINE_MESSAGE.

### R-BUD-53 — Ajustement d'un sous-total : ligne stockée
Une ligne de `tb_budget_entries` : Entry Type ACTUAL ou FORECAST, Source Type `ADJUSTMENT`, Source Reference `GROUP`, un Budget Type (MANAGED, CAPITAL ou UNKNOWN), Expense Category = la catégorie du sous-total, ou `ADJUSTMENT` pour un sous-total de Budget Type ou de PN Level, Transition Key = le PN Level du sous-total (vide pour « Project level »), ni Activity Key ni Activity ID, Period Month, Amount = la différence, Target Amount = le total tapé, Comments = la raison, Updated By / Updated On. Au plus une par projet, type d'entrée, Budget Type, catégorie, PN Level et mois (clé `PROJECT|ENTRYTYPE|TYPE|CATEGORY|LEVEL|yyyy-mm`) ; deux lignes de même clé (tapées dans la feuille de données) s'additionnent. Pour tout lecteur qui additionne la table (Variance, Power BI) : un ajustement de catégorie est un montant de cette catégorie sur son PN Level ; un ajustement de Budget Type est un montant ADJUSTMENT de son type. Distinction avec l'ajustement du total FORECAST : une ligne ADJUSTMENT ACTUAL est toujours de groupe ; une FORECAST l'est si Source Reference = GROUP ou TOTAL, ou si elle a un PN Level, ou une catégorie autre que ADJUSTMENT. Refus d'écriture : « A subtotal is adjusted in the ACTUAL or the FORECAST. », « An adjustment needs a Budget Type: MANAGED, CAPITAL or UNKNOWN. », « The category '<c>' is not an Expense Category. », « An adjustment needs its month. », « Give the reason of the adjustment. ».
**Sources** : Dom_GroupAdjust.bas: IsGroupRow, IsGroupEntry, UniqueKey, WriteProblem ; Bud_Adjustments.bas: StageGroupAdjustment.

### R-BUD-54 — Quelles lignes prennent un total tapé
Prennent un total : un sous-total (rôle ROLLUP) ACTUAL ou FORECAST hors groupe « Unknown PN Level » ; la ligne TOTAL de l'ACTUAL ; dans le bloc « All PN Levels », la ligne d'un Budget Type (MANAGED / CAPITAL) ou d'une catégorie, ACTUAL ou FORECAST. Cas particuliers : total FORECAST par Budget Type du bloc = le total FORECAST sous ce filtre (traité par R-BUD-47..50), refusé sous filtre par activité ou conversion (LOCKED_TEXT) et quand le total du projet est masqué (« A FORECAST total by Budget Type is the FORECAST total of that Budget Type: it takes a total typed only while Show the project total is ticked in Budget Filters.... ») ; autres lignes du bloc (UNKNOWN, ADJUSTMENT, « Not broken down to category ») : « This total takes no total typed: it adds up amounts without an Expense Category, or adjustments.\n\nType the total of its Budget Type, or of a category. » ; ligne « Adjustment » : « This line holds the adjustment of the subtotal above it.\n\nType the new total of the month in that subtotal: this line takes the difference. A blank, or the total its lines add up, removes the adjustment. » ; lignes du groupe « Unknown PN Level » : « This group holds the adjustments typed into a total of the project (the ACTUAL total, or a total by Budget Type and Expense Category): they belong to no PN Level.\n\nType the new total of the month in that total: its adjustment takes the difference. ». La ligne TOTAL du FORECAST garde R-BUD-47. Les lignes BASELINE ne s'ajustent pas.
**Sources** : Dom_GroupAdjust.bas: IsTypedRollup, IsTypedTotal, IsForecastTypeTotal, TakesTyping, IsTotalGroupRow, IsLineRow ; Bmx_GroupAdjust.bas: TakesCell, ForecastTypeRefusal.

### R-BUD-55 — Ajustement d'un sous-total : contrôles dans l'ordre
1) colonne mensuelle seulement (MONTHLY_ONLY) ; 2) classeur en lecture seule → sa raison ; 3) Budget converti ou filtré par activité : « A subtotal is adjusted in the ACTUAL or the FORECAST, on a tracker open for writing, in the currency of the project, without a filter by activity. » ; 4) valeur numérique (« Budget amounts must be numeric. »), arrondie au cent ; 5) données relues à neuf (ACTUAL : table avec ses ajustements ; FORECAST : forecast calculé avec tous les ajustements ; moins les entrées masquées) ; FORECAST avec une activité sans taux : « An activity of this project has no exchange rate to its currency: the forecast shown leaves it out, so no total of the FORECAST can be adjusted.\n\nAdd the rate (Setup > Currencies), then type the total again. » ; 6) le total affiché doit être celui que les données donnent (écart > 0.006 → redessin et « The subtotal shown is not the one the data gives (the Budget was out of date, or a line of it is not counted here): nothing was written.\n\nThe Budget is redrawn: type the total again. ») ; 7) Budget Type ajusté (R-BUD-56) ; 8) décision (R-BUD-57) ; 9) règles ACTUAL (R-BUD-58) ; 10) fenêtre de raison (R-BUD-59) ; 11) écriture + journal éventuel, un seul commit ; en cas de problème tout est annulé.
**Sources** : Bmx_GroupAdjust.bas: TypeTotal, FreshEntries ; Dom_GroupAdjust.bas (constantes LOCKED_TEXT, NO_RATE_TEXT, STALE_TEXT).

### R-BUD-56 — Ajustement d'un sous-total : Budget Type ajusté
AdjustedType : le Budget Type de la ligne (UNKNOWN compris) ; sinon le filtre Budget Type ; sinon, pour un total du projet, `UNKNOWN` ; sinon, pour un PN Level, le seul type que ses entrées de ce type d'entrée portent (tous mois confondus), `UNKNOWN` si elles portent les deux ou déjà un ajustement UNKNOWN ; si aucune : refus « This PN Level holds no amount of this entry type yet: show one Budget Type alone in Budget Filters..., then type the total again (it is adjusted in that Budget Type). » (jamais de type par défaut). SettledType (seulement quand UNKNOWN a été déduit sur un PN Level, sans type sur la ligne ni filtre) : parmi les ajustements de ce sous-total ce mois, un UNKNOWN existant est celui de la cellule ; sinon l'ajustement d'UN type connu est celui qu'on change ou retire, son type gardé (note « <TYPE> is the Budget Type of the adjustment already in this cell: it keeps it (nothing is deduced). ») ; deux types connus : refus « This PN Level already holds adjustments of several Budget Types in <month> (<liste>): the cell does not tell which one to change.\n\nShow one Budget Type alone in Budget Filters..., or type into the row of that Budget Type. » ; aucun : UNKNOWN. La ligne TOTAL ACTUAL sans filtre écrit toujours UNKNOWN.
**Sources** : Dom_GroupAdjust.bas: AdjustedType, SettledType, CountedType.

### R-BUD-57 — Ajustement d'un sous-total : base et décision
Total du nœud dans le mois = somme (arrondie au cent une fois) des entrées de son type d'entrée, PN Level, Budget Type compté (celui de la ligne, sinon le filtre, sinon MANAGED + CAPITAL + UNKNOWN ; un type hors vocabulaire n'est dans aucun sous-total) et catégorie, ajustements des sous-totaux inférieurs inclus, jamais l'ajustement du total FORECAST ni le non daté ; pour un total du projet : tous les PN Levels (et tous les Budget Types pour la ligne TOTAL). `base = total − ajustement propre du nœud` ; `ajustement = tapé − base`. Décision : tapé vide ou tapé = base → retrait s'il existe un ajustement ; sinon, si vide : « <month> has no adjustment in this subtotal: nothing to remove.\n\nType its new total to adjust it. » ; si tapé = base sans ajustement : rien (le total affiché retapé). Sinon écriture ; rien non plus si le nouvel ajustement égale l'existant.
**Sources** : Dom_GroupAdjust.bas: NodeTotal, NodeSum, KindHolds, AdjustmentAmount, Decision ; Bmx_GroupAdjust.bas: TypeTotal.

### R-BUD-58 — Ajustement d'un sous-total ACTUAL : mois à venir et mois clos
ACTUAL seulement : un mois à venir est refusé (R-BUD-22), sauf pour un retrait. Un mois clos exige la raison (dans la même fenêtre) et écrit la ligne du journal avec l'ajustement, dans un seul commit ; sans table de journal : « This tracker has no journal of corrections yet (tb_actual_corrections): a closed month cannot be adjusted. Close the tracker and open it again with this add-in to update it. ». La ligne de journal porte une Activity Key réservée : `#ADJUSTMENT` (ajustement de sous-total, Transition Key = le PN Level) ou `#TOTAL-ADJUSTMENT` (total du projet, sans Transition Key), jamais la clé d'une activité.
**Sources** : Bmx_GroupAdjust.bas: TypeTotal ; Dom_GroupAdjust.bas: JournalKeyOf, JournalTransitionOf ; Dom_BudgetPeriod.bas: EntryRefusal.

### R-BUD-59 — Fenêtre « Adjust a Subtotal - <Mon yyyy> »
Notes : « Typed into <chemin | TOTAL ACTUAL | All PN Levels / TYPE[ / CAT]> (<ENTRYTYPE>), <month>. » ; si besoin « This total adds up every PN Level: the difference is recorded under Unknown PN Level (nothing is deduced). » et / ou « The cell does not tell MANAGED from CAPITAL: the difference is recorded as UNKNOWN (nothing is deduced). » ; note du type gardé ; « Its lines add up to <base>. » ; « New total typed: <typed>. » ; « Its Adjustment line holds the difference, X[ (now Y)]. » ou « Its adjustment of Y is removed. » ; « It is recorded under <P/N … / TYPE[ / CAT] / Adjustment>. » ; mois clos : « <month> is closed for the actuals (Actuals closed through: <m>): the reason is kept in the journal of corrections. ». Mémo « Reason » (3 lignes) obligatoire sauf pour un retrait dans un mois non clos (« Give the reason of the adjustment. »). Bouton « Save adjustment » / « Remove adjustment ». Annuler remet la cellule.
**Sources** : Bmx_GroupAdjust.bas: AskReason ; Dom_GroupAdjust.bas: NodeText, UnknownText, FigureText, PlaceText, ClosedText.

### R-BUD-60 — Collage sur un sous-total ou une ligne Adjustment
Un geste multi-cellules qui met une valeur non vide et différente dans un sous-total ACTUAL / FORECAST, un total du projet, une ligne Adjustment ou toute ligne du bloc de totaux est refusé en entier, rien n'est écrit : « Nothing was written: this change reaches a subtotal (or an Adjustment line).\n\nA subtotal is typed one cell at a time: its Adjustment line takes the difference, with a reason. ». Un bloc effacé (valeurs vides) laisse ses sous-totaux au reste du geste.
**Sources** : Dom_GroupAdjust.bas: IsPastedTotal, PASTE_TEXT ; Bmx_GroupAdjust.bas: PasteRefused.

### R-BUD-61 — Ajustement de sous-total hors cible
Pour chaque ajustement de groupe avec Target Amount : total actuel du nœud (au cent) ≠ total tapé → hors cible. Un ajustement de PN Level a pu être tapé dans le PN Level ou dans son Budget Type (la ligne stockée ne le dit pas) : il est sur cible tant que l'un des deux fait le total tapé ; si aucun, les deux lignes sont marquées et nommées. Marques : la ligne Adjustment et le sous-total / total concerné. Notice (types d'entrée visibles dans la vue, 4 au plus, à la suite de celle du total FORECAST) : « Nov 2026 ACTUAL P/N 123 / MANAGED / TOOLING (11,500.00 USD, typed 10,000.00 USD) » ; cas double : « Nov 2026 ACTUAL P/N 123 / MANAGED (130.00 USD) or P/N 123 (160.00 USD), typed 150.00 USD » ; total du projet : « TOTAL ACTUAL » ou « ACTUAL All PN Levels / MANAGED / TOOLING ». Un nombre au-delà de la capacité monétaire n'est pas jugé.
**Sources** : Dom_GroupAdjust.bas: NewTarget, OffTargets, IsOffTarget, MarkedRows, OffTargetNotice.

### R-BUD-62 — Groupe « Unknown PN Level »
Un ajustement de portée TOTAL (Source Reference `TOTAL`, Transition Key vide) reçoit en mémoire la clé de PN Level `#TOTAL`, jamais stockée. La grille le dessine dans un groupe à part, « Unknown PN Level », dernier des PN Levels, qui ne prend rien de tapé. La ligne TOTAL ACTUAL sans filtre de type écrit Budget Type UNKNOWN, catégorie ADJUSTMENT.
**Sources** : Dom_GroupAdjust.bas: LEVEL_TOTAL, LEVEL_TOTAL_LABEL, ScopeOfLevel, RowLevel ; Dom_BudgetRows.bas.

### R-BUD-63 — Colonnes de la grille (BuildColumns)
Entrées : From, To (n'importe quel jour du mois), N = Detailed Months (< 1 → 12), Past Months (By Month / By Year), mois courant. Vide si To < From. `dernier mois détaillé = mois courant + N − 1`, au moins `From + N − 1` (un projet futur garde ses mois détaillés). By Year : d'abord les mois avant le mois courant, une colonne « Past yyyy » par année (« (partial) » si incomplète), puis départ au mois courant. Colonnes mensuelles de From (ou du mois courant en By Year) jusqu'au min(To, dernier détaillé). Ensuite, par année restante : une colonne annuelle couvrant du premier mois non détaillé (ou janvier) à décembre (ou To) ; l'année « fractionnée » (elle a des colonnes mensuelles ET une annuelle, la première annuelle ne commençant pas en janvier) s'intitule « Remaining yyyy » et reçoit en plus « Total yyyy », qui couvre TOUTE l'année (janvier à décembre, quels que soient From et To) ; une colonne plus courte que son titre porte « (partial) ». Une colonne = (genre, en-tête, début, fin, année) ; genres : MONTH = 1, ANNUAL = 2, YEAR_TOTAL = 3, PAST = 5, BEFORE = 6, AFTER = 7, NOT_DATED = 8.
**Sources** : Dom_BudgetGrid.bas: BuildColumns, AnnualHeader, YearTotalHeader, PastHeader.

### R-BUD-64 — Limite de colonnes
Au plus 53 colonnes de montants. Au-delà, la grille n'est pas construite : « The period produces N columns; the sheet layout supports at most 53. Narrow the From/To months or lower Detailed Months[, or set Past Months to By Year]. ».
**Sources** : Bmx_View.bas: MAX_AMOUNT_COLUMNS ; Bmx_Text.bas: ColumnLimitProblem.

### R-BUD-65 — Colonnes « Before », « After », « Not dated »
Affichées seulement quand une entrée affichée y tient un montant non nul : Before = mois avant la fenêtre ; After = mois après ; Not dated = mois ≤ 0. Un mois de la fenêtre que seule « Total yyyy » couvre compte aussi dans Before ou After, de sorte que le Total de ligne tient chaque entrée une fois. Jamais éditables ; comptées dans Total. Messages au double-clic ou à la frappe : « This column adds up the amounts outside the months shown.\n\nWiden From / To to change them month by month. » et le message Not dated.
**Sources** : Dom_BudgetOutside.bas ; Bmx_Edit.bas: OUTSIDE_MESSAGE, NOT_DATED_MESSAGE.

### R-BUD-66 — Total de ligne
Total = somme des colonnes affichées, « Total yyyy » exclue (elle double les mois de son année), Before / After / Not dated incluses. Les lignes de total montrent 0 ; les autres lignes laissent une cellule vide quand il n'y a pas d'entrée (vide ≠ 0).
**Sources** : Dom_BudgetGrid.bas ; Dom_BudgetRows.bas.

### R-BUD-67 — Ordre et construction des lignes
Ordre : lignes de total (« TOTAL PROJECT » en vue mono-type, sinon « TOTAL <type> » par type affiché) ; bloc « All PN Levels » si demandé ; « Project level » (entrées sans PN Level) ; PN Levels dans l'ordre du PN Level Schedule (ordre de `tb_transition`), puis les autres par clé ; « Unknown PN Level » ; lignes ADJUSTMENT du total en dernier (MANAGED, CAPITAL, UNKNOWN). Sous un PN Level : Budget Type > Expense Category > Activity ; catégories et activités triées par comparaison binaire. L'arbre est construit à partir des entrées affichées (après filtres) et coupé à la profondeur Level (PN_LEVEL = 0, BUDGET_TYPE = 1, CATEGORY = 2, ACTIVITY = 3 ; valeur inconnue = profondeur complète ; l'ancien `TRANSITION` se lit CATEGORY).
**Sources** : Dom_BudgetRows.bas: BuildRows ; Dom_BudgetTree.bas: DisplayDepth ; Bud_Context.bas.

### R-BUD-68 — Lignes en vue mono-type et multi-types
Vue mono-type : une feuille de l'arbre = une ligne DIRECT ; un nœud avec enfants = un sous-total ROLLUP et, s'il tient des entrées de son propre niveau et que Level ne le coupe pas, un enfant DIRECT « Not broken down » (« Not broken down to category », « Not broken down to activity ») une profondeur plus bas. Vues ALL et FORECAST + ACTUAL : un nœud = un libellé STRUCTURE ; une feuille reçoit toujours une ligne DIRECT par type (BASELINE, FORECAST, ACTUAL ; ou FORECAST, ACTUAL) à la profondeur 4 ; un parent reçoit autant de lignes ROLLUP et, s'il tient des entrées de son niveau, un enfant « Not broken down » avec ses lignes DIRECT. Pendant qu'un brouillon de baseline est ouvert, chaque activité comptée reçoit une ligne BASELINE et les catégories / PN Levels / Budget Types une ligne « Not broken down », pour pouvoir y taper.
**Sources** : Dom_BudgetRows.bas ; Dom_BudgetGrid.bas (en-tête) ; Bmx_BaselineEdit.bas ; Bmx_Text.bas.

### R-BUD-69 — Cellules éditables
Une cellule est éditable (bleue) si : ligne DIRECT d'un type tapable ; colonne mensuelle ; le mois peut recevoir un montant à ce niveau (R-BUD-07 : le niveau Budget Type exclut plus profond, la catégorie exclut ses PN Levels et activités et inversement, un PN Level et une activité d'une même catégorie ne partagent pas un mois) ; ACTUAL : mois OPEN. Cellules « ouvertes » (déverrouillées mais non bleues, pour que l'application réponde par son message) : mois des lignes et du total FORECAST, sous-totaux qui prennent un total, lignes BASELINE, mois clos ou à venir des lignes ACTUAL. Une version de baseline choisie ferme seulement les lignes BASELINE. Les lignes de catégorie ADJUSTMENT ne prennent rien (y compris leurs lignes BASELINE et ACTUAL en vue ALL). `canType` (total FORECAST tapable) = Budget non converti, non lecture seule, vue typée, total affiché, pas de filtre par activité.
**Sources** : Dom_BudgetRows.bas: CanEditMonth ; Dom_BudgetPeriod.bas: ShutColumns ; Dom_BudgetAdjust.bas: AdjustedRows ; Bmx_Sheet.bas ; Bmx_View.bas.

### R-BUD-70 — Bloc de totaux par Budget Type et Expense Category
Libellé « All PN Levels », placé après les lignes de total. Par type d'entrée affiché : une ligne par Budget Type, puis sous chacun une ligne par catégorie ; la catégorie vide vient en premier (« Not broken down to category »), `ADJUSTMENT` en dernier. Partie de la ligne de filtres : « Totals by Budget Type and Expense Category: shown ».
**Sources** : Dom_BudgetGroups.bas ; Bmx_Groups.bas.

### R-BUD-71 — État par défaut de la feuille
View FORECAST ; Budget Type ALL ; Detailed Months 12 ; Level ACTIVITY ; Past Months By Month ; total du projet masqué ; totaux par type et catégorie masqués ; Baseline Version 0 (active) ; From = janvier de l'année en cours ; To = décembre de l'année + 2 ; bornes inversées = échangées ; Activity Types "" (tous) ; Activity Status All ; devise = celle du projet (`Budget Currency`, USD si vide). Sans projet : « Open the Budget sheet on a project first. » ; projet disparu : « The project '<n>' of the Budget sheet does not exist any more.\nChoose another project first. ». Version choisie inexistante : « Project <p> has no baseline v<n>.\nShowing the active version instead. » et le réglage est vidé.
**Sources** : Bmx_View.bas: LoadState ; Bud_Context.bas.

### R-BUD-72 — Fenêtre Budget Filters : validation et persistance
OK valide tout d'abord ; seuls les réglages modifiés sont écrits ; un champ inchangé n'est pas revalidé. Messages : « Choose the project from the list. » ; « Baseline Version: leave it empty for the active version, or type a version number from 1 to 9999. » ; « Detailed Months: a whole number from 1 to 60. » ; « Choose the currency from the list. » ; taux manquant → message + « The Budget stays in <cur>. ». La période est un seul réglage : les deux bornes sont écrites dès que l'une change (dates ISO), échangées si inversées. Changer de projet vide Baseline Version (sauf si tapée dans le même geste) ; chaque projet garde sa propre devise d'affichage (« The Currency is the one of the project shown: another project keeps its own. »). Fenêtre « Activity Types » : note « Tick the activity types the Budget shows; none ticked shows them all. Search filters the list: the ticks of the lines it hides are kept. », 12 lignes, types inactifs inclus, texte vide « The catalogue has no activity type (Home > Data > Activity Types). ». Les types cochés sont stockés en codes joints par « | ».
**Sources** : Bmx_Filters.bas ; Dom_BudgetFilters.bas.

### R-BUD-73 — Filtre par activité : effets
Activity Status : All ; Active = OPEN, IN PROGRESS, BLOCKED (et vide) ; Completed ; Cancelled. Sous un filtre (types ou statut) : les entrées sans activité sont écartées (« Lines without an activity: hidden ») ; les ajustements du total FORECAST et les ACTUAL saisis au-dessus de l'activité sont masqués ; pas de marques hors cible ; les totaux additionnent les activités affichées. Écritures : seul un ACTUAL sur une ligne affichée est permis (frappe, collage sur lignes ACTUAL seules, Add Entry) ; le reste : « The Budget is filtered by Activity Types or Activity Status: only an ACTUAL amount on a line shown can be entered (typed, pasted on ACTUAL lines alone, or Add Entry). Set Activity Types to all and Activity Status to All in Budget Filters... for the rest. ». Garde d'écriture : un montant qui irait sur une ligne que le filtre masque (autre activité de la même ligne, ou au-dessus de l'activité) est refusé : « The Budget is filtered by activity: this amount would go to a line the filter hides (…). Set Activity Types to all and Activity Status to All in Budget Filters... to enter it. ». L'entrée écrite porte l'Activity ID de la première activité vivante de la clé que le filtre retient. Notice : « ACTUAL ONLY -- filtered by activity: the totals add up the activities shown; the adjustments of the FORECAST total and the ACTUAL entered above the activity are hidden. An ACTUAL amount is entered on a line shown; set Activity Types to all and Activity Status to All in Budget Filters... to see everything and enter the rest. » ; statut Cancelled : « A cancelled activity has no FORECAST: its BASELINE and ACTUAL show. ».
**Sources** : Dom_BudgetFilters.bas: StatusClass, FilteredEntries, HidesWrite, FirstKeptFact ; Bmx_ActivityFilter.bas ; Bmx_Edit.bas.

### R-BUD-74 — Budget converti (devise d'affichage ≠ devise du projet)
Tous les montants sont convertis au taux affiché ; le Budget entier est en lecture seule : notice « READ-ONLY -- amounts converted from X (the currency of the project) to Y at 1 X = <facteur à 4 décimales> Y. Choose X as the Currency in Budget Filters... to enter amounts. » ; ligne de filtres « Currency: Y (converted, read-only) » ; les entrées d'écriture du menu contextuel sont grisées ; Add Entry désactivé. Un choix de devise sans taux retombe sur la devise du projet avec message, et le choix est oublié.
**Sources** : Bmx_View.bas: ConversionLock ; Bmx_Text.bas: ConvertedNoticeText, ConversionRefusal ; Bud_Ribbon.bas ; Bmx_Menu.bas.

### R-BUD-75 — Notice et lignes de filtres
Notice (ligne 2), dans l'ordre : texte des activités sans taux, « -- », texte hors cible, « -- », [notice du filtre par activité], notice de base, [+ « Type a month of the FORECAST total to set it: an ADJUSTMENT line holds the difference; a yellow month is off the total typed. » si le total est tapable], [+ indication total masqué]. Notice de base : version choisie « READ-ONLY -- baseline v<n>. Clear Baseline Version in Budget Filters... to return to the active version. » [+ « ACTUAL rows stay editable. »] ; par défaut « Blue cells are editable. A blank cell means no entry; zero is an explicit amount. Cream rows are subtotals; 'Not broken down' rows hold amounts entered above the detail level. » ; types verrouillés « Cream rows are subtotals. » ; préfixe « Amounts in <cur>. » ; suffixe « Before, After and Not dated hold what falls outside the months shown; Total counts them. ». Lignes de filtres (4 et 5), parties jointes par une barre verticale entourée de deux espaces de chaque côté : ligne 1 Project, View, Baseline Version (« active » / « v<n> »), Currency, partie activité (« all », jusqu'à 3 noms, ou « n of N »), « Actuals closed through: <Mon yyyy> » (vues montrant l'ACTUAL) ; ligne 2 Period « Mon yyyy to Mon yyyy », Budget Type, Level, Detailed Months, Past Months, Project total « shown » / « hidden », partie des totaux groupés.
**Sources** : Bmx_View.bas ; Bmx_Text.bas: NoticeText, filter lines ; Dom_BudgetFilters.bas ; Dom_BudgetPeriod.bas: ClosedPartText.

### R-BUD-76 — Frappe dans une cellule : ordre de traitement
Changement de feuille : 1) modèle à jour, sinon redessin et « The Budget sheet was out of date and has been redrawn.\nEnter the amount again. » ; 2) une seule cellule FORECAST d'activité → R-BUD-43 ; 3) verrou de conversion ; 4) verrou de filtre (ligne non ACTUAL ou masquée : tout le changement est refusé) ; 5) collage (R-BUD-77) ou cellule. Cellule : total FORECAST → R-BUD-47 ; ligne ADJUSTMENT → message ; sous-total / total → R-BUD-54 ; autre ligne groupée → « This row is a consolidation: it adds up the rows below it and holds no entry of its own.\n\nOpen the ACTUAL row of the activity to change an amount; forecast amounts come from the activities, baseline amounts are typed on the lines of an open revision. » ; BASELINE → R-BUD-82 ; ligne verrouillée ; cellule non éditable → remise ; contrôle numérique ; ligne ACTUAL masquée refusée ; mois : cellule fermée inchangée → rien ; mois à venir → refus ; cellule à plusieurs entrées → refus ; mois clos → raison puis écriture + journal en un commit ; sinon Upsert avec question PO ; colonne non mensuelle sur ACTUAL → refus R-BUD-19. Retaper la même valeur n'est un geste que sur une cellule éditable ouverte ou un mois du total FORECAST.
**Sources** : Bmx_Edit.bas: HandleChange, HandleCell, Bmx_KeepsSameEdit.

### R-BUD-77 — Collage sur des lignes ACTUAL
1) refus si le geste touche un sous-total / ligne Adjustment (R-BUD-60) ; 2) collage BASELINE (R-BUD-82) ; 3) pré-analyse : cellules ACTUAL réellement changées ; plus d'un mois distinct → refus global (R-BUD-19) ; mois à venir → refus ; cellule à plusieurs entrées → refus avec son adresse ; ligne ACTUAL masquée → refus ; cellules closes → une seule raison ; 4) si aucune cellule ACTUAL ne change : geste FORECAST tout ou rien (R-BUD-45) ; 5) boucle d'écriture avec compteurs ; question PO une fois par PN Level et par collage ; cellules ACTUAL inchangées sautées ; 6) rapport « N cell(s) updated.\nCells skipped: » avec une ligne par motif : total FORECAST, ligne FORECAST, ligne BASELINE, colonne annuelle, lecture seule, valeur non numérique, hors zone de saisie, PN Level refusé (commandes ouvertes), refusé par les règles du budget (avec la première raison).
**Sources** : Bmx_Edit.bas: HandlePaste ; Bmx_Text.bas: PasteReport.

### R-BUD-78 — Double-clic : aiguillage
Dans l'ordre : lignes du bloc de totaux → leur message ; ligne Adjustment de sous-total → faits (F-BUD-30) ; colonne Total d'une ligne FORECAST → liste de la cellule (toutes périodes) ; cellule FORECAST → R-BUD-46 ; BASELINE → texte (verrou, comment taper le brouillon, ou figée) ; verrou de conversion ; sous-total / total → « This row adds up the rows below it.\n\nTo adjust it, type its new total in the cell of the month: an Adjustment line under it records the difference, with a reason. To change an amount of an activity, open its own row. » ou le message de consolidation ; ligne verrouillée ; colonnes hors période → messages ; colonne annuelle sur ACTUAL → refus R-BUD-19 ; mois d'une ligne ACTUAL → formulaire d'entrée (F-BUD-14). Le double-clic est refusé quand le filtre masque l'entrée.
**Sources** : Bmx_Edit.bas: HandleDoubleClick, EditCellAt ; Dom_GroupAdjust.bas: SUBTOTAL_MESSAGE.

### R-BUD-79 — Fraîcheur du modèle
La grille en mémoire est comparée à la feuille (clés de ligne, signature des colonnes) avant toute modification ; en cas d'écart : redessin et demande de refaire le geste (clic droit : « The Budget sheet was out of date and has been redrawn.\nRight-click the cell again. »). Redessin automatique à l'activation quand un réglage ou une table surveillée a changé : `tb_activities`, `tb_activity_types`, `tb_budget_entries`, `tb_projects`, `tb_transition`, `tb_currencies`, `tb_activity_spread`.
**Sources** : Bmx_View.bas: EnsureModel, ModelIsCurrent ; Bmx_Menu.bas.

### R-BUD-80 — Baseline : cycle de vie des versions
Statuts d'une version : `DRAFT`, `CURRENT`, `SUPERSEDED`. Au plus un brouillon par projet. La version active est le brouillon s'il existe, sinon la CURRENT. Une version approuvée est en lecture seule ; on la change par une nouvelle révision. Les gestes Start / Update / Apply / Discard sont désactivés quand une version choisie est affichée, et suivent les règles de Dom_Baseline (dépendance, hors périmètre).
**Sources** : Bud_Baseline.bas ; Bud_Ribbon.bas.

### R-BUD-81 — Baseline : Start Revision et contenu de l'instantané
Refusé sur une version choisie, en lecture seule, ou selon Dom_Baseline. Fenêtre « Start Revision », liste « Start the draft from » (défaut : le forecast du jour ; ou vide), bouton « Start revision ». Vide : seule la ligne de version DRAFT est créée, la vue passe à ALL. Forecast : instantané, la vue passe à BASELINE, un rapport est montré. Instantané = entrées du forecast (ajustements inclus ; le non daté comme ligne à mois vide) + entrées ACTUAL des activités annulées ; lignes `Source Type = DERIVED`, Baseline Version = le brouillon, Updated On / By ; mise à jour en place / ajout / retrait comme la copie du forecast ; seules les lignes du brouillon sont touchées. Échec : « Could not start the revision. ».
**Sources** : Bud_Baseline.bas: StartRevision, DraftFromForecast.

### R-BUD-82 — Baseline : taper le brouillon
Brouillon ouvert = aucune version choisie + une version DRAFT. Une cellule mensuelle d'une ligne BASELINE est écrite par SaveDraft et validée aussitôt : vide supprime, 0 explicite, valeur inchangée = rien ; pas de question PO ; pas d'Undo ; règles de niveau R-BUD-07 applicables. Collage : tout ou rien, refusé s'il change aussi une autre ligne, une ligne masquée ou contient une cellule invalide : « Nothing was written.\n\n<Mon yyyy, chemin>: <problème> ». Sans brouillon : un collage compte les cellules BASELINE comme sautées avec la raison courante. Double-clic : texte selon l'état (verrou, mode d'emploi du brouillon, ou figée).
**Sources** : Bmx_BaselineEdit.bas ; Bud_Entries.bas: SaveDraft.

### R-BUD-83 — Baseline : Update Draft, Apply, Discard
Update Draft from Forecast : confirmation nommant les lignes et montants tapés perdus, puis l'instantané est repris ; vue BASELINE ; échec « Could not update the draft. ». Apply Revision : approbateur obligatoire, référence de changement, commentaire ; la CURRENT devient SUPERSEDED (Applied On repris de Created On ou maintenant s'il manque ; Approved By « Unknown » s'il est vide) ; le brouillon devient CURRENT avec Approved By, Change Reference, Comments, Applied On ; échec « Could not apply the revision. ». Discard Revision : confirmation ; lignes du brouillon et ligne de version supprimées ; « Revision discarded. » ; échec « Could not discard the revision. ».
**Sources** : Bud_Baseline.bas.

### R-BUD-84 — Baseline : Compare Versions
Compare seulement la dernière paire de versions. Totaux par poste (Budget Type, catégorie, portée) ; seules les différences sont listées, dans l'ordre de la feuille Budget ; note sur le non daté. Fonctionne même quand une version choisie est affichée.
**Sources** : Bud_Baseline.bas: CompareVersions, LatestPair.

### R-BUD-85 — Bon de commande : validité de l'en-tête
Obligatoires : numéro (« The purchase order number is required. »), projet (« The project is required. »), fournisseur (« The supplier is required. ») ; montant non négatif (« The amount cannot be negative. ») ; numéro unique (« The purchase order '<n>' already exists. ») ; projet et fournisseur existants ; dates valides. Défauts d'une nouvelle commande : projet = celui du Budget, Status OPEN, Currency = devise de budget du projet, Amount 0 ; statut vide = OPEN ; devise vide = USD.
**Sources** : Dom_BudgetTree.bas: PoProblem ; Bud_Orders.bas.

### R-BUD-86 — Bon de commande : lignes
Une ligne = un PN Level du projet de la commande + un montant. « Choose the PN Level the line covers. » ; « Enter the amount of the line (0 when it is not known yet). » ; « The amount '<t>' is not a number. » ; « The amount of a purchase order line cannot be negative (part X). » ; un PN Level une seule fois par commande (« The PN Level of part X is already in this purchase order: edit its line instead. ») ; « The part '<p>' has no PN Level in project <x>: a purchase order only covers PN Levels of its own project. ». PN Levels offerts : ceux du projet pas encore couverts + celui de la ligne. À l'enregistrement les lignes sont remplacées, le PO Line ID étant conservé par PN Level.
**Sources** : Dom_BudgetTree.bas: PoLineProblem ; Bud_Orders.bas.

### R-BUD-87 — Bon de commande : montant, statut, projet
Le montant d'une commande = somme de ses lignes au cent (0 sans ligne) ; il n'est jamais tapé quand il y a des lignes. Statuts : `OPEN`, `ISSUED`, `RECEIVED`, `CLOSED`, `CANCELLED` ; une commande est « fermée » si CLOSED ou CANCELLED ; les autres comptent dans le montant engagé. Rouvrir une commande fermée demande confirmation (défaut Non) : « This order was CLOSED and goes back to OPEN: it counts again in the committed amount of its project.\n\nContinue? ». Le projet d'une commande avec lignes ne change pas : « The project of an order with lines cannot change: its lines cover PN Levels of project <p>. Delete the lines first. ».
**Sources** : Dom_BudgetTree.bas: PoAmountProblem ; Bud_Orders.bas.

### R-BUD-88 — Bon de commande : suppression et rapport d'impact
Suppression (multi-sélection) : « Delete the N selected purchase order(s)?\n\nBudget entries keep the order numbers they cite. To keep a trace instead, set the order to CANCELLED: it leaves the committed amount. » ; la commande et ses lignes sont supprimées, les entrées gardent le numéro. Après une modification qui change montant, statut ou projet : rapport du nombre d'entrées de budget citant le numéro, « None was changed: the link is a number in text, not a calculated amount. Open the Budget sheet to review them? ».
**Sources** : Bud_Orders.bas.

### R-BUD-89 — Check Orders
Fenêtre « Check Purchase Orders ». Détecte : commandes dont le montant ≠ somme des lignes ; lignes orphelines (PN Level disparu ou d'un autre projet). Rien à signaler : « Every purchase order matches its lines. ». Offre : « Set the amount of N order(s) to the sum of their lines? » ; résultat « N order(s) corrected. ».
**Sources** : Bud_Orders.bas: CheckOrders.

### R-BUD-90 — Question « Budget Under Purchase Order »
Avant d'écrire ou de supprimer un montant sur un PN Level (ou une activité de ce PN Level) couvert par des commandes ouvertes ayant une ligne sur ce PN Level : « <n> open purchase order(s) cover the PN Level of P/N <part>, for <montants par devise de commande>.\n\nChanging its budget may require action on the purchasing side.\n\nContinue? ». Posée une seule fois par PN Level et par session, quelle que soit la réponse (une fois par PN Level et par collage dans un collage). Une table d'achats illisible ne bloque jamais. Pas de question pour le brouillon de baseline. Lors d'un déplacement d'entrée, la question porte sur le PN Level quitté.
**Sources** : Bud_Entries.bas: ConfirmUnderPo, OpenCommitments ; Dom_BudgetTree.bas: UnderPoQuestion ; Bud_EntryForm.bas.

### R-BUD-91 — Entrée citant une commande dans une autre devise
Le PO Number d'une entrée est un texte, pas un lien calculé. Après l'enregistrement, si la commande citée est dans une autre devise que le projet : avertissement (titre « Currency ») « The entry was saved in <cur>, the currency of project <p>, but purchase order <po> is in <cur2>: nothing is converted.\n\nCheck that the amount was typed in <cur>; the Budget Variance shows this order as OTHER CURRENCY, outside the totals. ». Liste des commandes du formulaire : « PO-123 (ISSUED) ».
**Sources** : Bud_EntryForm.bas.

### R-BUD-92 — Liste Budget Entries
Fenêtre « Budget Entries (read-only) ». Non listées : les lignes FORECAST stockées, les ajustements de groupe, les entrées d'un projet / PN Level / activité masqué. Colonne Activity = Activity Key, sinon Transition Key ; Period = « yyyy-mm » ou « Not dated » ; Amount « #,##0.00 ». « Open Budget » (défaut : Entrée / double-clic) règle `Tracker_BudgetProject` et montre la matrice ; « Details... » montre chaque champ rempli + « Budget entries are read-only here: amounts are written by the Budget sheet, where the baseline lifecycle decides what may be touched. » ; « Select exactly one budget entry. ».
**Sources** : Bud_EntryList.bas.

### R-BUD-93 — Project Events
Table `tb_project_events` (schéma 23). Champs du formulaire : Event Date (défaut aujourd'hui, obligatoire), Budget Month (optionnel), PN Level (optionnel, PN Levels vivants), Expense Category (optionnel), Description (obligatoire, 6 lignes) ; bouton « Save Event ». Filtre : Project (obligatoire) + Budget Month, bouton « Show Events ». Suppression logique (Deleted On / By), une seule question. Created By / On écrits une fois, Updated On à chaque enregistrement. Chaque geste est sur la liste Undo (Add, Edit, « Delete Project Event »). Les lignes de même Project Number mais d'un autre Project ID sont écartées. Messages : « Select exactly one event. », « Select at least one event. », « This event does not exist any more. », « This tracker has no project yet. », « Choose a project and a budget month of the lists. », « Choose a project first. ». Règles de validation détaillées : Dom_ProjectEvent (hors périmètre).
**Sources** : Bud_Events.bas.

### R-BUD-94 — Menu contextuel : contenu et règles d'activation
Affiché sur une ligne de la matrice (pas sur les filtres, les en-têtes, la colonne de clé ni la zone libre). Contenu : actions rapides « Edit Month... », « Edit Annual Total... », « Open Activity... », « Activities of this cell... », « Edit Adjustment... », « Corrections of this Month... » ; Budget ▸ Add Entry..., Edit Month..., Edit Annual Total..., Delete Line..., Close Month..., Reopen Month..., Corrections..., —, Purchase Orders..., Budget Entries..., Check Orders ; Baseline ▸ Start Revision, Update Draft from Forecast, Apply Revision..., Discard Revision..., Compare Versions... ; PN Level ▸ Edit PN Level... ; Project ▸ Edit Project..., Show Variance ; View ▸ Baseline, Forecast, Actual, Forecast + Actual, All (cochée = la vue affichée), —, Budget Filters... ; Refresh Budget ; Copy ; Paste. Les entrées d'écriture (Add Entry, Edit Month, Edit Annual Total, Delete Line, Close / Reopen Month, les quatre gestes de révision, Paste) sont grisées, avec la raison, en lecture seule ou Budget converti. Activation : Edit Month = cellule éditable d'une ligne d'entrée sur colonne mensuelle ; Edit Annual Total = cellule éditable sur colonne annuelle (ANNUAL, YEAR_TOTAL, PAST) — en pratique jamais, voir R-BUD-97 ; Open Activity = ligne FORECAST d'une activité ; Activities of this cell = total FORECAST, sous-total FORECAST, ou colonne non mensuelle de la ligne ADJUSTMENT ; Edit Adjustment = mois de la ligne ADJUSTMENT qui tient un montant ; Corrections of this Month = mois clos d'une ligne ACTUAL ; Edit PN Level = la ligne est sous un PN Level existant (toute ligne sous un PN Level agit sur lui) ; Edit Project = projet connu ; Show Variance = projet affiché ; les ids `Bud_` suivent la règle du ruban. Contexte perdu : « Right-click the row again. ».
**Sources** : Bmx_Menu.bas: BuildRows, Bmx_MenuEnabled, Bmx_MenuPressed, RunAction.

### R-BUD-95 — Ruban : activation des boutons
Sans classeur de données : « Open a Tracker data workbook first. ». Add Entry : un projet et pas de Budget converti au premier plan. Delete Line : suit la ligne sous le curseur (ligne d'entrée BASELINE / FORECAST / ACTUAL du projet du Budget) quand le modèle est à jour, sinon activé ; rafraîchi seulement quand le genre de ligne change. Boutons de révision : règles Start / Update / Apply / Discard de Dom_Baseline et aucune version choisie. Les autres toujours activés. Après une reconstruction, tous les boutons dépendant de la matrice ou du registre des versions sont réévalués.
**Sources** : Bud_Ribbon.bas: Bud_RibbonEnabled, ContextControls ; Bmx_Menu.bas: EntryRowUnderCursor, SelectionChanged, InvalidateRibbon.

### R-BUD-96 — Pas d'Undo pour les gestes du Budget
Aucun geste du Budget (entrées, FORECAST, baseline, ajustements, mois clos, commandes) n'est sur la liste Undo ; seuls les Project Events le sont. Les confirmations le rappellent (« This cannot be undone. »).
**Sources** : Bmx_GroupAdjust.bas (en-tête) ; Bmx_ForecastEdit.bas ; Bmx_BaselineEdit.bas ; Bud_Events.bas.

### R-BUD-97 — Code présent mais inatteignable
Subsistent dans le code sans pouvoir être déclenchés pour l'ACTUAL (seul type tapé) : l'allocation annuelle du formulaire (12 parts égales, commentaire « (Yearly allocation YYYY) ») ; le spread du formulaire selon les modes `MANUAL` / `EQUAL` / `START` / `END` (« Manual (no spread) », « Equal split (start -> end) », « All on the start date », « All on the end date » ; fenêtre exigeant date de prévision ET lead time : « The activity has nothing to spread over: it needs a forecasted completion date AND a lead time. », « Amount spread over N month(s). ») ; la saisie d'un total dans une colonne annuelle (la valeur tapée est le NOUVEAU total de la colonne ; les mois qui ne peuvent pas recevoir gardent leur montant et sont déduits avant le partage ; BASELINE / FORECAST ne réécrivent jamais un mois passé). Tous sont refusés par R-BUD-19 avant d'être atteints.
**Sources** : Bud_EntryForm.bas: SaveYear, SpreadEntry ; Dom_Spread.bas: TryActivityWindow, YearShares, ModeLabel ; Dom_BudgetAnnual.bas: AnnualPlan ; Dom_BudgetGrid.bas: FirstDistributableMonth ; Dom_BudgetActual.bas.

### R-BUD-98 — Listes de choix du formulaire et libellés
Projet : « NUMBER - Name ». Activités : (clé, étape, type, pièce) dans l'ordre de la table. Étape : « NN - Stage Name » où NN = rang sur 2 chiffres dans la liste des étapes triée de façon stable par Sort Order (non numérique = 0) ; sans étape « (no stage) ». Rang d'un type inconnu : 9999. Fournisseurs offerts : actifs (Status « Active » ou vide) + celui de la commande ouverte ; libellé « NUMBER - Name » + « (inactive) ». Devise d'un projet : `Budget Currency` en majuscules, `USD` si vide.
**Sources** : Bud_Context.bas ; Bud_Orders.bas ; Bud_EntryForm.bas.

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
|---|---|---|---|---|---|
| C-BUD-01 | Projet affiché | Numéro de projet existant | aucun (« Open the Budget sheet on a project first. ») | `tb_settings` : `Tracker_BudgetProject` ; Budget Filters > Project ; « Open Budget » | Projet de la feuille Budget et projet par défaut d'une nouvelle commande |
| C-BUD-02 | Vue | `BASELINE`, `FORECAST`, `ACTUAL`, `FORECAST + ACTUAL`, `ALL` | `FORECAST` (aussi pour toute valeur illisible) | `Tracker_BudgetView` ; Budget Filters > View ; menu View | Types d'entrée affichés ; forme des lignes (mono / multi-types) |
| C-BUD-03 | Filtre Budget Type | `ALL`, `MANAGED`, `CAPITAL` | `ALL` | `Tracker_BudgetTypeFilter` ; Budget Filters > Budget Type | Entrées additionnées ; portée d'un total FORECAST tapé ; type d'un ajustement |
| C-BUD-04 | Période From / To | Deux mois (dates ISO) ; bornes échangées si inversées | From = janvier de l'année en cours ; To = décembre de l'année + 2 | `Tracker_BudgetFrom`, `Tracker_BudgetTo` (écrits ensemble) ; Budget Filters | Fenêtre des colonnes ; ce qui tombe en Before / After |
| C-BUD-05 | Detailed Months | Entier ; fenêtre : 1 à 60 ; lecture du réglage : 1 à 120 accepté | 12 | `Tracker_BudgetDetailedMonths` ; Budget Filters | Nombre de colonnes mensuelles à partir du mois courant |
| C-BUD-06 | Level | `PN_LEVEL`, `BUDGET_TYPE`, `CATEGORY`, `ACTIVITY` (ancien `TRANSITION` lu comme CATEGORY ; inconnu = ACTIVITY) | `ACTIVITY` | `Tracker_BudgetLevel` ; Budget Filters > Level | Profondeur à laquelle l'arbre est coupé |
| C-BUD-07 | Past Months | « By Month », « By Year » | « By Month » | `Tracker_BudgetPastMonths` ; Budget Filters | By Year : une colonne « Past yyyy » par année passée |
| C-BUD-08 | Baseline Version | Vide (version active) ou entier 1 à 9999 | vide / 0 (active) ; vidé au changement de projet | `Tracker_BudgetBaselineVersion` ; Budget Filters | Version affichée sur les lignes BASELINE, en lecture seule |
| C-BUD-09 | Show the project total | TRUE / FALSE | FALSE | `Tracker_BudgetProjectTotal` ; Budget Filters | Lignes TOTAL en tête ; condition pour taper le total FORECAST |
| C-BUD-10 | Show totals by Budget Type and Expense Category | TRUE / FALSE | FALSE | `Tracker_BudgetGroupTotals` ; Budget Filters | Bloc « All PN Levels » |
| C-BUD-11 | Devise d'affichage | Code de devise de la liste, un choix par projet | devise du projet | `Tracker_BudgetCurrency` (clé de Dat_Currencies) ; Budget Filters > Currency | Conversion des montants ; Budget en lecture seule si ≠ devise du projet |
| C-BUD-12 | Activity Types affichés | Codes de types joints par « \| » ; vide = tous | "" (tous) | `Tracker_BudgetActivityTypes` ; fenêtre « Activity Types » | Filtre par activité (mode « ACTUAL ONLY ») |
| C-BUD-13 | Activity Status | « All », « Active », « Completed », « Cancelled » | « All » | `Tracker_BudgetActivityStatus` ; Budget Filters | Filtre par activité |
| C-BUD-14 | Dernier mois clos des ACTUAL | Premier jour d'un mois, texte `yyyy-mm-01` | absent (clos jusqu'à mois courant − 2) | `Tracker_ActualsClosedThrough` ; Close Month / Reopen Month / offre | États OPEN / CLOSED / FUTURE des mois |
| C-BUD-15 | Nombre maximal de mois ouverts | Entier | 2 (mois courant et précédent) | codé en dur (`OPEN_MONTHS_MAX`) | Plancher de clôture ; limite de Reopen Month |
| C-BUD-16 | Jour de l'offre de clôture | Jour du mois | 20 | codé en dur (`OFFER_FROM_DAY`) | À partir de ce jour, le mois précédent encore ouvert est proposé à la clôture |
| C-BUD-17 | Types d'entrée | Liste | `BASELINE`, `FORECAST`, `ACTUAL` | codé en dur | Vocabulaire de `Entry Type` ; FORECAST calculé, ACTUAL tapé, BASELINE par révision |
| C-BUD-18 | Budget Types | Liste | `MANAGED`, `CAPITAL` ; réservé `UNKNOWN` | codé en dur | Deuxième niveau de l'arbre ; défaut `MANAGED` |
| C-BUD-19 | Expense Categories | Liste ordonnée | `SUBSTANTIATION`, `QUALITY`, `TRAVEL_EXPENSES`, `TOOLING`, `RAW_MATERIALS`, `ENGINEERING`, `OTHER` ; réservé `ADJUSTMENT` | codé en dur | Troisième niveau de l'arbre ; défaut `OTHER` |
| C-BUD-20 | Budget Type par défaut d'un type d'activité | `MANAGED` / `CAPITAL` / vide | vide → `MANAGED` | table de liste `tb_activity_types` (Default Budget Type) | Budget Type retenu d'une activité qui n'en a pas |
| C-BUD-21 | Expense Category par défaut d'un type d'activité | Une des sept / vide | vide → suggestion par le nom → `OTHER` | table de liste `tb_activity_types` (Default Expense Category) | Catégorie retenue d'une activité qui n'en a pas |
| C-BUD-22 | Lead time par défaut d'un type d'activité | Jours entiers ≥ 0 | vide → 0 | table de liste `tb_activity_types` | Fenêtre de spread d'une activité sans lead time |
| C-BUD-23 | Spread Mode d'une activité | `START`, `END`, `EQUAL`, `MANUAL` ; libellés « Start », « End », « Even », « Manual » | vide = `EQUAL` (« Even ») | champ de l'activité ; codé en dur pour la liste | Répartition mensuelle du Forecasted Cost |
| C-BUD-24 | Pondération du premier mois (Even) | Booléen | True : jours restants du mois de début / jours du mois | codé en dur (`FIRST_MONTH_COUNTS_REMAINING_DAYS`) | Poids du premier mois du spread Even |
| C-BUD-25 | Modes de spread du formulaire d'entrée | `MANUAL`, `EQUAL`, `START`, `END` ; « Manual (no spread) », « Equal split (start -> end) », « All on the start date », « All on the end date » | vide = `MANUAL` | codé en dur | Inatteignable pour l'ACTUAL (refusé) |
| C-BUD-26 | Devise de budget d'un projet | Code de devise | `USD` si vide | `tb_projects` (Budget Currency) ; formulaire du projet | Devise de toutes les entrées et du FORECAST converti |
| C-BUD-27 | Taux de change | Table des devises | — | `tb_currencies` (Setup > Currencies) ; hors périmètre | Conversion du FORECAST et de l'affichage ; activités sans taux exclues |
| C-BUD-28 | Limite de colonnes de montants | Entier | 53 | codé en dur (`MAX_AMOUNT_COLUMNS`) | Refus de construire la grille au-delà |
| C-BUD-29 | Arrondi monétaire | Règle | au cent, demi loin de zéro ; parts tronquées vers zéro, reste sur le dernier mois | codé en dur (`RoundCents`, `EvenShare`, `BalancedParts`) | Tous les montants calculés et stockés |
| C-BUD-30 | Plafond d'arrondi d'un montant d'entrée | Nombre | 900 000 000 000 000 (9e14) en valeur absolue | codé en dur (`MAX_CENTS`) | Au-delà, le montant est stocké comme tapé |
| C-BUD-31 | Bornes du spread manuel | Nombres | montant < 1 000 000 000 000 ; pourcentage 0 à 100 ; pourcentage à 10 décimales ; part affichée à 2 décimales | codé en dur (`MAX_AMOUNT`, `MAX_PERCENT`, `PERCENT_DECIMALS`, `SHARE_DECIMALS`) | Validation de la fenêtre Spread |
| C-BUD-32 | Tolérances de comparaison | Nombres | cellule changée si écart ≥ 0.005 ; sous-total périmé si écart > 0.006 | codé en dur | Détection d'un changement réel ; refus d'ajuster un total périmé |
| C-BUD-33 | Nombre d'éléments nommés dans les messages | Entiers | activités sans taux : 15 ; hors cible : 4 ; groupes d'un refus de collage FORECAST : 8 ; types nommés dans la ligne de filtres : 3 ; commentaire d'une entrée dans la liste de choix : 50 caractères | codé en dur (`NO_RATE_SHOWN`, `OFF_TARGET_SHOWN`, `MAX_LISTED`, `MAX_TYPES_NAMED`, `MAX_COMMENT`) | Longueur des notices et listes |
| C-BUD-34 | Numéro de version maximal | Entier | 9999 | codé en dur (`MAX_VERSION`) | Validation de Baseline Version |
| C-BUD-35 | Statuts d'une version de baseline | Liste | `DRAFT`, `CURRENT`, `SUPERSEDED` ; approbateur vide = « Unknown » | codé en dur | Cycle de vie de la baseline |
| C-BUD-36 | Statuts d'un bon de commande | Liste | `OPEN`, `ISSUED`, `RECEIVED`, `CLOSED`, `CANCELLED` ; fermés = CLOSED, CANCELLED | codé en dur | Montant engagé ; question « Budget Under Purchase Order » |
| C-BUD-37 | Défauts d'une nouvelle commande | — | Status `OPEN` ; Currency = devise du projet (sinon `USD`) ; Amount 0 ; projet = celui du Budget | codé en dur | Pré-remplissage du formulaire |
| C-BUD-38 | Source Type d'une entrée | Liste | `MANUAL` (saisie), `DERIVED` (copie du forecast, instantané de baseline), `ADJUSTMENT` (ajustements) | codé en dur | Distingue saisie, copie et ajustement |
| C-BUD-39 | Portées d'un ajustement (Source Reference) | Liste | `ALL`, `MANAGED`, `CAPITAL` (total FORECAST) ; `GROUP` (sous-total) ; `TOTAL` (total du projet) | codé en dur | Détermine le total visé et le calcul hors cible |
| C-BUD-40 | Clés réservées | Textes | `#TOTAL` (PN Level en mémoire, libellé « Unknown PN Level ») ; `#ADJUSTMENT`, `#TOTAL-ADJUSTMENT` (Activity Key du journal) | codé en dur | Jamais des clés d'activité (celles-ci contiennent « \| ») |
| C-BUD-41 | Classes de statut d'activité | Table de correspondance | Active = OPEN, IN PROGRESS, BLOCKED et vide ; Completed ; Cancelled = CANCELLED / CANCELED | codé en dur | Filtre Activity Status ; exclusion du FORECAST des activités annulées |
| C-BUD-42 | Libellés de lignes | Textes | « TOTAL PROJECT », « TOTAL <type> », « Project level », « Unknown PN Level », « All PN Levels », « Adjustment », « Not broken down to category », « Not broken down to activity », « P/N <part> », « PART - Type name » | codé en dur | Affichage de la grille et des messages |
| C-BUD-43 | En-têtes de colonnes | Textes | « PN Level », « Budget Type », « Expense Category », « Activity », « View », mois « mmm yyyy », « Remaining yyyy », « Total yyyy », « Past yyyy », « yyyy », suffixe « (partial) », « Before », « After », « Not dated », « Total » | codé en dur | Ligne d'en-têtes |
| C-BUD-44 | Mise en page de la feuille | Lignes | 1 titre, 2 notice, 4–5 filtres, 7 en-têtes, 8+ données ; lignes 1–7 figées ; colonne de clé masquée après Total ; hauteur d'en-tête minimale 30 | codé en dur | Excel uniquement |
| C-BUD-45 | Largeurs de colonnes | Nombres | PN Level 20, Budget Type 14, Expense Category 24, Activity 40, View 12, montants 13 | codé en dur | Excel uniquement |
| C-BUD-46 | Couleurs | RGB | primaire (31,45,61) ; texte (55,58,64) ; atténué (92,102,106) ; ligne total / groupe (226,232,240) ; sous-groupe (241,245,249) ; consolidation « cream » (250,243,224) ; éditable « blue » (221,235,247) ; grille (190,195,200) ; hors cible fond (255,255,204), texte (112,109,0) gras | codé en dur | Signification visuelle : bleu = saisissable, crème = sous-total, jaune = hors cible |
| C-BUD-47 | Formats de nombre | Formats | montants « #,##0.00;[Red]-#,##0.00 » ; listes « #,##0.00 » ; commandes « #,##0.00 CUR » ; facteur de conversion 4 décimales ; mois « mmm yyyy » / « Mar 2026 » (toujours anglais) ; périodes de liste « yyyy-mm » | codé en dur | Affichage |
| C-BUD-48 | Police et traits | — | Aptos ; double trait épais sous les totaux | codé en dur | Excel uniquement |
| C-BUD-49 | Niveaux de plan | Entiers | 1 total, 2 PN Level, 3 Budget Type, 4 catégorie, 5 détail (décalés d'un cran quand les totaux sont masqués) ; résumé au-dessus ; tout déplié à la peinture complète | codé en dur | Groupes pliables |
| C-BUD-50 | Colonnes et largeurs des listes | Listes | Budget Entries : Project, View, Budget Type, Expense Category, Activity, Period, Amount (« 60 pt;70 pt;80 pt;110 pt;150 pt;70 pt;80 pt ») ; Forecast of the Cell : Activity, Expense Category, Budget Type, Month, Amount, Spread (« 200 pt;120 pt;80 pt;70 pt;90 pt;60 pt ») ; Project Events (« 78 pt;72 pt;96 pt;110 pt;330 pt;96 pt ») ; Purchase Orders : PO Number, Project, Supplier, Description, Amount, Status, PN Levels | codé en dur | Fenêtres de liste |
| C-BUD-51 | Tables surveillées pour le redessin | Liste | `tb_activities`, `tb_activity_types`, `tb_budget_entries`, `tb_projects`, `tb_transition`, `tb_currencies`, `tb_activity_spread` | codé en dur | Redessin automatique à l'activation |
| C-BUD-52 | Emplacements du ruban | Contrôles | Home > Navigate (`Bmx_OpenMatrix`) ; Home > View > Refresh Budget ; Budget > View > Budget Filters... ; Budget > Entries : Add Entry, Delete Line, Close Month..., Reopen Month..., Corrections... ; Budget > Baseline : Start Revision, Update Draft from Forecast, Apply Revision..., Discard Revision..., Compare Versions... ; Budget > Tools > Project Events... ; Home > Data > Purchase Orders (All Purchase Orders..., Add...) ; Home > Data > Budget Entries > All Budget Entries... ; File > Tracker > More Commands : Check Orders ; Variance : Compare Versions | ribbon/base.xml (hors périmètre) + Bud_Ribbon | Points d'entrée |
| C-BUD-53 | Menu contextuel | Spécification « catégorie \| libellé \| action \| drapeaux » | contenu de R-BUD-94 | codé en dur (Bmx_Menu.BuildRows) | Actions du clic droit |
| C-BUD-54 | Schéma de conversion des Forecasted Costs | Entier | 17 (classeurs antérieurs : une cellule vide se lit comme l'estimé) | codé en dur (`COSTS_FILLED_SCHEMA`) | Compatibilité de lecture |
| C-BUD-55 | Statut actif d'un fournisseur | Texte | « Active » ou vide ; sinon « (inactive) » | table de liste `tb_suppliers` (Status) | Fournisseurs offerts dans le formulaire de commande |
| C-BUD-56 | Ordre des étapes de projet | Nombre | Sort Order (non numérique = 0) ; libellé « NN - Stage Name » ; « (no stage) » | table de liste `tb_project_stages` | Libellé d'étape des activités dans le formulaire d'entrée |
| C-BUD-57 | Ordre des PN Levels | Ordre de la table | ordre du PN Level Schedule | `tb_transition` | Ordre des groupes de la grille |
| C-BUD-58 | Textes de messages, titres de fenêtres, légendes de boutons | Textes anglais | cités dans les règles (ex. « Budget Under Purchase Order », « This Month Already Holds an Entry », « Entries of this Cell », « Entry Leaves Its Activity », « Correct a Closed Month », « Adjust a Subtotal », « Forecast of the Cell », « Close Month », « Reopen Month », « Start Revision », « Check Purchase Orders », « Budget Filters », « Activity Types ») | codé en dur | Interface |
| C-BUD-59 | Protection de la feuille | Mot de passe constant, protection d'interface seulement | — | codé en dur (Bmx_Sheet) | Excel uniquement : empêche la frappe hors cellules déverrouillées |

## 4. Données

### `tb_budget_entries` (lue et écrite — table centrale)
Une ligne = un montant d'un projet pour une ligne de budget et un mois.
- `Budget Entry ID` : identifiant de la ligne (clé).
- `Project ID`, `Project Number` : projet (relation `tb_projects`).
- `Entry Type` : `BASELINE`, `FORECAST`, `ACTUAL`.
- `Budget Type` : `MANAGED`, `CAPITAL` (ou `UNKNOWN` pour un ajustement).
- `Expense Category` : une des sept, vide (niveau Budget Type), ou `ADJUSTMENT`.
- `Activity Key` (`PROJECT|PART||TYPE`) et `Activity ID` (minuscules) : activité (relation `tb_activities`) ; exclusifs de `Transition Key`.
- `Transition Key` (`PROJECT|PART`) : PN Level (relation `tb_transition`) ; vide = « Project level ».
- `Period Month` : premier jour du mois ; vide = non daté (copie DERIVED et baseline seulement).
- `Baseline Version` : entier, lignes BASELINE seulement.
- `Amount` : nombre au cent ; pour un ajustement, la différence.
- `Target Amount` : total tapé d'un ajustement.
- `Source Type` : `MANUAL`, `DERIVED`, `ADJUSTMENT`.
- `Source Reference` : texte libre d'une entrée ; portée d'un ajustement (`ALL`, `MANAGED`, `CAPITAL`, `GROUP`, `TOTAL`) ; commentaire d'allocation annuelle (code mort).
- `PO Number` : numéro de commande cité, en texte (pas de clé étrangère).
- `Comments` : commentaire ; raison d'un ajustement.
- `Updated On`, `Updated By`.
Familles de lignes : entrées ACTUAL (plusieurs possibles par ligne et mois) ; lignes BASELINE par version ; copie FORECAST `DERIVED` (jamais relue par le Budget) ; ajustements du total FORECAST (uniques par projet / Budget Type / mois) ; ajustements de sous-total et de total (uniques par projet / type d'entrée / Budget Type / catégorie / PN Level / mois). Valeurs dérivées, jamais stockées : le FORECAST par activité et mois, les sous-totaux, les totaux, l'état hors cible, la clé `#TOTAL`.

### `tb_baseline_versions` (lue et écrite)
`Project Number`, `Project ID`, `Version` (entier), `Status` (`DRAFT` / `CURRENT` / `SUPERSEDED`), `Created On`, `Applied On`, `Approved By`, `Change Reference`, `Comments`. Clé : projet + Version. Relation : `tb_budget_entries.Baseline Version`.

### `tb_purchase_orders` (lue et écrite)
`PO ID` (clé), `PO Number` (unique), `Project Number`, `Project ID`, `Supplier Number`, `Supplier ID`, `Description`, `Amount` (dérivé : somme des lignes), `Currency`, `Status`, `Issued On`, `Expected On`, `Received On`, `Comments`, `Created On`, `Updated On`.

### `tb_po_lines` (lue et écrite)
`PO Line ID` (clé, conservé par PN Level), `PO ID`, `PO Number`, `Transition ID` (relation `tb_transition`), `Part Number`, `Amount`. Unicité : un PN Level par commande.

### `tb_actual_corrections` (journal, ajout seulement ; clés réécrites quand une ligne de budget change de clé)
`Correction ID`, `Project ID`, `Project Number`, `Entry Type`, `Budget Type`, `Expense Category`, `Activity Key` (ou `#ADJUSTMENT` / `#TOTAL-ADJUSTMENT`), `Transition Key`, `Period Month`, `Old Amount`, `New Amount` (vide = aucun), `Reason`, `Corrected By`, `Corrected On`, `Gesture ID` (commun aux lignes d'un même geste).

### `tb_project_events` (lue et écrite)
Projet (`Project Number`, `Project ID`), `Event Date`, `Budget Month`, PN Level, `Expense Category`, `Description`, `Created By`, `Created On`, `Updated On`, `Deleted On`, `Deleted By` (suppression logique). Lue par la Variance.

### `tb_settings` (lue et écrite)
Clés `Tracker_Budget*` et `Tracker_ActualsClosedThrough` (C-BUD-01 à C-BUD-14).

### `tb_log` (écrite)
Une ligne de texte par clôture / réouverture de mois.

### `tb_activity_spread` (écrite par la saisie d'un mois de FORECAST ; lue par le calcul)
Lignes du spread manuel d'une activité : mois, valeur, est-un-pourcentage (structure exacte : Dat_Spread, hors périmètre).

### Tables lues seulement
- `tb_projects` : numéro, ID, nom, `Budget Currency`.
- `tb_transition` : `Transition ID`, numéro de pièce, ordre des lignes, état supprimé.
- `tb_activities` : `Activity ID`, clé, Status, `Forecasted Total Cost` (écrit aussi par R-BUD-44, avec `Updated On` et la devise), `Estimated Cost`, Spread Mode, date de prévision, lead time, Expense Category, Budget Type, devise, état supprimé.
- `tb_activity_types` : nom, Default Expense Category, Default Budget Type, lead time par défaut, actif.
- `tb_project_stages` : Stage Name, Sort Order.
- `tb_sourcing`, `tb_suppliers` : Supplier Number, nom, Status.
- `tb_currencies` : taux.

## 5. Points d'attention pour le portage

- **Spécifique à Excel, à ne pas reproduire tel quel** : feuille protégée, cellules « ouvertes » non bleues servant à intercepter la frappe, colonne de clé masquée, zone libre à droite, lignes figées, plan Excel, limite de 53 colonnes, comparaison feuille / modèle et messages « out of date », repeinture partielle, interception du collage et des recopies, mot de passe de protection, lots de performance. Le besoin réel derrière : une grille arborescente avec cellules saisissables selon des règles, des cellules qui répondent par un message explicatif, et des opérations en masse tout ou rien.
- **Besoins métier réels à conserver** : arbre Projet > PN Level > Budget Type > Expense Category > Activity ; un seul niveau de saisie par type d'entrée / Budget Type / mois ; FORECAST entièrement dérivé des activités ; BASELINE versionnée avec brouillon, approbation et comparaison ; ACTUAL un mois à la fois, mois clos avec raison et journal, mois à venir interdits ; ajustements « total tapé → différence enregistrée » à trois étages (total FORECAST, sous-total, total du projet) avec suivi hors cible ; bons de commande à lignes par PN Level ; arrondis au cent avec remise exacte des restes.
- **Vocabulaires codés en dur à rendre configurables** : types d'entrée, Budget Types, Expense Categories (et leurs valeurs réservées), statuts de commande et de version, modes de spread, classes de statut d'activité, nombre de mois ouverts (2), jour de l'offre (20), pondération du premier mois, bornes et nombres d'éléments nommés, libellés et couleurs. Attention : `ADJUSTMENT`, `UNKNOWN`, `#TOTAL`, `#ADJUSTMENT`, `#TOTAL-ADJUSTMENT` sont des valeurs réservées dont dépendent les calculs.
- **Mono-utilisateur** : tout suppose un seul classeur ouvert en écriture par une personne ; « lecture seule » = classeur ouvert en lecture. Chaque geste relit les données, écrit et valide en un seul commit ; il n'y a ni verrou d'enregistrement ni détection de conflit entre utilisateurs. La question PO « une fois par PN Level et par session » et l'offre de clôture « une fois par session » reposent sur l'état de la session Excel. Le mois courant vient de l'horloge du poste (un poste en avance clôt au plus jusqu'au mois précédent). En multi-utilisateurs il faudra : horloge serveur, verrou optimiste sur les entrées et ajustements, unicité garantie par contrainte (aujourd'hui deux ajustements de sous-total de même clé tapés dans la feuille de données sont tolérés et additionnés à la lecture, et les doublons d'un ajustement du total FORECAST ne sont supprimés qu'à l'écriture suivante), droits distincts pour clore / rouvrir un mois et approuver une baseline.
- **Auteur** : `Updated By`, `Corrected By` et l'auteur des lignes de tb_log sont le nom d'utilisateur fourni par l'application (« (unknown) » s'il est vide) ; `Approved By` est un texte saisi ; aucune authentification ni droit dans ce sous-système.
- **Pas d'Undo** pour les gestes du Budget (sauf Project Events) : le journal des corrections et les raisons d'ajustement tiennent lieu de trace.
- **Liens par texte** : `PO Number` d'une entrée n'est pas une clé étrangère (supprimer ou renommer une commande laisse le numéro) ; les entrées portent à la fois une clé composite (`Activity Key`) et un `Activity ID` ; les journaux sont « repointés » quand une clé d'activité change. Dans une base relationnelle, des identifiants stables suppriment ce mécanisme.
- **Écarts entre documentation et code (le code fait foi)** : le README dit que Start Revision copie le forecast « sans le non daté » — le code prend aussi le non daté (ligne à mois vide) et les ACTUAL des activités annulées ; le README présente l'allocation annuelle et le spread du formulaire comme disponibles — le code les refuse pour l'ACTUAL, seul type saisissable (R-BUD-97) ; la fenêtre Budget Filters limite Detailed Months à 60 alors que la lecture du réglage accepte jusqu'à 120 ; la documentation parle de 54 colonnes (Total compris), le code limite à 53 colonnes de montants.
- **Surprises** :
  - une cellule vide et une cellule à 0 sont deux états différents (pas d'entrée / montant explicite) ;
  - un ajustement garde son montant quand les données changent : c'est le total qui dérive, signalé « off target », jamais recalculé automatiquement ;
  - un ajustement de PN Level peut avoir été tapé dans le PN Level ou dans son Budget Type sans que la ligne stockée le dise (jugement hors cible « dans le doute, sur cible ») ;
  - le Budget Type `UNKNOWN` et le groupe « Unknown PN Level » existent pour ne rien déduire ;
  - une activité Manual compte ses mois même sans Forecasted Cost, et des mois au-delà du Forecasted Cost font coûter à l'activité la somme de ses mois ;
  - taper un mois de FORECAST modifie l'activité (son spread et son Forecasted Cost), pas le budget ;
  - une activité annulée n'a plus de FORECAST mais garde BASELINE et ACTUAL ; une activité terminée garde son FORECAST ;
  - la copie FORECAST `DERIVED` stockée n'est jamais relue par l'application (elle sert aux lecteurs externes) ;
  - « Total yyyy » couvre toute l'année même hors période et n'entre pas dans le Total de ligne ;
  - les entrées d'activités ou PN Levels supprimés restent stockées, masquées, et bloquent encore un niveau de saisie ;
  - les montants présents dans un mois clos ou à venir par import ou migration ne sont pas contrôlés (seuls les gestes de l'utilisateur le sont) ;
  - le filtre par activité change le mode de saisie de toute la feuille (« ACTUAL ONLY ») ;
  - la devise d'affichage est mémorisée par projet et rend tout le Budget non saisissable ;
  - plusieurs entrées ACTUAL peuvent partager une cellule, que la grille ne sait alors plus corriger (formulaire obligatoire).
