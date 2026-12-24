# Condensé 03 — Schedule Matrix (SMX) : grille éditable, vues, menus, saisie en place

Source : `inventaire/03-schedule-matrice-et-vues.md` (F-SMX-01..42, R-SMX-01..95, C-SMX-01..84). Les ids renvoient au détail (messages exacts compris).

## 1. Concepts et entités

- **Schedule Matrix** : grille pivot « lignes = enregistrements, colonnes = champs fixes + un type d'activité par colonne ». Deux instances : « Project Schedule » (lignes = projets) et « PN Level Schedule » (lignes = PN Levels) (R-SMX-01..03). → **Vue matrice générique** paramétrée par : entité de ligne, catalogue de champs, entité « cellule » (work item) et dimension de colonne (type).
- **Projet** (`tb_projects`, clé métier Project Number ; statut, devise, Phase Template, dates Start/End). → entité racine configurable.
- **Part** (`tb_parts`) et **Supplier** (`tb_suppliers`) : référentiels partagés, montrés sur plusieurs lignes. → entités de référence.
- **PN Level / Transition** (`tb_transition`, couple projet + part, dédoublonné, premier gagne ; codes fournisseur actuel/futur, copies dénormalisées de noms). → élément de travail de niveau 2, lié à Projet, Part et deux Suppliers.
- **Sourcing** (`tb_sourcing`, rôle CURRENT/FUTURE par transition : Supplier Number, Material Supply Mode, coûts) et **Part demand** (par année). → sous-enregistrements à rôle, servant de sources de champs « lookup ».
- **Activité** (`tb_activities` : type, statut, Forecasted Completion Date, Comments, Lead Time, Currency, Spread Mode, coût prévu) placée à (ligne, type), première rencontrée gagne (R-SMX-05). → work item typé rattaché à un niveau de ligne.
- **Tâche** (`tb_tasks` : Title, Status, Forecast Date, Comments, Completed On). → sous-item de checklist ; colonne par titre.
- **Activity Type** (Level, Sort Order, Stage, Task Template, Default Lead Time, Is Active) et **Stage** (nom, ordre, couleur). → type de work item + groupe/phase de colonnes ; `Level` = niveau de ligne auquel le type s'attache (à généraliser au-delà de PROJECT / autre).
- **Colonne fixe** (catalogue de 94 : code, en-tête, famille, table.colonne, drapeaux K/E/H/D/N, lien sourcing). → **définition de champ** par entité (type, obligatoire, éditable en grille, masqué par défaut, clé, source lookup/calcul).
- **Famille de colonnes** (Project, Part, Transition « PN Level », Supplier, Computed ; rang, couleur). → groupe de champs.
- **Mode d'affichage** (Dates, Next Deadline, Comments, Lead Time, Forecasted Cost, + Tasks). → « projection de cellule » : quel attribut du work item est montré/édité.
- **Vue nommée** (`tb_schedule_views` : colonnes+ordre, mode, stages cachés, volets figés ; « Standard » implicite). → saved view par instance de grille.
- **Geste** : unité transactionnelle (frappe, collage, Delete, Mass Update, formulaire) = un commit, un rafraîchissement, une entrée Undo, refus groupés.
- **Zone libre** : notes personnelles à droite de la table. → panneau de notes/colonnes personnelles.
- Dérivés non stockés : Current Step, Project Status (Current Step), Other Current Suppliers, échéance combinée, total de ligne, état de cellule de coût, « (modified) », « Last refreshed ».

## 2. Capacités que le moteur générique doit offrir

