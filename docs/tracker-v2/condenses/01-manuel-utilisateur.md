# Condensé — 01 Manuel utilisateur (Tracker v2)

Source : `inventaire/01-manuel-utilisateur.md` (F-MAN-01..132, R-MAN-01..185, C-MAN-01..164). Inventaire tiré de la documentation seule, rien vérifié dans le code (§ 5.4).

## 1. Concepts et entités

| Concept Tracker | Attributs et relations clés | Concept générique |
| --- | --- | --- |
| Project | Project Number unique (reste pris après delete), nom, Status, Project Type, Project Phase, dates début/fin, Budget Currency, Milestone Template, Phase Template, n° finance (MAM, Business Case, eCAR, IO), ECE Comments (F-07, R-01) | Conteneur racine typé, champs configurables |
| Part | Part Number, description, statut ; partagée entre projets ; non supprimable si un PN Level vivant l'utilise (R-146) | Référentiel réutilisable |
| Supplier, Employee, Role | Jamais supprimés : Activate/Deactivate (R-06, R-162) | Référentiels désactivables |
| PN Level (« transition ») | Paire Project × Part unique (même supprimée) ; Status, Substantiation Type, équipe (MA, PCE, STO, TQE), ~40 champs ; 1→n activités, sourcing, quotes, documents (F-65, R-54) | Work item de 2e niveau = liaison conteneur × référentiel |
| Sourcing line | PN Level × rôle (`CURRENT`/`FUTURE`) × supplier ; quota 0–100, Unit Cost, NRE, devise, Plant, quote désignée (R-55, R-56) | Sous-table liée avec rôle |
| Activity Type | Code stable dérivé du nom, nom unique, Stage, Level (Project / PN Level), Default Lead Time, Default Status, prédécesseurs (sans boucle), défauts Expense Category / Budget Type / Spread, task template, ordre, Active (R-165..167) | Type de work item du catalogue = colonne de matrice |
| Stage | Id `S0n` jamais réutilisé, nom, couleur, rang, On Transitions (R-168, R-174) | Classification ordonnée et colorée des types |
| Activity | Clé project \| part \| type (une par type et par ligne) ; Status, Start Date, Forecasted Completion Date, Completed On, Lead Time et prédécesseurs propres, Next follow-up, coûts, devise, Spread + mois manuels, justification d'annulation (R-29, R-185) | Work item planifié et budgété |
| Task | Titre unique dans l'activité, statut, forecast date, completion date, commentaire ; un seul niveau (R-53) | Sous-élément / checklist (cas particulier d'un WBS récursif) |
| Milestone Template / Milestone | Par Milestone : Level, types requis, Closing Activity ; état et date dérivés ; purement informatif (R-73, R-150, R-171, R-173) | Jalon calculé, sans blocage |
| Phase Template | Activités (type, Substantiation Types, lead time, prédécesseurs, tâches) ; id `PTPL-NN` (R-44, R-172) | Modèle de génération d'items avec variantes conditionnelles |
| Schedule baseline | Snapshot dates + statuts par projet, numéroté, immuable, Intact/Altered (R-69) | Instantané versionné avec empreinte |
| Budget entry | Projet × niveau (projet/catégorie/PN Level/activité) × Budget Type × Expense Category × mois × entry type (BASELINE, FORECAST calculé, ACTUAL) (R-75, R-153) | Écriture mensuelle multi-axes |
| Budget baseline version | draft / CURRENT / SUPERSEDED ; lignes DERIVED ou MANUAL (R-96, R-154) | Enveloppe versionnée avec cycle de révision |
| Adjustment | Écart amenant un total au montant tapé, raison obligatoire ; catégorie réservée ADJUSTMENT, type UNKNOWN, groupe Unknown PN Level (R-84..86, R-182) | Écriture d'écart sur agrégat |
| Month closing / corrections | Clôture mensuelle ACTUAL, journal ancien→nouveau + raison (R-89, R-91) | Verrou de période + piste d'audit |
| Purchase order + lignes | Projet, Supplier, statut, devise ; une ligne par PN Level ; Committed = Σ lignes ; Invoiced = ACTUAL citant le n° (R-107) | Engagement lié aux écritures |
| Project event | Date, Budget Month, PN Level, catégorie, description (R-110) | Journal daté |
| Document / Document type | Type à scope (project ou PN Level), numéro, statut, Approved On, owner, un fichier (R-131, R-134) | Référence documentaire typée + pièce jointe |
| Supplier quote | Supplier, n°, dates, Unit Price, NRE, devise ; Valid/Expired/No expiry (R-133) | Enregistrement lié avec validité |
| ECE folder / rows | Dossier = nom de fichier ; lignes part × type × Cost Category (heures, taux, montant) (R-124, R-127) | Lot importé conservé ligne à ligne, rejouable |
| Currency, Value list, Named view, Setting | R-21, R-161, R-37, F-34 | Configuration |

