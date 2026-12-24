# Planification des dates, baselines, Gantt, Milestones et Agenda (PLN)

## 1. Fonctionnalités

### F-PLN-01 — Update Line > From Selected Date...
- **Déclencheur** : onglet Schedule, groupe `Dates`, menu `Update Line` > `From Selected Date...`, sur la cellule d'une activité (l'ancre = l'activité de la cellule, type de sa colonne).
- **Ce que fait l'utilisateur** : sélectionne une activité datée, lance la commande, lit l'aperçu de toutes les dates qui bougeraient (avec leur ligne : project steps ou projet / PN Level), puis confirme.
- **Résultat** : la date de l'ancre est conservée ; tout le projet de la ligne (ses project steps et tous ses PN Levels) est recalculé à partir d'elle à travers les lead times. Seule la `Forecasted Completion Date` d'activités ouvertes est écrite, en un seul commit. Refusé d'emblée en classeur lecture seule.
- **Sources** : Dom_Cpm.bas, Dom_CpmLevels.bas, Dom_CpmPlan.bas, Dom_CpmAnchors.bas, Dom_CpmGroups.bas (fenêtre et aperçu : Sch_DatesCalc.bas, hors périmètre).

### F-PLN-02 — Update Line > From First Date...
- **Déclencheur** : menu `Update Line` > `From First Date...`, n'importe quelle cellule de la ligne.
- **Ce que fait l'utilisateur** : lance la commande, lit l'aperçu, confirme.
- **Résultat** : tout le projet est recalculé vers l'avant depuis sa première activité ouverte datée (à défaut : `Project Start Date`, à défaut : première activité Completed datée). Chaque activité suit ses prédécesseurs.
- **Sources** : Dom_Cpm.bas (PlanLine, EndsAnchor), Dom_CpmLevels.bas, Dom_CpmAnchors.bas.

### F-PLN-03 — Update Line > From Last Date...
- **Déclencheur** : menu `Update Line` > `From Last Date...`.
- **Ce que fait l'utilisateur** : lance la commande, lit l'aperçu, confirme.
- **Résultat** : mêmes dates que From First Date, toutes les dates ouvertes décalées ensemble du même nombre de jours pour que la plus tardive tombe sur la dernière activité ouverte datée du projet (à défaut : `Project End Date`).
- **Sources** : Dom_Cpm.bas, Dom_CpmLevels.bas (ReachLastDate), Dom_CpmAnchors.bas.

### F-PLN-04 — Update All > From Selected Date...
- **Déclencheur** : menu `Update All` > `From Selected Date...` sur une colonne de type d'activité.
- **Ce que fait l'utilisateur** : choisit la colonne (le type ancre), lance, lit l'aperçu, confirme.
- **Résultat** : pour chaque projet du classeur ayant un Project Number, la date de ce type est conservée et le projet est recalculé à partir d'elle. Les projets ou lignes non calculables sont listés (« libellé : raison ») sans bloquer les autres.
- **Sources** : Dom_Cpm.bas (PlanAll, PlanProject), Dom_CpmLevels.bas.

### F-PLN-05 — Update All > From First Date...
- **Déclencheur** : menu `Update All` > `From First Date...` (remplace l'ancien `Recalculate Dates...`).
- **Ce que fait l'utilisateur** : lance, lit l'aperçu, confirme.
- **Résultat** : chaque projet ayant au moins une activité ouverte est recalculé vers l'avant depuis sa première activité datée, sinon depuis son `Project Start Date`. Un projet sans date de départ est listé dans les exclusions (raison « no date »).
- **Sources** : Dom_Cpm.bas (PlanAll), Dom_CpmAnchors.bas.

### F-PLN-06 — Update All > From Last Date...
- **Déclencheur** : menu `Update All` > `From Last Date...`.
- **Ce que fait l'utilisateur** : lance, lit l'aperçu, confirme.
- **Résultat** : chaque projet est calculé comme From First Date puis décalé pour finir sur sa dernière activité ouverte datée, sinon sur son `Project End Date`.
- **Sources** : Dom_Cpm.bas, Dom_CpmLevels.bas.

### F-PLN-07 — Aperçu, question de confirmation et notes d'un calcul
- **Déclencheur** : toute commande F-PLN-01 à F-PLN-06, et l'étape Dates du guide Getting Started (date posée sur un type puis calcul du projet).
- **Ce que fait l'utilisateur** : lit la phrase de départ (d'où part le calcul), la liste des dates remplacées, les lignes exclues et les notes, puis répond à la question.
- **Résultat** : rien n'est écrit sans accord. La question dit combien de dates changent, à quel(s) niveau(x), sur combien de projets et que le calcul ne peut pas être annulé (sauf dans le guide, où le geste est annulable).
- **Sources** : Dom_Cpm.bas (QuestionText, LevelsSentence, textes d'ancre), Dom_CpmAnchors.bas (notes).

### F-PLN-08 — Chemin critique et marges
- **Déclencheur** : consultation par le Gantt (marque de chemin critique) et par la fenêtre `Dependencies...` de la Schedule.
- **Ce que fait l'utilisateur** : rien de spécifique ; active ou non l'affichage (réglage du Gantt).
- **Résultat** : pour chaque ligne (project steps d'un projet, ou un PN Level), la liste des activités ouvertes dont la marge est nulle ou négative.
- **Sources** : Dom_Cpm.bas (CriticalActivities), Dom_CpmPlan.bas (ComputeFloats), Dom_CpmGroups.bas (CriticalOfKey).

### F-PLN-09 — Recalcul programmatique d'un PN Level ou de tout le classeur
- **Déclencheur** : appel interne `RecalculateTransition(transitionId[, anchorTypeCode])` ou `RecalculateAll([anchorTypeCode])`.
- **Ce que fait l'utilisateur** : rien (API pour d'autres modules).
- **Résultat** : sans ancre = mode From First Date, avec ancre = mode From Selected Date ; `RecalculateAll` renvoie les lignes « libellé: raison » des exclusions.
- **Sources** : Dom_Cpm.bas.

### F-PLN-10 — Take Schedule Baseline... (figer une version de la Schedule d'un projet)
- **Déclencheur** : Home > Data > Projects > `Take Schedule Baseline...` ; clic droit de la Schedule, sous-menu `Baseline` ; bouton `Add` de la liste `Schedule Baselines...` ; clic droit de la feuille Baseline Comparison. Grisé en lecture seule.
- **Ce que fait l'utilisateur** : choisit le projet (liste « numéro - nom » des projets ouverts, précédée de `(All open projects)`), saisit `Version Name`, `Reason` (mémo), `Approved By` (un employé actif de la liste ou un nom tapé). Les trois sont obligatoires.
- **Résultat** : une version numérotée (1, 2, 3... par projet) est ajoutée ; elle fige, pour chaque activité et chaque tâche non supprimée du projet, la date prévue, la date d'achèvement et le statut. Message : « Schedule baseline taken: version N of project P, M activities and tasks frozen. » La Schedule reste modifiable ; la version ne change plus jamais.
- **Sources** : Bsl_Ribbon.bas, Bsl_Data.bas (TakeVersion), Dom_ScheduleBaseline.bas.

### F-PLN-11 — Baseline de tous les projets ouverts en une fois
- **Déclencheur** : `Take Schedule Baseline...` avec le choix `(All open projects)`.
- **Ce que fait l'utilisateur** : saisit une seule fois nom, raison, approbateur ; confirme « Take a Schedule baseline of all N open projects? ... A version can never be changed or deleted. »
- **Résultat** : une version par projet ouvert ayant au moins une activité ; les projets sans activité sont sautés et nommés (cinq premiers). Note : « Schedule baselines taken: N project(s), M activities and tasks frozen. Skipped, no activity: a, b, ... ».
- **Sources** : Bsl_Ribbon.bas, Bsl_Data.bas, Dom_ScheduleBaseline.bas (TakenAllNote).

### F-PLN-12 — Schedule Baselines... (liste des versions d'un projet)
- **Déclencheur** : Home > Data > Projects > `Schedule Baselines...` ; clic droit de la feuille Baseline Comparison.
- **Ce que fait l'utilisateur** : consulte la liste (colonnes Version, Name, Taken On, Taken By, Approved By, Reason, State) ; boutons `Add` (= prendre une version), `Compare...`, `Details...`. Pas de Edit ni de Delete.
- **Résultat** : titre « Project ... - a version never changes ». La colonne State affiche `Intact` ou `Altered`.
- **Sources** : Bsl_Ribbon.bas, Bsl_Data.bas.

### F-PLN-13 — Details... d'une version de baseline
- **Déclencheur** : bouton `Details...` de la liste des versions.
- **Ce que fait l'utilisateur** : lit le texte (copiable).
- **Résultat** : en-tête de la version (nom, date et heure de prise, preneur, approbateur, raison), nombre de lignes figées, « Activity statuses frozen » (décompte par statut, ex. « OPEN 5, COMPLETED 2 », activités seulement), explication de l'état Intact / Altered.
- **Sources** : Bsl_Ribbon.bas, Dom_ScheduleBaseline.bas (StatusCounts).

### F-PLN-14 — Compare Baselines... (choisir deux versions à comparer)
- **Déclencheur** : Home > Data > Projects > `Compare Baselines...` ; clic droit Schedule > `Baseline` ; bouton `Compare...` de la liste (0 ligne sélectionnée = fenêtre de choix, 1 = cette version contre les dates actuelles, 2 = la plus ancienne en A) ; clic droit de la feuille de comparaison.
- **Ce que fait l'utilisateur** : choisit le projet, `Version A` (par défaut la plus récente) et `Version B` (liste des versions plus `Current dates`, choisi par défaut).
- **Résultat** : la feuille `Baseline Comparison` est construite et affichée. Refus « Choose two different versions. » ; si une version est Altered : « A version to compare is Altered: compare anyway? ».
- **Sources** : Bsl_Ribbon.bas, Bsl_Data.bas, Dom_ScheduleBaseline.bas.

### F-PLN-15 — Feuille Baseline Comparison
- **Déclencheur** : résultat de F-PLN-14 ; `Refresh Comparison` (clic droit de la feuille).
- **Ce que fait l'utilisateur** : lit, filtre (AutoFilter), copie ; clic droit : `Refresh Comparison`, `Compare Baselines...`, `Schedule Baselines...`, `Take Schedule Baseline...`, `Copy`.
- **Résultat** : feuille en lecture seule : titre, ligne d'information (projet, côté A, côté B, durée de construction), avertissement rouge si une version est Altered, synthèse (Late activities, Biggest slip, Slips most, End date A / B, End date gap, Added / Removed), puis une ligne par activité et par tâche : Project, PN Level, Activity, Date A, Date B, Gap (days), Added / Removed, Status A, Status B. Le filtre de l'utilisateur est remis après reconstruction sur le même projet. Si une version comparée a disparu : « A version compared no longer exists: Compare Baselines... again. »
- **Sources** : Bsl_View.bas, Dom_ScheduleBaseline.bas.

### F-PLN-16 — Détection d'une version altérée (Intact / Altered)
- **Déclencheur** : automatique à chaque lecture d'une version (liste, détails, comparaison, Gantt).
- **Ce que fait l'utilisateur** : rien ; il est averti.
- **Résultat** : l'empreinte stockée est recalculée sur l'en-tête et les lignes ; si elle diffère, la version est marquée `Altered` (libellé « - Altered », avertissement rouge dans la comparaison, question de confirmation dans le Gantt et la comparaison).
- **Sources** : Dom_ScheduleBaseline.bas (Fingerprint), Bsl_Data.bas.

### F-PLN-17 — Signalement des versions retirées hors de l'outil
- **Déclencheur** : ouverture de la liste des versions quand des lignes figées existent sans ligne de version.
- **Ce que fait l'utilisateur** : lit l'avertissement.
- **Résultat** : les versions dont l'en-tête a disparu sont nommées ; leur numéro n'est jamais réutilisé.
- **Sources** : Bsl_Data.bas (RemovedVersions), Bsl_Ribbon.bas (WarnRemoved).

### F-PLN-18 — Baseline du Budget : Start Revision (ouvrir un brouillon de version)
- **Déclencheur** : Budget > Baseline > `Start Revision` (interface dans le sous-système Budget ; règles ici).
- **Ce que fait l'utilisateur** : choisit l'origine du brouillon : `The forecast of today` ou `Blank: no amount, typed in the Budget`.
- **Résultat** : un brouillon (DRAFT) de numéro « plus haut jamais donné + 1 » est ouvert, soit copie du forecast du jour (une ligne par activité et par mois, par ajustement, le non daté inclus, les réels des activités annulées inclus), soit vide. La version en vigueur reste en vigueur. Refusé si un brouillon est déjà ouvert.
- **Sources** : Dom_Baseline.bas (StartProblem, StartQuestion, SnapshotValues, SnapshotReport), Dom_BaselineEdit.bas (Origins, BlankReport).

### F-PLN-19 — Baseline du Budget : Update Draft from Forecast
- **Déclencheur** : Budget > Baseline > `Update Draft from Forecast`.
- **Ce que fait l'utilisateur** : confirme le remplacement ; la question dit combien de lignes sont remplacées et combien de montants tapés à la main sont perdus (avec leur total).
- **Résultat** : toutes les lignes du brouillon sont reprises du forecast du jour (mises à jour, ajouts, suppressions calculés ligne à ligne). Refusé sans brouillon ouvert.
- **Sources** : Dom_Baseline.bas (UpdateProblem, UpdateQuestion, PlanSnapshot, SnapshotReport).

### F-PLN-20 — Baseline du Budget : Apply Revision / Discard Revision
- **Déclencheur** : Budget > Baseline > `Apply Revision` ou `Discard Revision`.
- **Ce que fait l'utilisateur** : Apply : nomme l'approbateur (obligatoire). Discard : confirme la perte des lignes et des montants tapés.
- **Résultat** : Apply : le brouillon devient CURRENT, l'ancienne CURRENT devient SUPERSEDED, la version approuvée est immuable. Discard : les lignes du brouillon sont supprimées, la version en vigueur n'est pas touchée.
- **Sources** : Dom_Baseline.bas (ApplyProblem, ApproverProblem, DiscardProblem), Dom_BaselineEdit.bas (DiscardQuestion).

### F-PLN-21 — Baseline du Budget : saisie des montants dans le brouillon
- **Déclencheur** : frappe ou collage dans une cellule de mois d'une ligne BASELINE de la feuille Budget ; double-clic sur une cellule BASELINE (message d'aide).
- **Ce que fait l'utilisateur** : tape un montant par mois sur une ligne du brouillon (activité, ligne « Not broken down », montant de catégorie ou de PN Level) ; colle une rangée de mois.
- **Résultat** : seul le brouillon reçoit des montants ; vide = l'entrée du mois est supprimée, 0 = montant explicite ; un collage est tout ou rien. Une version approuvée ou une version choisie à l'affichage est en lecture seule.
- **Sources** : Dom_BaselineEdit.bas.

### F-PLN-22 — Baseline du Budget : Compare Versions
- **Déclencheur** : Budget (ou onglet Variance) > `Compare Versions`.
- **Ce que fait l'utilisateur** : lit le rapport.
- **Résultat** : la dernière version contre la précédente, élément par élément, différences seulement (ADDED, REMOVED, CHANGED), total de l'écart ; texte plafonné à 900 caractères. Moins de deux versions : message explicatif.
- **Sources** : Dom_Baseline.bas (LatestPair, CompareTotals, CompareSummary, NothingToCompareText, NotDatedNote).

### F-PLN-23 — Ouvrir le Gantt Chart
- **Déclencheur** : Home > Navigate > `Gantt Chart`.
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : la feuille `Gantt Chart` est montrée telle qu'elle est ; elle n'est construite qu'à sa première ouverture (si aucun réglage n'existe, la fenêtre Gantt Settings s'ouvre d'abord ; Cancel laisse le Gantt non construit et n'enregistre rien).
- **Sources** : Gnt_View.bas, Gnt_Settings.bas.

### F-PLN-24 — Refresh Gantt
- **Déclencheur** : onglet Gantt > `Refresh Gantt` ; Home > View > Refresh sur le Gantt ; clic droit > `Refresh Gantt`.
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : le Gantt est reconstruit avec les réglages enregistrés, sans question. Si le projet du périmètre n'existe plus : « The project ... chosen for the Gantt chart no longer exists. Choose another one in Gantt > Gantt Settings... ».
- **Sources** : Gnt_View.bas, Gnt_Build.bas, Gnt_Render.bas.

### F-PLN-25 — Gantt Settings...
- **Déclencheur** : onglet Gantt > `Gantt Settings...` ; clic droit > View > `Gantt Settings...`.
- **Ce que fait l'utilisateur** : choisit Scope (`All projects` ou un projet « numéro - nom »), `Time scale` (Weekly, Monthly, Quarterly, Annual), coche : activités closes, chemin critique, les trois niveaux de lignes (projet, part, activité), `Task rows` (offert seulement si les lignes d'activité sont cochées), lignes de stage, `Milestones`. Les libellés exacts des cases autres que `Time scale`, `Task rows` et `Milestones` sont dans le fichier binaire du formulaire et n'ont pas été lus. OK est grisé tant qu'aucun niveau n'est coché ou que la liste ne sélectionne rien.
- **Résultat** : OK enregistre les réglages dans le classeur et reconstruit ; Cancel ne change rien.
- **Sources** : Gnt_Settings.bas, Gnt_Options.cls, Gnt_View.bas (formulaire frm_gantt_settings, hors périmètre).

