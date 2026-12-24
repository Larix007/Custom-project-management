# Écarts budgétaires (Budget Variance), valeur acquise (Earned value) et devises (Currencies)

## 1. Fonctionnalités

### F-VAR-01 — Ouvrir le rapport Budget Variance
- **Déclencheur** : ruban **Home → Navigate → Variance** (`Var_OpenVariance`), ruban **Budget → Tools → Show Variance** (`Var_ShowVariance`), ou clic sur l'onglet de la feuille « Budget Variance ».
- **Ce que fait l'utilisateur** : demande le rapport du projet affiché dans la feuille Budget.
- **Résultat** : le rapport s'ouvre « tel quel » s'il montre déjà le projet et la version de référence du Budget et que rien n'a changé depuis (voir R-VAR-44) ; sinon il est reconstruit. Sans projet choisi : message « Open the Budget sheet on a project first. » ; projet disparu : « The project 'X' of the Budget sheet does not exist any more. Choose another project first. ». Rapport sans projet : ligne « Open this view from a project: Budget sheet, Budget tab, Show Variance. ».
- **Sources** : Var_Ribbon.bas, Var_View.bas, Var_Data.bas, ribbon/base.xml, 06-sop-budget.md.

### F-VAR-02 — Reconstruire le rapport (Refresh Variance)
- **Déclencheur** : ruban **Variance → Variance → Refresh Variance** ; clic droit → **Refresh Variance** ; automatique après : enregistrement d'un bon de commande ouvert depuis le rapport, ajout/modification d'un événement de projet, changement des seuils d'alerte dans Tracker Settings, changement de filtres, activation de la feuille quand les données ont changé.
- **Ce que fait l'utilisateur** : clique le bouton.
- **Résultat** : tout le rapport est recalculé depuis les données courantes (aucune valeur n'est stockée).
- **Sources** : Var_Ribbon.bas, Var_View.bas (`Show(True)`, `Var_Refresh`, `Var_RefreshOnActivate`).

### F-VAR-03 — Choisir les filtres du rapport (Variance Filters...)
- **Déclencheur** : ruban **Variance → Variance Filters...** ; clic droit → **View → Variance Filters...**.
- **Ce que fait l'utilisateur** : dans la fenêtre « Variance Filters », choisit **Project** (obligatoire, liste des projets vivants « NUMBER - Name »), **Baseline Version** (vide = version active), coche **Show the project total**, saisit **Status Month** (« yyyy-mm » ou une date ; vide = dernier mois complet). Deux notes rappellent : « The project and the baseline version are those of the Budget sheet: changed here, they change there too. » et « The status month is the Variance's own (earned value); the Budget does not use it. ».
- **Résultat** : **OK** valide (la fenêtre revient avec la saisie en cas de problème), n'écrit que ce qui diffère de l'ouverture, puis reconstruit le rapport une seule fois ; sans changement rien n'est écrit ; **Cancel** ne change rien. Le projet et la version changent aussi pour la feuille Budget.
- **Sources** : Var_Filters.bas, Var_Ribbon.bas, 06-sop-budget.md.

### F-VAR-04 — Lire le tableau des écarts par poste (BAC / EAC / AC / VAC / ETC)
- **Déclencheur** : automatique à la construction du rapport.
- **Ce que fait l'utilisateur** : lit le tableau, en lecture seule.
- **Résultat** : colonnes **Item**, **Budget (BAC)**, **Estimate at Completion (EAC)**, **Actual (AC)**, **Variance at Completion (VAC)**, **Estimate to Complete (ETC)** ; lignes hiérarchiques PN Level → Budget Type → Expense Category → Activity, ligne **PROJECT TOTAL** optionnelle en tête, lignes **ADJUSTMENT / <type>** en dernier.
- **Sources** : Dom_Variance.bas, Dom_VarianceLines.bas, Dom_VarianceCost.bas, Var_View.bas.

### F-VAR-05 — Lire les indicateurs de coût (Cost indicators)
- **Déclencheur** : automatique, section sous le tableau.
- **Ce que fait l'utilisateur** : lit, pour **Project** et chaque budget type (MANAGED, CAPITAL) portant une écriture, **% spent (AC / BAC)**, **% of EAC spent (AC / EAC)**, **VAC % (VAC / BAC)**.
- **Résultat** : une ligne par niveau, deux notes (trois sans version de baseline).
- **Sources** : Dom_VarianceCost.bas (`Indicators`, `FillIndicatorRows`).

### F-VAR-06 — Lire les engagements et les changements de budget (Commitments and budget changes)
- **Déclencheur** : automatique, section sous les indicateurs.
- **Ce que fait l'utilisateur** : lit cinq mesures de niveau projet : **Open commitments**, **Available**, **Left to commit**, **Original budget**, **Approved changes**, avec colonnes **Measure**, **Amount**, **How it is computed**.
- **Résultat** : montant ou cellule vide quand la donnée manque ; note nommant les bons ouverts dans une autre devise.
- **Sources** : Dom_VarianceCost.bas (`FillCommitmentRows`), Var_Data.bas (`BudgetChangesOf`).

### F-VAR-07 — Lire la valeur acquise (Earned value) au mois de statut
- **Déclencheur** : automatique, section sous les engagements.
- **Ce que fait l'utilisateur** : lit deux tableaux pour **Project** et chaque budget type : (1) **Planned Value (PV)**, **Earned Value (EV)**, **AC to date**, **CV (EV - AC counted)**, **SV (EV - PV)** ; (2) **CPI (EV / AC counted)**, **SPI (EV / PV)**, **TCPI ((BAC - EV) / (BAC - AC counted))**, **AC counted (progress known)** ; puis 7 à 10 notes.
- **Résultat** : avancement estimé d'après le temps (aucun % d'avancement saisi).
- **Sources** : Dom_EarnedValue.bas, Var_Data.bas (`ActivityIndexes`).

### F-VAR-08 — Lire le rapprochement des bons de commande (Committed vs invoiced)
- **Déclencheur** : automatique, section affichée quand les tables de bons de commande sont lisibles.
- **Ce que fait l'utilisateur** : lit, par bon : **Order**, **Committed**, **Invoiced**, **Left to invoice**, **Status**, **Supplier** ; sous chaque bon, en gris et indenté, une ligne par PN Level couvert (« P/N <pièce> ») et éventuellement « Outside its PN Levels » ; puis **TOTAL UNDER ORDER**, **Actuals with no purchase order**, et s'il y en a **Actuals citing an unknown purchase order**.
- **Résultat** : statut calculé par ligne (R-VAR-24).
- **Sources** : Dom_Variance.bas (`BuildCommitments`, `ReportRows`), Var_Data.bas (`OrdersOf`).

### F-VAR-09 — Ouvrir un bon de commande depuis le rapport
- **Déclencheur** : double-clic sur une ligne de bon ou d'un de ses PN Levels ; clic droit → **Edit Purchase Order...** (action rapide, visible seulement si active) ou **Budget → Edit Purchase Order...**.
- **Ce que fait l'utilisateur** : modifie le bon dans sa fiche (sous-système bons de commande, `Bud_Orders.EditOrder`).
- **Résultat** : rapport reconstruit après enregistrement. Refus : « This report shows project 'X', the Budget sheet is on another one: Refresh Variance first. » ; « This purchase order no longer exists: refresh the variance. » ; « Right-click the row again. » quand le contexte du menu est perdu.
- **Sources** : Var_Menu.bas, Var_View.bas (`Var_OnDoubleClick`).

### F-VAR-10 — Lire la variance mensuelle et ses alertes (Monthly variance)
- **Déclencheur** : automatique, dernière section après une ligne vide : « Monthly variance - Forecast (MML) vs Actual ».
- **Ce que fait l'utilisateur** : lit, par mois (du plus ancien au plus récent) : **Month** (« Nov 2026 »), **Budget (BAC)**, **Forecast (MML)**, **Actual**, **Forecast - Actual**, **Events**.
- **Résultat** : écart en rouge sur fond rose quand le mois est signalé ; mois non encore jugés en gris ; ligne des montants non datés ; la ligne d'information rappelle les seuils et le nombre de mois signalés.
- **Sources** : Var_Alerts.bas, Dom_VarianceAlert.bas.

### F-VAR-11 — Commenter une variance mensuelle (Comment Variance...)
- **Déclencheur** : double-clic sur une ligne de mois ; clic droit → **Comment Variance...** (action rapide) ; ruban **Variance → Comment Variance...** (sur le mois de la cellule active).
- **Ce que fait l'utilisateur** : la fiche **Add Project Event** s'ouvre pré-remplie : projet, **Budget Month** = le mois, description commençant par « Variance of Nov 2026: » ; il décrit puis **Save Event**.
- **Résultat** : un événement de projet est créé (sous-système Project Events) ; le rapport est reconstruit et la colonne **Events** compte le nouvel événement. Hors d'une ligne de mois : « Select a month of the Monthly variance (below the report), then Comment Variance... ». Rapport d'un autre projet que celui du Budget : « This report shows project 'X', the Budget sheet is on another one: Refresh Variance first. ».
- **Sources** : Var_Alerts.bas (`CommentActiveCell`, `OpenMonth`), Var_Menu.bas, Dom_VarianceAlert.bas (`CommentPrefill`).

### F-VAR-12 — Voir les événements d'un mois depuis la colonne Events
- **Déclencheur** : survol de la cellule **Events** (note listant les événements, du plus ancien au plus récent, 2000 caractères au plus) ; double-clic sur la cellule **Events** d'un mois qui a des événements.
- **Ce que fait l'utilisateur** : lit la note, ou ouvre la fenêtre **Project Events** filtrée sur ce mois.
- **Résultat** : rapport reconstruit à la fermeture. Double-clic sur la cellule Events d'un mois sans événement : même comportement que F-VAR-11.
- **Sources** : Var_Alerts.bas (`AddEventsNote`, `OpenMonth`).

### F-VAR-13 — Ouvrir le journal Project Events depuis l'onglet Variance
- **Déclencheur** : ruban **Variance → Project Events...**.
- **Ce que fait l'utilisateur** : consulte/ajoute/modifie/supprime les événements du projet du rapport (à défaut, celui du Budget).
- **Résultat** : rapport reconstruit à la fermeture si le projet est celui du Budget.
- **Sources** : Var_Ribbon.bas (dépendance : `Bud_Events.ShowEvents`).

