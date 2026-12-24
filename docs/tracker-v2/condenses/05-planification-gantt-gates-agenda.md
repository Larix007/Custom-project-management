# Condensé 05 — Planification, baselines, Gantt, Milestones, Agenda (PLN)

Source : `inventaire/05-planification-gantt-gates-agenda.md` (F-PLN-01..58, R-PLN-01..77, C-PLN-01..68). Tous les messages sont en anglais et à reprendre tels quels (textes exacts dans les R- cités).

## 1. Concepts et entités

- **Activity** (`tb_activities`) : Project, Part Number (vide = *project step*), Activity Type (référencé par NOM), Status, `Forecasted Completion Date` (date de FIN ; aucune date de début stockée), `Completed On`, `Lead Time`, `Predecessors` propres, `Postponed Until`, `Comments`, `Cancellation Justification`, soft delete. → *work item* typé, daté par sa fin, durée = attribut ; début dérivé.
- **Activity Type** (catalogue) : Code, Name, `Predecessors` (codes), `Parallel With Previous`, `Is Active`, `Level` (PROJECT / autre), `Default Lead Time`, `Sort Order`, `Stage`. → *type de work item* portant le **gabarit de réseau** (dépendances définies entre types, pas entre items) et la durée par défaut.
- **Ligne de calcul** : les project steps d'un projet (clé `PROJET|`) ou un PN Level (`PROJET|PART`) ; au plus UNE activité ouverte par type et par ligne (R-PLN-03, 07). → *portée de planification* = conteneur (projet ou sous-conteneur de niveau 2) instanciant le gabarit.
- **PN Level / Transition** (projet × part) et **Part** → conteneur de second niveau lié à une entité de référence.
- **Task** (`tb_tasks`, table facultative) : enfant d'une activité, un seul niveau, `Forecast Date`, Status, `Postponed Until`, `Comments`. → sous-item.
- **Projet** : `Project Start date (Handoff de WATS)`, `Project End Date` (bornes de repli), `Milestone Template`, statut. → conteneur racine avec bornes de planification.
- **Stage** (`tb_project_stages`) : Name, Color, `On Transitions`, Sort Order ; attribué au type. → *phase* colorée servant aux synthèses.
- **Milestone Template / Milestone** : modèle → Milestones (Name, Level PROJECT ou part, `Milestone Type Code` = type de clôture, `Required Type Codes`, Sort Order). État entièrement DÉRIVÉ des activités, aucun geste d'approbation. → *jalon dérivé par règle* (type de clôture + types requis) évalué par portée.
- **Schedule baseline** (`tb_schedule_baselines` + `_dates`) : version numérotée par projet, Version Name, Reason, Approved By, Taken On/By, Fingerprint ; lignes figées par activité et par tâche. → *instantané immuable versionné* d'un jeu de champs, avec empreinte d'intégrité.
- **Baseline du Budget** : versions DRAFT / CURRENT / SUPERSEDED de lignes `tb_budget_entries` d'Entry Type BASELINE. → *révision avec brouillon et approbation* (workflow de version). Ne pas fusionner avec la Schedule baseline (§5.2).
- **Vues dérivées** : Gantt Chart, Milestones, Agenda, Baseline Comparison — entièrement recalculables ; seule saisie : Comments de l'Agenda (§4.3).
- **Réglages de vue** (`tb_settings`, clés `Tracker_Gantt*`, `Tracker_Milestone*`, `Tracker_AgendaWeeks`) → préférences de vue persistées.

## 2. Capacités que le moteur générique doit offrir