## 2. Capacités que le moteur générique doit offrir

1. **Matrice éditable** : lignes = conteneurs (Project Schedule) ou items de 2e niveau groupés (PN Level Schedule) ; colonnes fixes choisies/ordonnées puis une colonne par type, groupées par Stage coloré ; colonne présente seulement si une activité du type existe. Paramétrable : entités de ligne, champs offerts, familles, couleurs (F-46..48, R-18, R-32..36).
2. **Modes de cellule** : Dates, Next Deadline Date, Comments, Lead Time, Forecasted Cost + bascule Tasks (colonnes de tâches) ; chaque mode a ses règles de frappe/Delete/création (F-51, R-59, R-139..143).
3. **Saisie et collage en grille** : validation par type de champ (liste fermée normalisée casse/espaces/tirets, date `yyyy-mm-dd` ≥ 2000, entier ≥ 0, obligatoire), refus groupés et nommés, collage = une sauvegarde, tout-ou-rien selon le contexte, lignes cachées ignorées, conflit sur enregistrement partagé (F-53, R-39, R-40, R-151, R-152).
4. **Vues nommées partagées** (colonnes, mode, stages cachés, colonnes figées ; « Standard » réservée ; marque « (modified) ») et **filtres persistants** par vue (F-49, F-50, F-52, R-37, R-38).
5. **Mass Update** sur sélection homogène : champs par entité, Replace/Append daté des commentaires, création des manquants, confirmation chiffrée, rapport d'échecs (F-54, R-41).
6. **Undo applicatif** : 10 derniers changements, session, refusé si la valeur a changé depuis ; liste explicite de ce qui n'est pas annulable (F-55, R-42).
7. **Workflows de statut** : listes par entité, statuts de clôture, cascade aux tâches, date de clôture automatique, réouverture, justification d'annulation avec auteur/date (F-61, F-62, F-70, R-49, R-50, R-138, R-179).
8. **Soft delete en cascade + Restore par lot**, clé réservée, refus de restauration ; désactivation ; activité requise non supprimable ; Delete contextuel (date vs activité) (F-32, F-63, R-05, R-06, R-51, R-52, R-146).
9. **Listes « All … »** génériques : filtre texte, multi-sélection, Add/Edit/Delete ou Activate/Deactivate (F-04..06).
10. **Formulaires d'entité à sections** : n'écrivent que le changé, sous-listes « available after save », lecture seule (F-07, F-59, F-65, R-04, R-54).
11. **Catalogue de types, stages et templates** éditables : ordre, prédécesseurs sans boucle, variantes, Assign ≠ Apply, application ne créant que le manquant (F-119..126, R-44, R-165..172).
12. **Création en lot** (assistant PN Levels × types, Review ligne à ligne) et création depuis cellule (F-56..58, R-43, R-135).
13. **Vues calculées en lecture** : Agenda par semaines avec Overdue, flags, commentaire éditable, Postpone ; Gantt (échelles, niveaux, baseline, critical path, jalons) ; Milestones (états, compteurs, Detail, Add Missing) ; Dependencies ; « Show in Schedule » (F-40..45, F-73, F-77..83, R-23..28, R-163, R-164).
14. **Baselines de planning** et comparaison A/B (F-74..76, R-69, R-70).
15. **Matrice budget hiérarchique** : colonnes de période, repli par niveau, filtres validés, saisie ACTUAL en cellule ou formulaire, multi-entrées par cellule, blocs de totaux, affichage converti en lecture seule (F-84..100, R-76..81, R-87, R-88, R-93, R-94, R-181).
16. **Périodes closes** avec correction motivée et journal, rappel de clôture (F-89..91, R-89..91).
17. **Ajustements d'agrégats** avec raison et état « off target » (F-95..97, R-84..86).
18. **Révisions de baseline budgétaire** et comparaison de versions (F-101..104, R-96..99).
19. **Rapport Variance / EVM**, commitments, monthly variance avec seuils, événements (F-105..110, R-100..110).
20. **Multi-devises** à taux unique vers la devise par défaut, sans historique (F-37, R-21, R-81, R-160).
21. **Imports par assistant** avec aperçu, options Create/Fill/Replace/Clear ou Add/Replace/Remove, mapping mémorisé, atomicité, rapport copiable, non annulables (F-112..114, R-19, R-112..130).
22. **Documents et quotes** avec pièces jointes classées (F-115..118, R-131..134).
23. **Guide d'initialisation** multi-étapes non modal, synchronisé avec les données (F-11..21, R-07..17).
24. **Archive / import d'archive JSON** par projet, écriture vérifiée, ids conservés (F-33, R-20, R-147).
25. **Pack de données par défaut versionné** : ajoute le manquant, ne modifie jamais ce que l'équipe a changé, une seule fois (F-127, R-148, R-149).
26. **Value lists, rôles/affectations, settings, couleurs** (F-31, F-34, F-36, F-38, R-161).
27. **Lecture seule globale, contrôle d'écriture concurrente, auteur horodaté** sur suppression, annulation, ajustement, correction, baseline (R-03, R-04, R-144).
28. **Export des données calculées** pour reporting : forecast mensuel, Start Dates, Current Step (F-111).