### F-VAR-14 — Menu contextuel du rapport
- **Déclencheur** : clic droit dans le corps du rapport (de l'en-tête du tableau à la dernière ligne, colonnes A:F).
- **Ce que fait l'utilisateur** : choisit parmi : **Edit Purchase Order...** (rapide), **Comment Variance...** (rapide, écriture), — , **Budget ▸** Edit Purchase Order..., Purchase Orders..., Compare Versions..., **Project ▸** Edit Project..., **View ▸** Back to Budget, Variance Filters..., — , **Refresh Variance**, — , **Copy**.
- **Résultat** : entrées grisées selon le contexte (R-VAR-46) ; **Edit Project...** ouvre la fiche projet et reconstruit le rapport si elle est enregistrée.
- **Sources** : Var_Menu.bas.

### F-VAR-15 — Revenir au Budget (Back to Budget)
- **Déclencheur** : ruban **Variance → Back to Budget** ; clic droit → **View → Back to Budget**.
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : la feuille Budget passe au premier plan, redessinée si un filtre a changé depuis. Sans feuille Budget : « Open the Budget sheet on a project first. ».
- **Sources** : Var_Ribbon.bas, Var_View.bas (`BackToMatrix`).

### F-VAR-16 — Comparer deux versions depuis l'onglet Variance
- **Déclencheur** : ruban **Variance → Compare Versions** ; clic droit → **Budget → Compare Versions...** (`Bud_VarianceCompare`).
- **Ce que fait l'utilisateur / Résultat** : fonction du sous-système Budget (baseline), simplement exposée ici.
- **Sources** : ribbon/base.xml, Var_Menu.bas, features/variance/README.md.

### F-VAR-17 — Rapport en lecture seule
- **Déclencheur** : toute tentative de saisie dans le rapport.
- **Ce que fait l'utilisateur** : tape ou colle dans une cellule.
- **Résultat** : la saisie est annulée par une reconstruction et le message « The Budget Variance is read-only: correct the amounts in the Budget sheet, then refresh the variance. ». Le double-clic n'édite jamais une cellule. Filtrage et copie restent permis.
- **Sources** : Var_View.bas (`Var_OnChange`, `Var_OnDoubleClick`, `ProtectSheet`).

### F-VAR-18 — Régler les seuils d'alerte des variances mensuelles
- **Déclencheur** : ruban **Setup → Settings → Settings...** (fenêtre **Tracker Settings**).
- **Ce que fait l'utilisateur** : saisit **Alert amount** et **Alert % of forecast** (note : « Budget Variance: a month is in red when Forecast - Actual is over one of these (blank or 0: off). »).
- **Résultat** : valeur refusée si ce n'est pas un nombre ≥ 0 (« Alert amount: Type a number of 0 or more (blank or 0 turns the alert off), … ») ; sinon enregistrée et rapport reconstruit si un seuil a changé.
- **Sources** : Set_Settings.bas (partie seuils), Dom_VarianceAlert.bas.

### F-VAR-19 — Gérer la liste des devises (Currencies...)
- **Déclencheur** : ruban **Setup → Settings → Currencies...** (`Set_Currencies`).
- **Ce que fait l'utilisateur** : voit la liste (colonnes **Currency**, **Rate**, **Default**, **Updated On**) avec la ligne de contexte « Default currency: USD. Rate: how many USD for 1 unit of the currency; without a rate, nothing converts. » ; boutons **Add...**, **Edit...**, **Delete...**, **Set as Default**.
- **Résultat** : en lecture seule, la liste seulement (aucun bouton d'écriture). À la fermeture, la vue active est rafraîchie si quelque chose a changé. Sans table des devises : « This tracker has no currency table yet: open it once with write access (or run Setup > Data Workbook > Rebuild Workbook) so that it is brought up to date. ».
- **Sources** : Set_Currencies.bas, Dat_Currencies.bas.

### F-VAR-20 — Ajouter une devise
- **Déclencheur** : **Add...** dans la fenêtre Currencies ; fiche « New Currency ».
- **Ce que fait l'utilisateur** : saisit **Currency code (three letters)** (obligatoire) et **Rate: <défaut> for 1 unit (blank: no rate)**.
- **Résultat** : redemandé tant que la saisie est invalide (R-VAR-52, R-VAR-53) ; ligne créée avec **Updated On** = maintenant ; statut « EUR added to the currencies. ».
- **Sources** : Set_Currencies.bas (`AddCurrency`), Dom_Currency.bas.

### F-VAR-21 — Modifier le taux d'une devise
- **Déclencheur** : **Edit...** sur une seule devise sélectionnée ; fiche « Rate of <code> ».
- **Ce que fait l'utilisateur** : saisit le taux (« 1 CAD = how many USD? Blank: no rate (nothing converts from or to CAD). The amounts already typed keep their currency; only what is converted changes. »).
- **Résultat** : taux écrit ou effacé, **Updated On** = maintenant ; statut « Rate saved: 1 CAD = 0.74 USD. » ou « CAD has no rate any more. ». Refus : sélection ≠ 1 (« Select exactly one currency. ») ; devise par défaut (« USD is the default currency: its rate is always 1. To change it, make another currency the default (Set as Default). »).
- **Sources** : Set_Currencies.bas (`EditRate`).

### F-VAR-22 — Supprimer des devises
- **Déclencheur** : **Delete...** sur une ou plusieurs devises sélectionnées.
- **Ce que fait l'utilisateur** : confirme « Delete EUR, GBP from the currencies? ».
- **Résultat** : tout ou rien : si une seule des devises sélectionnées est refusée (R-VAR-55), rien n'est supprimé et la liste des motifs est affichée. Statut « … deleted from the currencies. ».
- **Sources** : Set_Currencies.bas (`RemoveCurrencies`, `UsageText`).

### F-VAR-23 — Changer la devise par défaut (Set as Default)
- **Déclencheur** : **Set as Default** sur une seule devise sélectionnée.
- **Ce que fait l'utilisateur** : confirme « Make CAD the default currency? — Every rate is recomputed against CAD (1 CAD = 1); a currency without a rate stays without. The amounts keep their own currency: nothing typed changes. ».
- **Résultat** : tous les taux sont rebasés (R-VAR-56), le réglage `Tracker_DefaultCurrency` est écrit dans la même transaction ; statut « CAD is now the default currency; the rates were recomputed against it. ». Déjà par défaut : simple statut « CAD is already the default currency. ». Sans taux : refus « CAD has no rate: give it one first (Edit...), so that the other rates can be recomputed against it. ».
- **Sources** : Set_Currencies.bas (`MakeDefault`).

### F-VAR-24 — Afficher le Budget dans une autre devise (conversion à l'affichage)
- **Déclencheur** : **Budget Filters...** → champ **Currency** (sous-système Budget ; la règle de conversion est ici).
- **Ce que fait l'utilisateur** : choisit une devise d'affichage pour le projet.
- **Résultat** : tous les montants convertis, tableau en lecture seule, bandeau « READ-ONLY -- amounts converted from USD (the currency of the project) to CAD at 1 USD = 1.3514 CAD. Choose USD as the Currency in Budget Filters... to enter amounts. » ; devise sans taux refusée (R-VAR-59). Le Budget Variance, lui, n'a pas de choix de devise : il est toujours dans la devise du projet.
- **Sources** : Dom_Currency.bas (`ConvertedEntries`, `DisplayChoiceOf`), Dat_Currencies.bas, 06-sop-budget.md (UI : Bmx_Filters / Bmx_View, hors périmètre).

## 2. Règles et logique métier

### R-VAR-01 — Projet et version lus par le rapport
Le rapport est construit pour UN projet : celui du réglage `Tracker_BudgetProject` (partagé avec la feuille Budget). Le projet doit exister et ne pas être supprimé (un projet supprimé n'est pas trouvé). La version choisie vient de `Tracker_BudgetBaselineVersion` : un nombre de 1 à 99 999 ; toute autre valeur = 0 (« version active »).
**Sources** : Var_Data.bas : `ProjectNumber`, `ChosenVersion`, `CheckedProject`, `ProjectRow`.

### R-VAR-02 — Version de référence du BAC
Entrées : version choisie, liste des versions du projet (numéro, statut ∈ DRAFT / CURRENT / SUPERSEDED). Algorithme : (1) si une version est choisie et existe pour le projet → elle (même DRAFT) ; (2) si elle est choisie mais inconnue → message « Project P has no baseline vN. Showing the active version instead. » et on continue (le réglage n'est PAS effacé) ; (3) la version CURRENT ; (4) à défaut la version DRAFT (première baseline pas encore appliquée) ; (5) à défaut 0 = aucune version. Une DRAFT n'est donc lue par défaut que si le projet n'a aucune version appliquée.
**Sources** : Dom_Variance.bas : `ReferenceVersion`, `ActiveVersion`, `InForceVersion`.

### R-VAR-03 — Écritures retenues
Pour le projet : toutes les écritures ACTUAL ; les écritures BASELINE dont le numéro de version = version de référence (version 0 = écritures antérieures au versionnage) ; les écritures FORECAST stockées sont ignorées (ainsi que tout type d'écriture « calculé »). Sont exclues les écritures d'une activité ou d'un PN Level supprimé (masqué). Un montant illisible vaut 0 ; un mois (`Period Month`) illisible vaut « non daté » (0) mais l'écriture compte quand même (« un rapport d'écart est le dernier endroit où perdre de l'argent en silence »).
**Sources** : Var_Data.bas : `EntriesOf`, `EntryHidden`.

### R-VAR-04 — Prévision (FORECAST) utilisée
La prévision n'est pas lue en base : elle est calculée à chaque construction depuis les activités du projet (dépendance : `Dat_Forecast.ProjectEntries`, sous-système prévision/étalement), tous mois confondus, mois hors période et non daté compris, déjà convertie dans la devise du projet. Les activités écartées faute de taux sont nommées dans la ligne d'information (R-VAR-47). Tout ajustement de la prévision (total, sous-total, total projet) est rangé sur la ligne **ADJUSTMENT** de son budget type, sans activité ni PN Level ; les ajustements de l'ACTUAL gardent leur PN Level.
**Sources** : Var_Data.bas : `AddForecast` ; Dom_VarianceLines.bas : `NewForecastEntry`.

### R-VAR-05 — EAC : réels des activités annulées ajoutés à la prévision
Une activité annulée (statut `CANCELLED` ou `CANCELED`, casse indifférente) n'a pas de prévision. Pour chaque écriture ACTUAL posée sur une activité annulée et sans `Transition Key`, on ajoute une écriture FORECAST fictive de même montant, même budget type, même catégorie, même clé d'activité (sans n° de bon, sans mois). L'activité est reconnue par son `Activity ID` si connu, sinon par sa clé d'activité (PROJET|PIÈCE||TYPE) ; une clé partagée par plusieurs activités n'est « annulée » que si toutes le sont. Un réel posé au-dessus de l'activité (PN Level, catégorie) n'est pas ajouté. Le total ajouté est mémorisé pour la note EAC. Conséquence : l'ETC d'une activité annulée est nul.
**Sources** : Dom_VarianceCost.bas : `WithCancelledActuals`, `IsCancelledActual`, `IsCancelledEntry`, `AddActivityKeyed`.

### R-VAR-06 — Formules des colonnes du tableau
Pour chaque ligne et pour le total : **BAC** = Σ BASELINE de la version de référence (part non datée comprise) ; **EAC** = Σ FORECAST calculée + réels des activités annulées (R-VAR-05) ; **AC** = Σ ACTUAL (tous les mois) ; **VAC = BAC − EAC** (négatif = dépassement) ; **ETC = EAC − AC** (négatif = les réels dépassent l'estimation). Montants exacts au centime (type monétaire à 4 décimales). Sans version de baseline, BAC = 0 partout : VAC = −EAC.
**Sources** : Dom_VarianceCost.bas : `VarianceAtCompletion`, `EstimateToComplete` ; Dom_Variance.bas : `LineVac`, `LineEtc`, `Build`.

### R-VAR-07 — Totaux du projet tirés des écritures brutes
PROJECT TOTAL (BAC, EAC, AC) = somme de TOUTES les écritures retenues par type, y compris celles dont le budget type est hors vocabulaire : une branche que l'arbre ne sait pas nommer ne fait pas disparaître d'argent. Les lignes de l'arbre, elles, ne montrent que les budget types MANAGED, CAPITAL et UNKNOWN : la somme des lignes peut donc différer du total.
**Sources** : Dom_Variance.bas : `Build` ; Dom_VarianceLines.bas : `IsKnownType`.

### R-VAR-08 — Arbre des lignes : niveaux et cumul
Arbre construit sur l'UNION des trois types (BASELINE, FORECAST, ACTUAL), chaque ligne cumulant tout ce qui est posé dessous. Profondeurs : 0 PN Level, 1 Budget Type, 2 Expense Category, 3 Activity. Pour chaque écriture de type connu : si catégorie = `ADJUSTMENT` → cumul sur la ligne d'ajustement de son budget type (hors PN Level) ; sinon cumul sur le PN Level, sur PN Level+type, et si la catégorie n'est pas vide sur la catégorie, puis sur l'activité (si l'écriture a une clé d'activité et pas de `Transition Key`) ou sur le « montant propre » de la catégorie.
**Sources** : Dom_VarianceLines.bas : `BuildLines`.

### R-VAR-09 — PN Level d'une écriture
Si la catégorie est vide → « Project level » (clé vide). Sinon : sa `Transition Key` (forme PROJET|PIÈCE normalisée ; à défaut le texte en majuscules) ; sinon les deux premiers segments de sa clé d'activité ; une activité sans pièce ou un montant de catégorie sans PN Level → « Project level ». La clé spéciale `#TOTAL` (ajustement saisi dans une catégorie d'un total du projet ; dépendance `Dom_GroupAdjust.EntryLevelKey` à partir de `Transition Key`, `Source Type`, `Source Reference`) donne le groupe « Unknown PN Level ».
**Sources** : Dom_VarianceLines.bas : `LevelOf`, `LevelLabel` ; Var_Data.bas : `EntriesOf` ; Dom_Variance.bas : `TransitionOf`, `ScopeKeyOf`.

### R-VAR-10 — Ordre des lignes
(1) « Project level » en premier s'il porte un montant ; (2) les PN Levels dans l'ordre de la table des transitions du projet (ordre du PN Level Schedule) ; (3) tout autre PN Level par clé triée ; (4) « Unknown PN Level » ; sous chaque PN Level : les budget types dans l'ordre MANAGED, CAPITAL, UNKNOWN ; leurs catégories triées ; leurs activités triées ; (5) en dernier une ligne « ADJUSTMENT / MANAGED », « ADJUSTMENT / CAPITAL », « ADJUSTMENT / UNKNOWN » (profondeur 0) pour chaque type qui en porte. Tri : texte en majuscules comparé octet par octet (indépendant des réglages régionaux), stable.
**Sources** : Dom_VarianceLines.bas : `OrderedLevels`, `DisplayTypes`, `SortedSuffixes`.

### R-VAR-11 — Ligne « Not broken down to activity »
Quand une catégorie porte à la fois un montant propre (écriture au niveau PN Level ou catégorie) ET des activités, le montant propre est une ligne enfant « Not broken down to activity », placée avant les activités : les enfants totalisent la catégorie. Sans activité, pas de ligne enfant.
**Sources** : Dom_VarianceLines.bas : `BuildLines`.

### R-VAR-12 — Libellés des lignes
PN Level : « P/N <pièce> » ; clé vide : « Project level » ; `#TOTAL` : « Unknown PN Level ». Budget type : son code. Catégorie : la première graphie rencontrée (ordre de lecture : baseline, prévision, réel). Activité : « <pièce> - <nom du type> », ou le nom du type seul sans pièce ; le nom du type est celui du catalogue (recherche par nom normalisé, puis par code de type). Autre forme de clé : la clé telle quelle. Indentation : 4 espaces par niveau. Les lignes de profondeur < 3 sont en gras.
**Sources** : Dom_Variance.bas : `ScopeLabel`, `ReportRows`, `IsGroupLine` ; Var_Data.bas : `TypeNames`.

### R-VAR-13 — Ligne PROJECT TOTAL optionnelle
La ligne « PROJECT TOTAL » (première ligne sous l'en-tête, soulignée d'un trait double) n'est dessinée que si **Show the project total** est coché (`Tracker_VarianceProjectTotal`, défaut : non). Les indicateurs « Project » et le « TOTAL UNDER ORDER » restent affichés dans tous les cas.
**Sources** : Var_View.bas : `Build` ; Var_Filters.bas : `ShowsProjectTotal`.

### R-VAR-14 — Indicateurs de coût : formules et cas limites
Niveaux : « Project » (toutes les écritures), puis MANAGED et CAPITAL s'ils portent au moins une écriture (UNKNOWN n'a pas de ligne). **% spent = AC / BAC** ; **% of EAC spent = AC / EAC** ; **VAC % = (BAC − EAC) / BAC**. Une cellule reste VIDE quand son dénominateur est ≤ 0 (pas de division par zéro ; une part d'un montant négatif se lirait avec le mauvais signe).
**Sources** : Dom_VarianceCost.bas : `Indicators`, `SpentShare`, `EacSpentShare`, `VacShare`, `ShareOf`.

### R-VAR-15 — Notes des indicateurs
Toujours : « VAC = BAC - EAC: negative = overrun, in red. ETC = EAC - AC: negative = actuals above the estimate, in red. » puis « EAC = forecast of the activities (every month, not dated, adjustments) + actuals of cancelled activities (<montant #,##0.00>). ». Sans version de baseline, en plus : « No baseline version: Budget (BAC) is 0, so VAC shows the whole EAC as an overrun. ».
**Sources** : Dom_VarianceCost.bas : `SignNote`, `EacNote`, `NoBaselineNote`.

### R-VAR-16 — Bon de commande « ouvert »
Un bon est ouvert sauf si son statut (casse indifférente) est `CLOSED` ou `CANCELLED` ; un statut vide est ouvert.
**Sources** : Dom_Variance.bas : `IsOrderOpen`.

### R-VAR-17 — Open commitments
Σ, sur les bons OUVERTS dont la devise = devise du budget, de max(0, Committed − Invoiced). Un bon sur-facturé compte 0. Un bon ouvert dans une autre devise est exclu et nommé dans une note : « Open orders in another currency than USD, left out of the open commitments: PO-7 (EUR), PO-9 (CAD). » — 10 bons nommés au plus, puis « and n more » ; un bon sans numéro est nommé « (no PO number) ». Texte de calcul : « Left to invoice on the open orders in USD (an over-invoiced order counts 0) ». Vide (« Purchase orders not readable ») si les tables de bons ne sont pas lisibles.
**Sources** : Dom_VarianceCost.bas : `OpenCommitmentTotal`, `ExcludedNote`, `FillCommitmentRows`.

### R-VAR-18 — Available et Left to commit
**Available = BAC − AC − open commitments** (totaux projet) ; vide si bons illisibles ou s'il n'y a pas de version de baseline (texte « BAC - AC - open commitments (no baseline version: no BAC) »). **Left to commit = EAC − AC − open commitments** ; vide si bons illisibles ; texte « EAC - AC - open commitments: negative = already above the EAC ». Négatif en rouge pour les deux.
**Sources** : Dom_VarianceCost.bas : `AvailableBudget`, `LeftToCommit`, `FillCommitmentRows`.

### R-VAR-19 — Original budget
Version originale = le plus petit numéro ≥ 1 dont le statut est CURRENT ou SUPERSEDED (une DRAFT n'a jamais été appliquée). **Original budget** = Σ des écritures BASELINE de cette version (lues comme le BAC : activités/PN Levels supprimés exclus). Vide si aucune version appliquée ; textes « BAC of baseline vN, the first version applied » / « No baseline version applied yet ».
**Sources** : Dom_VarianceCost.bas : `OriginalVersion`, `IsAppliedStatus`, `BaselineTotal`, `OriginalBudget`, `OriginalText` ; Var_Data.bas : `BudgetChangesOf`.

### R-VAR-20 — Approved changes et nombre de révisions
**Approved changes = BAC de la version de référence − original budget** ; vide s'il n'y a pas de version originale ou si la version de référence est d'un numéro inférieur à l'originale. Révisions = nombre de versions appliquées (CURRENT/SUPERSEDED) de numéro > originale et ≤ référence. Textes : « BAC of baseline v3 - original budget: 2 revisions » (« 1 revision » au singulier) ; si la référence est une DRAFT : « BAC of v4 (not applied yet) - original budget: 2 revisions applied » ; sans original : « BAC of the reference version - original budget ». Affiché signé (+/−), jamais en rouge.
**Sources** : Dom_VarianceCost.bas : `ApprovedChanges`, `RevisionCount`, `IsAppliedVersion`, `ChangesText`.

### R-VAR-21 — Committed et Invoiced d'un bon
**Committed** = le montant (`Amount`) du bon. **Invoiced** = Σ des écritures ACTUAL du projet dont le `PO Number` (normalisé : casse/espaces) = celui du bon. Deux bons de même numéro reçoivent chacun la totalité des réels citant ce numéro. **Left to invoice = Committed − Invoiced**, non calculé (vide) pour un bon dans une autre devise que le budget.
**Sources** : Dom_Variance.bas : `BuildCommitments`, `Remaining`, `FillOrderRow`.

### R-VAR-22 — Ventilation d'un bon par PN Level
Sous chaque bon ayant des lignes : une ligne par ligne de bon, « P/N <pièce> », Committed = montant de la ligne, Invoiced = Σ des ACTUAL citant le bon ET situés dans ce PN Level (par leur `Transition Key`, ou par les deux premiers segments de leur clé d'activité, rapprochés de l'identifiant `Transition ID` de la ligne). Si Invoiced du bon ≠ Σ alloués : une ligne « Outside its PN Levels » porte la différence (Committed vide, Left to invoice vide, statut NOT ON A PO LINE). Les lignes d'un PN Level supprimé sont omises (le bon garde son montant). Lignes d'un bon lues par `PO ID` ; pour un bon sans `PO ID`, par `PO Number` en ne prenant que les lignes sans `PO ID`.
**Sources** : Dom_Variance.bas : `TransitionRows`, `InvoiceKey`, `TransitionOfScope` ; Var_Data.bas : `OrderLinesOf`, `TransitionIdsOf`.

### R-VAR-23 — Réels hors bon
« Actuals with no purchase order » = Σ ACTUAL sans `PO Number` ; toujours affiché, même à 0. « Actuals citing an unknown purchase order » = Σ ACTUAL citant un numéro qu'aucun bon du projet ne porte (bon supprimé, faute de frappe, bon d'un autre projet) ; affiché seulement si ≠ 0, montant en rouge, libellé en italique.
**Sources** : Dom_Variance.bas : `BuildCommitments`, `ReportRows`.

### R-VAR-24 — Statut d'une ligne de bon (colonne Status)
Premier cas vrai, dans cet ordre : (1) devise du bon ≠ devise du budget → « OTHER CURRENCY (<code>) » ; (2) ligne « Outside its PN Levels » → « NOT ON A PO LINE » ; (3) Invoiced > Committed → « OVER-INVOICED » (cellule en rouge) ; (4) Invoiced = 0 → « NOTHING INVOICED » ; (5) Committed − Invoiced = 0 → « SETTLED » ; (6) bon non ouvert → « CLOSED, LEFT TO INVOICE » ; (7) sinon « IN PROGRESS ».
**Sources** : Dom_Variance.bas : `StatusLabel`, `IsOverInvoiced`, `IsComparable`.

### R-VAR-25 — Totaux des bons et bon en autre devise
« TOTAL UNDER ORDER » : Committed = Σ des bons comparables (même devise que le budget), Invoiced = idem, Left to invoice = différence ; les lignes de PN Level ne sont pas ré-additionnées. Un bon dans une autre devise reste visible, hors totaux, rien n'est converti. Une devise vide de bon ou de projet se lit « USD ». Sans aucun bon : ligne « No purchase order on this project. ». Si les tables de bons sont illisibles, toute la section est omise (jamais de zéros).
**Sources** : Dom_Variance.bas : `TotalCommitted`, `TotalInvoiced`, `SumComparable`, `NormalizeCurrency`, `ReportRows`.

### R-VAR-26 — Mois de statut (Status Month)
Réglage `Tracker_VarianceStatusMonth` (propre au Variance). Vide ou illisible → défaut = dernier mois complet avant aujourd'hui (1er du mois courant − 1 jour, ramené au 1er de ce mois) ; il suit le calendrier. Saisie acceptée : vide ; « yyyy-mm » ou « yyyy/mm » (année sur 4 chiffres ≥ 1900, mois sur 1 ou 2 chiffres de 1 à 12) ; ou toute date lisible (son mois). Sinon refus : « Status Month: type a month as yyyy-mm (2026-11), or leave it empty for the last full month. ». Stocké en date ISO du 1er du mois, ou vide. Les mesures s'arrêtent au dernier jour de ce mois (date « asOf »). Un champ laissé tel qu'à l'ouverture n'est pas revalidé.
**Sources** : Dom_EarnedValue.bas : `DefaultStatusMonth`, `EffectiveStatusMonth`, `TryStatusMonth`, `TryYearMonth` ; Var_Data.bas : `ChosenStatusMonth`, `StatusMonth` ; Var_Filters.bas : `TryMonthField`, `StoreMonth`.

### R-VAR-27 — Fenêtre d'une activité
Fenêtre = [Forecasted Completion Date − lead time ; Forecasted Completion Date], en jours entiers calendaires. Lead time effectif : le **Lead Time** de l'activité, sinon le **Default Lead Time** de son type, sinon 0 (dépendance `Dom_Cpm.TryEffectiveLeadTime`) ; négatif → 0. Sans Forecasted Completion Date : pas de fenêtre.
**Sources** : Dom_Forecast.bas : `TryWindowDays` (lu pour cette règle) ; Var_Data.bas : `ActivityIndexes`.

### R-VAR-28 — Part de temps écoulée (TimeShare)
Pour une fenêtre [début ; fin] et la date asOf (fin de journée) : si asOf ≥ fin → 1 ; sinon écoulé = asOf − début + 1, total = fin − début + 1 (premier et dernier jours comptés) ; si écoulé ≤ 0 ou total ≤ 0 → 0 ; sinon écoulé / total.
**Sources** : Dom_EarnedValue.bas : `TimeShare`.

### R-VAR-29 — Avancement estimé d'une activité
À la fin du mois de statut : (a) annulée (`CANCELLED`/`CANCELED`) → 0 ; (b) terminée (`COMPLETED` ou l'historique `COMPLETE`) : **Completed On** illisible/vide ou ≤ asOf → 1 ; Completed On > asOf → TimeShare sur la fenêtre [Completed On − lead time ; Completed On] ; (c) autre statut avec Forecasted Completion Date → TimeShare sur sa fenêtre (donc 100 % dès le dernier jour, même Open ou Blocked) ; (d) autre statut sans Forecasted Completion Date → avancement INCONNU (l'activité est comptée). Seules les activités vivantes (non supprimées) du projet sont indexées.
**Sources** : Dom_EarnedValue.bas : `ActivityProgress`, `CompletedProgress`, `AddActivityKeyed`, `IsCompletedStatus`.

### R-VAR-30 — Rattachement d'une écriture à une activité
Par son `Activity ID` si l'index le connaît ; sinon par sa clé d'activité (PROJET|PIÈCE||TYPE) si UNE seule activité porte cette clé ; une clé portée par plusieurs activités est ambiguë → écriture « liée à aucune activité ». Une clé de PN Level ou vide n'est pas une clé d'activité.
**Sources** : Dom_EarnedValue.bas : `SlotOf`, `ProgressOf`, `ActivityKeyOf`.

### R-VAR-31 — Earned Value (EV)
Pour chaque écriture BASELINE de la version de référence : liée à une activité d'avancement connu → EV += montant × avancement (part non datée comprise) ; liée à une activité d'avancement inconnu → hors EV (cumulée dans « baseline inconnue ») ; liée à aucune activité → « gagnée comme planifiée » : EV += montant seulement si son mois est daté et ≤ mois de statut.
**Sources** : Dom_EarnedValue.bas : `Measures`.

### R-VAR-32 — Planned Value (PV)
Pour chaque écriture BASELINE : liée à une activité d'avancement connu → PV += montant × part écoulée de la FENÊTRE PLANIFIÉE de l'activité (R-VAR-33 ; calculée une fois par activité) ; si l'activité n'a pas de fenêtre planifiée (aucune écriture de baseline datée) → hors PV mais dans l'EV, cumulée dans une note ; activité d'avancement inconnu → hors PV ; liée à aucune activité → PV += montant si mois daté ≤ mois de statut (non daté : ni PV ni EV).
**Sources** : Dom_EarnedValue.bas : `Measures`, `PlannedShare`.

### R-VAR-33 — Fenêtre planifiée (la baseline garde des mois, pas des dates)
Entrées : premier et dernier mois datés des écritures BASELINE de l'activité (baseFirst, baseLast), fenêtre d'aujourd'hui (si l'activité compte et a une date de prévision), **Spread Mode** (vide = Even).
- **Start / End / Even** : mois d'étalement de la fenêtre d'aujourd'hui = Start : son premier mois ; End : son dernier mois ; Even : du premier au dernier. Début planifié = début d'aujourd'hui décalé de (baseFirst − premier mois d'étalement) mois ; fin planifiée = fin d'aujourd'hui décalée de (baseLast − dernier mois d'étalement) mois (un 31 tombe sur le dernier jour d'un mois plus court). Si la fin obtenue précède le début, ou sans fenêtre d'aujourd'hui (annulée, sans date) : du 1er jour de baseFirst au dernier jour de baseLast.
- **Manual** : du 1er jour de baseFirst au dernier jour de baseLast ; mais si la fenêtre d'aujourd'hui commence dans baseFirst ET finit dans baseLast, on prend ses jours exacts (les deux conditions sont requises).
- Sans mois de baseline : pas de fenêtre planifiée.
Conséquence : une activité dont les mois n'ont jamais bougé a SV = 0 et SPI = 1 ; un déplacement à l'intérieur des mêmes mois n'est pas vu. Les montants de prévision ne sont pas lus (une activité sans taux ou à coût 0 garde sa fenêtre).
**Sources** : Dom_EarnedValue.bas : `PlannedWindowOf`, `TryPlannedWindow`, `TryManualPlannedWindow`, `ActivitySpans`.

### R-VAR-34 — AC to date et AC counted
**AC to date** = Σ des ACTUAL dont le mois est ≤ mois de statut, OU dont le mois est illisible/non daté (compté pour ne rien perdre). **AC counted** = AC to date moins les réels posés sur une activité d'avancement inconnu (leur baseline est hors EV : CV, CPI et TCPI comparent le même périmètre). La colonne « Actual (AC) » du tableau principal compte, elle, tous les mois.
**Sources** : Dom_EarnedValue.bas : `Measures`.

### R-VAR-35 — CV, SV, CPI, SPI, TCPI
Par niveau (Project, puis MANAGED et CAPITAL s'ils portent une écriture) : **CV = EV − AC counted** ; **SV = EV − PV** ; **CPI = EV / AC counted** ; **SPI = EV / PV** ; **TCPI = (BAC − EV) / (BAC − AC counted)**, BAC = Σ de toutes les BASELINE du niveau. Un indice est vide quand son dénominateur est ≤ 0. PV et EV sont sommés en double précision puis arrondis au centime (demi-supérieur en valeur absolue) par niveau. Défavorable (rouge) : CV < 0, SV < 0, CPI < 1, SPI < 1, TCPI > 1.
**Sources** : Dom_EarnedValue.bas : `CostVariance`, `ScheduleVariance`, `CostIndex`, `ScheduleIndex`, `ToCompleteIndex`, `PositiveRatio`, `IsUnfavorableIndex`, `NewLevel`.

### R-VAR-36 — Valeur acquise sans version de baseline
Sans version de baseline : PV, EV, CV, SV et les indices sont vides ; seuls **AC to date** et **AC counted** s'affichent, avec la note « No baseline version: no PV nor EV (both come from the baseline), so only AC to date shows. ».
**Sources** : Dom_EarnedValue.bas : `FillRows`.

### R-VAR-37 — Notes de la valeur acquise
Toujours, dans l'ordre : (1) « Status month: Nov 2026 (chosen in Variance Filters... | default: the last full month). PV: baseline x the share of its planned window elapsed. » ; (2) « AC to date: actuals up to the status month (AC above: every month). CV, CPI, TCPI use AC counted (progress known). » ; (3) « Progress is ESTIMATED from time, not measured: 0% before the window (forecast date - lead time), 100% at its end. » ; (4) « Completed: 100% (from its Completed On); cancelled: 0%. EV = baseline of each activity x its progress. » ; (5) « Planned window: today's window moved by the months its baseline moved (Manual: the baseline months). On time: SV 0, SPI 1. » ; (6) « Progress follows the dates alone: work running late goes unseen while the forecast dates hold. » ; (7) « No forecast date (out of PV, EV, AC counted): N activities, baseline X, actuals Y. » (toujours, même N = 0). Conditionnelles : « Baseline without a month (no planned window): out of PV, in EV: X. » ; « Baseline tied to no activity (adjustments, amounts above an activity) is earned as planned: X. » (somme de toute la baseline non liée, planifiée ou non).
**Sources** : Dom_EarnedValue.bas : `StatusNote`, `PlannedWindowNote`, `UnknownNote`, `UndatedNote`, `UnlinkedNote`, `FillRows`.

### R-VAR-38 — Variance mensuelle : contenu des lignes
Un mois a une ligne dès qu'il porte une écriture BASELINE (version de référence), FORECAST ou ACTUAL datée. Par mois : Budget (BAC) = Σ baseline du mois ; Forecast (MML) = Σ prévision calculée du mois (ajustements compris) + réels posés ce mois-là sur une activité annulée (même règle que l'EAC) ; Actual = Σ réels du mois ; **Forecast - Actual** = écart (positif = moins dépensé que prévu). Tri : mois croissant. Les montants non datés sont hors des mois et totalisés dans la ligne « Not dated, in no month: budget X, forecast Y, actual Z. » ; sans aucun mois : « No budget, forecast or actual carries a month yet. ».
**Sources** : Dom_VarianceAlert.bas : `MonthRows`, `UndatedText` ; Var_Data.bas : `NoteMonthly`, `AddForecast`, `NoteCancelledActuals`.

### R-VAR-39 — Mois « jugeable »
Un mois n'est jugé que s'il est antérieur au mois courant, ou s'il est le mois courant ET porte un réel (au moins une écriture ACTUAL dont le montant arrondi au centime ≠ 0). Les mois à venir et le mois courant sans réel sont affichés en gris et jamais signalés.
**Sources** : Dom_VarianceAlert.bas : `IsEligible`, `MonthRows`.

### R-VAR-40 — Seuil d'alerte d'un mois
Écart = |arrondi_centime(Forecast) − arrondi_centime(Actual)|. Signalé si : seuil montant > 0 ET écart > arrondi_centime(seuil montant) (strictement) ; OU seuil % > 0 ET |Forecast| > 0 ET écart × 100 > |Forecast| × seuil % (strictement, en décimal exact). Un écart exactement égal au seuil n'est pas signalé. Prévision du mois = 0 : jugé sur le montant seul. Les deux seuils à 0 : jamais signalé. Le mois doit en outre être jugeable (R-VAR-39).
**Sources** : Dom_VarianceAlert.bas : `IsFlagged`.

### R-VAR-41 — Lecture et saisie des seuils
Lecture du réglage : ligne absente → défaut (30000 / 10) ; cellule vide → 0 (désactivé) ; nombre ≥ 0 → lui-même ; texte illisible, nombre négatif, erreur → défaut. Saisie dans Tracker Settings : vide → 0 ; nombre ≥ 0 accepté ; autre → refus. Enregistrement : écrit seulement si la valeur (au centime) change ; valeur > 0 écrite en nombre, 0 écrit en vide. Affichage dans la fenêtre : vide pour 0.
**Sources** : Dom_VarianceAlert.bas : `LimitOf`, `TryTypedLimit`, `LimitText` ; Set_Settings.bas : `SaveLimit`, `StoredLimit`.

### R-VAR-42 — Colonne Events et commentaire
La cellule **Events** d'un mois = nombre d'événements de projet dont le **Budget Month** est ce mois : « 1 event », « n events », vide si aucun (dépendance `Dom_ProjectEvent.MonthIndicator`, `MonthNote`). Un commentaire de variance est un événement de projet pré-rempli par « Variance of <Mon yyyy>: » ; enregistré avec ce seul préfixe il est refusé (« Describe the event. », règle du sous-système événements). Il ne change aucun montant.
**Sources** : Var_Alerts.bas ; Dom_VarianceAlert.bas : `CommentPrefill` ; 08-rules.md.

### R-VAR-43 — Validation de la fenêtre Variance Filters
Project obligatoire (« Choose the project from the list: the Budget Variance shows one project. », messages du Budget, dépendance `Frm_Filters` / `Dom_BudgetFilters`) ; Baseline Version vide ou un numéro (commentaire du code : 1 à 9999) ; un champ inchangé depuis l'ouverture n'est pas revalidé (un projet supprimé entre-temps reste affiché). Changer de projet remet la Baseline Version à vide, sauf si une version a été tapée dans la même validation. Réglages écrits seulement s'ils diffèrent (`Tracker_BudgetProject`, `Tracker_BudgetBaselineVersion`, `Tracker_VarianceProjectTotal`, `Tracker_VarianceStatusMonth`).
**Sources** : Var_Filters.bas : `ChooseFilters`, `StoreAll`, `StoreSetting`.

### R-VAR-44 — Quand le rapport est reconstruit à l'ouverture
« Ouvert tel quel » seulement si TOUT est identique à la dernière construction : même classeur, même projet, même version demandée (même inconnue), même choix « project total », même mois de statut en vigueur, même mois calendaire courant, mêmes sources de la prévision (activités, types, taux, étalements, écritures), et tables des événements, des versions de baseline, des bons et des lignes de bons inchangées. Sinon reconstruction. À l'activation de l'onglet, la vérification n'a lieu que si le rapport est celui du projet du Budget. La mémoire est de session (perdue au redémarrage → reconstruction).
**Sources** : Var_View.bas : `IsShowing`, `Remember`, `Var_RefreshOnActivate`.

### R-VAR-45 — Ordre des sections et ligne d'information
Ordre : titre « Budget Variance » ; ligne d'information ; tableau des écarts ; Cost indicators ; Commitments and budget changes ; Earned value ; Committed vs invoiced ; Monthly variance. Ligne d'information : « Project P1  --  currency USD  --  reference: baseline v2 » (ou « reference: no baseline version on record ») + «   --  project total: shown|hidden » + «   --  status month: Nov 2026 » + note des activités sans taux (R-VAR-47) + légende des alertes : «   --  red gap: Forecast - Actual over 30,000.00 or 10% of the forecast: 2 months » (« no month », « 1 month », « n months » ; un seul seuil actif : « over 30,000.00 » ou « over 10% of the forecast ») ou «   --  monthly alerts: off (Settings...) ».
**Sources** : Dom_Variance.bas : `InfoLine`, `ReportRows` ; Var_View.bas : `Build` ; Dom_VarianceAlert.bas : `LegendText`, `MonthsCountText`.

### R-VAR-46 — Activation des entrées du menu contextuel
**Edit Purchase Order...** : active si la ligne porte un bon qui existe encore ET si le rapport est celui du projet du Budget. **Edit Project...** : active si le projet du rapport existe encore et est celui du Budget. **Comment Variance...** : active sur une ligne de mois du rapport du projet du Budget ; grisée quand le classeur est en lecture seule (action d'écriture). Les deux actions rapides ne sont affichées que lorsqu'elles sont actives. Les autres entrées sont toujours actives.
**Sources** : Var_Menu.bas : `RightClick`, `Var_MenuEnabled`, `BuildRows`, `IsCurrentReport`.

### R-VAR-47 — Activités non comptées faute de taux
Une activité dont la devise (ou celle du projet) n'a pas de taux est exclue de la prévision et nommée : « NOT COUNTED (no rate): P/N 123 - Design (CAD); … . Set the rates in Setup > Settings > Currencies... » — 15 nommées au plus, puis « ... and N other(s) » (dépendance : sous-système prévision).
**Sources** : Var_Data.bas : `ForecastNote` ; Dom_Forecast.bas : `NoRateText`, `NO_RATE_SHOWN`.

### R-VAR-48 — Devise du rapport
Tous les montants du Budget Variance sont dans la **Budget Currency** du projet (vide = « USD »). Aucun choix de devise d'affichage, aucune conversion des BASELINE/ACTUAL (supposés saisis dans la devise du projet) ni des bons de commande.
**Sources** : Var_Data.bas : `CurrencyOf` ; Dom_Variance.bas : `NormalizeCurrency` ; Var_Filters.bas (en-tête).

### R-VAR-49 — Un taux par devise, vers la devise par défaut
Chaque devise a UN taux : 1 unité de la devise = **Rate** unités de la devise par défaut. La devise par défaut vaut toujours 1 (quel que soit le contenu de la table). Un taux valide est un nombre > 0 ; vide, 0, négatif ou illisible = « pas de taux ». Aucun historique de taux, aucune date d'effet : tout montant converti suit le taux du jour ; un montant saisi n'est jamais modifié.
**Sources** : Dom_Currency.bas : `TryStoredRate` ; Dat_Currencies.bas : `RateOf`.

### R-VAR-50 — Conversion d'un montant
Facteur de A vers B : 1 si A = B (aucun taux requis) ; sinon taux(A) / taux(B) ; impossible si l'un des deux n'a pas de taux. Montant converti = montant × facteur. Toute conversion passe par la devise par défaut (deux taux ne peuvent pas se contredire). Devise sans taux : rien n'est converti, l'appelant nomme la devise ; message : « CAD has no rate towards the default currency: nothing can be converted. Set its rate in Setup > Settings > Currencies... first. » (pluriel : « CAD and EUR have no rate … Set their rates … »).
**Sources** : Dom_Currency.bas : `TryFactor`, `TryConvert`, `MissingRateMessage` ; Dat_Currencies.bas : `TryFactor`, `MissingRates`.

### R-VAR-51 — Devise par défaut
Réglage `Tracker_DefaultCurrency` ; absent ou vide = « USD ». Un nouveau projet prend la devise par défaut comme Budget Currency (règle du sous-système projets, citée par 08-rules.md).
**Sources** : Dat_Currencies.bas : `DefaultCode` ; Dom_Currency.bas : `DELIVERED_DEFAULT`.

### R-VAR-52 — Code d'une devise
Normalisé : espaces retirés, majuscules. Valide : exactement 3 lettres A à Z, pas déjà dans la liste (casse indifférente). Messages : « Type the code of the currency (three letters: EUR, GBP...). » ; « A currency code has three letters (USD, CAD, EUR...): 'XX' is not one. » ; « A currency code has three letters A to Z: 'U$D' is not one. » ; « EUR is already in the list. ».
**Sources** : Dom_Currency.bas : `NormalizedCode`, `CodeProblem`.

### R-VAR-53 — Saisie d'un taux
Vide = pas de taux ; nombre > 0 accepté ; sinon « The rate must be a number above zero (1.35, 0.74...), or blank for no rate: 'x' is not one. ».
**Sources** : Dom_Currency.bas : `RateProblem`.

### R-VAR-54 — Affichage du taux dans la liste
Devise par défaut : « 1 (default) » ; avec taux : « 1 CAD = 0.74 USD » ; sinon « (no rate) ». Colonne **Default** : « Yes » ou vide. **Updated On** : horodatage ISO.
**Sources** : Dom_Currency.bas : `RateText` ; Set_Currencies.bas : `ListRows`.

### R-VAR-55 — Suppression d'une devise : refus
Refusée si : (a) c'est la devise par défaut (« - X is the default currency. ») ; (b) c'est « USD », la devise que lit une valeur vide (« - USD is the currency a blank value reads as. ») — même si USD n'est plus la devise par défaut ; (c) elle est utilisée (« - X is used by 2 project(s), 3 activity(ies), 1 purchase order(s), 4 sourcing line(s), 1 quote(s). »). Usage compté sur : `tb_projects.Budget Currency`, `tb_purchase_orders.Currency`, `tb_sourcing.Currency`, `tb_quotes.Currency` (une valeur vide y compte pour USD) et `tb_activities.Currency` (vide = ne détient aucune devise propre). En-tête du refus : « Nothing was deleted: a currency in use, or the default one, cannot be deleted. ». Désaccord doc/code : la documentation ne cite que la devise par défaut et les devises en usage ; le code protège aussi USD.
**Sources** : Set_Currencies.bas : `RemoveCurrencies`, `UsageText`, `CountHolders`.

### R-VAR-56 — Changement de devise par défaut : rebasage
La nouvelle devise par défaut doit avoir un taux. Pour chaque devise : nouveau taux = ancien taux / ancien taux de la nouvelle devise par défaut, arrondi à 10 décimales ; une devise sans taux reste sans taux ; la nouvelle devise par défaut obtient 1 ; **Updated On** = maintenant pour toutes. Réglage et taux validés ensemble (une seule transaction ; en cas d'échec tout est abandonné). Aucun montant saisi ne change. Non annulable par Undo.
**Sources** : Dom_Currency.bas : `RebasedRate`, `RATE_DECIMALS` ; Set_Currencies.bas : `MakeDefault`, `CommitOrDiscard`.

### R-VAR-57 — Devise retenue d'une activité
Sa propre devise (`tb_activities.Currency`) ; sinon la Budget Currency de son projet (vide = USD) ; sinon, si le projet est introuvable, la devise par défaut ; en dernier recours « USD ». Le projet est cherché par `Project ID`, sinon par `Project Number` en préférant un projet vivant à un projet supprimé de même numéro.
**Sources** : Dom_Currency.bas : `RetainedCurrency` ; Dat_Currencies.bas : `ActivityCurrency`, `ProjectCurrency`.

### R-VAR-58 — Devise écrite à l'enregistrement d'une activité
Choix vide → ce qui est stocké, sinon la devise retenue. On écrit la devise choisie si : l'activité a déjà une devise propre ; OU le choix diffère de la devise retenue ; OU l'activité porte un montant (Forecasted Cost ≠ 0, estimation d'import ECE) — le montant garde ainsi sa devise si le projet ou la devise par défaut change plus tard. Sinon la colonne reste vide (l'activité suit son projet).
**Sources** : Dom_Currency.bas : `CurrencyToWrite`.

### R-VAR-59 — Devise d'affichage du Budget
Une devise d'affichage par projet, conservée dans `Tracker_BudgetCurrency` sous forme de paires « numéro=code » ; aucune = la devise du projet. Chaque écriture est convertie individuellement : montant × facteur, arrondi à 2 décimales (arrondi « au pair » de VBA), puis additionnée. Une devise sans taux ne peut pas être choisie (message de R-VAR-50), le tableau reste tel quel. En mode converti, le Budget est en lecture seule (« The Budget shows the amounts converted from USD to CAD: it is read-only. Choose USD as the Currency in Budget Filters... to enter amounts. ») ; le bandeau affiche le facteur arrondi à 4 décimales.
**Sources** : Dom_Currency.bas : `DisplayChoiceOf`, `WithDisplayChoice`, `ConvertedEntries` ; Bmx_Text.bas (textes, lu ponctuellement) ; 06-sop-budget.md.

### R-VAR-60 — Liste des devises offerte dans les formulaires
Les devises de la table, dans l'ordre de la table, sans doublon ; table absente ou vide → « USD », « CAD » ; la valeur déjà portée par un enregistrement et absente de la liste est ajoutée en fin (elle reste proposée). Une valeur hors liste est refusée dans les colonnes à liste fermée (règle générale, 08-rules.md).
**Sources** : Dat_Currencies.bas : `Codes`, `IsKnown`.

### R-VAR-61 — Conversion de la prévision d'une activité (rappel de dépendance)
La prévision d'une activité tenue dans une autre devise est convertie dans celle du projet au taux du jour, au centime : les mois + le non daté font exactement le total converti ; les centimes d'arrondi vont au dernier mois (pris sur le mois précédent si le dernier n'en a pas à donner) ; aucun mois n'est négatif. La baseline, elle, fige les montants convertis au moment de la prise : un taux qui change ensuite apparaît comme un écart de VAC et de CV.
**Sources** : 06-sop-budget.md (« Where the forecast comes from », « Take a baseline ») ; implémentation dans Dat_Forecast / Dom_Forecast (hors périmètre).

### R-VAR-62 — Verrou de la Budget Currency d'un projet (rappel de dépendance)
La Budget Currency d'un projet ne peut plus changer dès qu'il porte une écriture BASELINE ou ACTUAL (ou un ajustement de prévision) ; la prévision calculée ne compte pas. Un ACTUAL citant un bon dans une autre devise est enregistré tel quel (à l'utilisateur d'avoir converti), avec un message **Currency**.
**Sources** : 08-rules.md ; Dom_Rules.bas : `CountsInBudgetCurrency` (aperçu seulement).

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-VAR-01 | Projet affiché | texte (numéro de projet vivant) | aucun | réglage `Tracker_BudgetProject` ; fenêtres Variance Filters / Budget Filters | projet du rapport (partagé avec le Budget) |
| C-VAR-02 | Version de baseline choisie | entier 1–99 999 ou vide | vide (= version active) | réglage `Tracker_BudgetBaselineVersion` ; Variance Filters / Budget Filters | version de référence du BAC (R-VAR-02) |
| C-VAR-03 | Show the project total | booléen | faux | réglage `Tracker_VarianceProjectTotal` ; Variance Filters | dessine la ligne PROJECT TOTAL |
| C-VAR-04 | Status Month | mois (stocké date ISO du 1er) ou vide | vide (= dernier mois complet) | réglage `Tracker_VarianceStatusMonth` ; Variance Filters | date d'arrêt de la valeur acquise |
| C-VAR-05 | Alert amount | nombre ≥ 0 ; vide/0 = désactivé | 30000 (devise du projet) | réglage `Tracker_VarianceAlertAmount` ; Setup → Settings... | seuil en montant de la variance mensuelle |
| C-VAR-06 | Alert % of forecast | nombre ≥ 0 ; vide/0 = désactivé | 10 (%) | réglage `Tracker_VarianceAlertPercent` ; Setup → Settings... | seuil en % de la prévision du mois |
| C-VAR-07 | Liste des devises | table : code 3 lettres, taux > 0 ou vide, date de mise à jour | livré : `USD` (taux 1, devise par défaut), `CAD` (sans taux) | table `tb_currencies` ; Setup → Settings → Currencies... ; mise à jour de données n° 4 | devises proposées partout, conversions |
| C-VAR-08 | Devise par défaut | code de devise | `USD` | réglage `Tracker_DefaultCurrency` ; bouton Set as Default | pivot des taux, devise des nouveaux projets |
| C-VAR-09 | Devise d'affichage du Budget par projet | paires « numéro=code » | aucune (devise du projet) | réglage `Tracker_BudgetCurrency` ; Budget Filters → Currency | conversion à l'affichage du Budget |
| C-VAR-10 | Devise lue pour une valeur vide | code | `USD` | codé en dur (`V_DEFAULT_CURRENCY`, `DELIVERED_DEFAULT`, `StoredCurrency`) | projet, bon, sourcing, devis sans devise = USD ; USD non supprimable |
| C-VAR-11 | Devises livrées | liste | `USD`, `CAD` | codé en dur (`DeliveredCodes`) | amorçage et repli quand la table est vide |
| C-VAR-12 | Format d'un code devise | 3 lettres A–Z | — | codé en dur | validation à l'ajout |
| C-VAR-13 | Précision des taux rebasés | entier | 10 décimales | codé en dur (`RATE_DECIMALS`) | arrondi lors de Set as Default |
| C-VAR-14 | Précision des montants convertis (affichage Budget) | entier | 2 décimales ; facteur affiché à 4 décimales | codé en dur | arrondi par écriture |
| C-VAR-15 | Types d'écriture | liste | `BASELINE`, `FORECAST`, `ACTUAL` | codé en dur | trois colonnes de mesure |
| C-VAR-16 | Budget types affichés en lignes | liste ordonnée | `MANAGED`, `CAPITAL`, `UNKNOWN` (réservé, dernier) | codé en dur (`DisplayTypes`) | lignes du tableau ; autres types : total projet seulement |
| C-VAR-17 | Budget types des indicateurs et de la valeur acquise | liste ordonnée | `MANAGED`, `CAPITAL` | codé en dur (`BudgetTypes`) | niveaux après « Project » |
| C-VAR-18 | Catégorie d'ajustement | texte | `ADJUSTMENT` | codé en dur | lignes « ADJUSTMENT / <type> » en fin |
| C-VAR-19 | Hiérarchie des lignes | ordre de niveaux | PN Level → Budget Type → Expense Category → Activity | codé en dur | regroupement du tableau |
| C-VAR-20 | Libellés de regroupement | textes | « PROJECT TOTAL », « Project level », « Unknown PN Level », « Not broken down to activity », « P/N <pièce> », « Outside its PN Levels » | codé en dur | libellés des lignes |
| C-VAR-21 | Clé du total projet | texte | `#TOTAL` | codé en dur | groupe « Unknown PN Level » |
| C-VAR-22 | En-têtes du tableau des écarts | textes | « Item », « Budget (BAC) », « Estimate at Completion (EAC) », « Actual (AC) », « Variance at Completion (VAC) », « Estimate to Complete (ETC) » | codé en dur | colonnes |
| C-VAR-23 | Formules VAC / ETC | formules | VAC = BAC − EAC ; ETC = EAC − AC | codé en dur | convention de signe (dépassement négatif) |
| C-VAR-24 | Indicateurs de coût | liste de ratios | « % spent (AC / BAC) », « % of EAC spent (AC / EAC) », « VAC % (VAC / BAC) » ; vides si dénominateur ≤ 0 | codé en dur | section Cost indicators |
| C-VAR-25 | Inclusion des réels d'activités annulées dans l'EAC | règle | oui (réels posés sur l'activité seulement) | codé en dur | EAC, prévision mensuelle |
| C-VAR-26 | Statuts d'activité « annulée » | liste | `CANCELLED`, `CANCELED` | codé en dur (`CountsInBudget`) | avancement 0, hors prévision |
| C-VAR-27 | Statuts d'activité « terminée » | liste | `COMPLETED`, `COMPLETE` | codé en dur | avancement 100 % |
| C-VAR-28 | Statuts de bon « non ouvert » | liste | `CLOSED`, `CANCELLED` | codé en dur | open commitments, statut de ligne |
| C-VAR-29 | Statuts de version | liste | `DRAFT`, `CURRENT`, `SUPERSEDED` (appliquée = CURRENT ou SUPERSEDED) | codé en dur | version de référence, original budget, révisions |
| C-VAR-30 | Mesures d'engagement | liste | « Open commitments », « Available », « Left to commit », « Original budget », « Approved changes » | codé en dur | section Commitments and budget changes |
| C-VAR-31 | Nombre max. de bons en autre devise nommés | entier | 10 | codé en dur (`MAX_NAMED_ORDERS`) | note des bons exclus |
| C-VAR-32 | Nombre max. d'activités sans taux nommées | entier | 15 | codé en dur (`NO_RATE_SHOWN`) | ligne d'information |
| C-VAR-33 | Libellés de statut de rapprochement | liste | « OTHER CURRENCY (<code>) », « NOT ON A PO LINE », « OVER-INVOICED », « NOTHING INVOICED », « SETTLED », « CLOSED, LEFT TO INVOICE », « IN PROGRESS » | codé en dur | colonne Status |
| C-VAR-34 | En-têtes des bons | textes | « Order », « Committed », « Invoiced », « Left to invoice », « Status », « Supplier » ; lignes « TOTAL UNDER ORDER », « Actuals with no purchase order », « Actuals citing an unknown purchase order », « No purchase order on this project. » | codé en dur | section Committed vs invoiced |
| C-VAR-35 | Méthode d'avancement | règle | estimé d'après le temps écoulé de la fenêtre (jours, bornes comprises) ; aucun % saisi | codé en dur | EV |
| C-VAR-36 | Mesures de valeur acquise | liste | PV, EV, AC to date, AC counted, CV, SV, CPI, SPI, TCPI | codé en dur | section Earned value |
| C-VAR-37 | Sens défavorable des indices | règle | CPI < 1, SPI < 1, TCPI > 1, CV < 0, SV < 0 → rouge | codé en dur | mise en évidence |
| C-VAR-38 | Mode d'étalement par défaut | valeur | Even (vide = Even) ; modes : Start, End, Even, Manual | codé en dur (`RetainedMode`) | fenêtre planifiée |
| C-VAR-39 | Lead time par défaut d'un type | nombre de jours | par type d'activité (catalogue) ; aucun = 0 | table `tb_activity_types` (Default Lead Time) | fenêtre de l'activité |
| C-VAR-40 | Défaut du mois de statut | règle | dernier mois complet avant aujourd'hui | codé en dur | valeur acquise |
| C-VAR-41 | Formats saisissables du mois de statut | motifs | `yyyy-mm`, `yyyy/mm`, toute date ; année ≥ 1900 | codé en dur | validation |
| C-VAR-42 | Section mensuelle | textes | titre « Monthly variance - Forecast (MML) vs Actual » ; en-têtes « Month », « Budget (BAC) », « Forecast (MML) », « Actual », « Forecast - Actual », « Events » | codé en dur | section Monthly variance |
| C-VAR-43 | Règle de mois jugeable | règle | mois passé, ou mois courant avec un réel | codé en dur | alertes |
| C-VAR-44 | Comparaison au seuil | règle | strictement supérieur, après arrondi au centime ; OU entre montant et % | codé en dur | alertes |
| C-VAR-45 | Préfixe du commentaire de variance | texte | « Variance of <Mon yyyy>: » (mois en anglais abrégé : Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec) | codé en dur | fiche Add Project Event |
| C-VAR-46 | Longueur max. de la note Events | entier | 2000 caractères | codé en dur (`NOTE_LENGTH`) | infobulle des événements du mois |
| C-VAR-47 | Format des montants | format | `#,##0.00`, négatif en rouge | codé en dur | BAC, EAC, AC, PV, EV, bons, mois |
| C-VAR-48 | Format VAC, CV, SV, écart mensuel | format | `+#,##0.00` ; négatif rouge ; tiret à zéro | codé en dur | colonnes d'écart |
| C-VAR-49 | Format ETC, Available, Left to commit | format | `#,##0.00` ; négatif rouge ; tiret à zéro | codé en dur | — |
| C-VAR-50 | Format Approved changes | format | `+#,##0.00;-#,##0.00;0.00` (jamais rouge) | codé en dur | — |
| C-VAR-51 | Format des pourcentages | format | `0.0%` ; VAC % : `+0.0%`, négatif rouge | codé en dur | Cost indicators |
| C-VAR-52 | Format des indices | format | `0.00` | codé en dur | CPI, SPI, TCPI |
| C-VAR-53 | Couleurs du rapport | couleurs RGB | primaire/en-têtes RGB(31,45,61), texte d'en-tête blanc, texte atténué RGB(92,102,106), dépassement RGB(192,0,0) | codé en dur | en-têtes, notes, lignes de PN Level des bons, rouges |
| C-VAR-54 | Couleurs de l'alerte mensuelle | couleurs RGB | fond RGB(255,205,206), texte RGB(158,0,0), gras ; mois non jugé : texte RGB(92,102,106) | codé en dur | cellule Forecast - Actual |
| C-VAR-55 | Typographie et mise en page | police, tailles, largeurs | police Aptos ; titre 16 gras ; info 9 ; titres de section 12 gras ; largeurs de colonnes 42, 16, 18, 16, 18, 18 ; volets figés sous l'en-tête (une seule fois) | codé en dur | présentation |
| C-VAR-56 | Titre et nom de la vue | texte | « Budget Variance » | codé en dur | titre |
| C-VAR-57 | Contenu du menu contextuel | liste d'entrées | Edit Purchase Order..., Comment Variance..., Budget ▸ (Edit Purchase Order..., Purchase Orders..., Compare Versions...), Project ▸ Edit Project..., View ▸ (Back to Budget, Variance Filters...), Refresh Variance, Copy | codé en dur (`Var_Menu.BuildRows`) | clic droit |
| C-VAR-58 | Boutons de l'onglet Variance | liste | Refresh Variance, Variance Filters..., Compare Versions, Back to Budget, Project Events..., Comment Variance... | ribbon/base.xml | ruban |
| C-VAR-59 | Colonnes de la liste des devises | liste | Currency, Rate, Default, Updated On | codé en dur | fenêtre Currencies |
| C-VAR-60 | Tables où l'usage d'une devise est contrôlé | liste | projets (Budget Currency), activités, bons de commande, lignes de sourcing, devis (Currency) | codé en dur (`UsageText`) | refus de suppression |
| C-VAR-61 | Messages et notes explicatives | textes | tous les textes cités en section 2 (notes des indicateurs, de la valeur acquise, refus) | codé en dur | aide à la lecture |

## 4. Données

**Écrites par ce sous-système**

- `tb_currencies` (clé : `Currency`) : `Currency` (texte, code 3 lettres majuscules), `Rate` (nombre > 0 ou vide ; unités de la devise par défaut pour 1 unité), `Updated On` (date-heure de la dernière écriture de la ligne).
- `tb_settings` (clé `Key`, valeur `Value`) : `Tracker_DefaultCurrency`, `Tracker_BudgetCurrency` (paires projet=code), `Tracker_BudgetProject`, `Tracker_BudgetBaselineVersion`, `Tracker_VarianceProjectTotal`, `Tracker_VarianceStatusMonth`, `Tracker_VarianceAlertAmount`, `Tracker_VarianceAlertPercent`.
- Aucune donnée de rapport n'est stockée : tout le Budget Variance est dérivé.

**Lues**

- `tb_projects` : `Project ID`, `Project Number`, `Budget Currency`, marque de suppression.
- `tb_budget_entries` : `Project Number`, `Entry Type` (BASELINE / FORECAST ignoré / ACTUAL), `Baseline Version`, `Amount`, `Period Month` (vide = non daté), `Budget Type`, `Expense Category`, `Activity Key` (PROJET|PIÈCE||TYPE), `Activity ID`, `Transition Key` (PROJET|PIÈCE), `Source Type`, `Source Reference`, `PO Number`.
- `tb_baseline_versions` : `Project Number`, `Version` (0–99 999), `Status`.
- `tb_purchase_orders` : `PO ID`, `PO Number`, `Project Number`, `Supplier Number`, `Currency`, `Status`, `Amount`.
- `tb_po_lines` : `PO ID`, `PO Number`, `Part Number`, `Amount`, `Transition ID`.
- `tb_transition` : `Project Number`, `Part Number`, `Transition ID` (ordre de la table = ordre des PN Levels).
- `tb_activity_types` : `Activity Type Name`, `Activity Type Code`, Default Lead Time (via `Dat_Forecast.DefaultLeadTimeOf`).
- `tb_activities` : `Activity ID`, `Project ID`, `Project Number`, `Part Number`, `Activity Type`, `Status`, `Forecasted Completion Date`, `Lead Time`, `Completed On`, `Spread Mode`, `Currency`, marque de suppression.
- `tb_project_events` (via `Bud_Events`) : événements par **Budget Month**.
- `tb_sourcing.Currency`, `tb_quotes.Currency` : pour le contrôle d'usage d'une devise.

**Valeurs dérivées (non stockées)**

- Par ligne du tableau : BAC, EAC, AC, VAC, ETC ; totaux projet ; réels d'activités annulées ajoutés à l'EAC.
- Indicateurs : % spent, % of EAC spent, VAC % (projet et par budget type).
- Engagements : Committed, Invoiced, Left to invoice, statut par bon et par PN Level ; Open commitments, Available, Left to commit ; Original budget, Approved changes, nombre de révisions.
- Valeur acquise : avancement par activité, fenêtre d'aujourd'hui, fenêtre planifiée, PV, EV, AC to date, AC counted, CV, SV, CPI, SPI, TCPI ; compteurs/notes (activités sans date, baseline non liée, baseline sans mois).
- Variance mensuelle : BAC, Forecast, Actual, écart, jugeable, signalé, nombre d'événements par mois ; totaux non datés.
- Devises : facteur de conversion, devise retenue d'une activité, texte du taux, usage d'une devise.

## 5. Points d'attention pour le portage

- **Propre à Excel (à abandonner ou remplacer)** : feuille protégée par mot de passe, colonne cachée G portant le `PO ID` / « MONTH|yyyy-mm » / le projet du rapport (à remplacer par des identifiants de ligne) ; écriture en un bloc, unions de styles, volets figés « une fois » ; mémoire de session « ouvert tel quel » et tampons de génération des tables (remplacer par un recalcul réactif ou une invalidation de cache) ; reconstruction différée par `OnTime` ; notes de cellule pour les événements (remplacer par infobulle/panneau) ; zone libre à droite du rapport ; plancher de date au 1900-01-01 dans la fenêtre ; arrondi « au pair » de la fonction `Round` (devise d'affichage, rebasage) versus arrondi demi-supérieur de `RoundCents` (valeur acquise, seuils) — choisir une règle d'arrondi unique et documentée.
- **Besoin métier réel (à garder)** : la convention de signe (dépassement négatif, rouge), EAC incluant les réels des activités annulées, cellules VIDES plutôt que 0 quand la donnée manque, totaux tirés des écritures brutes, nommage explicite de ce qui est exclu (activités sans taux, bons en autre devise, activités sans date), jamais de conversion silencieuse, avancement estimé par le temps avec fenêtre planifiée reconstituée depuis les mois de la baseline, seuils d'alerte strictement « au-dessus », mois futurs non jugés, commentaire d'écart = événement de projet.
- **À rendre configurable dans l'application générique** : la hiérarchie de regroupement (PN Level → Budget Type → Expense Category → Activity), la liste des budget types et leur ordre, les statuts « annulé » / « terminé » / « bon fermé », les mesures affichées et leurs formules/formats/couleurs, les seuils et leur opérateur, les plafonds de nommage (10, 15), la méthode d'avancement (temps écoulé aujourd'hui ; prévoir un % saisi ou d'autres méthodes), le défaut du mois de statut, la devise lue pour une valeur vide (USD en dur, alors qu'une devise par défaut configurable existe : incohérence à lever).
- **Hypothèses mono-utilisateur** : le projet, la version, « Show the project total », le mois de statut et la devise d'affichage sont des réglages du CLASSEUR, partagés par tous et par les deux vues (Budget et Variance) ; en multi-utilisateur ils doivent devenir des préférences par utilisateur (ou par vue). Les seuils d'alerte et les devises sont, eux, de vrais paramètres globaux. Un seul éditeur à la fois (lecture seule pour les autres) : les gestes d'écriture sont grisés en lecture seule.
- **Pas d'historique de taux** : une conversion suit le taux du jour ; la baseline fige les montants convertis ; un changement de taux crée un écart VAC/CV sans changement réel. Un portage devrait au minimum dater les taux (`Updated On` existe) ou prévoir des taux par période.
- **Le rapport ne convertit rien** : BASELINE, ACTUAL et bons sont supposés être dans la devise du projet ; un bon dans une autre devise est visible mais hors totaux ; un ACTUAL citant un tel bon est compté tel quel.
- **Surprises** : deux bons de même numéro reçoivent chacun tous les réels citant ce numéro (reste à facturer sous-estimé) ; un réel posé sur le PN Level ou la catégorie d'une activité annulée n'entre ni dans l'EAC ni dans la baseline ; une version choisie inconnue produit un message mais le réglage n'est pas effacé ; USD ne peut jamais être supprimée, même si elle n'est plus la devise par défaut ; la somme des lignes peut différer du PROJECT TOTAL (budget type hors vocabulaire) ; le budget type UNKNOWN a des lignes dans le tableau mais pas de niveau dans les indicateurs ni la valeur acquise ; une écriture avec budget type mais sans catégorie est rangée sous « Project level » même si elle porte un PN Level ; une clé d'activité partagée par plusieurs activités rend l'écriture « non liée » (gagnée comme planifiée) ; la baseline non liée et non datée n'entre ni dans le PV ni dans l'EV ; un changement de Spread Mode depuis la baseline fausse SV/SPI (prendre une révision) ; le compteur « No forecast date » compte toutes les activités vivantes sans date, qu'elles aient ou non une baseline.
- **Désaccords documentation / code relevés** : (1) suppression d'une devise : le code refuse aussi USD (R-VAR-55) ; (2) le README de la fonctionnalité nomme le geste « Back to Matrix », le ruban et le menu disent « Back to Budget » ; (3) l'en-tête de Var_Filters annonce des versions « 1 to 9999 » alors que la lecture accepte jusqu'à 99 999 ; (4) le README dit la feuille « masquée tant qu'elle n'est pas demandée » : en réalité créée à la première ouverture et jamais masquée.

## 6. Non couvert

- `Dat_Forecast.bas` et le calcul/étalement/conversion au centime de la prévision dans `Dom_Forecast.bas` : seuls `TryWindowDays`, `RoundCents`, `CountsInBudget` et `NoRateText` ont été lus ; R-VAR-04, R-VAR-47 et R-VAR-61 reposent sur la documentation et les en-têtes.
- `Dom_Cpm.TryEffectiveLeadTime` (lead time effectif), `Dom_GroupAdjust.EntryLevelKey` (clé `#TOTAL`), `Dom_BudgetAdjust.IsAdjustmentEntry`, `Dom_BudgetTree` (formes de clés, types d'écriture calculés) : non lus.
- `Dom_BudgetFilters.bas`, `Frm_Filters` (messages et validation des champs Project et Baseline Version, `WithoutRowKind`) : non lus hors `VersionText` et `ShownCaption`.
- `Dom_ProjectEvent.bas`, `Bud_Events` (événements de projet, note et indicateur du mois), `Bud_Orders.EditOrder`, `Bud_VarianceCompare` : non lus (hors `MonthIndicator`).
- `Bmx_Filters.bas`, `Bmx_View.bas` (interface de la devise d'affichage du Budget) : seuls les textes de `Bmx_Text.bas` liés à la conversion ont été vus.
- `Set_Settings.bas` : seule la partie des seuils d'alerte a été lue ; `Set_DataUpdates.bas` : seule la mise à jour n° 4.
- `Dom_Rules.bas` : seul `StoredCurrency` et l'en-tête de `CountsInBudgetCurrency` ont été lus (verrou de la Budget Currency : R-VAR-62 d'après la documentation).
- `Dom_Text` (`NumberText`, `TryParseNumber`, `TryParseInput`, `NormalizeCode`), `Dom_Dates`, `Dat_Deleted` : comportement supposé d'après leur usage.
- `docs/manuel/06-sop-budget.md` et `08-rules.md` : seules les parties variance, valeur acquise et devises ont été lues ; les tests (`src/tests`) n'ont pas été consultés.