1. **Moteur de planification sur commande** avec aperçu, exclusions motivées, notes et confirmation chiffrée ; jamais de recalcul automatique. Paramétrable : modes (From Selected / First / Last Date), portée (Update Line = projet entier, Update All = tous les projets), annulabilité. F-PLN-01..07, 09 ; R-PLN-19..23.
2. **Réseau de dépendances par gabarit de types**, surchargeable par item ; chaîne implicite par ordre ; détection de boucles. Paramétrable : type de lien (FS seul livré), lag (aucun), calendrier (jours calendaires), unité et plafond de durée. R-PLN-01, 02, 05, 06 ; C-PLN-01..08, 10, 13.
3. **Planification multi-niveaux couplée** (conteneur ↔ sous-conteneurs) avec dates fixées / tenues. R-PLN-03, 04, 12, 16, 17.
4. **Chemin critique et marges** par portée, exposés aux vues et en API. F-PLN-08, 31 ; R-PLN-24, 50.
5. **Instantanés immuables versionnés** : champs obligatoires et longueurs, numérotation sans réutilisation, prise groupée, liste, détail, état Intact / Altered, signalement des versions orphelines. Paramétrable : champs figés, champs obligatoires, critère « projet ouvert ». F-PLN-10..13, 16, 17 ; R-PLN-25..30 ; C-PLN-18..22.
6. **Comparaison de deux versions** (ou version contre état courant) : vue tabulaire filtrable, synthèse, Added / Removed, rafraîchissement. F-PLN-14, 15 ; R-PLN-31..33 ; C-PLN-23.
7. **Workflow de révision avec brouillon** (un DRAFT et un CURRENT au plus par projet) : Start (depuis forecast ou vide), Update from Forecast, Apply (approbateur), Discard, saisie en grille mensuelle, collage tout ou rien, Compare Versions. F-PLN-18..22 ; R-PLN-34..40 ; C-PLN-25..28.
8. **Vue Gantt** en lecture seule : niveaux de lignes au choix, barres / jalons / sans date, synthèses par phase, sous-items, marques de jalons, chemin critique, ligne de baseline, échelle de temps, ligne Today, ligne d'information, légendes, périmètre un / tous. F-PLN-23..36 ; R-PLN-41..53 ; C-PLN-29..43.
9. **Vue Milestones** : liste triée par urgence, compteurs, filtres Show / Project persistés, filtres rapides à bascule, détail par type requis, création des activités manquantes, contrôle d'un modèle. F-PLN-37..48 ; R-PLN-54..63 ; C-PLN-44..55.
10. **Vue Agenda** : blocs Overdue + semaines, groupes item + sous-items, flags, blocage, fenêtre réglable, ligne d'information. F-PLN-49..52, 58 ; R-PLN-64..73, 75, 77 ; C-PLN-56..63.
11. **Saisie en place limitée à un champ** dans une vue dérivée, avec contrôle de concurrence optimiste et une entrée d'undo. F-PLN-53 ; R-PLN-76.
12. **Report de suivi** (snooze) indépendant des dates planifiées, avec avertissements. F-PLN-55 ; R-PLN-74 ; C-PLN-65.
13. **Actions contextuelles par ligne** (action rapide au double-clic, menu : éditer, clore, supprimer, ajouter une tâche, ouvrir fiches liées, Budget, Documents, Quotes, listes) et **navigation inter-vues** (`Show in Schedule` avec avertissement si la cible est filtrée ou masquée). F-PLN-35, 47, 54, 56, 57.
14. **Mode lecture seule** grisant les gestes d'écriture avec raison affichée ; vues dérivées non éditables. F-PLN-36 ; §5.3.
15. **États dérivés par seuils de dates** (overdue / near / normal), couleurs par état, recalculés à la lecture (changement à minuit). R-PLN-41, 56, 70.
16. **Persistance des réglages de vue** avec valeurs de repli tolérantes (valeur inconnue = défaut). R-PLN-52, 60, 75.
17. **Rapports texte copiables** et messages de refus explicites partout (détail de version, Milestone Detail, Compare Versions).

## 3. Algorithmes à coder