### F-PLN-26 — Show This Project Only / Show All Projects
- **Déclencheur** : clic droit du Gantt > View.
- **Ce que fait l'utilisateur** : clique sur une ligne puis `Show This Project Only`, ou `Show All Projects`.
- **Résultat** : le périmètre enregistré devient ce projet (seulement si le projet existe dans tb_projects et que le Gantt couvre tous les projets ou n'est pas configuré) ou tous les projets ; le Gantt est reconstruit.
- **Sources** : Gnt_Menu.bas, Gnt_Settings.bas.

### F-PLN-27 — Barres d'activité, jalons et activités sans date
- **Déclencheur** : construction du Gantt avec le niveau Activity.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : une ligne par activité (fermées seulement si demandé) : barre du début (fin moins lead time effectif) à la fin, ou losange de jalon quand aucun lead time n'est lisible, ou aucune marque quand il n'y a pas de date ; couleur selon l'état (normal, proche, en retard, complété, annulé). Colonnes Project, Part, Stage, Item, Status, Start, End.
- **Sources** : Dom_GanttBar.bas (Describe), Gnt_Build.bas, Gnt_Render.bas.

### F-PLN-28 — Lignes de synthèse : projet, part et stage
- **Déclencheur** : niveaux Project / Part / Stage rows cochés.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : une ligne de synthèse par projet, par part, et (option) par stage sous le projet et sous chaque part ; leurs cellules sont colorées de la couleur du stage des activités qu'elles couvrent (le stage le plus avancé gagne quand plusieurs se chevauchent).
- **Sources** : Gnt_Rollup.bas, Gnt_Build.bas, Dom_GanttBar.bas (GroupAt, StageLabel), Gnt_Render.bas.

### F-PLN-29 — Task rows (tâches sous leur activité)
- **Déclencheur** : `Task rows` coché (avec Activity rows).
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : sous chaque activité, une ligne par tâche (un seul niveau, pas de sous-tâche), marquée d'un losange à sa date et colorée comme une activité ; tâches sans date gardées sans marque ; tâches closes seulement si les activités closes sont montrées.
- **Sources** : Gnt_Tasks.bas.

### F-PLN-30 — Marques de Milestones sur le Gantt
- **Déclencheur** : `Milestones` coché et projet suivant un Milestone Template.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : un triangle sur la ligne du projet (Milestone de niveau PROJECT) ou de la part, à la date du Milestone, coloré selon son état ; cadre orange quand une activité requise manque.
- **Sources** : Gnt_Gates.bas, Dom_Gates.bas (GateStates), Dom_GanttBar.bas (GateStateKey, GateSeverity), Gnt_Render.bas, Gnt_Layout.bas.

### F-PLN-31 — Chemin critique sur le Gantt
- **Déclencheur** : chemin critique coché et niveau Activity affiché.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : le nom des activités ouvertes critiques est précédé d'une flèche ; si le catalogue est invalide (boucle), la ligne d'information dit « Critical path not shown: ... ».
- **Sources** : Gnt_Build.bas, Dom_Cpm.bas, Gnt_Render.bas.

### F-PLN-32 — Baseline... (ligne de baseline sous les barres)
- **Déclencheur** : onglet Gantt > `Baseline...` ; clic droit > View > `Baseline...` (projet de la ligne cliquée, sinon du périmètre, sinon demandé).
- **Ce que fait l'utilisateur** : choisit `(none)` ou une version de Schedule baseline du projet.
- **Résultat** : le choix est enregistré par projet ; le Gantt dessine une ligne gris foncé sous les barres des lignes de ce projet, à la position figée ; une note nomme les versions montrées (rouge si l'une est Altered). Sans baseline : « Project X has no Schedule baseline yet: take one first (Home > Data > Projects > Take Schedule Baseline...). »
- **Sources** : Gnt_Baseline.bas, Gnt_BaselineBars.bas, Dom_GanttBaseline.bas, Bsl_Data.bas.

### F-PLN-33 — Échelle de temps et ligne d'aujourd'hui
- **Déclencheur** : construction du Gantt.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : une colonne par semaine, mois, trimestre ou année ; bande supérieure (mois-année ou année) ; aujourd'hui toujours dans la période, marqué d'un trait rouge épais ; au-delà de 520 colonnes l'axe est coupé autour d'aujourd'hui et la ligne d'information le dit.
- **Sources** : Dom_GanttBar.bas (PeriodStart, BuildPeriods, AxisFirstDay, BandLabel, HeaderFormat), Gnt_Render.bas.

### F-PLN-34 — Ligne d'information et légendes du Gantt
- **Déclencheur** : construction du Gantt.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : ligne 2 : périmètre, échelle, activités closes montrées ou non, nombre d'activités et nombre sans date, coupure d'axe, avertissement de chemin critique, date « As of » et horodatage ; ligne 3 : note de baseline ; ligne 4 : légende des états ; ligne 5 : légende des stages dessinés.
- **Sources** : Dom_GanttBar.bas (InfoLine, LegendText), Gnt_Render.bas.

### F-PLN-35 — Double-clic et clic droit sur le Gantt
- **Déclencheur** : double-clic ou clic droit sur une ligne.
- **Ce que fait l'utilisateur** : double-clic = action rapide de la ligne ; clic droit = menu.
- **Résultat** : action rapide : `Edit Activity...` (ligne d'activité), `Edit Project...` (ligne projet), `Edit PN Level...` (ligne de part avec PN Level), sinon `Edit Part...`. Menu : sous-menus Activity (Edit Activity..., Close Activity, Delete Activity...), Task (Add Task..., Tasks of Activity...), PN Level (Edit PN Level..., Suppliers...), Part (Edit Part...), Project (Edit Project..., Open Budget), Documents (Documents..., Quotes...), View (Show This Project Only, Show All Projects, Gantt Settings..., Baseline...), Lists (All Projects..., All Parts..., All PN Levels..., All Activities...), puis Refresh Gantt, Copy, Undo. Hors d'une ligne : View, Lists, Refresh, Copy seulement. Après un geste qui enregistre, le Gantt n'est pas redessiné : « Saved. The Gantt chart is not redrawn by itself: use Refresh Gantt to see the change. » (sauf Delete Activity, qui redessine).
- **Sources** : Gnt_Menu.bas, Gnt_View.bas.

### F-PLN-36 — Gantt en lecture seule
- **Déclencheur** : frappe forcée dans la feuille.
- **Ce que fait l'utilisateur** : rien d'autorisé.
- **Résultat** : la saisie est refusée (« The Gantt chart is read-only: nothing typed here is saved. Change the dates in the Schedule or in the activity's form, then Refresh Gantt. ») et le Gantt est redessiné depuis les réglages (ou vidé si les réglages ou le projet n'existent plus).
- **Sources** : Gnt_View.bas.

### F-PLN-37 — Ouvrir la feuille Milestones
- **Déclencheur** : Home > Navigate > `Milestones`.
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : la feuille est montrée telle quelle, construite seulement la première fois.
- **Sources** : Gat_Ribbon.bas, Gat_View.bas.

### F-PLN-38 — Refresh Milestones
- **Déclencheur** : Home > View > Refresh sur la feuille ; clic droit > `Refresh Milestones` ; reconstruction silencieuse après un enregistrement ailleurs (`Gat_Refresh`).
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : la feuille est recalculée et redessinée ; le filtre AutoFilter de l'utilisateur est remis.
- **Sources** : Gat_View.bas, Gat_Data.bas.

### F-PLN-39 — Liste des Milestones de tous les projets
- **Déclencheur** : construction de la feuille.
- **Ce que fait l'utilisateur** : lit, filtre par les flèches d'en-tête.
- **Résultat** : une ligne par Milestone de projet et une par part pour un Milestone de part (même pour une part sans activité), triées les plus en retard d'abord. Colonnes : Project, Milestone, Part, Milestone Date, State, Required Closed (« fermés/total »), Missing (nombre), Missing Types (noms), Cancelled Without Justification (noms), Days Late. La cellule State est colorée selon l'état. Ligne d'information : « N Milestone(s) | P project(s) | As of date | Built in x.xx s » ; sans aucun Milestone : « No Milestone: no project follows a Milestone template. »
- **Sources** : Gat_View.bas, Dom_Gates.bas (EvaluateProjectRows, SortRows), Gat_Data.bas.

### F-PLN-40 — Compteurs de la feuille Milestones
- **Déclencheur** : construction de la feuille.
- **Ce que fait l'utilisateur** : lit la ligne 5 (lecture seule).
- **Résultat** : cinq compteurs sur les Milestones du projet filtré (tous les projets si aucun) : Late, Due in 4 weeks, Missing required, Cancelled without justification, Done. La ligne 4 dit le filtre en vigueur : « Show: Late | Project: All | 12 of 45 Milestone(s) ».
- **Sources** : Gat_View.bas, Dom_Gates.bas (CountState, CountDistinct), Dom_ViewFilters.bas (dépendance).

### F-PLN-41 — Milestone Filters...
- **Déclencheur** : onglet Milestones > View > `Milestone Filters...` ; clic droit > View ; clic droit des lignes 4-5.
- **Ce que fait l'utilisateur** : choisit `Show` (All Milestones, Late, Due in 4 Weeks, Missing Required, Cancelled Without Justification, Done) et `Project` (projet vivant « NUMBER - Name », vide = tous).
- **Résultat** : les filtres sont enregistrés avec le classeur et la feuille ne dessine que les lignes retenues. Un choix invalide est refusé (« Choose what the Milestones sheet shows from the list. ») et la fenêtre revient. Cancel ne change rien.
- **Sources** : Gat_Filters.bas, Gat_Ribbon.bas, Dom_ViewFilters.bas (dépendance).

### F-PLN-42 — Filtres rapides du clic droit (View)
- **Déclencheur** : clic droit d'une ligne de Milestone > View > Late / Due in 4 Weeks / Missing Required / Cancelled Without Justification / Done / Show All Milestones.
- **Ce que fait l'utilisateur** : clique ; l'entrée du filtre en vigueur est cochée.
- **Résultat** : le filtre Show est écrit ; re-choisir le filtre en vigueur revient à All ; `Show All Milestones` efface aussi le filtre Project et les flèches de l'en-tête.
- **Sources** : Gat_Menu.bas, Gat_Filters.bas.

### F-PLN-43 — Milestone Detail...
- **Déclencheur** : double-clic d'une ligne de Milestone ; clic droit > `Milestone Detail...`.
- **Ce que fait l'utilisateur** : lit la fenêtre de rapport (OK, Copy text).
- **Résultat** : « Project: X », nom du Milestone (et part), état, date, « (N day(s) late) », puis « Required activities: » avec l'état de chaque type requis (Closed, Open, Open, due after the Milestone, Cancelled without justification, Missing) ou « (none) ». Après OK, si des types manquants sont créables, la question Add Missing est posée.
- **Sources** : Gat_Detail.bas, Dom_Gates.bas (RequiredStateOf).

### F-PLN-44 — Add Missing Activities...
- **Déclencheur** : clic droit > Activity > `Add Missing Activities...` (actif si Missing > 0, grisé en lecture seule) ; ou après Milestone Detail.
- **Ce que fait l'utilisateur** : confirme « Add Missing: create the N missing activity(ies) of <Milestone>, open and without date? ».
- **Résultat** : une activité par type encore manquant, actif et du bon niveau, créée à la portée du Milestone (le projet, ou le PN Level du projet et de la part), ouverte, sans date, statut par défaut du type ; les doublons sont sautés ; la feuille est reconstruite et la Schedule redessinée. Rapport « N activity(ies) created. » plus la liste des refus.
- **Sources** : Gat_Detail.bas (création par Sch_Activities.CreateActivity, hors périmètre).

### F-PLN-45 — Check Milestone Template...
- **Déclencheur** : File > Tracker > More Commands > `Check Milestone Template...` ; clic droit Milestones > Project.
- **Ce que fait l'utilisateur** : sélectionne une ligne d'un projet (Schedule, feuille Milestones ou liste avec une colonne Project Number), lance.
- **Résultat** : fenêtre « Project: X - nom / Milestone template: nom » et le nombre d'activités requises manquantes avec le modèle du projet. Rien n'est écrit. Refus si aucune ligne de projet, si le projet n'a pas de modèle ou si le modèle n'est pas dans la liste.
- **Sources** : Gat_Detail.bas (CheckTemplateDialog), Gat_Data.bas (MissingCountWithTemplate).

### F-PLN-46 — Annonce au choix d'un Milestone Template dans la fiche projet
- **Déclencheur** : choix d'un modèle dans la fiche projet (appel `Gat_AnnounceTemplate`).
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : « With this Milestone template, N required activities are missing. Nothing is blocked: the Milestones sheet lists them. » ; si rien ne manque, simple note en barre d'état. Vide ou `(none)` n'annonce rien.
- **Sources** : Gat_Detail.bas, Dom_Gates.bas (MissingAnnouncement).

### F-PLN-47 — Clic droit de la feuille Milestones (autres entrées)
- **Déclencheur** : clic droit d'une ligne de Milestone.
- **Ce que fait l'utilisateur** : Part > `Edit Part...` ; Project > `Edit Project...`, `Open Budget`, `Check Milestone Template...` ; Documents > `Documents...` ; `Refresh Milestones` ; `Copy`.
- **Résultat** : les fiches s'ouvrent sur l'enregistrement de la ligne ; la feuille est reconstruite après un enregistrement. Les entrées sont grisées quand la ligne n'a pas de part ou de projet connu.
- **Sources** : Gat_Menu.bas.

### F-PLN-48 — État d'un Milestone à la demande (API)
- **Déclencheur** : appel `GateState(projectId, gateId, partId)` ou `GateStates(...)` (le Gantt).
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : l'un des six états, ou vide si le projet ne suit pas un modèle contenant ce Milestone. Accepte un Project ID ou un numéro de projet, un Part ID ou un numéro de part.
- **Sources** : Dom_Gates.bas, Gat_Data.bas.

### F-PLN-49 — Ouvrir l'Agenda
- **Déclencheur** : Home > Navigate > `Agenda`.
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : la page est montrée telle quelle, construite seulement à sa première ouverture. Aucun rappel à l'ouverture du classeur.
- **Sources** : Agd_Ribbon.bas, Agd_View.bas, docs/manuel/05-sop-agenda.md.

### F-PLN-50 — Refresh Agenda
- **Déclencheur** : Home > View > `Refresh Agenda` ; clic droit > `Refresh Agenda` ; reconstruction silencieuse après un geste qui enregistre.
- **Ce que fait l'utilisateur** : clique (à refaire après minuit et après des changements).
- **Résultat** : la page est recalculée pour aujourd'hui et redessinée.
- **Sources** : Agd_View.bas, Agd_Data.bas, Dom_Agenda.bas.

### F-PLN-51 — Page de l'Agenda : bloc Overdue puis un bloc par semaine
- **Déclencheur** : construction de la page.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : bloc `-- Overdue --` (tout ce qui est en retard, quel que soit l'âge) puis un bloc `-- Week of yyyy-mm-dd --` par semaine (lundi), chacun avec sa ligne d'en-tête ; une ligne par activité en gras suivie de ses tâches ouvertes indentées ; colonnes Activity, Task, Due date, Start by, Next action, Status, Flag, Comments ; Due date et Next action en rouge si passées, en jaune dans les 14 jours ; lignes bloquées en italique et préfixées `[BLOCKED] `. Page vide : « Nothing overdue, and nothing due in the window. »
- **Sources** : Agd_View.bas, Dom_Agenda.bas.

### F-PLN-52 — Agenda Filters... (Weeks shown)
- **Déclencheur** : onglet Agenda > View > `Agenda Filters...` ; clic droit > `Agenda Filters...`.
- **Ce que fait l'utilisateur** : tape « Weeks shown (1 to 26; empty = 4) ».
- **Résultat** : le nombre de semaines est enregistré avec le classeur et la page redessinée une fois ; ligne 4 : « Weeks shown: N ». Hors bornes : « Type a whole number of weeks between 1 and 26. » et la fenêtre revient.
- **Sources** : Agd_Filters.bas, Dom_ViewFilters.bas (dépendance), Dom_Agenda.bas.

### F-PLN-53 — Commentaires tapés dans l'Agenda
- **Déclencheur** : frappe, collage ou suppression dans la cellule Comments (encadrée) d'une ligne.
- **Ce que fait l'utilisateur** : tape le commentaire.
- **Résultat** : écrit dans l'activité ou la tâche (`Comments`, `Updated On`), une entrée d'annulation, un commit, barre d'état « Comment saved. », page non reconstruite. Lecture seule, valeur d'erreur, enregistrement disparu ou commentaire modifié ailleurs depuis la construction : rien n'est écrit pour ces lignes, la page est reconstruite et l'utilisateur est prévenu.
- **Sources** : Agd_View.bas (SaveComments), Agd_Data.bas (WriteComments).

### F-PLN-54 — Double-clic d'une ligne de l'Agenda
- **Déclencheur** : double-clic hors de la colonne Comments.
- **Ce que fait l'utilisateur** : modifie la fiche activité ou la fiche tâche.
- **Résultat** : la fiche s'ouvre en édition ; si elle enregistre, la page est reconstruite ; une entrée d'annulation « Edit Activity » ou « Edit Task ».
- **Sources** : Agd_View.bas, Agd_Actions.bas (OpenDetail).

### F-PLN-55 — Postpone Follow-up...
- **Déclencheur** : clic droit d'une ligne > `Postpone Follow-up...` (grisé en lecture seule) ; équivalent : champ « Next follow-up (does not change dates) » de la fiche activité.
- **Ce que fait l'utilisateur** : choisit une date dans le calendrier (titre « Review this on », ouvert sur le report en cours, sinon sur la date de classement) ; `Clear` annule le report ; `Cancel` ne fait rien ; répond aux avertissements éventuels.
- **Résultat** : `Postponed Until` est écrit sur l'activité ou la tâche ; la ligne est classée à cette date et quitte Overdue ; aucune date de planification n'est touchée.
- **Sources** : Agd_Actions.bas (Postpone), Agd_Data.bas (PostponeTarget, WritePostponement), Dom_Agenda.bas (PostponementWarnings).

### F-PLN-56 — Show in Schedule
- **Déclencheur** : clic droit d'une ligne > `Show in Schedule`.
- **Ce que fait l'utilisateur** : clique.
- **Résultat** : la Project Schedule (activité de projet) ou la PN Level Schedule est affichée, redessinée si périmée, et la cellule de l'activité (de la tâche en mode Tasks) est sélectionnée ; avertissement si elle est filtrée, masquée ou absente.
- **Sources** : Agd_Menu.bas (appel Smx_ShowActivity, hors périmètre), docs/manuel/05-sop-agenda.md.

### F-PLN-57 — Clic droit d'une ligne de l'Agenda (autres entrées)
- **Déclencheur** : clic droit d'une ligne d'activité ou de tâche.
- **Ce que fait l'utilisateur** : action rapide `Edit Activity...` (ligne d'activité) ou `Edit Task...` (ligne de tâche) ; sous-menus Activity (Edit Activity..., Close Activity), Task (Edit Task..., Add Task..., Tasks of Activity...), PN Level (Edit PN Level...), Project (Edit Project...) ; `Agenda Filters...`, `Refresh Agenda`, `Copy`, Undo.
- **Résultat** : la page est reconstruite quand un geste a enregistré. Grisé si non applicable ; en lecture seule une ligne « Read-only: ... » explique.
- **Sources** : Agd_Menu.bas.

### F-PLN-58 — Ligne d'information de l'Agenda
- **Déclencheur** : construction de la page.
- **Ce que fait l'utilisateur** : lit.
- **Résultat** : « Generated yyyy-mm-dd hh:mm -- N activities late, of which M blocked (ou nothing late) -- everything overdue, plus the next H days -- G activities shown -- U without a date, to be dated in the Schedule -- task module not installed ».
- **Sources** : Dom_Agenda.bas (InfoLine).

## 2. Règles et logique métier

### R-PLN-01 — Réseau de dépendances entre types d'activité
Le réseau est défini au niveau du catalogue des types (`tb_activity_types`), pas activité par activité. Les types sont lus dans l'ordre `Sort Order` puis nom. Chaque type porte `Predecessors` : codes d'autres types séparés par « ; » (la virgule est aussi lue). On référence le code, pas le nom ; un code inconnu est ignoré. Tous les liens sont de type fin-à-début (finish-to-start), sans décalage (pas de lag). L'ordre de calcul est un tri topologique de Kahn amorcé dans l'ordre des colonnes. Si AUCUN type ne porte de prédécesseur, le réseau est la chaîne de l'ordre des colonnes : chaque type suit le précédent, sauf ceux cochés `Parallel With Previous`, qui partagent les prédécesseurs du précédent. Une boucle dans le catalogue rend le réseau invalide (pas de calcul, pas de chemin critique).
**Sources** : Dom_TypeGraph.bas (en-tête, dépendance) ; Dom_CpmGroups.bas : lecture du catalogue ; Dom_Cpm.bas : StartCalculation.

### R-PLN-02 — Prédécesseurs propres à une activité
Une activité peut porter son propre texte `Predecessors` (`tb_activities.Predecessors`). Dans une ligne de calcul, le premier texte propre rencontré pour un type remplace celui du type. Un PN Level prend aussi le texte propre des project steps de la ligne projet de son projet pour les types qu'il ne porte pas lui-même. Les lignes ayant exactement les mêmes textes propres partagent le même réseau. Si les prédécesseurs propres forment une boucle, la ligne a un problème : « The own predecessors of its activities make a loop (activities with predecessors of their own: <noms>). <boucle> ».
**Sources** : Dom_CpmGroups.bas : LineInputs, réseau propre ; Dom_Cpm.bas : GroupLoopMessage.

### R-PLN-03 — Lignes de calcul : project steps et PN Levels
Un projet se calcule sur deux niveaux. Une « ligne » est soit la ligne des project steps du projet (clé `PROJET|`), soit un PN Level (clé `PROJET|PART`). La clé normalise chaque code (majuscules, sans espaces). Les projets sont pris dans l'ordre de `tb_activities` ; dans un projet la ligne `PROJET|` vient en premier, puis chaque PN Level dans l'ordre de lecture. Libellé d'une ligne : « PROJECT / PART ». Un type dont `Level` = `PROJECT` est un project step ; tout autre niveau appartient aux PN Levels.
**Sources** : Dom_Cpm.bas : GroupKey ; Dom_CpmGroups.bas : lignes, LineLabel.

### R-PLN-04 — Quelle activité compte, et quand un nœud est « présent »
Dans une ligne, la date stockée d'un type est : la `Forecasted Completion Date` de son activité ouverte ; à défaut la date de clôture de son activité Completed (`Completed On`, sinon la date prévue). Entre plusieurs activités d'un type : l'ouverte d'abord, puis la date la plus tardive. Ne comptent jamais : les activités Cancelled, les supprimées (`Deleted On`), celles d'un type inconnu du catalogue, celles « gardées par un changement de niveau » (lues sur `Status` + `Comments`). Un nœud est PRÉSENT quand la ligne porte une activité OUVERTE d'un type ACTIF (l'ancre compte quel que soit l'état actif de son type). Tout autre nœud est TRAVERSÉ : durée zéro, jamais daté ni écrit, il transmet seulement la date de ses prédécesseurs. Les activités Completed et Cancelled ne bougent jamais.
**Sources** : Dom_CpmGroups.bas : LineInputs ; Dom_CpmPlan.bas : StandsForType ; Dom_Cpm.bas (en-tête).

### R-PLN-05 — Lead time (durée) d'une activité
Le lead time est la durée de l'activité en jours calendaires : elle finit à sa `Forecasted Completion Date` et commence `lead time` jours avant. Valeur acceptée : entier de 0 à 36500 ; non entier, négatif ou vide = illisible. Lead time effectif = le `Lead Time` propre de l'activité s'il se lit (0 est une vraie valeur), sinon le `Default Lead Time` de son type, sinon aucun. Messages : « '<type>' has no lead time, and its activity type has no Default Lead Time. » ; « '<type>' has no lead time of its own, and the Default Lead Time of its activity type is unusable: <valeur>. » ; « '<type>' has an unusable lead time: <valeur>. » Un lead time illisible sur un nœud à dater fait échouer le calcul de sa ligne. Un décalage qui sort de la plage des dates valides : « The lead time of '<libellé>' pushes the schedule outside the range of valid dates. »
**Sources** : Dom_Cpm.bas : ParseLeadTime, TryEffectiveLeadTime, LeadTimeProblem ; Dom_CpmGroups.bas : ReadLeadTime ; Dom_CpmPlan.bas : ShiftStep.

### R-PLN-06 — Calendrier : jours calendaires, pas de calendrier ouvré, pas de lag
Toutes les dates sont des jours entiers. Il n'existe ni calendrier de jours ouvrés, ni jours fériés, ni décalage (lag ou lead) sur un lien, ni autre type de lien que fin-à-début, ni contrainte de date (au plus tôt, au plus tard) autre que les dates tenues décrites en R-PLN-12. Passe avant : une étape finit `lead time` jours après la fin la plus TARDIVE de ses prédécesseurs. Passe arrière : une étape finit au plus tard quand son PREMIER successeur commence.
**Sources** : Dom_Cpm.bas (en-tête) ; Dom_CpmPlan.bas.

### R-PLN-07 — Problèmes qui excluent une ligne du calcul
Une ligne n'est pas calculée (et apparaît dans les exclusions avec sa raison) quand : deux activités ouvertes partagent le même type (« Two activities share the type '<t>'. The order between them is undefined. ») ; ses prédécesseurs propres font une boucle (R-PLN-02) ; un lead time nécessaire est illisible ; l'ancre choisie est ouverte mais sans date (« '<nom>' has no forecasted completion date to start from. »). Types d'exclusion : LINE (1), NO_DATE (2), LOOP (3).
**Sources** : Dom_CpmGroups.bas : LineInputs ; Dom_Cpm.bas : constantes CPM_SKIP_* ; Dom_CpmLevels.bas.

### R-PLN-08 — Passe avant d'une ligne (PlanForward)
Pour chaque nœud dans l'ordre topologique : base = fin la plus tardive parmi ses prédécesseurs qui ont une fin.
1. Nœud à date FIXÉE (imposée par l'autre niveau ou par une activité Completed) : il finit à sa date fixée ; s'il n'est pas « tenu » et que la base est plus tardive, il finit à la base.
2. Nœud présent : (a) si la base est connue et que le nœud est atteint depuis un point de départ (ou que le calcul n'est pas restreint), fin = base + durée ; (b) sinon, règle de l'orpheline (R-PLN-16) : si une date d'orpheline existe, que le nœud n'a aucun prédécesseur et n'est pas bloqué, fin = date d'orpheline + durée ; (c) sinon, s'il a déjà une date, il la garde ; (d) sinon, si une borne de départ existe, fin = borne + durée.
3. Nœud absent : fin = base (durée zéro) si elle est connue.
La propagation « atteint » s'arrête à travers un nœud tenu. Dans le cas (a), un lead time illisible fait échouer toute la ligne. Les nœuds présents restés sans fin sont comptés « sans date ».
**Sources** : Dom_CpmPlan.bas : PlanForward, FixedEndOf.

### R-PLN-09 — Passe arrière au plus tard (PlanLate)
Dans l'ordre topologique inverse : un nœud ouvert daté finit à sa date ; sinon à son échéance si elle est donnée ; sinon au minimum des débuts au plus tard de ses successeurs. Début au plus tard = fin au plus tard - durée. Un lead time illisible « empoisonne » ses prédécesseurs (ils ne reçoivent pas de date au plus tard par lui). Cette passe sert à From First Date pour dater au plus tard les activités sans date qui précèdent une activité datée.
**Sources** : Dom_CpmPlan.bas : PlanLate ; Dom_CpmAnchors.bas : BackwardDates.

### R-PLN-10 — Calcul ancré : amont de l'ancre (PlanAnchored)
L'ancre garde sa date connue. Pour ses ancêtres :
0. Les nœuds situés avant un nœud de coupure non stable gardent leur date et sortent des ancêtres (R-PLN-17).
1. Dates au plus tard depuis l'ancre : fin au plus tard de l'ancre = sa date ; fin au plus tard d'un prédécesseur = minimum, sur ses successeurs, de (fin au plus tard du successeur - durée du successeur).
2. Les branches démarrent ensemble : début de branche = le plus tôt des (fin au plus tard - durée) parmi les ancêtres sans prédécesseur ; puis chaque ancêtre est placé au plus tôt = max(fins de ses prédécesseurs, ou début de branche) + durée, plafonné à sa fin au plus tard. Un ancêtre fixé finit à sa date fixée ; un nœud de coupure sans date finit à sa fin au plus tard ; à défaut, fin au plus tard.
Un ancêtre présent impossible à dater : « '<type>' cannot be dated from the anchor. » (ou la raison en attente, par exemple un lead time illisible).
**Sources** : Dom_CpmPlan.bas : PlanAnchored, AncestorsCutOff.

### R-PLN-11 — Calcul ancré : aval de l'ancre (PlanDownstream)
Pour les nœuds qui ne sont pas ancêtres de l'ancre : un nœud est « lié » s'il a un prédécesseur lié (l'ancre l'est). Lié avec un prédécesseur daté : fin = base + durée. Lié, présent, sans prédécesseur daté : reste sans date avec sa raison. Non lié et présent : règle de l'orpheline (R-PLN-16) si elle s'applique, sinon il garde sa propre date, sinon base.
**Sources** : Dom_CpmPlan.bas : PlanDownstream.

### R-PLN-12 — Échanges de dates entre les deux niveaux (rondes)
Les deux niveaux se datent l'un l'autre :
- Dans un PN Level, un type dont il ne porte aucune activité ouverte prend comme date FIXÉE le project step de ce type : s'il est ouvert, sa date planifiée dans le même calcul, sinon sa date stockée ; s'il est Completed, il est TENU à sa date.
- Dans la ligne projet, un type sans activité ouverte prend la date la PLUS TARDIVE de ce type parmi les PN Levels ; elle est TENUE quand toutes les dates comptées sont des dates Completed. Un PN Level sans date pour ce type n'est pas compté (note « Not counted in the latest '<type>': <ligne> (no date). »).
- Une activité Completed datée est toujours tenue. Date tenue d'un nœud = max(date tenue de l'autre niveau, propre date Completed) ; date fixée = date tenue si elle existe, sinon date de l'autre niveau.
Chaque ronde : la ligne projet est calculée à partir des PN Levels de la ronde précédente, puis chaque PN Level à partir de la ligne projet de cette ronde. Une ligne n'est recalculée que si ses entrées (dates fixées, tenues, points de départ, date d'orpheline) ont changé. Arrêt quand une ronde (à partir de la deuxième) ne change aucun plan. Maximum n + 2 rondes (n = nombre de nœuds) ; au-delà, refus : « The project steps and the PN Levels of <p> date each other in a loop (still moving: A, B, ...). No date of this project was calculated. » (cinq types au plus, puis « , ... »). Une boucle de couplage entre niveaux est aussi cherchée avant les rondes.
**Sources** : Dom_CpmLevels.bas : rondes, LevelLoop ; Dom_CpmPlan.bas : HeldDateOf, FixedDateOf ; Dom_CpmAnchors.bas : LatestOfLevels, MovingText, CyclePath.

### R-PLN-13 — Mode From Selected Date : ancre, lignes ancrées, refus
- Lancé depuis la ligne des project steps : chaque ligne du projet qui porte ce type est ancrée dessus. Lancé depuis un PN Level : seule cette ligne est ancrée. Update All et le guide : toutes les lignes portant le type sont ancrées.
- Une ligne dont l'ancre est ouverte ET datée est ANCRÉE (R-PLN-10, R-PLN-11). Ancre ouverte sans date : la ligne n'est pas calculée.
- Les autres lignes ne bougent qu'à partir de « points de départ » : les nœuds fixés dont la date diffère de la date stockée, et le nœud de l'ancre dans une ligne de l'AUTRE niveau.
- Si aucune ligne n'est ancrée et que le project step de ce type est Completed avec une date, cette date (conservée) fait partir les deux niveaux ; texte : « Start: <nom> of <libellé>, completed on <date ISO> (kept). ». Un PN Level dont l'ancre est Completed et datée fait partir lui-même et la ligne projet.
- Refus : « The PN Level '<id>' does not exist. » ; « This PN Level carries no activity. » ; « This PN Level has no active activity left to schedule. » ; « '<nom>' is completed without a date (no Completed On, no forecast): no date to start from. » ; « No active '<nom>' activity to start from. » ; « '<nom>' has no forecasted completion date to start from. » ; « '<nom>' is completed: no open activity to start from. » ; « no dated '<nom>' activity to start from. » ; « no dated activity to start from. » ; « The project '<id>' does not exist. » ; « The activity catalogue is empty: nothing can be dated. » ; « '<code>' is not in Activity Types: no other step is linked to it. »
**Sources** : Dom_Cpm.bas : PlanLine, PlanProject, StartCalculation ; Dom_CpmLevels.bas ; Dom_CpmAnchors.bas : StartNodes.

### R-PLN-14 — Mode From First Date
Ancre du projet = sa première activité ouverte datée (R-PLN-18). Toutes les lignes sont calculées en passe avant (R-PLN-08). Une activité ouverte sans date et sans prédécesseur daté démarre à S = le début le plus tôt d'une activité ouverte datée, abaissé par les débuts au plus tard des activités sans date qui précèdent une activité datée (passe arrière R-PLN-09, par rondes entre niveaux, maximum n + 2) ; à défaut, à la borne de départ. Sans activité ouverte datée : départ au `Project Start Date` (« Forward from the Project Start Date of <p>: <date>. »), à défaut à la plus ancienne date Completed (« Forward from the first completed activity of <p>: <date>. »), à défaut refus « <p> has no dated activity and no Project Start Date: no date to calculate from. ». Texte d'ancre : « Forward from the first date: <nom> of <libellé> on <date>. Every activity follows its predecessors; one without a date and without a dated predecessor starts with the project, one without any predecessor when the first activity of the project ends. »
**Sources** : Dom_Cpm.bas : EndsAnchor ; Dom_CpmLevels.bas ; Dom_CpmAnchors.bas : BackwardDates, FirstStart, EarliestCompleted.

### R-PLN-15 — Mode From Last Date
Date cible D = date de la dernière activité ouverte datée du projet, à défaut `Project End Date` (« To the Project End Date... »), à défaut refus « ... no open dated activity and no Project End Date ». On exécute la passe avant de From First Date (borne de départ = `Project Start Date`, sinon plus ancienne date Completed), puis on décale toutes les dates ouvertes du même nombre de jours (les Completed restent tenues) pour que la date ouverte la plus tardive tombe sur D : décalage = D - fin obtenue, répété au plus 15 passes ; si la fin ne bouge pas, on avance du pas restant vers la fin déplacée. Si D est inatteignable (des activités Completed fixent la fin) : on garde les dates de From First Date avec la note « The last date, <date>, cannot be reached: completed activities set the end of the project (<date>); the dates are those of From First Date. » ; si en plus il n'y a ni ancre ni borne de départ : refus « the last date, <date>, cannot be reached, and there is no dated activity and no Project Start Date to calculate From First Date from. ». Texte d'ancre : « To the last date: <nom> of <libellé> on <date>. The dates of From First Date, moved together so that the latest open activity lands on it. »
**Sources** : Dom_CpmLevels.bas : ReachLastDate (MAX_PASSES = 15) ; Dom_CpmAnchors.bas : OpenEnd, MovedEnd ; Dom_Cpm.bas : EndsAnchor.

### R-PLN-16 — Règle de l'orpheline (activité sans prédécesseur)
Une activité ouverte qui n'a AUCUN prédécesseur dans sa ligne finit `lead time` jours après F, la « première activité » : le nœud le plus bas (ordre du réseau) de la ligne projet, ouvert ou Completed daté ; à défaut, celui de son propre PN Level. Une ancre d'un type inactif n'est jamais la première activité. Une activité sans prédécesseur qui MÈNE à F (F ou un de ses ancêtres) est bloquée : elle ne suit pas F (note « '<X>' has no predecessor but leads to the first activity '<F>': it does not follow it. »). En mode From Selected Date, la règle ne s'applique que si F est l'ancre, le départ Completed, ou si F bouge. Notes : « N activity(ies) with no predecessor start when the first activity '<F>' ends. » ; « ... when the first activity of their PN Level ends. »
**Sources** : Dom_CpmLevels.bas ; Dom_CpmAnchors.bas : FirstNode, FirstNodes ; Dom_CpmPlan.bas.

### R-PLN-17 — Coupures dans une ligne ancrée
Une ligne ancrée coupe les liens entrant dans tout type que l'autre niveau porte (ouvert ou daté) et qu'elle ne porte pas ouvert : ce nœud est une coupure. Les nœuds en amont d'une coupure non stable gardent leur date et ne sont pas recalculés depuis l'ancre. Notes : « N project step(s) before '<ancre>' were not recalculated: PN Level activities stand between them and it. » ; « ...: a completed project step stands between them and it. » ; « N date(s) of <ligne> end after a completed activity that follows them: its completion date is kept. »
**Sources** : Dom_CpmLevels.bas ; Dom_CpmPlan.bas : AncestorsCutOff, EndsAfterHeld.

### R-PLN-18 — Choix de l'ancre d'un projet et bornes du projet
Candidates : activités ouvertes, datées, d'une ligne sans problème. From First Date : la plus petite date ; égalité : le nœud le plus bas, puis le rang de ligne le plus bas (project steps d'abord, puis les PN Levels dans l'ordre). From Last Date : la plus grande date ; égalité : le nœud le plus haut. Bornes : colonnes `Project Start date (Handoff de WATS)` et `Project End Date` de `tb_projects`.
**Sources** : Dom_CpmAnchors.bas : AnchorOfProject, PickAnchor ; Dom_CpmGroups.bas : ProjectBound.

### R-PLN-19 — Ce qu'un calcul écrit
Un plan ne contient que des dates qui CHANGENT sur des activités OUVERTES : jamais la date de l'ancre, jamais une date égale à la date stockée (comparaison au jour entier), jamais un nœud traversé, jamais une activité Completed ou Cancelled. Chaque mise à jour porte : Activity ID, Project Number, Part Number, nom du type, ancienne date, nouvelle date. L'écriture pose `Forecasted Completion Date` et un seul horodatage `Updated On` pour tout le lot, en un commit. Aucune autre colonne (statut, lead time, Completed On, Postponed Until) n'est modifiée.
**Sources** : Dom_Cpm.bas : ApplyUpdates ; Dom_CpmGroups.bas : WriteUpdates ; Dom_CpmPlan.bas : EffectiveDates.

### R-PLN-20 — Portée Update Line et Update All
Update Line calcule toujours le PROJET ENTIER de la ligne active (project steps et tous les PN Levels). Update All parcourt chaque projet ayant un Project Number ; en modes First et Last, seulement les projets ayant au moins une activité ouverte. Un projet ou une ligne en échec est ajouté aux exclusions (libellé, raison, type) sans arrêter les autres ; un projet dont les niveaux bouclent n'a aucune date calculée.
**Sources** : Dom_Cpm.bas : PlanLine, PlanAll.

### R-PLN-21 — Texte de la question de confirmation
« <N> forecast date(s) will be replaced. » + phrase des niveaux : « Both levels change: X project step date(s) and Y date(s) in Z PN Level(s). » ou « X project step date(s) change; no PN Level date changes. » ou « Y date(s) change in Z PN Level(s); no project step date changes. » + (si plusieurs projets) « Across N project(s). » + « This calculation cannot be undone. » (omis quand le geste est annulable) + « Continue? ».
**Sources** : Dom_Cpm.bas : QuestionText, LevelsSentence.

### R-PLN-22 — Notes informatives d'un calcul
En plus des notes déjà citées : « N start(s) kept their own date: no dated activity precedes them. » ; « N open activity(ies) stay without a date. » ; « N calculated date(s) are earlier than today. » (un calcul peut produire des dates passées, il n'est pas refusé).
**Sources** : Dom_CpmAnchors.bas : notes.

### R-PLN-23 — Quand les dates sont recalculées
Jamais automatiquement. Modifier une date, un lead time, un statut ou un prédécesseur ne déclenche aucun recalcul des autres activités. Le calcul n'a lieu que sur commande explicite (F-PLN-01 à F-PLN-06, étape Dates du guide, API F-PLN-09), toujours précédé d'un aperçu et d'une confirmation côté interface. Le mode FORWARD (2) existe dans le code mais n'a plus de commande.
**Sources** : Dom_Cpm.bas (constantes CPM_MODE_*) ; Sch_DatesCalc.bas, Sch_Dates.bas (en-têtes, dépendances).

### R-PLN-24 — Marge (float) et chemin critique
Par ligne. Nœud présent pour ce calcul = activité ouverte, d'un type actif, avec une date prévue lisible ; durée = lead time effectif, 0 s'il ne se lit pas. Fin de référence = la date la plus tardive parmi les nœuds présents. Dans l'ordre topologique inverse : fin au plus tard = fin de référence si le nœud n'a pas de successeur, sinon le minimum des débuts au plus tard de ses successeurs ; nœud présent : début au plus tard = fin au plus tard - durée, marge = fin au plus tard - date de l'activité ; nœud absent : début au plus tard = fin au plus tard. Une activité est CRITIQUE quand sa marge est inférieure ou égale à 0. La liste est vide quand la ligne a deux activités ouvertes du même type. Si le catalogue est invalide, aucun chemin critique (un avertissement est renvoyé).
**Sources** : Dom_CpmPlan.bas : ComputeFloats ; Dom_CpmGroups.bas : CriticalOfKey ; Dom_Cpm.bas : CriticalActivities.

### R-PLN-25 — Schedule baseline : champs obligatoires et longueurs
`Version Name`, `Reason` et `Approved By` sont obligatoires (« A Schedule baseline needs: Version Name, Reason, Approved By. »). Longueurs maximales : nom 80 caractères (« The version name is longer than 80 characters. »), approbateur 120 (« The approver is longer than 120 characters. »), raison 2000 (« The reason is longer than 2000 characters. »). `Approved By` est un employé actif (« First Last ») ou un nom tapé librement.
**Sources** : Dom_ScheduleBaseline.bas : RequiredProblem ; Bsl_Data.bas : EmployeeNames ; Bsl_Ribbon.bas.

### R-PLN-26 — Schedule baseline : numérotation et identité d'une version
Numéro de version = plus haut numéro du projet + 1 (les versions retirées gardent leur numéro, jamais réutilisé). `Baseline ID` = identifiant unique généré ; `Line ID` = « <Baseline ID>-0001 », « -0002 »... `Taken On` = date et heure courantes, `Taken By` = utilisateur courant. Une version appartient à un projet par `Project ID` ou par `Project Number`. Libellé : « Version 3 - Name (2026-11-18) », suivi de « - Altered » le cas échéant.
**Sources** : Dom_ScheduleBaseline.bas : NextVersion ; Bsl_Data.bas : TakeVersion, VersionLabel.

### R-PLN-27 — Schedule baseline : ce qui est figé
Une ligne par activité du projet (Task ID vide) et une par tâche, hors enregistrements supprimés ou masqués ; un doublon n'est figé qu'une fois. Champs figés : Activity ID, Task ID, Part Number (vide pour un project step), Activity Type, Task Title, Forecasted Completion Date (jour entier), Completed On (jour entier, seulement si l'élément est clos), Status, Project Number, Version. Un projet sans activité est refusé : « Project X has no activity: there is nothing to freeze. » (tous les projets : « No project has an activity: there is nothing to freeze. »). Classeur sans tables de baseline : « This tracker has no baseline tables yet: open it once in a writable session. »
**Sources** : Dom_ScheduleBaseline.bas : FrozenLine, LineFields ; Bsl_Data.bas : TakeVersion.

### R-PLN-28 — Schedule baseline : immuabilité
Les versions sont en ajout seul : aucune commande ne modifie ni ne supprime une version ou ses lignes. À la prise, les lignes sont validées d'abord et la ligne de version en dernier (une version sans en-tête n'est donc jamais visible à moitié). Supprimer un projet laisse ses versions.
**Sources** : Bsl_Data.bas ; Bsl_Ribbon.bas.

### R-PLN-29 — Schedule baseline : empreinte et état Intact / Altered
À la prise, une empreinte « F1- » + 8 chiffres hexadécimaux est stockée : hachage FNV-1a 32 bits de chaque ligne canonique (champs joints par le caractère 31), somme des hachages de lignes modulo 2^32 (indépendante de l'ordre), combinée à l'en-tête (`Taken On` à la seconde entière). À chaque lecture l'empreinte est recalculée : égale = `Intact`, différente = `Altered` (la version a été modifiée hors de l'outil). Une version Altered reste utilisable après confirmation.
**Sources** : Dom_ScheduleBaseline.bas : Fingerprint, STATE_INTACT, STATE_ALTERED.

### R-PLN-30 — Schedule baseline : projets proposés
La liste de prise propose les projets non supprimés dont le statut n'est ni COMPLETED ni CANCELLED, libellés « numéro - nom », précédés de `(All open projects)`.
**Sources** : Bsl_Data.bas : Projects(openOnly) ; Bsl_Ribbon.bas.

### R-PLN-31 — Comparaison de baselines : appariement et écart
Côté A = une version ; côté B = une autre version ou `Current dates` (les dates actuelles de la Schedule, lues au moment de la comparaison). Clé d'un élément = Activity ID en minuscules, plus « | » + Task ID pour une tâche. Libellé = type d'activité, ou « type / titre de tâche ». Date comparée = `Forecasted Completion Date`. Élément présent des deux côtés : écart = date B - date A en jours (positif = glissement). Présent seulement en A : `Removed`. Présent seulement en B : `Added`.
**Sources** : Dom_ScheduleBaseline.bas : ItemKey, CompareItems.

### R-PLN-32 — Comparaison de baselines : tri
Par PN Level (les éléments propres au projet d'abord), puis par date (B, sinon A ; sans date en dernier), puis par libellé.
**Sources** : Dom_ScheduleBaseline.bas : CompareItems.

### R-PLN-33 — Comparaison de baselines : synthèse
Calculée sur les activités seulement (pas les tâches), sauf les compteurs Added / Removed qui comptent toutes les lignes : Late activities = nombre d'activités avec écart > 0 ; Biggest slip = plus grand écart et son libellé « PN - libellé » ; End date (A) et End date (B) = date la plus tardive de chaque côté ; End date gap = différence en jours.
**Sources** : Dom_ScheduleBaseline.bas : SummaryOf.

### R-PLN-34 — Baseline du Budget : statuts et unicité
Une version de baseline du budget est DRAFT, CURRENT ou SUPERSEDED. Par projet : au plus un DRAFT et au plus un CURRENT. Numéro suivant = plus haut numéro jamais donné + 1 (brouillons et remplacées compris, jamais réutilisé). Version active = le brouillon s'il existe, sinon la version courante, sinon 0 (les entrées écrites avant toute version restent visibles).
**Sources** : Dom_Baseline.bas : Statuses, NextNumber, ActiveNumber.

### R-PLN-35 — Baseline du Budget : gestes de révision et refus
- Start Revision : refusé si un brouillon existe (« A revision is already open for this project. Apply or discard it before starting another one. »). Sans version : « This project has no baseline yet. Its first version, draft vN, starts from the forecast of today ... or blank ... Apply Revision approves it. » Avec version : « Start a revision of version A: the draft vN takes the forecast of today ... or starts blank ... Version A stays in force until the revision is applied. »
- Update Draft from Forecast : refusé sans brouillon (« No revision is open for this project. Start Revision takes the forecast of today into a new draft. »).
- Apply Revision : refusé sans version active (« No revision is open for this project. ») ou sans brouillon (« The version on display is already approved. Start a revision to change it. ») ; approbateur obligatoire (« State who approves this revision. »).
- Discard Revision : refusé sans brouillon (« No revision is open for this project. »).
- Une version choisie à l'affichage est en lecture seule pour la BASELINE et pour les gestes de révision : « A chosen baseline version is on display, read-only. Clear Baseline Version in Budget Filters... to work on the active version. »
**Sources** : Dom_Baseline.bas : StartProblem, StartQuestion, UpdateProblem, ApplyProblem, ApproverProblem, DiscardProblem, ChosenVersionProblem.

### R-PLN-36 — Baseline du Budget : où va une écriture BASELINE
Brouillon ouvert : l'écriture va au brouillon. Pas de brouillon mais une version CURRENT : refus « Baseline vN is approved and cannot be modified. Start a baseline revision to change it. ». Aucune version : la première écriture ouvre elle-même le premier brouillon (numéro suivant).
**Sources** : Dom_Baseline.bas : WriteVersion.

### R-PLN-37 — Baseline du Budget : instantané du forecast
Chaque entrée FORECAST calculée du projet (un mois d'une activité, son non daté, ou un ajustement) devient une ligne BASELINE de la version : Entry Type BASELINE, même budget type et catégorie (catégorie ADJUSTMENT pour un ajustement, sans activité), Activity Key et Activity ID (en minuscules), Period Month = premier jour du mois (vide pour le non daté), montant arrondi au cent, Source Type DERIVED ; Transition Key, PO Number, Source Reference et Comments vides. Ne donnent aucune ligne : montant nul au cent, entrée d'activité sans Activity ID ni Activity Key, ajustement sans mois. S'ajoutent les RÉELS (ACTUAL) des activités annulées : une ligne par activité, mois, budget type et catégorie, somme de ces réels (pas ceux saisis au niveau d'un PN Level). Appariement brouillon / instantané : activité par Activity ID (sinon Activity Key) + mois ; ajustement par budget type + mois ; non daté = clé propre ; toute autre ligne du brouillon n'est jamais gardée. Résultat : mises à jour, ajouts, suppressions ; une ligne déjà exacte n'est pas touchée. Rapport : « Baseline vN opened as a draft, a copy of the forecast of today: R line(s), total T. » (ou « Draft vN updated from the forecast of today: ») + non daté inclus + réels d'activités annulées inclus + activités sans taux + « Apply Revision approves the draft; the versions already approved do not change. »
**Sources** : Dom_Baseline.bas : SnapshotValues, CancelledActualEntries, SnapshotKey, IsNotDatedRow, PlanSnapshot, SnapshotReport.

### R-PLN-38 — Baseline du Budget : saisie dans le brouillon
Seul le brouillon du projet reçoit des montants. Cellules acceptées : un mois d'une ligne directe de la BASELINE (activité, ligne « Not broken down », montant de catégorie ou de PN Level). Refusées : sous-total ou total (« This row adds up the baseline rows below it and holds no amount of its own. »), ligne ADJUSTMENT (« ... it is not typed. »), colonne annuelle, Before, After, Not dated (« A baseline amount is typed month by month, in the cell of its month. »), mois déjà tenu à un autre niveau pour ce budget type (règle « un niveau par budget type et par mois » : « This month of the line takes no amount: the draft holds one at another level ... »), valeur non numérique (« Budget amounts must be numeric. »). Vide = l'entrée du mois est supprimée ; 0 = montant explicite. Source Type d'une ligne tapée = MANUAL. Collage : tout ou rien (« Nothing was written. » + raison) ; refusé s'il touche aussi d'autres lignes (FORECAST, ACTUAL, total) ou une ligne BASELINE masquée par Excel. Sans brouillon : « Baseline vN is approved: it is read-only. » ou « This project has no baseline revision open. » + indication Start Revision. Tant qu'un brouillon est ouvert, chaque activité comptée par le budget a sa ligne BASELINE (entrée de structure sans montant, Source Type `#STRUCTURE`, jamais stockée), ainsi que chaque catégorie, PN Level et budget type de niveau projet (« Not broken down »). Deux lignes du brouillon pour la même ligne et le même mois (deux activités d'un même type sur un PN Level) sont fusionnées à la saisie ; si leurs Activity ID diffèrent, la ligne gardée perd son ID.
**Sources** : Dom_BaselineEdit.bas : IsDraftLine, DraftProblem, NoDraftText, CellProblem, TypedAmount, PasteProblem, TwinRows, TwinIdsDiffer, StructureEntry, LevelEntry, LevelLines, MonthFlags.

### R-PLN-39 — Baseline du Budget : ce que perd un remplacement ou un abandon
Avant Update Draft from Forecast : « Replace the amounts of draft vN with the forecast of today? Every line of the draft is taken again from the activities and the adjustments. Its L line(s) are replaced. » + si des montants ont été tapés : « LOST: the K amount(s) typed by hand in the draft (total T) are replaced by the forecast or removed; this cannot be undone. » + « The versions already approved do not change. ». Avant Discard : « Discard the open revision, draft vN? Its L line(s) are deleted; the version in force is not touched. » + « LOST: the K amount(s) typed by hand in the draft (total T); this cannot be undone. ». Brouillon ouvert vide : « Baseline vN opened as a blank draft: no line yet. ... ».
**Sources** : Dom_Baseline.bas : UpdateQuestion ; Dom_BaselineEdit.bas : CountDraft, DiscardQuestion, BlankReport.

### R-PLN-40 — Baseline du Budget : Compare Versions
Compare les deux numéros les plus récents (dernier contre avant-dernier). Totaux par élément (clé d'élément : PN Level, budget type, catégorie, activité) ; seuls les éléments dont le total diffère sont listés : ADDED (absent avant), REMOVED (absent maintenant, montré du côté ancien), CHANGED. Ordre : celui de la feuille Budget. Libellé : « P/N 123 / MANAGED / TOOLING / 123 - Design » (segments vides omis). Rapport : « Project P -- version A to B », « N item(s) changed, total variance V », puis une ligne par élément « CHANGED libellé : avant -> après (+écart) » ; plafonné à 900 caractères, le reste résumé par « ... and N other item(s). ». Aucune différence : « No difference between versions A and B of project P. ». Moins de deux versions : « This project has no baseline yet. Start Revision will create its first version. » ou « This project has only one baseline version (vN): there is nothing to compare. ... ». Note du non daté : « Not dated (included above): vA x, vB y. »
**Sources** : Dom_Baseline.bas : LatestPair, CompareTotals, ChangeLabel, CompareItemLabel, CompareSummary, NothingToCompareText, NotDatedNote.

### R-PLN-41 — Gantt : date de fin et état d'une activité
Statuts « complétés » : COMPLETED, COMPLETE ; « annulés » : CANCELLED, CANCELED (insensibles à la casse). Date de fin : activité close = `Completed On`, à défaut la date prévue ; activité ouverte = `Forecasted Completion Date` ; au jour entier. État : complétée = COMPLETED ; annulée = CANCELLED ; ouverte avec fin : fin < aujourd'hui = OVERDUE, fin <= aujourd'hui + 14 = NEAR, sinon NORMAL ; ouverte sans fin = NORMAL sans barre.
**Sources** : Dom_GanttBar.bas : Describe, UrgencyState, IsClosingStatus.

### R-PLN-42 — Gantt : barre, jalon ou rien
Sans date de fin : type « sans date » (aucune marque, l'activité est comptée « without an end date (no bar) »). Avec date de fin et lead time effectif lisible (propre, sinon `Default Lead Time` du type ; entier 0 à 36500) : BARRE du jour (fin - lead time) au jour de fin. Sans lead time lisible, ou si le début calculé n'est pas une date valide : JALON (début = fin), dessiné par un losange plein (U+25C6) dans la colonne de sa date.
**Sources** : Dom_GanttBar.bas : Describe (KIND_BAR, KIND_MILESTONE, KIND_NO_DATE) ; Gnt_Build.bas.

### R-PLN-43 — Gantt : activités montrées
Périmètre = un projet ou tous (`*ALL*`). Les activités supprimées ou masquées ne sont jamais lues. Les activités closes (complétées ou annulées) ne sont montrées que si le réglage « closed » est coché. Les compteurs de la ligne d'information portent sur les activités montrées. Les identifiants de projet et de PN Level viennent de `tb_projects` et `tb_transition`, à défaut de l'activité elle-même. Une activité de projet (project step) affiche « (project) » dans la colonne Part.
**Sources** : Gnt_Build.bas ; Gnt_Render.bas.

### R-PLN-44 — Gantt : ordre des lignes
Projets dans l'ordre où leur première activité montrée est lue. Dans un projet : la ligne projet, ses lignes de stage, ses project steps, puis chaque part dans l'ordre de lecture suivie de ses lignes de stage et de ses activités. Dans un groupe, les activités suivent l'ordre des colonnes de la Schedule : types du catalogue par `Sort Order` puis nom, types inconnus ensuite par nom (tri stable). Sous une activité, ses tâches (R-PLN-48). Indentation du libellé Item : part 4 espaces, project step 4, activité 8, ligne de stage un cran sous son propriétaire, tâche un cran de plus. Lignes de projet en gras.
**Sources** : Gnt_Build.bas ; Dom_GanttBar.bas : CompareTypes ; Gnt_Render.bas : ItemLabel.

### R-PLN-45 — Gantt : lignes de synthèse et stages
Le stage d'une activité est celui de son type (`tb_activity_types.Stage` ; « NONE » ou « (NONE) » = aucun). Les stages viennent de `tb_project_stages` (rang = ordre `Sort Order`, rang 0 = « (no stage) »). Une ligne projet ou part porte, par rang de stage, l'étendue [début le plus tôt, fin la plus tardive] des barres des activités qu'elle couvre ; ces étendues sont calculées sur TOUTES les activités montrées (closes seulement si montrées), même si le niveau Activity n'est pas dessiné. Dans une colonne de temps, la cellule d'une ligne de synthèse prend la couleur du stage le plus AVANCÉ (rang le plus élevé) dont l'étendue recouvre la colonne. Lignes de stage (option) : une par stage ayant une étendue, sous le projet et sous chaque part ; sous une part, seulement les stages marqués `On Transitions`. Couleur d'un stage : sa colonne `Color` au format « #RRGGBB » ; illisible = gris de repli RGB(176,183,191) ; « (no stage) » = RGB(191,191,191). Texte sur une couleur : blanc si la luminance (299 R + 587 G + 114 B) est inférieure à 128000, sinon foncé. La légende des stages nomme chaque stage dessiné, « (no stage) » en dernier.
**Sources** : Gnt_Rollup.bas ; Gnt_Build.bas ; Dom_GanttBar.bas : GroupAt, StageLabel, HexToColor, TextColorOn ; Gnt_Render.bas : WriteStageLegend.

### R-PLN-46 — Gantt : axe du temps
Début de période : Weekly = le lundi ; Monthly = le 1er du mois ; Quarterly = 1er janvier, avril, juillet ou octobre ; Annual = 1er janvier. La période couvre du premier au dernier jour utile (barres, jalons, Milestones, baseline) et inclut toujours aujourd'hui. Maximum 520 colonnes : au-delà, fenêtre de 520 colonnes autour d'aujourd'hui (moitié avant), reculée pour ne pas dépasser le dernier jour, jamais avant le premier ; la ligne d'information ajoute « Axis cut after 520 columns, shown around today ». En-tête de colonne : Weekly = jour « dd » ; Monthly = mois abrégé anglais « mmm » ; Quarterly = « Q1 » à « Q4 » ; Annual = « yyyy ». Bande au-dessus : Weekly = « Nov 2026 » ; Monthly et Quarterly = « 2026 » ; Annual = aucune. Aujourd'hui : bordure gauche épaisse rouge sur sa colonne.
**Sources** : Dom_GanttBar.bas : PeriodStart, BuildPeriods, AxisFirstDay, TimeColumnOf, BandStartsAt, BandLabel, HeaderFormat ; Gnt_Render.bas : MarkToday.

### R-PLN-47 — Gantt : coloration des cellules de barre
Une cellule de l'axe appartient à la barre d'une ligne quand : début de la ligne < début de la colonne suivante ET fin de la ligne >= début de la colonne. La couleur suit l'état, dans cet ordre de priorité : annulée, complétée, en retard, proche, normale (couleurs en C-PLN-36). Un jalon écrit son losange dans la cellule de sa date, avec la couleur de son état.
**Sources** : Gnt_Render.bas : AddTimeRules, BarFormula.

### R-PLN-48 — Gantt : lignes de tâches
Seulement quand les lignes d'activité sont dessinées. Une ligne par tâche de l'activité (pas de sous-tâche), portant l'identifiant de son activité. Date d'une tâche = sa date prévue, ou `Completed On` si elle est close. Marque = losange à cette date, coloré par l'état comme une activité (seuil 14 jours). Tâche sans date : ligne gardée sans marque. Tâches closes : seulement si les activités closes sont montrées. Ordre : par date (sans date en dernier) puis par titre.
**Sources** : Gnt_Tasks.bas.

### R-PLN-49 — Gantt : marques de Milestones
Le modèle du projet est `tb_projects."Milestone Template"` (vide ou « (none) » = aucun). Chaque Milestone du modèle (`tb_milestone_template_milestones`) est daté par la fin la plus tardive des activités de son `Milestone Type Code` dans sa portée : les project steps pour un Milestone de niveau PROJECT, les activités de la part sinon ; toutes les activités sont lues, closes comprises, même si le Gantt ne les montre pas. La marque (triangle U+25B2) est posée sur la ligne du projet ou de la part, dans la colonne de sa date, avec la couleur de l'état renvoyé par la règle des Milestones (R-PLN-57). Drapeau « manquant » (cadre orange moyen autour de la cellule) quand un code requis n'a aucune activité dans la portée ou est inconnu du catalogue. Un Milestone sans date, ou dont la ligne n'est pas dessinée, n'est pas placé. Deux Milestones dans la même cellule : le plus pressant gagne (sévérité : late 5, soon 4, open 3, done 2, autres 1). Code interne d'une cellule = 5000 + sévérité (+10 si manquant).
**Sources** : Gnt_Gates.bas ; Dom_GanttBar.bas : GateStateKey, GateSeverity ; Gnt_Render.bas : FillGateCodes ; Gnt_Layout.bas : FrameMissingGates.

### R-PLN-50 — Gantt : marque de chemin critique
Seulement si le réglage est SHOWN ET que les lignes d'activité sont dessinées. Concerne les lignes d'activités OUVERTES dont l'identifiant figure dans la liste critique de leur groupe (Project ID pour les project steps, Transition ID pour un PN Level ; R-PLN-24). Le libellé Item est précédé d'une flèche (U+25B6) et d'un espace.
**Sources** : Gnt_Build.bas ; Gnt_Render.bas : ItemLabel.

### R-PLN-51 — Gantt : ligne de baseline
Un choix par projet (`numéro=Baseline ID`). Pour chaque ligne d'activité du projet dont l'activité est figée dans la version : la barre de baseline finit au jour de la date prévue FIGÉE et a la même longueur que la barre actuelle (1 jour pour un jalon ou une activité sans date). Lignes de synthèse et de stage : enveloppe des barres de baseline des activités membres, montrées ou non. L'axe est élargi pour contenir la baseline. Dessin : bordure basse moyenne gris foncé sous les cellules ; au-delà de 1500 lignes, repli sur une seule règle fine. Note ligne 3 : « Baseline (dark line under the bars): P1 Version 2 - Name (date) » ; plusieurs projets : « Baselines (...): ...; ... » ; version disparue : « the chosen version no longer exists » ; note en rouge si une version est Altered. Choisir une version Altered demande « This version is Altered: show it in the Gantt chart anyway? ». Un numéro de projet contenant « ; » ou « = » ne peut pas être mémorisé.
**Sources** : Gnt_Baseline.bas ; Gnt_BaselineBars.bas ; Dom_GanttBaseline.bas ; Bsl_Data.bas : FrozenActivityDates.

### R-PLN-52 — Gantt : lecture des réglages
`Tracker_GanttScope` absent = Gantt jamais configuré : les autres clés ne sont pas lues et la fenêtre de réglages s'ouvre avant la première construction. Échelle inconnue = WEEKS. Chemin critique inconnu = SHOWN. Niveaux : mots joints par « | » ; vide ou sans aucun niveau connu = PROJECT + PART + ACTIVITY. `Refresh` silencieux (`Gnt_Refresh`) ne fait rien tant que le Gantt n'a jamais été construit.
**Sources** : Gnt_Settings.bas ; Gnt_Options.cls ; Dom_GanttBar.bas : ParseLevels ; Gnt_View.bas.

### R-PLN-53 — Gantt : ligne d'information et légende
Ligne d'information, segments séparés par « | » : « Scope: X », libellé d'échelle (Weekly, Monthly, Quarterly, Annual), « Closed activities shown » ou « hidden », « N activities, M without an end date (no bar) », (si coupé) « Axis cut after 520 columns, shown around today », (si avertissement) « Critical path not shown: <raison> », « As of yyyy-mm-dd, generated yyyy-mm-dd hh:mm ». Sans activité : « No activity in this scope. ». Légende : « Red overdue, yellow within 14 days, blue completed, grey cancelled, [losange] no lead time, red line today » + (si chemin critique) « , [flèche] critical path » + (si Milestones) « , [triangle] Milestone (its state's colour; orange border: required missing) ».
**Sources** : Dom_GanttBar.bas : InfoLine, LegendText.

### R-PLN-54 — Milestones : portée d'évaluation
Un Milestone est évalué dans UNE portée : les activités de niveau projet d'un projet (Milestone de `Level` = PROJECT), ou les activités d'UNE part du projet (tout autre `Level`), une fois par part. Les parts d'un projet sont celles de ses PN Levels (`tb_transition`, dans leur ordre), puis celles que seule une activité nomme ; une part sans aucune activité reçoit quand même ses Milestones de part. Les portées sont comparées par code normalisé (majuscules, sans espaces). Projets, PN Levels et activités supprimés ou masqués ne sont pas lus. Les activités portent le NOM de leur type ; le catalogue donne le code (recherche par nom, puis par code) ; une activité de type inconnu est ignorée. Un projet sans modèle (vide ou « (none) ») n'a aucun Milestone.
**Sources** : Dom_Gates.bas : EvaluateProjectRows, RowsByPart ; Gat_Data.bas : LoadParts, LoadActivities, TypeCodeOf, TemplateKeyOf.

### R-PLN-55 — Milestones : activité de clôture et date
Les « Closing Activity » d'un Milestone sont les activités de la portée dont le type a pour code son `Milestone Type Code`. S'il y en a plusieurs : le Milestone est clos quand TOUTES sont closes (statut COMPLETED, COMPLETE, CANCELLED ou CANCELED), et sa date est la PLUS TARDIVE. Date d'une activité de clôture : `Completed On` si elle est close et que la date se lit, sinon `Forecasted Completion Date` ; au jour entier. Sans aucune date lisible le Milestone est sans date.
**Sources** : Dom_Gates.bas : AllClosed, TryLatestMilestoneDate, IsClosingStatus.

### R-PLN-56 — Milestones : comment l'état est calculé
Dans cet ordre : (1) aucune activité du type de clôture dans la portée = `No Closing Activity` ; (2) clôture close = `Done` ; (3) pas de date = `Undated` ; (4) date < aujourd'hui = `Late` ; (5) date - aujourd'hui <= 28 jours (bornes incluses, donc aujourd'hui compris) = `Due Soon` ; (6) sinon `Open`. Jours de retard = aujourd'hui - date, seulement pour `Late`, sinon 0. Le seuil de 28 jours est propre aux Milestones (les activités gardent 14 jours).
**Sources** : Dom_Gates.bas : StateOf, EvaluateGateRows, SOON_DAYS.

### R-PLN-57 — Milestones : types requis
`Required Type Codes` = liste de codes (« A;B » ou « A, B »), en majuscules, chacun une fois, dans l'ordre. Pour chaque code dans la portée : aucune activité de ce type = MANQUANT ; toutes ses activités closes = CLOS (compte dans « Required Closed ») et, si l'une est annulée sans `Cancellation Justification`, aussi ANNULÉ SANS JUSTIFICATION ; sinon, si le Milestone a une date, que le code n'est pas celui de la clôture, et qu'une activité ouverte de ce type a une date prévue postérieure à la date du Milestone = DÉPASSEMENT ; sinon OUVERT. Libellés du détail, dans l'ordre de priorité : `Missing`, `Cancelled without justification`, `Closed`, `Open, due after the Milestone`, `Open`. Une activité annulée compte donc comme close. Rien n'est bloqué par ces constats : ils informent.
**Sources** : Dom_Gates.bas : SplitCodes, EvaluateRequired, HasUnjustifiedCancellation, HasOpenForecastAfter, RequiredStateOf.

### R-PLN-58 — Milestones : compteurs
Late, Due Soon, Done = nombre de lignes dans cet état. Missing required et Cancelled without justification = nombre de couples (portée, code) distincts : un type manquant compte UNE fois par portée (projet, ou part d'un projet) même quand deux Milestones le requièrent. Les compteurs portent sur les Milestones du projet filtré, AVANT le filtre Show. Le nombre de projets de la ligne d'information = projets ayant au moins un Milestone.
**Sources** : Dom_Gates.bas : CountState, CountDistinct ; Gat_View.bas : Build ; Gat_Data.bas : ProjectsWithGates.

### R-PLN-59 — Milestones : tri de la feuille
Rang d'état : Late 1, Due Soon 2, Undated 3, Open 4, No Closing Activity 5, Done 6. À rang égal : pour Late, le plus de jours de retard d'abord ; sinon par date croissante (sans date en dernier) ; puis projet, part (codes normalisés), `Sort Order` du Milestone (absent = 999999, borné entre 0 et 999999), puis ordre reçu (tri stable). Dans un modèle, les Milestones sont rangés par `Sort Order` croissant (stable).
**Sources** : Dom_Gates.bas : SortRows, StateRank, SortKeyOf ; Gat_Data.bas : AddInOrder.

### R-PLN-60 — Milestones : filtres Show et Project
Show : ALL = tout ; LATE = état Late ; SOON = état Due Soon ; MISSING = au moins un type requis manquant ; UNJUSTIFIED = au moins une annulation sans justification ; DONE = état Done. Réglage vide ou inconnu = ALL. Project : numéro de projet comparé par code normalisé ; vide = tous. Depuis le menu View, re-choisir le filtre en vigueur revient à ALL. La fenêtre n'écrit que les réglages qui ont changé ; un projet laissé tel qu'à l'ouverture n'est pas revérifié (un projet supprimé depuis reste affiché).
**Sources** : Dom_ViewFilters.bas (dépendance) : RowShown, RowOfProject, ToggledShow, ShowOfSetting ; Gat_Filters.bas.

### R-PLN-61 — Milestones : Add Missing
Types créables = codes manquants dont le type existe au catalogue, est ACTIF et est du niveau du Milestone (type de niveau PROJECT pour un Milestone de projet, autre niveau pour un Milestone de part). Les autres restent « Missing » sans être proposés ; si aucun n'est créable depuis le menu : « The missing activities of <Milestone> cannot be created here: their activity type is inactive, unknown, or for the other level. ... ». Cible de création : Project ID (Milestone de projet) ou Transition ID du projet et de la part (Milestone de part) ; sans identifiant : « The project or the part of this Milestone has no id in the data workbook ... ». L'état est relu avant de créer : seuls les types ENCORE manquants sont créés. Une création refusée par les règles d'activité est listée (« Not created (refused by the activity rules, see the Schedule): »). Ligne périmée : « This Milestone is no longer computed: refresh the Milestones sheet. ». Une activité requise par un Milestone n'est pas supprimable (règle de la Schedule, hors périmètre).
**Sources** : Gat_Detail.bas : CreatableCodes, OfferAddMissing, AddMissing, ScopeTargetId.

### R-PLN-62 — Milestones : nombre de manquants d'un modèle
Pour un projet et un modèle donnés : nombre de couples (portée, code requis manquant) distincts, calculé comme sur la feuille. Un projet pas encore enregistré n'a ni activité ni part : seuls ses Milestones de projet comptent. Textes : 0 = « With this Milestone template, no required activity is missing. » ; 1 = « With this Milestone template, 1 required activity is missing. Nothing is blocked: the Milestones sheet lists it. » ; n = « With this Milestone template, n required activities are missing. Nothing is blocked: the Milestones sheet lists them. ».
**Sources** : Gat_Data.bas : MissingCountWithTemplate ; Dom_Gates.bas : MissingAnnouncement.

### R-PLN-63 — Milestones : fraîcheur du calcul
Les états sont calculés à la lecture et gardés en mémoire ; ils sont recalculés quand une des six tables sources change (projets, parts, PN Levels, activités, types, Milestones des modèles) ou quand le jour change. La feuille, elle, ne se redessine que sur Refresh ou après un geste de son menu.
**Sources** : Gat_Data.bas : EnsureCache.

### R-PLN-64 — Agenda : éléments retenus
Activités non supprimées dont le statut n'est pas fermant (COMPLETED, COMPLETE, CANCELLED, CANCELED) ; tâches non supprimées et ouvertes, rattachées à leur activité par `Activity ID`. Une activité et ses tâches ouvertes forment un GROUPE. L'Agenda fonctionne sans table de tâches (la ligne d'information dit alors « task module not installed » et le flag `No task` n'est pas posé).
**Sources** : Dom_Agenda.bas : Build, IndexOpenTasks, IsClosingStatus ; Agd_Data.bas : ActivityInputs, TaskInputs, HasTaskTable.

### R-PLN-65 — Agenda : Start by
Start by = Due date (`Forecasted Completion Date`) - lead time effectif (propre, sinon `Default Lead Time` du type ; jours calendaires). Si aucun lead time ne se lit, ou si le résultat n'est pas une date valide : Start by = Due date et le flag `Lead time missing` est posé. Une tâche n'a pas de Start by.
**Sources** : Dom_Agenda.bas : StartBefore.

### R-PLN-66 — Agenda : date de classement d'un groupe
Date effective d'une activité = `Postponed Until` si renseigné (dates passées comprises), sinon Start by (si elle a une Due date), sinon aucune. Date effective d'une tâche = `Postponed Until` si renseigné, sinon sa `Forecast Date`, sinon aucune. Clé du groupe = la PLUS PETITE de la date effective de l'activité et de la date effective de sa tâche ouverte la plus précoce : un groupe remonte dès qu'un de ses éléments devient urgent. Un groupe sans aucune clé (activité sans date ni report, aucune tâche datée) n'est pas dessiné : il est compté « unscheduled ».
**Sources** : Dom_Agenda.bas : EffectiveDate, BuildGroup, EarlierOf.

### R-PLN-67 — Agenda : fenêtre montrée
Fenêtre en jours = du jour courant au dimanche qui clôt la Nième semaine, la semaine courante comptant pour la première : dernier jour = lundi de la semaine courante + N x 7 - 1. Un groupe est montré si sa clé est antérieure à aujourd'hui (tout retard est montré, quel que soit son âge) ou si clé <= aujourd'hui + fenêtre. Un groupe entièrement au-delà est omis.
**Sources** : Dom_Agenda.bas : HorizonDaysForWeeks, IsWithinHorizon.

### R-PLN-68 — Agenda : blocs
Bloc d'un groupe : clé < aujourd'hui = `-- Overdue --` ; sinon le lundi de la semaine de la clé, libellé `-- Week of yyyy-mm-dd --` (date ISO, sans nom de jour). Toutes les lignes d'un groupe vont dans le bloc du groupe. Un bloc n'apparaît que s'il contient au moins une ligne dessinée ; une ligne vide sépare les blocs ; chaque bloc a sa propre ligne d'en-tête.
**Sources** : Dom_Agenda.bas : BandKey, BandLabel, OrderedRows ; Agd_View.bas : PageGrid.

### R-PLN-69 — Agenda : ordre
Groupes : par clé croissante, puis par Due date de l'activité (à défaut la clé), puis par Activity ID (tri stable, donc deux rafraîchissements gardent l'ordre). Dans un groupe : la ligne d'activité, puis ses tâches par date effective croissante (ordre stable), les tâches sans date en dernier.
**Sources** : Dom_Agenda.bas : CompareKeys, MergeSort, OrderedTaskRows.

### R-PLN-70 — Agenda : colonnes Due date, Next action et couleurs
Ligne d'activité : Due date = sa date prévue ; Start by (R-PLN-65) ; Next action = la clé du groupe (la prochaine chose due dans le groupe). Activité sans Due date : Due date, Start by et Next action vides, flag `No date`. Ligne de tâche : Due date = sa `Forecast Date` ; Next action seulement si elle est reportée (= date de report) ; pas de Start by. Couleur, appliquée aux colonnes Due date et Next action indépendamment : valeur < jour de construction = rouge ; jour <= valeur <= jour + 14 = jaune ; sinon rien. Une tâche reportée descend donc dans la page mais reste rouge si sa Due date est passée.
**Sources** : Dom_Agenda.bas : ActivityRow, TaskRow, UrgencyOf ; Agd_View.bas : ApplyDeadlineRules.

### R-PLN-71 — Agenda : flags
Joints par « - » (espace, tiret, espace). Activité : `Lead time missing` (Due date présente mais aucun lead time lisible) OU `No date` (pas de Due date) ; puis `No task` (aucune tâche ouverte, seulement si la table des tâches existe) ; puis, si reportée, `Postponed past due` quand le report est postérieur à la Due date, sinon `Postponed`. Tâche : `No date` (pas de date prévue), puis `Postponed` ou `Postponed past due` selon la même règle.
**Sources** : Dom_Agenda.bas : ActivityRow, TaskRow, JoinFlags, FlagForPostponement, PostponementPasses.

### R-PLN-72 — Agenda : éléments bloqués
Un élément est bloqué quand son statut vaut `BLOCKED` (insensible à la casse). Son libellé est préfixé de `[BLOCKED] ` et sa ligne est en italique ; le mot reste dans la colonne Status. La couleur ne parle que des échéances.
**Sources** : Dom_Agenda.bas : IsBlockedStatus, DisplayLabel ; Agd_View.bas : ApplyLineFormats.

### R-PLN-73 — Agenda : lignes dessinées et compteurs
Une tâche sans date prévue n'est PAS dessinée (elle est comptée). Une activité sans Due date mais dont le groupe a une clé (report ou tâche datée) est dessinée. Compteurs : « late » = groupes dont la clé est antérieure à aujourd'hui, une fois chacun ; « blocked » = parmi eux, ceux dont une ligne (activité ou tâche) est bloquée ; « shown » = groupes montrés ; « without a date » = lignes sans Due date des groupes montrés + pour chaque activité que rien ne date, 1 + le nombre de ses tâches ouvertes.
**Sources** : Dom_Agenda.bas : TaskRow (RW_DRAWN), CountOverdue, CountUndated.

### R-PLN-74 — Agenda : report de suivi (Postponed Until)
Le report remplace seulement la date de classement (Next action, bloc) ; il ne modifie jamais une date planifiée ; Due date et Start by continuent de montrer le plan. Écriture : `Postponed Until` (jour entier, ou vide pour annuler) et `Updated On`, un commit. Avertissements avant d'enregistrer une date, dans cet ordre, chacun pouvant arrêter le geste : (1) date < aujourd'hui : « This date has already passed: the item stays in the overdue block, ranked on <date>, and its forecast date may need revising. Record it anyway? » ; (2) date > Due date : « This date falls after the deadline of <date>: the item will be late, and the delay may need reporting to the people concerned. Postpone anyway? ». Une date seulement postérieure à Start by ne demande rien. Effacer la date annule le report sans question. Depuis la fiche activité, la question n'est posée que si la date a changé ; depuis l'Agenda elle est toujours posée. Le report n'est jamais effacé par une clôture, une annulation ou un changement de date. Une tâche ne se reporte que depuis l'Agenda (sa fiche n'a pas le champ). Messages : « This line no longer exists: refresh the agenda. » ; « This workbook has no 'Postponed Until' column: run the data check from Setup first. »
**Sources** : Dom_Agenda.bas : PostponementWarnings, PastDateMessage, LateMessage ; Agd_Actions.bas : Postpone ; Agd_Data.bas : WritePostponement.

### R-PLN-75 — Agenda : Weeks shown
Entier de 1 à 26 ; vide = 4 ; texte, décimal ou hors bornes dans la fenêtre = refus (« Type a whole number of weeks between 1 and 26. ») ; valeur stockée absente ou invalide = 4 en silence. Le réglage n'est écrit que s'il change.
**Sources** : Dom_Agenda.bas : WeekCountOf, MIN_WEEKS, MAX_WEEKS, DEFAULT_WEEKS ; Dom_ViewFilters.bas (dépendance) : TryWeeksField ; Agd_Filters.bas.

### R-PLN-76 — Agenda : enregistrement des commentaires
Seules les cellules Comments des lignes d'activité et de tâche sont saisissables (au plus 500 cellules par modification). Le texte est nettoyé (espaces de bord retirés ; vide, erreur ou absent = vide). Pour chaque cellule : si l'enregistrement a disparu, ou si son commentaire stocké n'est plus celui que la page montrait (modifié ailleurs depuis la construction), il n'est PAS écrasé ; les autres sont écrits (`Comments`, `Updated On`), un seul commit, une seule entrée d'annulation. En cas de problème la page est reconstruite et le message dit : « N line(s) of the agenda no longer exist or cannot hold a comment: nothing was written for them. » et/ou « N comment(s) were changed elsewhere since the agenda was built: they were not overwritten. Read them, then type again. » + « The agenda is refreshed. ». Lecture seule : « What is typed in the Agenda is not saved: nothing was changed. » ; valeur d'erreur : « A comment cannot be an error value (#N/A, #VALUE!...): nothing was changed. ». Toute autre modification de la feuille est défaite par une reconstruction : « The Agenda is read-only: correct an activity or a task in its window (double-click its line), or in the Schedule. Only the Comments of a line accept a value. »
**Sources** : Agd_View.bas : OnlyCommentCells, SaveComments, MarkSaved ; Agd_Data.bas : WriteComments ; Dom_Agenda.bas : CommentText.

### R-PLN-77 — Agenda : libellés des lignes
Activité : « projet / part / type » (segments vides omis, séparateur « / » entouré d'espaces). Tâche : quatre espaces d'indentation + titre. Activités en gras.
**Sources** : Dom_Agenda.bas : LabelOf, TASK_INDENT ; Agd_View.bas.

## 3. Configuration

Les couleurs sont données en RGB (le code les écrit en BGR hexadécimal).

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
|---|---|---|---|---|---|
| C-PLN-01 | Prédécesseurs d'un type d'activité | Texte : codes de types séparés par « ; » (ou « , ») | Vide ; contenu livré non présent dans les fichiers du périmètre (catalogue saisi par l'utilisateur) | Table `tb_activity_types`, colonne `Predecessors` (Home > Data > Activity Types) | Définit le réseau fin-à-début du calcul des dates et du chemin critique (R-PLN-01) |
| C-PLN-02 | Parallel With Previous | Booléen | False | `tb_activity_types.Parallel With Previous` | Dans la chaîne implicite (aucun prédécesseur saisi), le type partage les prédécesseurs du précédent |
| C-PLN-03 | Ordre des types | Nombre (`Sort Order`), puis nom | Selon le catalogue | `tb_activity_types.Sort Order` | Ordre topologique d'amorçage, chaîne implicite, ordre des lignes du Gantt |
| C-PLN-04 | Type actif | Booléen | True | `tb_activity_types.Is Active` | Un type inactif n'est pas daté (nœud traversé) et n'est pas créable par Add Missing |
| C-PLN-05 | Niveau d'un type | Texte : `PROJECT` = project step ; toute autre valeur = PN Level | Selon le catalogue | `tb_activity_types.Level` | Détermine la ligne de calcul, la portée des Milestones et la cible d'Add Missing |
| C-PLN-06 | Default Lead Time d'un type | Entier 0 à 36500 (jours calendaires) | Vide | `tb_activity_types.Default Lead Time` | Durée de repli des activités du type (calcul, Gantt, Agenda) |
| C-PLN-07 | Lead Time d'une activité | Entier 0 à 36500 ; vide = repli sur le type | Vide | `tb_activities.Lead Time` (Schedule, fiche activité, Mass Update) | Durée de l'activité ; prioritaire sur le défaut du type |
| C-PLN-08 | Prédécesseurs propres d'une activité | Texte : codes séparés par « ; » ou « , » | Vide | `tb_activities.Predecessors` | Remplace les prédécesseurs du type dans la ligne (R-PLN-02) |
| C-PLN-09 | Bornes du projet | Dates | Vide | `tb_projects`, colonnes `Project Start date (Handoff de WATS)` et `Project End Date` | Départ de repli de From First Date, cible de repli de From Last Date |
| C-PLN-10 | Lead time maximal | Constante | 36500 jours | Codé en dur (`MAX_LEAD_TIME_DAYS`, Dom_Cpm et Dom_GanttBar) | Au-delà, le lead time est illisible |
| C-PLN-11 | Modes de calcul | SELECTED (1), FORWARD (2, sans commande), FIRST (3), LAST (4) | Sans ancre : FIRST ; avec ancre : SELECTED | Codé en dur ; choisi par la commande de menu | Algorithme appliqué (R-PLN-13 à R-PLN-15) |
| C-PLN-12 | Statuts fermants | COMPLETED, COMPLETE (complété) ; CANCELLED, CANCELED (annulé) ; insensibles à la casse | Ces quatre valeurs | Codé en dur (Dom_GanttBar, Dom_Gates, Dom_Agenda ; Dom_ImportDiff pour le calcul) | Activité close : jamais déplacée, exclue de l'Agenda, bleue ou grise au Gantt, compte comme close pour un Milestone |
| C-PLN-13 | Type de lien et calendrier | Fin-à-début, sans lag, jours calendaires | Unique | Codé en dur | Pas de calendrier ouvré ni de jours fériés |
| C-PLN-14 | Limites d'itération du calcul | Entiers | 15 passes pour atteindre la dernière date ; n + 2 rondes entre niveaux | Codé en dur (`MAX_PASSES`, Dom_CpmLevels ; rondes) | Au-delà : dates de From First Date gardées, ou refus pour boucle |
| C-PLN-15 | Seuil du chemin critique | Marge <= 0 jour | 0 | Codé en dur (Dom_CpmGroups) | Une activité est critique |
| C-PLN-16 | Nombre de types nommés dans un message de boucle | Entier | 5, puis « , ... » | Codé en dur (Dom_CpmAnchors.MovingText) | Lisibilité du refus |
| C-PLN-17 | Types d'exclusion d'un calcul | LINE (1), NO_DATE (2), LOOP (3) | — | Codé en dur (`CPM_SKIP_*`) | Classe les lignes et projets non calculés |
| C-PLN-18 | Champs obligatoires d'une Schedule baseline | Version Name (<= 80), Approved By (<= 120), Reason (<= 2000) | Tous obligatoires | Codé en dur (Dom_ScheduleBaseline : `MAX_NAME_LENGTH`, `MAX_APPROVER_LENGTH`, `MAX_REASON_LENGTH`) | Refus de la prise |
| C-PLN-19 | États et libellés d'une Schedule baseline | `Intact`, `Altered` ; `Added`, `Removed` ; `Current dates` ; `(All open projects)` ; `(none)` | Ces libellés | Codé en dur | Affichage des listes et de la comparaison |
| C-PLN-20 | Empreinte d'une version | Texte « F1- » + 8 hexadécimaux (FNV-1a 32 bits) | Calculée à la prise | Codé en dur (Dom_ScheduleBaseline.Fingerprint) ; stockée dans `tb_schedule_baselines.Fingerprint` | Détection Intact / Altered |
| C-PLN-21 | Approbateurs proposés | Employés actifs « First Last », ou texte libre | Liste de `tb_employees` | Table `tb_employees` (référentiel) | Aide à la saisie de Approved By |
| C-PLN-22 | Projets « ouverts » pour une baseline | Statut de projet hors COMPLETED et CANCELLED, non supprimé | — | Codé en dur (Bsl_Data.Projects) | Liste de prise et prise groupée |
| C-PLN-23 | Feuille Baseline Comparison | Nom « Baseline Comparison » ; en-têtes : Project, PN Level, Activity, Date A, Date B, Gap (days), Added / Removed, Status A, Status B (+ Key masquée) ; largeurs 16, 18, 44, 12, 12, 11, 16, 14, 14 ; 3 colonnes figées ; dates « yyyy-mm-dd » ; écart « +0;-0;0 » | En-tête fond RGB(31,45,61) texte blanc ; Added fond RGB(198,239,206) texte RGB(0,97,0) ; Removed fond RGB(255,199,206) texte RGB(156,0,6) ; écart positif texte RGB(192,0,0) ; avertissement Altered en rouge | Codé en dur (Bsl_View) | Présentation de la comparaison |
| C-PLN-24 | Liste Schedule Baselines | Colonnes Version, Name, Taken On, Taken By, Approved By, Reason, State ; largeurs 50, 140, 95, 100, 110, 220, 60 pt | — | Codé en dur (Bsl_Ribbon) | Présentation de la liste |
| C-PLN-25 | Statuts d'une version de baseline du Budget | `DRAFT`, `CURRENT`, `SUPERSEDED` | Première écriture : DRAFT | Codé en dur (Dom_Baseline) | Cycle de vie d'une version |
| C-PLN-26 | Origines d'un brouillon de baseline du Budget | `The forecast of today` ; `Blank: no amount, typed in the Budget` | Forecast en premier | Codé en dur (Dom_BaselineEdit.Origins) ; choisi dans la fenêtre Start Revision | Contenu initial du brouillon |
| C-PLN-27 | Source Type d'une ligne de baseline du Budget | `DERIVED` (instantané), `MANUAL` (tapée), `#STRUCTURE` (ligne de structure, jamais stockée) ; catégorie `ADJUSTMENT` | — | Codé en dur | Distingue ce qu'un remplacement fait perdre |
| C-PLN-28 | Longueur maximale du rapport Compare Versions | Entier | 900 caractères | Codé en dur (`MAX_REPORT_LENGTH`) | Troncature avec « ... and N other item(s). » |
| C-PLN-29 | `Tracker_GanttScope` | Texte : numéro de projet, ou `*ALL*` | Absent (= jamais configuré) | `tb_settings` ; Gantt Settings... ; Show This Project Only / Show All Projects | Périmètre du Gantt ; absent = la fenêtre de réglages s'ouvre |
| C-PLN-30 | `Tracker_GanttScale` | `WEEKS`, `MONTHS`, `QUARTERS`, `YEARS` (libellés Weekly, Monthly, Quarterly, Annual) | `WEEKS` (inconnu = WEEKS) | `tb_settings` ; Gantt Settings... | Échelle de temps |
| C-PLN-31 | `Tracker_GanttShowClosed` | Booléen | False | `tb_settings` ; Gantt Settings... | Montre aussi les activités et tâches closes |
| C-PLN-32 | `Tracker_GanttLevels` | Mots joints par « \| » parmi PROJECT, PART, ACTIVITY, STAGES, GATES, TASKS | `PROJECT\|PART\|ACTIVITY` (pas de stage, pas de Milestone, pas de tâche) | `tb_settings` ; Gantt Settings... | Niveaux de lignes dessinés |
| C-PLN-33 | `Tracker_GanttCriticalPath` | `SHOWN`, `HIDDEN` | `SHOWN` (inconnu = SHOWN) | `tb_settings` ; Gantt Settings... | Marque le chemin critique |
| C-PLN-34 | `Tracker_GanttBaseline` | Paires « numéro de projet=Baseline ID » jointes par « ; » | Vide (aucune) | `tb_settings` ; Gantt > Baseline... | Version de baseline dessinée par projet |
| C-PLN-35 | Seuil « proche » des activités (Gantt, tâches du Gantt) | Entier de jours | 14 | Codé en dur (`WARNING_DAYS`, Dom_GanttBar) | Jaune quand la fin est dans les 14 jours |
| C-PLN-36 | Couleurs d'état des barres | Fond / texte | Normal : RGB(91,155,213) / RGB(31,45,61) ; Completed : RGB(192,230,245) / RGB(21,61,100) ; Cancelled : RGB(217,217,217) / RGB(89,89,89) ; Overdue : RGB(255,205,206) / RGB(158,0,0) ; Near : RGB(255,255,204) / RGB(112,109,0) | Codé en dur (Gnt_Render) | Couleur des barres, jalons et tâches |
| C-PLN-37 | Autres couleurs du Gantt | — | En-têtes RGB(31,45,61) ; ligne projet RGB(226,232,240) ; ligne part RGB(241,245,249) ; trait Today RGB(158,0,0) épais ; séparateur de lignes RGB(222,226,230) ; ligne de baseline RGB(64,64,64) ; cadre « requis manquant » RGB(255,140,0) | Codé en dur (Gnt_Render, Gnt_Layout, Gnt_BaselineBars) | Présentation |
| C-PLN-38 | Stages | Table : Stage ID, Stage Name, Color (« #RRGGBB »), On Transitions, Sort Order ; stage d'un type : `tb_activity_types.Stage` (« NONE » ou « (NONE) » = aucun) | Contenu livré non présent dans les fichiers du périmètre ; libellé sans stage « (no stage) », couleur RGB(191,191,191) ; couleur de repli RGB(176,183,191) | Table `tb_project_stages` (référentiel) ; constantes codées en dur (Dom_GanttBar) | Couleur des lignes de synthèse, lignes de stage, légende |
| C-PLN-39 | Symboles du Gantt | Caractères | Jalon : losange plein U+25C6 ; chemin critique : flèche U+25B6 ; Milestone : triangle U+25B2 | Codé en dur (Gnt_Render) | Marques |
| C-PLN-40 | Couleurs et sévérité des Milestones au Gantt | Fond | done RGB(30,86,49) ; late RGB(217,45,32) ; soon RGB(242,197,0) ; open RGB(63,174,90) ; autre (undated, no closing activity) RGB(236,239,242) ; texte foncé pour soon et neutre, blanc sinon ; sévérité late 5, soon 4, open 3, done 2, autre 1 | Codé en dur (Gnt_Render, Dom_GanttBar) | Couleur du triangle ; arbitrage quand deux Milestones tombent dans la même colonne |
| C-PLN-41 | Axe du Gantt | — | 520 colonnes maximum ; largeur de colonne 3,3 (Weekly) ou 5,5 (autres) ; en-têtes « dd », « mmm », « Q1 » à « Q4 », « yyyy » ; bande « Nov 2026 » ou « 2026 » | Codé en dur (`MAX_TIME_COLUMNS`, Gnt_Layout) | Lisibilité et coupure d'axe |
| C-PLN-42 | Seuil de dessin épais de la baseline | Entier de lignes | 1500 | Codé en dur (`MAX_THICK_ROWS`, Gnt_BaselineBars) | Au-delà, trait fin par règle unique |
| C-PLN-43 | Feuille Gantt Chart | Nom « Gantt Chart » ; colonnes visibles Project, Part, Stage, Item, Status, Start, End ; masquées State, Level, Project Number, Project ID, Part ID, Transition ID, Activity ID ; axe à partir de la 15e colonne ; lignes : titre 1, information 2, note de baseline 3, légende d'états 4, légende de stages 5, bande 6, en-têtes 7, données à partir de 8 ; police 8, hauteur de ligne 11,25 ; dates « yyyy-mm-dd » | — | Codé en dur (Gnt_Render, Gnt_Layout) | Mise en page |
| C-PLN-44 | Modèle de Milestones d'un projet | Texte : Template ID ; vide ou « (none) » = aucun | Vide | `tb_projects.Milestone Template` (fiche projet) | Quels Milestones le projet suit |
| C-PLN-45 | Milestone Templates | Table : Template ID (préfixe « TPL- », séquence ; « DEFAULT » cité par le schéma), Template Name | Contenu livré non présent dans les fichiers du périmètre | Table `tb_milestone_templates` (référentiel des modèles, hors périmètre) | Liste des modèles |
| C-PLN-46 | Milestones d'un modèle | Table : Milestone ID (= « <Template ID>-NN »), Template ID, Milestone Name, Level (`PROJECT` = Milestone de projet ; autre = de part), Milestone Type Code (type de clôture), Required Type Codes (« A;B » ou « A, B »), Sort Order | Contenu livré non présent dans les fichiers du périmètre | Table `tb_milestone_template_milestones` (référentiel, hors périmètre) | Définit chaque Milestone, sa clôture et ses requis |
| C-PLN-47 | Seuil « Due Soon » des Milestones | Entier de jours | 28 (libellé « Due in 4 Weeks ») | Codé en dur (`SOON_DAYS`, Dom_Gates) | État Due Soon |
| C-PLN-48 | États d'un Milestone | `Late`, `Due Soon`, `Undated`, `Open`, `Done`, `No Closing Activity` | Rangs de tri 1, 2, 3, 4, 6, 5 | Codé en dur (Dom_Gates) | État affiché, tri, couleur |
| C-PLN-49 | États d'un type requis | `Closed`, `Cancelled without justification`, `Open, due after the Milestone`, `Open`, `Missing` | — | Codé en dur (Dom_Gates) | Détail d'un Milestone |
| C-PLN-50 | Couleurs d'état de la feuille Milestones | Fond / texte de la cellule State (gras) | Done RGB(30,86,49) / blanc ; Late RGB(217,45,32) / blanc ; Due Soon RGB(242,197,0) / RGB(31,45,61) ; Open RGB(63,174,90) / blanc ; Undated RGB(236,239,242) / RGB(31,45,61) ; No Closing Activity : aucune | Codé en dur (Gat_View) | Lecture rapide |
| C-PLN-51 | `Tracker_MilestoneShow` | `ALL`, `LATE`, `SOON`, `MISSING`, `UNJUSTIFIED`, `DONE` (libellés All Milestones, Late, Due in 4 Weeks, Missing Required, Cancelled Without Justification, Done) | `ALL` (absent ou inconnu = ALL) | `tb_settings` ; Milestone Filters... ; menu View | Lignes montrées |
| C-PLN-52 | `Tracker_MilestoneProject` | Texte : Project Number ; vide = tous | Vide | `tb_settings` ; Milestone Filters... ; Show All Milestones l'efface | Projet montré et base des compteurs |
| C-PLN-53 | Feuille Milestones | Nom « Milestones » ; lignes : titre 1, information 2, filtre 4, compteurs 5, en-têtes 6, données 7+ ; colonnes Project, Milestone, Part, Milestone Date, State, Required Closed, Missing, Missing Types, Cancelled Without Justification, Days Late (+ masquées Project Number, Part Number, Milestone ID) ; largeurs 22, 26, 30, 14, 14, 12, 10, 40, 34, 10 ; 2 colonnes figées ; en-tête fond RGB(31,45,61) texte blanc | — | Codé en dur (Gat_View) | Mise en page |
| C-PLN-54 | Rang d'un Milestone sans Sort Order | Nombre | 999999 (dernier de son modèle) | Codé en dur (`NO_SORT_ORDER`) | Tri |
| C-PLN-55 | Justification d'annulation | Texte | Vide | `tb_activities.Cancellation Justification` (fiche activité, hors périmètre) | Vide sur une activité annulée requise = « Cancelled without justification » |
| C-PLN-56 | `Tracker_AgendaWeeks` | Entier 1 à 26 | 4 (absent ou invalide = 4) | `tb_settings` ; Agenda Filters... | Nombre de semaines montrées après le bloc Overdue |
| C-PLN-57 | Bornes et défaut de Weeks shown | Entiers | Minimum 1, maximum 26, défaut 4 | Codé en dur (`MIN_WEEKS`, `MAX_WEEKS`, `DEFAULT_WEEKS`, Dom_Agenda) | Validation |
| C-PLN-58 | Seuil « proche » de l'Agenda | Entier de jours | 14 | Codé en dur (`WARNING_DAYS`, Dom_Agenda) | Jaune dans les 14 jours |
| C-PLN-59 | Flags de l'Agenda | Textes | `No task`, `Lead time missing`, `No date`, `Postponed`, `Postponed past due` ; séparateur « - » entouré d'espaces | Codé en dur (Dom_Agenda) | Colonne Flag |
| C-PLN-60 | Libellés de blocs de l'Agenda | Textes | `-- Overdue --` ; `-- Week of ` + date ISO + ` --` ; `Nothing overdue, and nothing due in the window.` ; semaine commençant le lundi | Codé en dur (Dom_Agenda) | Titres de blocs |
| C-PLN-61 | Statut bloquant | Texte | Statut `BLOCKED` ; préfixe `[BLOCKED] ` | Codé en dur (Dom_Agenda) ; la valeur vient de la liste des statuts (hors périmètre) | Italique, préfixe, compteur « blocked » |
| C-PLN-62 | Couleurs de l'Agenda | Fond / texte | Rouge RGB(255,205,206) / RGB(158,0,0) ; jaune RGB(255,255,204) / RGB(112,109,0) ; titres de bloc RGB(31,45,61) gras ; en-têtes fond RGB(31,45,61) texte blanc ; cadre des cellules Comments RGB(166,166,166) | Codé en dur (Agd_View) | Présentation |
| C-PLN-63 | Feuille Agenda | Nom « Agenda » ; lignes : titre 1, information 2, « Weeks shown: N » 4, blocs à partir de 7 ; colonnes Activity, Task, Due date, Start by, Next action, Status, Flag, Comments (+ masquées Row Kind, Entity ID, Shown Comment) ; largeurs 42, 38, 12, 12, 13, 13, 28, 48 ; 6 lignes figées ; dates « yyyy-mm-dd » | — | Codé en dur (Agd_View) | Mise en page |
| C-PLN-64 | Nombre maximal de commentaires par modification | Entier | 500 cellules | Codé en dur (`MAX_COMMENT_CELLS`) | Au-delà, la modification est traitée comme non autorisée |
| C-PLN-65 | Report de suivi | Date | Vide | `tb_activities.Postponed Until`, `tb_tasks.Postponed Until` ; Postpone Follow-up... ; champ « Next follow-up (does not change dates) » de la fiche activité | Date de classement dans l'Agenda |
| C-PLN-66 | Libellés des fenêtres de l'Agenda | Textes | « Postpone follow-up », « Review this on », « Agenda Filters », « Weeks shown (1 to 26; empty = 4) », note « The Agenda shows everything overdue, then this many weeks ahead. Saved with the workbook. » | Codé en dur (Agd_Actions, Agd_Filters) | Libellés |
| C-PLN-67 | Libellés de la fenêtre Milestone Filters | Textes | « Milestone Filters », champs « Show » et « Project », « All » pour tous les projets, note « Leave Project empty to show every project. The counters of the sheet count the Milestones of the project chosen. Saved with the workbook. » | Codé en dur (Gat_Filters, Dom_ViewFilters) | Libellés |
| C-PLN-68 | Mots de passe de protection des feuilles | Textes | « gantt », « gates », « agenda », « baseline » | Codé en dur | Protection Excel des vues en lecture seule (sans valeur de sécurité) |

## 4. Données

### 4.1 Tables lues ou écrites

| Table | Colonnes utilisées par ce sous-système | Lecture / écriture ici |
|---|---|---|
| `tb_activities` (clé `Activity ID`) | `Project ID`, `Project Number`, `Part Number` (vide = project step), `Activity Type` (NOM du type), `Status`, `Forecasted Completion Date` (date), `Completed On` (date), `Lead Time` (entier), `Predecessors` (texte), `Postponed Until` (date), `Comments` (texte), `Cancellation Justification` (texte), `Updated On` (horodatage), marque de suppression (`Deleted On`) | Lue partout. Écrite : `Forecasted Completion Date` + `Updated On` (calcul des dates) ; `Postponed Until` + `Updated On` (report) ; `Comments` + `Updated On` (Agenda). Création de lignes par Add Missing, via la règle de création d'activité de la Schedule (hors périmètre) |
| `tb_tasks` (clé `Task ID`) | `Activity ID` (parent), `Title`, `Status`, `Forecast Date`, date d'achèvement, `Postponed Until`, `Comments`, `Updated On`, marque de suppression | Lue (Agenda, Gantt, baseline). Écrite : `Postponed Until`, `Comments`, `Updated On`. Table facultative (classeur antérieur au module des tâches) |
| `tb_activity_types` | `Activity Type Code` (référence des prédécesseurs et des modèles), `Activity Type Name`, `Predecessors`, `Parallel With Previous`, `Is Active`, `Level`, `Default Lead Time`, `Sort Order`, `Stage` | Lue seulement |
| `tb_projects` (clé `Project ID`) | `Project Number`, `Project Name`, statut du projet, `Project Start date (Handoff de WATS)`, `Project End Date`, `Milestone Template`, marque de suppression | Lue seulement |
| `tb_transition` (PN Level ; clé `Transition ID`) | `Project Number`, `Part Number`, `Part ID` | Lue seulement |
| `tb_parts` (clé `Part ID`) | `Part Number`, `PN Description` | Lue seulement (libellés, identifiants) |
| `tb_project_stages` (clé `Stage ID`, préfixe « S ») | `Stage Name`, `Color`, `On Transitions`, `Sort Order` | Lue seulement (Gantt) |
| `tb_milestone_templates` (clé `Template ID`, préfixe « TPL- ») | `Template Name` | Lue seulement |
| `tb_milestone_template_milestones` (clé `Milestone ID` = « <Template ID>-NN ») | `Template ID`, `Milestone Name`, `Level`, `Milestone Type Code`, `Required Type Codes`, `Sort Order` | Lue seulement |
| `tb_schedule_baselines` (clé `Baseline ID`, identifiant unique) | `Project ID`, `Project Number`, `Version` (nombre), `Version Name`, `Taken On` (date et heure), `Taken By`, `Approved By`, `Reason`, `Fingerprint` | Ajout seul (prise d'une version) ; jamais modifiée ni supprimée par l'outil |
| `tb_schedule_baseline_dates` (clé `Line ID` = « <Baseline ID>-NNNN ») | `Baseline ID`, `Activity ID`, `Task ID` (vide pour une activité), `Part Number`, `Activity Type`, `Task Title`, `Forecasted Completion Date`, `Completed On`, `Status`, `Project Number`, `Version` | Ajout seul |
| `tb_settings` | Clés `Tracker_GanttScope`, `Tracker_GanttScale`, `Tracker_GanttShowClosed`, `Tracker_GanttLevels`, `Tracker_GanttCriticalPath`, `Tracker_GanttBaseline`, `Tracker_MilestoneShow`, `Tracker_MilestoneProject`, `Tracker_AgendaWeeks` | Lues et écrites (chaque écriture est un commit) |
| `tb_employees` | Prénom, nom, indicateur actif | Lue seulement (liste Approved By) |
| `tb_budget_entries` | `Project ID`, `Project Number`, `Entry Type` (BASELINE, FORECAST, ACTUAL), `Budget Type`, `Category`, `Activity Key`, `Activity ID`, `Transition Key`, `Period Month`, montant, numéro de version, `Source Type`, `PO Number`, `Source Reference`, `Comments` | Les règles de ce périmètre décrivent les lignes BASELINE à écrire ; l'écriture effective est faite par le sous-système Budget |
| Versions de baseline du Budget | Numéro, statut (DRAFT, CURRENT, SUPERSEDED), approbateur | Règles ici ; table et écriture dans le sous-système Budget (nom de table non lu) |

### 4.2 Relations
- Projet 1-n PN Level (`tb_transition`, par `Project Number`) ; PN Level n-1 Part (`Part ID` / `Part Number`).
- Activité n-1 projet (par `Project Number`, à défaut `Project ID`) ; activité n-1 PN Level (par `Project Number` + `Part Number`) ; `Part Number` vide = project step.
- Activité n-1 type (par NOM du type ; le catalogue fait le lien nom vers code).
- Tâche n-1 activité (`Activity ID`) ; un seul niveau de tâches.
- Type n-n type (prédécesseurs, par code) ; type n-1 stage.
- Projet n-1 Milestone Template ; modèle 1-n Milestones ; Milestone n-1 type de clôture et n-n types requis (par code).
- Projet 1-n versions de Schedule baseline ; version 1-n lignes figées ; ligne figée vers activité ou tâche par identifiant (sans contrainte : l'activité peut avoir disparu).
- Tous les rapprochements de numéros se font par code normalisé (majuscules, sans espaces).

### 4.3 Valeurs dérivées (jamais stockées)
- Début d'une activité = fin - lead time effectif ; lead time effectif = propre, sinon défaut du type.
- Date de fin d'une activité pour le Gantt et les Milestones = `Completed On` si close, sinon date prévue.
- Marge et drapeau critique d'une activité ; date tenue ou fixée d'un nœud ; « première activité » d'un projet.
- État, date, jours de retard d'un Milestone ; listes de types manquants, clos, annulés sans justification, en dépassement ; compteurs.
- Start by, Next action, clé de groupe, bloc, urgence, flags de l'Agenda ; compteurs de la ligne d'information.
- État Intact / Altered d'une version ; écarts, Added / Removed et synthèse d'une comparaison ; libellé de version.
- Étendues par stage des lignes de synthèse du Gantt ; état et type de barre ; période de l'axe.
- Feuilles `Gantt Chart`, `Milestones`, `Agenda`, `Baseline Comparison` : entièrement recalculables ; seules les cellules Comments de l'Agenda sont une saisie.

## 5. Points d'attention pour le portage

### 5.1 Ce qui n'existe que parce que c'est Excel
- Vues construites à la demande et figées jusqu'au prochain Refresh (« built on its first opening », « not redrawn by itself: use Refresh Gantt ») : c'est une contrainte de coût de dessin, pas un besoin. Dans une application web, les quatre vues peuvent être réactives.
- Protection des feuilles par mot de passe, reconstruction pour annuler une frappe, remise du filtre AutoFilter, volets figés, colonnes de clés masquées, colonne masquée `Shown Comment` : mécanique de feuille.
- Plafond de 520 colonnes de temps avec fenêtre autour d'aujourd'hui, seuil de 1500 lignes pour le trait de baseline, lots de 100 zones, adresses de 240 caractères, formats posés par colonnes entières, cache par « Generation » de table : limites de performance d'Excel. Le besoin réel est un axe défilable.
- Les liens de prédécesseurs ne sont pas dessinés sur le Gantt (abandonné dans Excel) : à reconsidérer dans une application web.
- Migration de l'ancienne cellule A5 de l'Agenda vers le réglage, ancien titre de feuille « Gates », libellé « Gate milestones » du formulaire : héritage, à ne pas porter.
- Fenêtre de rapport texte avec « Copy text », menus contextuels à sous-menus fixes, onglets de ruban contextuels : à remplacer par l'ergonomie de l'application.
- Largeurs de colonnes, tailles de police, hauteurs de lignes : valeurs de mise en page Excel.

### 5.2 Besoins métier à conserver
- Tout l'algorithme de calcul des dates (section 2, R-PLN-01 à R-PLN-24), y compris les textes d'explication (d'où part le calcul, quelles lignes sont exclues et pourquoi, notes) et la confirmation avec aperçu.
- Les deux notions distinctes de baseline : (a) Schedule baseline = instantané immuable des dates, numéroté, approuvé nommément, avec détection d'altération et comparaison ; (b) baseline du Budget = versions DRAFT / CURRENT / SUPERSEDED avec brouillon modifiable et approbation. Ne pas les fusionner.
- La dérivation des barres du Gantt à partir de la date de fin et du lead time (aucune date de début n'est stockée), les états et leurs seuils, les synthèses par stage, les marques de Milestones, la ligne de baseline.
- L'état d'un Milestone entièrement dérivé des activités : il n'existe AUCUN geste d'approbation d'un Milestone dans le Tracker v2. Les types requis informent (manquant, annulé sans justification, dépassement) mais ne bloquent rien, et un Milestone est `Done` dès que sa ou ses activités de clôture sont closes, même si des requis sont ouverts ou manquants. Si l'application générique introduit de vraies « approval gates », c'est une fonction nouvelle à rendre optionnelle pour retrouver le comportement actuel.
- L'Agenda : classement par « commencer avant », regroupement activité + tâches, report de suivi indépendant des dates planifiées, commentaires saisis sur place.

### 5.3 Hypothèses de mono-utilisateur et de concurrence
- Un seul utilisateur écrit à la fois ; tout le classeur est validé d'un coup (un commit par geste). Un mode lecture seule grise les gestes d'écriture et affiche la raison.
- Le calcul des dates lit toutes les activités du projet puis écrit un lot : dans une version serveur il faut une transaction ou un contrôle de version, sinon deux calculs simultanés se recouvrent. Le calcul « cannot be undone » (sauf dans le guide) : prévoir un historique ou une annulation.
- Seul contrôle de concurrence existant : un commentaire de l'Agenda n'écrase pas une valeur modifiée ailleurs depuis l'affichage (comparaison avec la valeur montrée).
- L'immuabilité des Schedule baselines repose sur l'absence de commande et sur l'empreinte (détection a posteriori d'une modification à la main dans le classeur) ; côté serveur, l'imposer par les droits et garder l'empreinte comme preuve.
- `Taken By` = utilisateur courant du poste ; `Approved By` = texte libre ou employé : aucune authentification ni signature.
- « Aujourd'hui » est la date du poste ; les états (Late, Overdue, Due Soon) changent à minuit sans écriture : les vues doivent être recalculées à la lecture.

### 5.4 Surprises et points à rendre configurables
- Le réseau de dépendances est défini entre TYPES d'activité, pas entre activités ; une activité peut seulement surcharger les prédécesseurs de son type. Une ligne ne peut porter qu'UNE activité ouverte par type (deux = ligne exclue du calcul et du chemin critique). Une application à tâches récursives et dépendances libres devra généraliser tout en sachant reproduire ce modèle.
- La structure à deux niveaux (project steps / PN Levels) et son couplage par rondes sont câblés ; les notions de date « fixée » et « tenue » viennent de ce couplage.
- Pas de calendrier ouvré, pas de jours fériés, pas de lag, un seul type de lien : à offrir en configuration avec ces valeurs par défaut pour retrouver les mêmes dates.
- Sémantique inhabituelle : la date saisie est la date de FIN ; le début en est déduit par le lead time. Un calcul peut produire des dates passées (simple note).
- Seuils codés en dur et différents selon la vue : 14 jours (activités : Schedule, Gantt, Agenda) contre 28 jours (Milestones) ; fenêtre de l'Agenda de 1 à 26 semaines ; lead time maximal 36500.
- Noms de statuts codés en dur dans plusieurs modules (COMPLETED, COMPLETE, CANCELLED, CANCELED, BLOCKED) alors que la liste des statuts est par ailleurs configurable.
- Les activités référencent leur type par NOM, les modèles de Milestones et les prédécesseurs par CODE.
- Une activité annulée compte comme close pour un Milestone (d'où le constat « Cancelled without justification »).
- Colonne propre au client : `Project Start date (Handoff de WATS)`.
- Le report de suivi n'est jamais effacé automatiquement (ni à la clôture, ni à un changement de date).
- Tous les messages de l'outil sont en anglais.
- Désaccords entre documentation et code (le code fait foi) : le README de la Schedule dit que le Gantt n'a pas encore de barre de baseline, alors qu'elle est implémentée ; le README du Gantt dit que la case garde le libellé « Gate milestones », alors que le code la renomme « Milestones » ; l'infobulle du bouton Agenda parle des « next thirty days », alors que la fenêtre est un nombre de semaines (1 à 26, 4 par défaut) finissant un dimanche ; l'infobulle de Gantt Settings ne cite que le périmètre, l'échelle et les activités closes, alors que la fenêtre règle aussi les niveaux, les stages, les Milestones, les tâches et le chemin critique.

## 6. Non couvert

- Tous les modules `.bas` et `.cls` du périmètre ont été lus sous forme condensée (lignes vides, déclarations et fins de blocs retirées ; les lignes `Else` manquaient dans les copies) : la structure exacte de certaines branches de Dom_CpmPlan.bas, Dom_CpmLevels.bas, Dom_CpmAnchors.bas et Dom_CpmGroups.bas a été reconstituée à partir des commentaires de procédure, pas vérifiée ligne à ligne. Seuls Dom_Cpm.bas et des extraits de Dom_Agenda.bas ont été lus dans leur texte d'origine.
- Gnt_Render.bas : corps de WriteTimeAxis, FillGroupCodes, FillGateCodes et WriteStageLegend connus par leurs commentaires seulement.
- Gnt_Layout.bas : commentaires et constantes seulement.
- Gnt_Model.cls, Gnt_Row.cls : déclarations et commentaires seulement.
- Dom_Baseline.bas, Dom_BaselineEdit.bas : corps de CompareTotals, PlanSnapshot, CancelledActualEntries, TwinRows, LevelLines, MonthFlags et CellProblem non vérifiés ligne à ligne (règles tirées des commentaires, des textes et des signatures).
- frm_gantt_settings.frm (formulaire, hors liste du périmètre) : en-tête et libellés seulement.
- Dépendances lues partiellement : Dom_TypeGraph.bas (en-tête), Dom_ViewFilters.bas (260 premières lignes), Sch_DatesCalc.bas et Sch_Dates.bas (en-têtes : la fenêtre d'aperçu et de confirmation des calculs n'est pas décrite ici), schema/settings.yaml et schema/tables.yaml (entrées de ce sous-système), ribbon/base.xml (libellés des commandes).
- Non lus : l'interface de la baseline du Budget (modules Bud_ et Bmx_, table des versions), la création d'activité (Sch_Activities.bas), les fiches activité, tâche, projet, part et PN Level, le référentiel des Milestone Templates (Ref_Gates.bas, frm_gate_templates, frm_template_gates), la fenêtre Dependencies..., Dom_LevelPast.bas, Dom_ImportDiff.bas, Dat_Forecast.bas.
- Contenu livré (valeurs initiales) des tables `tb_activity_types`, `tb_project_stages`, `tb_milestone_templates` et `tb_milestone_template_milestones` : non trouvé dans les fichiers du périmètre, donc non listé.
- Tests (src/tests) : non consultés.