## 3. Algorithmes à coder

- **A1 Triangle Start / End / Lead Time** — entrées : champs tapés, lead time propre ou du type. Start = End − lead (jours calendaires) ; selon ce qui a été tapé on recalcule l'un des trois ; désaccord des trois ou Start > End refusé ; lead égal au défaut stocké vide ; fin tapée seule → lead = end − start (nuance entre deux sources) ; fermée garde sa Start. R-45, R-137.
- **A2 Calcul de dates par dépendances** — six commandes (Update Line / Update All × From Selected / First / Last Date) ; n'écrit que Forecasted Completion Date, après aperçu ; déclenchement manuel. Avant : fin = max(fins des prédécesseurs) + lead ; arrière : l'amont finit quand le premier successeur commence ; étape manquante/annulée/inactive traversée ; completed datée fixe ; couplage deux niveaux (étape projet datée = prédécesseur fixe des PN Levels ; étapes projet suivent le PN Level le plus tardif) ; sans prédécesseur → suit la première activité du projet ; From Last = From First décalé (idempotence) ; lignes non calculables, boucles, lead time manquant, repli sur Project Start/End Date. R-57, R-61..68, R-16.
- **A3 Sources de liens, Float, critical path** — Own > Type > Project step > Column order > Follows F ; float vs « reference end » du PN Level ; critique si ≤ 0 ; rien si prédécesseurs mutuels. R-60, R-72, R-166, R-177, R-178.
- **A4 Current Step et Next Deadline Date** — première étape ouverte « stage - type » par niveau (All steps closed, Completed/Cancelled) ; min(tâche ouverte la plus proche, fin de l'activité), date passée comptée, sinon `Missing`. R-30, R-135, R-136.
- **A5 Couleurs d'échéance** — rouge passé, jaune ≤ 14 j, vs « jour du tracker ». R-25, R-58.
- **A6 Agenda** — sélection des ouverts datés dans N semaines, bloc Overdue, Start by = deadline − lead, Next action (report), flags, bloc activité + tâches, compteurs par activité. R-23, R-24, R-28, R-163, R-164.
- **A7 État des Milestones** — 6 états depuis la Closing Activity (Due Soon 28 j), Required Closed x/y, Missing, annulée sans justification, compteurs par type et portée, tri ; Add Missing (types actifs du niveau). R-73..74, R-150, R-170, R-171, R-175, R-176.
- **A8 Géométrie du Gantt** — barre [fin − lead ; fin], ◆ sans lead, barres agrégées découpées par stage, échelles Weekly..Annual, ▲ fusionnés, ligne de baseline. R-71, R-72.
- **A9 Application d'un Phase Template** — manquants seulement ; filtre Substantiation Type (MDCRAM = MD-CRAM, vide = communes) ; PN Levels fermés exclus ; lead/prédécesseurs/tâches du template ; boucle → prédécesseurs du type ; automatique à la création d'un PN Level. R-12, R-44, R-172, R-177.
- **A10 Création en lot** — produit PN Levels × types, dates dérivées, résultats New / Exists: skipped / Refused, multi-devises. R-43.
- **A11 Baseline de planning** — snapshot, empreinte Intact/Altered, comparaison (Late activities, Biggest slip, End date gap, Added/Removed). R-69, R-70.
- **A12 FORECAST mensuel** — par activité non annulée : Forecasted Cost réparti Start / End / Even pondéré par jours / Manual ; Not dated ; centimes sur le dernier mois ; conversion au taux du jour ; NOT COUNTED sans taux. R-82, R-156, R-81.
- **A13 Spread manuel** — invariants Total = mois + Unallocated, montants ↔ % (10 décimales), Spread evenly, transitions de mode sans changer le budget au centime, frappe d'un mois FORECAST. R-47, R-48, R-83.
- **A14 Agrégation budget** — ordre des lignes, consolidations par entry type, colonnes annuelles/Remaining/Past/Before/After/Not dated, Total sans double compte, granularité « un seul niveau par mois / budget type / entry type », filtre par activité. R-76, R-77, R-79, R-80, R-93, R-153, R-158, R-181.
- **A15 Ajustements** — différence = total tapé − calculé ; routage (budget type, UNKNOWN, Unknown PN Level) ; off target ; nombreux refus. R-84..86, R-182.
- **A16 Mois ouverts / clos** — au plus 2 mois ouverts, Close le plus ancien, Reopen le dernier, rappel au 20, corrections journalisées, règles de collage. R-89..92.
- **A17 Baseline budgétaire** — draft depuis forecast (ajustements, Not dated, actuals des annulées) ou vierge, Apply/Discard, taux figés, Compare Versions. R-96..99, R-154.
- **A18 Variance et EVM** — BAC, EAC, AC, VAC, ETC, % ; commitments (Open commitments, Available, Left to commit, Original budget, Approved changes) ; progrès estimé par le temps ; PV/EV/CV/SV/CPI/SPI/TCPI ; fenêtre planifiée décalée ; Status Month ; monthly variance à seuils stricts ; table des PO et statuts dérivés. R-100..107, R-109, R-159, R-183.
- **A19 Estimated vs Forecasted Cost** — le forecast suit l'estimation tant qu'il lui est égal (détection par valeur) ; Gap ; négatif compté 0. R-46, R-125, R-155.
- **A20 Import WATS** — 8 colonnes obligatoires + 16 optionnelles, 4 options, jamais-écrits, normalisation, TQE (« First Last » / « Last, First »), volume annuel, étapes Gate A / IPT. R-112..117.
- **A21 Import ECE** — parseur de feuille (travail, tables de montants, Information), mapping colonne → type ([saved]/[suggested]), parts et lignes générales (liste de mots), project steps, diff Add/Replace/Remove par dossier, recalcul des estimations, contrôle des coûts (tolérance 1 $), Edit ECE rejoué sans fichier. R-13, R-14, R-118..130.
- **A22 Change of level d'un type** — Convert avec fusion (PN Levels → Project) ou partage au centime (Project → PN Levels), passé conservé, totaux vérifiés, cas non convertis. R-169, F-120.
- **A23 Divers** — code de type (R-165) ; Paste a list (R-08) ; Set suppliers multi-PN Levels (R-11) ; état de quote (R-56, R-180) ; archive JSON vérifiée (R-147) ; Remove du guide (R-07) ; restauration par lot (R-05) ; Check Orders (F-110) ; confirmation PO ouvert (R-108) ; blocs [file] des ECE Comments (R-128).

## 4. Dimensions de configuration

- **Types d'activité** : 76 livrés en 5 stages (11 + 22 + 7 + 23 + 13 ; ex. `INIT_SSRB`, `LAUNCH_GATE_A`, `TAKEOVER_GCA` ; un inactif) — C-144..148 ; schéma C-46 ; défauts budget C-136 ; règle de code C-135.
- **Stages** : 5 (`S01`, `S02`, `S04`, `S05`, `S06` ; `S03` retiré), nom, couleur, On Transitions — C-131, C-149.
- **Milestone Template** « Default (from catalogue) » : 7 Milestones avec niveau, requis, Closing Activity — C-132, C-150 ; seuil Due Soon 28 j (C-70), états/couleurs (C-69, C-71).
- **Phase Template** eSync : 11 communes + variantes CR, CRAM (+ MD-CRAM), QS avec lead times et prédécesseurs — C-151..154 ; task templates documentés mais non livrés (10 checklists, C-155).
- **Value lists** : Substantiation Types (8 : CR, CRAM, MD-CRAM…, C-13), Project Types (non listés, C-14 ; repli *Unknown* C-111), Project Phase (6, C-157).
- **Statuts** : activité/tâche (5, C-29, C-159), document (5, C-124), PO fermés (C-97), versions (C-95), synonymes historiques (R-179).
- **Champs et colonnes** : colonnes fixes par défaut (8 et 6, C-11, C-12), ~50 champs optionnels (C-32), familles et couleurs (C-16, C-33), mise en page du formulaire PN Level (C-54), champs de Mass Update (C-43).
- **Budget** : entry types (C-73), Budget Types MANAGED/CAPITAL + UNKNOWN (C-162), 7 Expense Categories + ADJUSTMENT (C-161), Spread (C-48..50), filtres et défauts (C-74..86), 2 mois ouverts (C-88), rappel au 20 (C-89), précision 2 décimales (C-90), alert amount 30 000 et alert % 10 (C-17, C-18), seuils EVM (C-103), couleurs (C-102).
- **Devises** : USD (défaut, 1), CAD sans taux (C-139) ; quotes limitées à USD/CAD (C-129, à confirmer).
- **Documents** : 28 types (ex. `ERF`, `FORM_5012`, `NNPO` ; C-125, C-156), arborescence (C-126), extensions interdites (C-127), états Doc (C-128).
- **Sourcing** : rôles `CURRENT`/`FUTURE` (C-09), max 3 par rôle dans le guide (C-08), défauts (C-51), états de quote (C-53, C-130).
- **Imports** : mapping WATS (C-104..110), options (C-106..109) ; ECE : étapes, options, Cost Categories, correspondances de catégories, mots « ligne générale », titres Information, libellés de totaux et d'arrêt, tolérance (C-112..123).
- **Vues** : Agenda Weeks shown 1–26, défaut 4 (C-26), flags (C-28), seuil jaune 14 j (C-27) ; Gantt (C-56..66, C-164) ; Milestones (C-67, C-68) ; mode Schedule (C-37) ; vues nommées (C-35).
- **Limites** : Undo 10 (C-44), collage 2 000 cellules (C-41), Mass Update 50 000 (C-42), date minimale (C-40), archive 15 cases (C-23), événement 4 000 caractères (C-100).
- **Guide** : étapes, ancre *Gate A Completion*, template proposé eSync (C-02..07).
- **Libellés réservés** : `Missing`, `(no comment)`, `[BLOCKED]`, ADJUSTMENT, UNKNOWN, Unknown PN Level, Standard.

## 5. Propre à Excel

| Comportement Excel | Remplacement web |
| --- | --- |
| Add-in + classeur, Rebuild Workbook / Interface, Verify Installation, Show/Hide Data Sheets, Development Mode (F-27..29) | Schéma interne + migrations ; diagnostic d'intégrité au plus |
| Ruban, onglets contextuels, clic droit, formulaires modaux, seconde instance (F-03, F-24, F-25) | Navigation, menus contextuels, panneaux non bloquants ; garder double-clic, frappe directe, collage, Delete, Alt+Enter |
| Refresh manuel par vue (F-02, R-02) | Recalcul réactif ; garder manuels Update Line / Update All |
| Free area (F-26, R-22) | Colonnes de notes personnelles ou champs personnalisés |
| Filtre Excel, Freeze Panes | Filtres mémorisés, colonnes figées |
| Ctrl+S, AutoSave désactivé, éditeur unique, copie avant migration (R-03, R-145) | Sauvegarde automatique locale puis concurrence par enregistrement côté serveur |
| Document Root SharePoint (R-132, R-184) | Abstraction de stockage des pièces jointes |
| Copie Power BI à la sauvegarde (F-111) | Export / API des données calculées |
| Log `%TEMP%`, Open Log, Timings (C-143) | Journal d'activité intégré |
| Import Tracker v1, data updates numérotées (R-149) | Mécanisme générique de pack versionné ; import v1 seulement si une migration est demandée |
| Limites de feuille : 1 500 lignes Gantt, colonnes omises, 255 caractères | Supprimer |

## 6. Risques et points durs

1. **Calcul de dates deux niveaux** (A2) : nombreuses règles d'exception et messages d'aperçu ; exige une suite de tests de non-régression.
2. **Budget** : FORECAST jamais stocké, ajustements off target, granularité exclusive, arrondis au centime et conversions ; la matrice mêle cellules calculées et saisies avec beaucoup de refus contextuels (R-83..92).
3. **EVM sans avancement saisi** : progrès par le temps et fenêtre planifiée décalée (R-104..106), exemples chiffrés à reproduire.
4. **Import ECE** : parseur d'une mise en page Excel ; le rendre « mapping configurable » est le point le plus difficile à généraliser ; l'import WATS se prête mieux à un mapping déclaratif.
5. **Level porté par le type** et conversion (R-169) ; modèle strict project | part | type à exprimer dans un moteur à WBS récursif (tâches à un seul niveau).
6. **Milestones informatifs** : toute approbation bloquante serait un ajout ; incohérences livrées à trancher (QS sans Gate C Approval, CRAM sans DVP Approval requis par Gate C, « 14 tests » dont 13 nommés, S04 = « 03 »).
7. **Concurrence et identité** : éditeur unique, réglages partagés par l'équipe, auteur = utilisateur Office, aucun droit ; à décider (préférences par utilisateur ou par équipe).
8. **Undo partiel** : liste longue de non-annulables (R-42), à reproduire ou élargir.
9. **Non couvert** : inventaire documentaire seulement ; Project Types, devises, couleurs des stages, plusieurs défauts Gantt/Budget non listés ; schéma de données hors périmètre (§ 4) ; règles en double à vérifier dans le code (fin tapée et lead time ; répartition annuelle historique, R-157).
10. **Feuille de route non livrée** (F-132) : statuts alignés SPARK, import des actuals, exports de formulaires, reporting par supplier — extensions à prévoir, hors parité.