**A1. Construction du réseau** (R-PLN-01, 02). Entrées : catalogue de types, surcharges par activité. Tri topologique de Kahn amorcé dans l'ordre `Sort Order` puis nom ; codes inconnus ignorés ; séparateurs « ; » et « , ». Si aucun type n'a de prédécesseur : chaîne implicite, `Parallel With Previous` partage les prédécesseurs du précédent. Surcharge : le premier texte propre d'un type remplace celui du type ; un PN Level hérite des textes propres des project steps pour les types qu'il ne porte pas. Boucle catalogue = réseau invalide ; boucle propre = ligne exclue.

**A2. Entrées d'une ligne** (R-PLN-03, 04, 05, 07). Par type : activité ouverte d'abord, sinon date la plus tardive ; date = forecast (ouverte) ou `Completed On` sinon forecast (Completed). Ignorées : Cancelled, supprimées, type inconnu, « gardées par un changement de niveau ». Nœud PRÉSENT = activité ouverte d'un type actif ; sinon TRAVERSÉ (durée 0, jamais écrit). Lead time effectif = propre (0 valide) sinon défaut du type ; entier 0..36500. Exclusions LINE / NO_DATE / LOOP : deux ouvertes du même type, boucle, lead time illisible, ancre sans date.

**A3. Passe avant `PlanForward`** (R-PLN-06, 08). fin = max(fins des prédécesseurs) + durée ; nœud fixé finit à sa date (repoussé à la base s'il n'est pas tenu) ; cascade de repli : orpheline → date existante → borne de départ ; nœud absent transmet la base ; la propagation « atteint » s'arrête à un nœud tenu.

**A4. Passe arrière `PlanLate`** (R-PLN-09). Fin au plus tard = date propre, sinon échéance, sinon min des débuts au plus tard des successeurs ; un lead time illisible empoisonne ses prédécesseurs.

**A5. Calcul ancré amont `PlanAnchored`** (R-PLN-10). Dates au plus tard depuis l'ancre, puis branches démarrant ensemble (début de branche = plus tôt des débuts au plus tard des racines), placement au plus tôt plafonné à la fin au plus tard ; ancêtres fixés et coupures traités à part.

**A6. Calcul ancré aval `PlanDownstream`** (R-PLN-11). Propagation « lié » depuis l'ancre ; lié sans prédécesseur daté = reste sans date avec raison ; non lié = orpheline, sinon date propre.

**A7. Couplage des deux niveaux par rondes** (R-PLN-12). Date fixée / tenue : un PN Level prend le project step du type qu'il ne porte pas ; la ligne projet prend la date la plus tardive des PN Levels (tenue si toutes Completed). Rondes projet puis PN Levels, recalcul seulement si les entrées changent, arrêt à stabilité, maximum n + 2 rondes sinon refus « date each other in a loop » (5 types nommés) ; boucle de couplage cherchée avant.

**A8. Mode From Selected Date** (R-PLN-13). Détermination des lignes ancrées selon l'origine (project steps, PN Level, Update All), points de départ des autres lignes, cas de l'ancre Completed datée conservée ; douze messages de refus.

**A9. Mode From First Date** (R-PLN-14, 18). Ancre = première activité ouverte datée (départage : nœud le plus bas, puis rang de ligne) ; S abaissé par A4 en rondes ; repli `Project Start Date`, puis plus ancienne Completed, sinon refus.

**A10. Mode From Last Date** (R-PLN-15). A9 puis décalage global des dates ouvertes pour atteindre D (dernière ouverte datée, sinon `Project End Date`), 15 passes au plus ; D inatteignable = dates de From First Date + note, ou refus.

**A11. Règle de l'orpheline** (R-PLN-16). Activité sans prédécesseur : finit lead time après la « première activité » F (ligne projet, sinon son PN Level) ; bloquée si elle mène à F ; restreinte en mode Selected.

**A12. Coupures d'une ligne ancrée** (R-PLN-17). Liens coupés vers les types portés par l'autre niveau ; l'amont d'une coupure non stable garde ses dates ; trois notes.