1. **Grille matricielle à colonnes dynamiques** : colonnes fixes puis colonnes par type (triées par `Sort Order` puis nom), sous-colonnes de tâche optionnelles, colonne de total conditionnelle ; bandes d'en-tête par stage/type ; titre, horodatage, ligne d'information. Paramétrable : entité de ligne, règle d'inclusion des lignes, règle d'existence d'une colonne, regroupement. (F-SMX-01..04, R-SMX-01..05, 09, 11..14)
2. **Projections de cellule (modes)** commutables, avec priorité et exclusions (Next Deadline ⟂ Tasks), libellés par mode ; mode global ou par utilisateur. (F-SMX-05..10, R-SMX-18..27, C-SMX-06..11, 21)
3. **Sélecteur de colonnes** : listes Available (groupée par famille) / Shown, ordre, Default, colonnes clés non retirables ; « Hide This Column ». (F-SMX-11..12, R-SMX-06..08, C-SMX-02..05)
4. **Masquage de groupes de colonnes (stages)** par grille ; les colonnes masquées comptent toujours dans les calculs. (F-SMX-13, R-SMX-10, 81)
5. **Vues enregistrées** : Save View As / Save View / Apply / Rename / Delete / Manage, vue par défaut réservée, indicateur « (modified) », éléments disparus ignorés et signalés. (F-SMX-14..17, R-SMX-76..80, 82..84, C-SMX-14..21)
6. **Filtre par colonne** (valeur, date, couleur) conservé aux rafraîchissements, perte annoncée. (F-SMX-18, R-SMX-40, C-SMX-75..76)
7. **Figeage de volets** par défaut calculé, jamais écrasé une fois choisi. (F-SMX-19, R-SMX-39)
8. **Édition en place multi-entités** : chaque champ écrit dans son enregistrement propriétaire (projet, part, PN Level, fournisseur, ligne de sourcing par rôle), validation par genre (TEXT, DATE, QUANTITY, LIST, RECORD), obligatoires, lecture seule avec message « où modifier ». (F-SMX-20..26, R-SMX-41..59, C-SMX-37..43)
9. **Création implicite** d'un work item ou sous-item en tapant dans une cellule vide (selon le mode). (R-SMX-44, 50)
10. **Collage de bloc** valeurs seules, un commit, refus dédoublonnés « N cells: … », plafonnés. (F-SMX-27, R-SMX-60..62, C-SMX-62..63)
11. **Delete contextuel + suppression logique** restaurable, dialogues Oui/Non/Annuler, texte d'impact, compte rendu. (F-SMX-28, R-SMX-63..67, C-SMX-64)
12. **Mass Update** : sélection multi-zones → famille unique d'enregistrements, formulaire à cases à cocher, plan d'écriture, confirmation chiffrée, résultat. Paramétrable : champs offerts par entité, genres, Append/Replace. (F-SMX-29, R-SMX-68..75, C-SMX-65..71)
13. **Workflow de statut** : familles « fermant » (Completed/Cancelled), cascades (clôture des tâches, réouverture par date). (R-SMX-17, 44, 50, 74)
14. **Mise en forme conditionnelle** ordonnée par mot d'état et par échéance relative à « aujourd'hui », basculant au changement de jour sans action. (F-SMX-38, R-SMX-35, 38, C-SMX-44..52)
15. **Menus contextuels déclaratifs** (cellule, en-tête, menu View) : entrées avec drapeaux W (écrit), C (cochable), E (si activée), O:/X: contexte ; règles d'activation ; double-clic → formulaire adapté. (F-SMX-30..36, R-SMX-84..91, C-SMX-72..74)
16. **Undo de session** : 10 gestes, refusé si la donnée a bougé, exclusions listées. (F-SMX-37, R-SMX-92)
17. **Lecture seule** : écritures refusées en amont, entrées W grisées sous « Read-only: <raison> », consultation et vues permises. (F-SMX-40, R-SMX-82)
18. **Détection de péremption** : geste sur un modèle périmé → rafraîchir, annuler, prévenir. (R-SMX-15..16, 41, 44)
19. **Rafraîchissement incrémental** (signature de structure → complet, sinon lignes modifiées). (F-SMX-03, R-SMX-15)
20. **Champs calculés et lookup** déclarables (STEP, PSTEP, OCS, premier sourcing FUTURE, demande de l'année). (R-SMX-28..33)
21. **Zone de notes utilisateur** attachée à la grille. (F-SMX-39, R-SMX-93)
22. **Assistant de création en lot** (croisement lignes × types, Review, verdicts) et **filtres de vues listes** (Agenda, Milestones) : règles pures seulement ici. (F-SMX-41..42, R-SMX-94..95, C-SMX-81..84)
23. **Couleurs éditables depuis l'en-tête** (famille, stage) et changement du stage d'un type. (F-SMX-35..36, R-SMX-36..37, C-SMX-22..28)

## 3. Algorithmes à coder

- **Construction des lignes** (R-SMX-02..04) : PN Level = transitions à projet ET part non vides, clé normalisée projet|part, premier gagne, groupées par projet en ordre de première apparition. Project = projets ayant une transition, puis projets ouverts sans transition (vide = ouvert) ; projet clos sans transition absent. Supprimés logiques exclus, tâches d'activité cachée aussi.
- **Placement des activités** (R-SMX-05) : (ligne, type) → première activité gagne ; orphelines (type de niveau part sans transition, type PROJECT portant un Part Number) comptées et journalisées, non montrées.
- **Colonnes d'activité** (R-SMX-09) : un type par type RENCONTRÉ dans les activités (pas le référentiel ; `Is Active` ignoré) ; grille selon `Level` (inconnu → PN Level) ; tri `Sort Order` (vide = dernier) puis nom ; libellé = première graphie.
- **Colonnes de tâche** (R-SMX-11) : union insensible à la casse des titres par type, ordre du `Task Template` puis ordre de rencontre ; cellule = première tâche de ce titre.
- **ResolveLayout** (R-SMX-06..08) : codes inconnus/répétés/non offerts ignorés, clés manquantes remises en tête, ordre stocké = ordre affiché, égal au défaut → stocké vide.
- **Colonnes masquées par stage** (R-SMX-10) : type sans stage ou stage inconnu jamais caché ; id disparu ignoré.
- **Troncature par largeur** (R-SMX-13) : types affichés tant qu'ils tiennent, le premier qui ne tient pas et tous les suivants omis, note « N activity type(s) not shown… ». Propre à Excel mais le total de ligne en dépend.
- **Bandes d'en-tête** (R-SMX-14) : séries contiguës de même stage, « (no stage) », bande de type en mode Tasks.
- **Mode servi et libellés** (R-SMX-26..27) : priorité Comments > Lead Time > Forecasted Cost > Next Deadline (si Tasks coupé) > Dates ; table d'écritures de drapeaux par commande (Comments ne touche pas Deadline).
- **Valeur de cellule par mode** : Dates (R-SMX-18 : vide / mot d'état / date / « Missing ») ; Comments (R-SMX-20) ; Lead Time (R-SMX-21 : propre 0..36500, illisible montré tel quel, sinon défaut du type stylé) ; tâche (R-SMX-25).
- **CombineDeadline** (R-SMX-19) : min(date de l'activité, plus proche `Forecast Date` des tâches en cours) ; la tâche possède la date si strictement antérieure ou si l'activité n'en a pas ; mémoriser le propriétaire pour la saisie (R-SMX-45).
- **Coût prévu par cellule** (R-SMX-22) : somme des lignes FORECAST en devise du projet (sinon devise par défaut), au cent ; sans taux → « no rate (<DEV>) ».
- **État de cellule de coût** (R-SMX-23) : priorité CONVERTED > CLOSED > MANUAL > EDITABLE ; note associée ; seule EDITABLE est saisissable.
- **Total de ligne** (R-SMX-24) : somme de TOUTES les activités de la ligne, colonnes masquées comprises ; « no rate » exclus et comptés.
- **Current Step / PSTEP / OCS / lookups** (R-SMX-28..33) : activité ouverte au plus petit `Sort Order` → « <stage> - <type> », « All steps closed », statut de transition prioritaire ; OCS = nb CURRENT − 1 si > 0 ; première ligne FUTURE ; demande de l'année civile courante ; replis sur copies dénormalisées ; commentaires ECE aplatis et coupés à 255.
- **Rafraîchissement par signature** (R-SMX-15) et **contrôle de péremption avant geste** (R-SMX-16).
- **Pipeline d'un geste de saisie** (R-SMX-41, 11 étapes ordonnées) : garde-fous, exclusion des lignes masquées, lecture seule, ouverture Undo, aiguillage Delete, application cellule par cellule, contrôles de fin, un commit, refus groupés.
- **ClassifyEntry** (R-SMX-43) : erreur → vide → statut (insensible à la casse, AVANT date) → date `yyyy-mm-dd` ou `dd-mm-yyyy`, ≥ 2000-01-01 → invalide.
- **Saisie activité** (R-SMX-44..47) : création si cellule vide + statut/date (le type sème sa checklist) ; une date ROUVRE une activité fermée ; statut avec cascades ; Comments et Lead Time ne créent jamais ; Lead Time égal au défaut sans valeur propre → rien écrit ; aucun recalcul de dates.
- **Saisie tâche** (R-SMX-50) : création (Open, titre de colonne) si l'activité existe ; statut fermant → `Completed On` ; date sur tâche fermée → In Progress + réouverture de l'activité ; cas particulier du commentaire.
- **Saisie de coût tout ou rien** (R-SMX-48) : ~10 contrôles ordonnés par cellule, un refus annule tout ; détection de nombre ambigu, pourcentage, date ; vide = 0 ; tolérance demi-cent ; confirmation si plusieurs activités ; une écriture par activité.
- **Cellule de coût verrouillée → outil** (R-SMX-49) : choix Spread ou formulaire selon l'état, question courte ou liste, transmission conditionnelle du montant, cas « les mois dépassent déjà ».
- **Validation des champs fixes** (R-SMX-51..55) : genre, obligatoires, correspondance de liste (casse, espaces, tirets, soulignés ignorés ; graphie canonique stockée), résolution RECORD (projet tolérant les zéros de tête ; template par id puis nom ; fournisseur par numéro ou nom, homonymes refusés, on stocke le numéro, jamais de renommage).
- **Conflits intra-geste** (R-SMX-56), **ordre Start/End sur le couple final** (R-SMX-57), **verrou de devise si budget** (R-SMX-58), **propagation du nom de projet** (R-SMX-59), **regroupement des refus** (R-SMX-60 : 5 textes max).
- **Delete** (R-SMX-63..67) : décision d'après ce que la cellule MONTRAIT (date → effacer ; état → supprimer ; vue de champ → vider) ; blanc collé sur un état sans effet ; activités requises par un Milestone refusées ; question à trois issues pour sélection mixte (défaut Cancel) ; ordre dates → tâches → activités.
- **Mass Update** : lecture de sélection visible et famille unique (R-SMX-68..69) ; validation (R-SMX-71) ; AppendText (R-SMX-72) ; BuildPlan avec SameValue, création optionnelle, statut fermant réécrit après la date (R-SMX-73) ; comptage clôtures/réouvertures (R-SMX-74) ; ordre d'écriture par entité, confirmation et résultat (R-SMX-75).
- **Vues** : NameProblem (R-SMX-77), ApplyView (R-SMX-79), calcul de « (modified) » et ligne d'information (R-SMX-80).
- **Conservation du filtre** (R-SMX-40) : réattachement par en-tête identique et même famille de format.
- **Figeage par défaut** (R-SMX-39 : seuil 0.5 de fenêtre défilable).
- **Résolution de menu** : contexte (grille + genre de colonne), drapeaux, activation (R-SMX-85, 88), nature d'un en-tête (R-SMX-87), ligne mémorisée par clé (R-SMX-89), aiguillage du double-clic (R-SMX-90), clé de réévaluation des commandes (R-SMX-91).
- **Assistant de lot (pur)** (R-SMX-94) : compteurs du résumé, fusion Back/Next par clé « TransitionID|TypeCode », priorité des verdicts, doublon dans le lot, devises multiples.
- **Filtres Agenda / Milestones (purs)** (R-SMX-95) : bornes 1..26, codes de filtre, bascule vers ALL, ligne de rappel et compteurs.

## 4. Dimensions de configuration

- **Catalogue de champs par grille** : 94 colonnes livrées (ex. `PN` « Project number (RSG/PID) » clé ; `T.NNPO` éditable ; `T.UPRICE` lookup nombre) avec famille, propriétaire, drapeaux K/E/H/D/N, rôle de sourcing — C-SMX-01 ; clés (C-SMX-04) ; offre par grille (C-SMX-05) ; obligatoires : 13 (C-SMX-37) ; import ECE lecture seule : 7 (C-SMX-38) ; lookups : 4 (C-SMX-39).
- **Colonnes par défaut** : Project = PN, PNAME, P.MAM, P.BCM, P.ECAR, PIO ; PN Level = PN, T.NNPO, T.DVPM, T.SPACE, PART, PDESC, T.ENGINE, T.PPAP (C-SMX-02..03).
- **Familles** : 6 codes, 5 libellés, rangs, couleur d'en-tête par famille (toutes #305496) — C-SMX-22..27.
- **Types et stages** : `Level`, `Sort Order`, `Stage`, `Task Template` (titres séparés par « | »), `Default Lead Time` ; couleur de stage `#RRGGBB` — C-SMX-28..29 (contenu livré par un autre sous-système).
- **Statuts** : OPEN, IN PROGRESS, BLOCKED, COMPLETED, CANCELLED + alias lus COMPLETE, CANCELED ; familles fermantes (C-SMX-31) ; statut de part Active/Inactive (C-SMX-32).
- **Listes fermées** : P.STAT, P.PHASE, P.GWT (C-SMX-33), P.TYPE (toutes valeurs), SUBST (valeurs actives), P.CUR (devises configurées) — C-SMX-34..36.
- **Modes** : 5 drapeaux, priorité, libellés et textes de mode (C-SMX-06..11, 21).
- **Vues** : nom réservé « Standard », 60 caractères, « | » interdit, id `VW-NN`, table livrée vide (C-SMX-16..20) ; stages cachés et vue active par grille (C-SMX-12..15).
- **Mots d'état** : « Completed », « Cancelled », « Missing », « (no comment) », « All steps closed », « (no stage) » (C-SMX-30).
- **Règles de couleur** : 6 règles ordonnées + styles Lead Time par défaut et états de coût (C-SMX-45..52) ; seuil « échéance proche » 14 jours (C-SMX-44) ; légende (C-SMX-53).
- **Saisie** : formats de date, date minimale 2000-01-01, Lead Time 0..36500, format et tolérance des montants 0.005 (C-SMX-41..43, 54..55) ; en-tête du total (C-SMX-56).
- **Charte** : police, couleurs, hauteurs, largeurs par genre de colonne (C-SMX-57..59) ; seuil de figeage (C-SMX-60).
- **Plafonds et listes tronquées** : 2 000 cellules par geste, 5 refus, 10 tâches / 5 échecs, 50 000 cellules, 32 767 caractères, 10 éléments, 3 filtres nommés (C-SMX-62..66, 71, 75).
- **Mass Update** : champs par entité (PN Level 9, activité 4, tâche 3), Append/Replace (défaut Append), séparateur `__________`, choix obligatoire pour cellules vides (C-SMX-67..70).
- **Menus** : cellule (10 catégories, ~45 entrées, R-SMX-86), en-tête (R-SMX-88), View (R-SMX-84) — C-SMX-72..74.
- **Autres écrans** : Weeks shown 1..26 défaut 4 ; filtre Show à 6 codes ; filtre Project ; 4 verdicts de lot (C-SMX-81..84) ; année de demande (C-SMX-80).
- **Messages** : tous les textes de refus, questions et barres d'état sont à externaliser (gabarits à variables) — voir chaque R-.

## 5. Propre à Excel

- Détection de lignes/colonnes insérées, triées, écrasées ; saisie sur les en-têtes ; réparation des formats après collage (R-SMX-41, 62) → sans objet : grille contrôlée ; garder « collage = valeurs seules ».
- Règle « cellule laissée telle quelle » (R-SMX-42) → comparer valeur d'édition initiale/finale ; garder l'exception Lead Time.
- Plafonds 2 000 / 50 000 cellules, 32 767 caractères, chunking d'adresses → limites applicatives configurables ou supprimées.
- Repère du jour par nom de classeur (R-SMX-38) → date calculée à l'affichage + minuterie de minuit.
- Zone libre glissante, frontière, troncature des types, report des redessins (R-SMX-13, 93) → notes/colonnes personnelles par ligne ou panneau ; défilement horizontal, donc plus de types coupés.
- Note de coût portée par le format numérique, hauteur doublée (R-SMX-23) → sous-libellé de cellule.
- Filtre automatique réattaché par en-tête (R-SMX-40) → état de filtre lié à l'id de champ ; filtres par couleur → filtres par état.
- Volets figés en ligne/colonne 0..16384 (R-SMX-39, 78) → « colonnes épinglées » + en-tête collant.
- Ruban, ids de contrôles, commandes Copy/Paste d'Excel (R-SMX-84, 86) → barre d'outils et menus web ; presse-papiers du navigateur.
- Barre d'état, boîtes Oui/Non/Annuler → toasts et dialogues modaux aux mêmes textes.
- Patch de lignes et signature (R-SMX-15) → rendu réactif ; garder « un rafraîchissement par geste ».
- Réglages de classeur partagés → préférences par utilisateur ou par espace (à trancher).
- Couleurs BGR entières → hexadécimal.
- Bandes « centrées sur la sélection, jamais fusionnées » → en-têtes groupés natifs.

## 6. Risques et points durs

1. **Delete contextuel** (R-SMX-63..66) : même touche = effacer une date ou supprimer l'enregistrement selon ce que la cellule montrait ; dialogues et texte d'impact font partie du contrat.
2. **Écriture multi-entités depuis une ligne** avec enregistrements partagés, conflits intra-geste et chemins d'écriture distincts (direct, propriétaire du formulaire, ligne de sourcing par rôle) (R-SMX-51, 56).
3. **Deux régimes transactionnels** : refus cellule par cellule partout, tout ou rien en Forecasted Cost (R-SMX-48) ; cellules verrouillées renvoyant vers Spread ou formulaire (R-SMX-49), dépendants du budget et des devises (autre sous-système, non lu).
4. **Effets de bord statut/date** : une date rouvre un enregistrement fermé, un statut fermant ferme les tâches, une tâche rouvre son activité ; ordre d'écriture critique en Mass Update (R-SMX-73..75).
5. **Colonne n'existant que si une activité du type existe** (R-SMX-09) et répartition par la seule valeur `Level` = PROJECT : à généraliser en « niveau de ligne » ; décider si les types configurés vides s'affichent.
6. **Portée des réglages** : modes globaux aux deux grilles et à l'équipe, colonnes/stages/vue active par grille, vues nommées partagées ; appliquer une vue peut marquer l'autre grille « (modified) » (R-SMX-79). En serveur : choisir ce qui devient préférence utilisateur.
7. **Concurrence** : modèle mono-rédacteur, péremption résolue par « rafraîchi, refaites le geste » ; sur serveur il faut un contrôle de version par enregistrement ; Undo refusé si la donnée a bougé et ne recalcule rien (R-SMX-16, 92).
8. **Lead Time sans recalcul** : la saisie ne recalcule aucune date, l'utilisateur lance Update Line / Update All (non annulables) (R-SMX-47).
9. **Désaccords documentation/code** (le code fait foi) : colonnes par défaut, liste P.CUR, Lead Time en Mass Update, « Transition » vs « PN Level », sous-menu « Budget » inexistant ; libellés incohérents « Next Deadline / Next Deadline Date / Next Deadline date ».
10. **Non couvert par l'inventaire** : fenêtre `frm_schedule_columns` (décrite d'après le SOP) ; règles d'activation des entrées `Sch_*`, `Doc_*`, `Bsl_*`, `Ref_*` ; contenu des listes P.STAT, P.PHASE, P.GWT ; dépendances non lues (Sch_Activities, Sch_Tasks, Sch_Transitions, Sch_Sourcing, Sch_ActivityBudget, Sch_Batch, Dat_Forecast, Dat_Currencies, Dat_Spread, Dom_Undo, Dom_Dates, Dom_Gates, Dom_Agenda) ; `ribbon/base.xml` ; sections du SOP sur lot, formulaire PN Level, recalcul de dates, baselines, Gantt, Milestones. R-SMX-94..95 ne donnent que les règles pures d'écrans appartenant à d'autres sous-systèmes.