**A13. Plan d'écriture et textes** (R-PLN-19..22). Diff : seules les dates changées d'activités ouvertes (comparaison au jour), jamais l'ancre ; écriture atomique forecast + un seul `Updated On`. Phrase de niveaux, question de confirmation, notes (dates passées, sans date, départs conservés).

**A14. Marges et chemin critique** (R-PLN-24). Par ligne, passe arrière depuis la fin la plus tardive ; durée 0 si illisible ; critique si marge ≤ 0 ; vide si doublon de type ou catalogue invalide.

**A15. Empreinte de baseline** (R-PLN-29). FNV-1a 32 bits par ligne canonique (séparateur caractère 31), somme modulo 2^32 indépendante de l'ordre, combinée à l'en-tête (Taken On à la seconde) ; format « F1-xxxxxxxx » ; recalcul à chaque lecture.

**A16. Prise de baseline** (R-PLN-26..28). Numéro = max + 1, lignes dédoublonnées hors supprimés, lignes écrites avant l'en-tête, refus si aucun item.

**A17. Comparaison de baselines** (R-PLN-31..33). Appariement par clé `activity id[|task id]`, gap = B − A en jours, Added / Removed, tri (PN Level, date, libellé), synthèse sur les activités seules (Late, Biggest slip, End dates, End date gap).

**A18. Instantané du forecast budgétaire** (R-PLN-37). Entrées FORECAST → lignes BASELINE (mois au 1er, arrondi au cent, DERIVED), plus réels des activités annulées ; diff brouillon / instantané (updates, ajouts, suppressions) par clés d'appariement ; rapport.

**A19. Routage et validation d'une saisie BASELINE** (R-PLN-34..36, 38, 39). Version active, cible d'écriture (première écriture ouvre le brouillon), cellules refusées, règle « un niveau par budget type et par mois », vide = suppression / 0 = explicite, collage atomique, lignes de structure `#STRUCTURE`, fusion des jumelles, décompte des montants tapés perdus.

**A20. Compare Versions du budget** (R-PLN-40). Totaux par élément des deux dernières versions, ADDED / REMOVED / CHANGED, ordre du Budget, troncature à 900 caractères, note du non daté.

**A21. Descripteur de barre du Gantt** (R-PLN-41, 42, 47, 48). Fin, état (CANCELLED > COMPLETED > OVERDUE > NEAR ≤ 14 j > NORMAL), genre barre / jalon / sans date, test de recouvrement cellule ↔ barre ; tâches = losange.

**A22. Modèle de lignes et synthèses par stage** (R-PLN-43..45). Ordre et indentation des lignes, étendues [début min, fin max] par rang de stage sur toutes les activités montrées, couleur du stage le plus avancé recouvrant la colonne, lignes de stage (`On Transitions`), contraste du texte par luminance.

**A23. Axe du temps** (R-PLN-46). Débuts de période selon l'échelle, étendue incluant toujours aujourd'hui, en-têtes et bande, fenêtre de 520 colonnes.

**A24. Placement des Milestones au Gantt** (R-PLN-49). Date = fin la plus tardive des activités du type de clôture dans la portée (closes comprises), sévérité pour les collisions, drapeau « requis manquant ».

**A25. Ligne de baseline du Gantt** (R-PLN-51). Barre finissant à la date figée, même longueur que l'actuelle ; enveloppe pour les synthèses ; axe élargi ; notes.

**A26. Évaluation des Milestones** (R-PLN-54..59, 62). Portées (projet ; chaque part, même sans activité), clôture « toutes closes », date la plus tardive, état en six cas ordonnés (seuil 28 j inclus), états des types requis, compteurs par couples distincts (portée, code) AVANT le filtre Show, tri multi-clés, décompte des manquants d'un modèle.

**A27. Add Missing** (R-PLN-61). Codes créables (type actif, connu, du bon niveau), relecture avant création, rapport des refus.

**A28. Agenda** (R-PLN-64..73). Start by = Due − lead time ; date effective (report prioritaire) ; clé de groupe = min(activité, tâche la plus précoce) ; fenêtre finissant le dimanche de la Nième semaine ; blocs, tris stables, couleurs indépendantes par colonne, flags, compteurs.

**A29. Report et commentaires** (R-PLN-74, 76). Deux avertissements ordonnés (date passée, après la Due date) ; écriture par lot de commentaires avec comparaison à la valeur montrée, lignes disparues sautées.

## 4. Dimensions de configuration

- **Catalogue de types** : prédécesseurs, parallèle, ordre, actif, niveau, Default Lead Time, stage (C-PLN-01..06). Contenu livré absent de l'inventaire (§6).
- **Champs d'activité** : Lead Time, Predecessors, Postponed Until, Cancellation Justification (C-PLN-07, 08, 55, 65) ; bornes du projet (C-PLN-09, libellé client « Handoff de WATS »).
- **Règles de planification** : lien FS, sans lag, jours calendaires (C-PLN-13) ; lead time max 36500 (C-PLN-10) ; modes SELECTED / FIRST / LAST, FORWARD sans commande (C-PLN-11) ; 15 passes, n + 2 rondes (C-PLN-14) ; seuil critique ≤ 0 (C-PLN-15) ; 5 types nommés (C-PLN-16).
- **Rôles sémantiques des statuts** : complété = COMPLETED, COMPLETE ; annulé = CANCELLED, CANCELED ; bloquant = BLOCKED (C-PLN-12, 61). À déclarer sur la liste des statuts, non en dur.
- **Schedule baseline** : obligatoires et longueurs 80 / 120 / 2000 (C-PLN-18) ; libellés `Intact`, `Altered`, `Current dates`, `(All open projects)`, `(none)` (C-PLN-19) ; approbateurs = employés actifs ou texte libre (C-PLN-21) ; projet ouvert = hors COMPLETED / CANCELLED (C-PLN-22) ; colonnes et couleurs de la comparaison (C-PLN-23, 24).
- **Baseline du Budget** : statuts DRAFT / CURRENT / SUPERSEDED ; deux origines ; Source Type DERIVED / MANUAL / `#STRUCTURE` ; rapport 900 caractères (C-PLN-25..28).
- **Gantt** : Scope (`*ALL*` ou projet), Scale WEEKS / MONTHS / QUARTERS / YEARS (défaut WEEKS), ShowClosed (False), Levels parmi PROJECT, PART, ACTIVITY, STAGES, GATES, TASKS (défaut les trois premiers), CriticalPath SHOWN, Baseline par projet (C-PLN-29..34) ; seuil « near » 14 j (C-PLN-35) ; 5 couleurs d'état (C-PLN-36) ; autres couleurs (C-PLN-37) ; stages et couleurs de repli (C-PLN-38) ; symboles ◆ ▶ ▲ (C-PLN-39) ; couleurs et sévérités des Milestones (C-PLN-40) ; colonnes Project, Part, Stage, Item, Status, Start, End (C-PLN-43).
- **Milestones** : modèle par projet, modèles et leurs Milestones (C-PLN-44..46, contenu livré absent) ; seuil Due Soon 28 j (C-PLN-47) ; 6 états et rangs (C-PLN-48) ; 5 états de requis (C-PLN-49) ; couleurs (C-PLN-50) ; filtres Show (6 valeurs) et Project (C-PLN-51, 52) ; 10 colonnes (C-PLN-53).
- **Agenda** : Weeks shown 1..26, défaut 4 (C-PLN-56, 57) ; seuil 14 j (C-PLN-58) ; 5 flags, p. ex. `No task`, `Lead time missing`, `Postponed past due` (C-PLN-59) ; libellés de blocs, semaine au lundi (C-PLN-60) ; couleurs (C-PLN-62) ; 8 colonnes (C-PLN-63) ; libellés des fenêtres (C-PLN-66, 67).

## 5. Propre à Excel

- Vues construites à la première ouverture et figées jusqu'au Refresh, message « not redrawn by itself » → vues réactives recalculées à la lecture ; `Refresh` au plus comme action secondaire (F-PLN-23, 24, 37, 38, 49, 50 ; R-PLN-63).
- Protection par mot de passe (C-PLN-68), reconstruction pour défaire une frappe, remise de l'AutoFilter, volets figés, colonnes masquées de clés et `Shown Comment` → composants en lecture seule, état de filtre conservé, version de ligne pour la concurrence.
- Plafond de 520 colonnes, seuil de 1500 lignes pour la baseline (C-PLN-41, 42), limite de 500 cellules de commentaires (C-PLN-64), caches par génération → axe défilable et virtualisé.
- Largeurs, polices, numéros de lignes de feuille (C-PLN-23, 24, 43, 53, 63) → mise en page de l'application ; conserver ordre et libellés des colonnes.
- Ruban, menus contextuels à sous-menus fixes, fenêtre de rapport « Copy text » → barre d'actions, menu contextuel, panneau de détail copiable.
- Héritage à ne pas porter : migration de la cellule A5 de l'Agenda, ancien nom « Gates », libellé « Gate milestones ».
- Liens de prédécesseurs non dessinés sur le Gantt (abandon Excel) → à reconsidérer.
- « This tracker has no baseline tables yet », « no 'Postponed Until' column » → migrations de schéma.

## 6. Risques et points durs

1. **Moteur de dates atypique et peu vérifié** : dépendances entre TYPES, une activité ouverte par type et par ligne, dates de FIN, deux niveaux couplés par rondes, orpheline, coupures. L'inventaire signale que Dom_CpmPlan, CpmLevels, CpmAnchors et CpmGroups ont été reconstitués depuis des commentaires (lignes `Else` manquantes) : relire le code source avant de coder A3..A12 ; tests non consultés.
2. **Généricité contre fidélité** : un moteur à dépendances libres doit savoir reproduire exactement ce modèle (FS, sans lag, jours calendaires) pour obtenir les mêmes dates ; calendrier ouvré et lag = options désactivées par défaut.
3. **Milestones sans approbation** : `Done` dès que la clôture est close, même avec requis manquants ; une activité annulée compte comme close ; rien ne bloque. De vraies *approval gates* seraient une fonction nouvelle et optionnelle.
4. **Deux baselines distinctes** à ne pas fusionner ; l'interface et la table des versions du Budget n'ont pas été lues, plusieurs corps (CompareTotals, PlanSnapshot, TwinRows, CellProblem…) non vérifiés.
5. **Calcul « cannot be undone »** et écriture par lot : prévoir transaction, contrôle de version et, idéalement, annulation ; seul contrôle de concurrence existant = commentaires de l'Agenda.
6. **Immuabilité des baselines** fondée sur l'absence de commande et l'empreinte ; côté serveur, l'imposer par les droits et garder l'empreinte (reproduire FNV-1a à l'identique si des données sont migrées). `Approved By` sans authentification.
7. **Statuts et seuils en dur** et divergents (14 j activités, 28 j Milestones ; COMPLETE / CANCELED en variantes) : à transformer en rôles de statut et seuils par vue.
8. **Références mixtes** : type par NOM dans les activités, par CODE dans les prédécesseurs et les modèles ; rapprochements par code normalisé (majuscules, sans espaces).
9. **Contenus livrés absents** de l'inventaire : types d'activité, stages, Milestone Templates et leurs Milestones — à extraire ailleurs pour le pack. Non lus aussi : fenêtre d'aperçu des calculs (Sch_DatesCalc), fenêtre Dependencies..., formulaire Gantt Settings (libellés des cases), rendu du Gantt (WriteTimeAxis, FillGateCodes).
10. **Subtilités faciles à manquer** : le report n'est jamais effacé automatiquement ; un calcul peut produire des dates passées (simple note) ; compteurs Milestones avant filtre Show ; « aujourd'hui » = date du poste ; documentation et code en désaccord sur quatre points (§5.4, le code fait foi).
