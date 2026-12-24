# Condensé 06 — Budget (BUD)

Source : `inventaire/06-budget.md` (F-BUD-01..49, R-BUD-01..98, C-BUD-01..59). Hors périmètre cités : Dom_Baseline, Dom_ProjectEvent, Dat_Spread, Dom_Currency, Dom_Cpm, Variance.

## 1. Concepts et entités

- **Budget Entry** (`tb_budget_entries`) : montant d'un projet pour une ligne de budget et un mois. Attributs : Entry Type (`BASELINE`/`FORECAST`/`ACTUAL`), Budget Type (`MANAGED`/`CAPITAL`, réservé `UNKNOWN`), Expense Category (7 + réservé `ADJUSTMENT`, ou vide), activité OU PN Level (exclusifs) ou aucun (« Project level »), Period Month (vide = « Not dated »), Baseline Version, Amount, Target Amount, Source Type (`MANUAL`/`DERIVED`/`ADJUSTMENT`), Source Reference, PO Number (texte), Comments, Updated On/By. → **mesure datée (fait)** portée par un nœud d'une hiérarchie de dimensions configurable, avec « scénario » (type d'entrée) et provenance. Clés : R-BUD-05.
- **Arbre budgétaire** Projet > PN Level > Budget Type > Expense Category > Activity → **hiérarchie de regroupement configurable** (dimensions ordonnées) sur un tableau croisé à axe temps.
- **ACTUAL** : seul scénario saisi ; plusieurs entrées par cellule possibles (R-BUD-16). → scénario « saisi », avec calendrier de périodes ouvertes/closes.
- **FORECAST** : jamais saisi, dérivé des activités (Forecasted Cost, Spread Mode, date de prévision, lead time, devise) → **scénario calculé** par une règle de répartition temporelle d'un champ coût d'un work item.
- **BASELINE** : instantané versionné du forecast (`tb_baseline_versions` : Version, Status `DRAFT`/`CURRENT`/`SUPERSEDED`, Approved By, Change Reference, Applied On) → **snapshot versionné avec workflow brouillon → approuvé → remplacé**.
- **Ajustement** : ligne stockant la différence entre un total tapé (Target Amount) et le total calculé, à trois étages : total FORECAST (portée `ALL`/`MANAGED`/`CAPITAL`), sous-total (`GROUP`), total projet (`TOTAL`, groupe « Unknown PN Level »). → **override d'agrégat par delta**, avec raison obligatoire et suivi « off target ».
- **Mois clos / journal des corrections** (`tb_actual_corrections` : Old/New Amount, Reason, Corrected By/On, Gesture ID) → **verrou de période + journal d'audit motivé**.
- **Spread manuel** (`tb_activity_spread` : mois, valeur, est-%) → sous-lignes temporelles d'un work item.
- **Purchase Order** (`tb_purchase_orders` + `tb_po_lines` : une ligne = PN Level + montant ; statuts OPEN/ISSUED/RECEIVED/CLOSED/CANCELLED) → **entité maître-détail** liée à Projet, Supplier et PN Level ; l'entrée ne la cite que par numéro en texte.
- **Project Event** (`tb_project_events` : Event Date, Budget Month, PN Level, Expense Category, Description) → **note/événement daté** rattaché au projet, soft delete, Undo.
- **Réglages de vue** (`tb_settings` `Tracker_Budget*`) → **vue enregistrée** par utilisateur/projet.
- **Devise** : devise de budget du projet, devise par activité, devise d'affichage par projet, table de taux.

## 2. Capacités que le moteur générique doit offrir

1. **Grille pivot arborescente à axe temps** : dimensions de regroupement ordonnées, profondeur d'affichage (Level), groupes pliables, lignes DIRECT / ROLLUP / STRUCTURE / « Not broken down », vue mono-scénario ou multi-scénarios (une ligne par scénario). Paramétrable : dimensions, ordre, libellés, scénarios. F-BUD-01, 04, 10 ; R-BUD-01, 67, 68.
2. **Colonnes de période glissantes** : mois détaillés, agrégats annuels, passé groupé, hors-fenêtre, non daté, total. F-BUD-09 ; R-BUD-63..66.
3. **Filtres et vue enregistrée** validés en bloc, écriture des seuls réglages modifiés, défauts, mémoire par projet. F-BUD-03, 05..08 ; R-BUD-71, 72 ; C-BUD-01..13.
4. **Édition en place gouvernée par règles** : éditabilité par cellule (scénario, rôle de ligne, genre de colonne, état de période, niveau), et pour toute cellule non éditable un **message explicatif** propre au cas. R-BUD-69, 76, 78.
5. **Vide ≠ zéro** : vide supprime l'enregistrement, 0 est stocké. R-BUD-09, 66.
6. **Collage / effacement multi-cellules** : pré-analyse, modes « tout ou rien » ou « cellule par cellule avec rapport des cellules sautées par motif ». F-BUD-12, 24, 33 ; R-BUD-13, 45, 60, 77, 82.
7. **Transactions atomiques par geste** (montant + journal + ajustement dans un commit). R-BUD-13, 25, 55.
8. **Chaîne de validation ordonnée** avec messages, et questions de confirmation intermédiaires (Oui/Non/Annuler) réaffichant le formulaire en cas de refus. R-BUD-06, 11, 18.
9. **Contrainte de granularité exclusive** entre niveaux d'une hiérarchie pour un même scénario/type/période. R-BUD-07.
10. **Calendrier de périodes** OPEN/CLOSED/FUTURE, clôture/réouverture, offre automatique, raison obligatoire et journal en période close. F-BUD-17..21 ; R-BUD-21..26, 58.
11. **Scénario calculé** à partir de champs d'autres entités, avec retour d'écriture vers l'entité source (taper un mois modifie l'activité). F-BUD-22, 23 ; R-BUD-27..38, 43, 44.
12. **Override d'agrégat** : taper un total crée/modifie/retire un delta, raison, détection de dérive. F-BUD-26..31 ; R-BUD-47..62.
13. **Snapshots versionnés avec workflow** (brouillon unique, approbation, lecture seule, consultation d'une version, comparaison). F-BUD-32..38 ; R-BUD-80..84.
14. **Drill-down de cellule** : liste des contributeurs d'une cellule, ouverture de l'entité source. F-BUD-25 ; R-BUD-46.
15. **Formulaire d'entrée + sélecteur** quand une cellule tient plusieurs enregistrements ; déplacement d'une entrée entre lignes. F-BUD-13..16 ; R-BUD-16..20.
16. **Maître-détail** avec total dérivé des lignes, unicité, statut, rapport d'impact, contrôle de cohérence avec correction proposée. F-BUD-39..42 ; R-BUD-85..89.
17. **Avertissements inter-entités non bloquants**, posés une fois par clé et par session. F-BUD-43 ; R-BUD-90, 91.
18. **Multi-devises** : conversion d'affichage (lecture seule), exclusion nommée des éléments sans taux. F-BUD-08 ; R-BUD-37, 38, 74.
19. **Soft delete en cascade de visibilité** : entrées d'un parent supprimé masquées mais toujours prises en compte par les contraintes. R-BUD-15.
20. **Listes en lecture seule, CRUD simple, Undo sélectif** (Project Events seulement ; aucun Undo ailleurs). F-BUD-44, 45 ; R-BUD-92, 93, 96.
21. **Bandeau de notice et résumé de filtres** composés, avec troncature (« ... and N other(s) »). R-BUD-75 ; C-BUD-33.
22. **Menu contextuel et barre d'actions** déclaratifs, avec règles d'activation et raison du grisé. F-BUD-46, 47 ; R-BUD-94, 95 ; C-BUD-52, 53.
23. **Export matérialisé du scénario calculé** pour lecteurs externes. F-BUD-48 ; R-BUD-39.
24. **Mode lecture seule** global avec raison. R-BUD-23, 25, 43.

## 3. Algorithmes à coder

- **RoundCents / AmountToStore** — entrée : nombre tapé, valeur stockée. Arrondi au cent, demi loin de zéro, en décimal exact ; garde la valeur stockée si identique (ou identique à 15 chiffres significatifs) ; pas d'arrondi au-delà de 9e14. R-BUD-09, C-BUD-29, 30.
- **Parts égales et BalancedParts** — part = troncature vers zéro au cent de total/n, reste sur le dernier ; BalancedParts remet l'écart : positif sur la dernière part, négatif retiré de la dernière vers la première sans passer sous 0. R-BUD-33, 34.
- **Montant retenu d'une activité** — Forecasted Cost au cent, négatif = 0 ; l'Estimated Cost n'est que valeur initiale et le coût le « suit » à l'import tant qu'il n'a jamais été changé ; écart affiché ; refus du négatif. R-BUD-27.
- **Activités comptées** — exclut supprimées et CANCELLED/CANCELED ; les terminées comptent ; MANUAL compte même sans coût. R-BUD-28.
- **Valeurs retenues par défaut** — Budget Type : activité → type d'activité → MANAGED ; catégorie : activité → type → SuggestCategory (normalisation, égalité, inclusion ≥ 4 caractères, singulier) → OTHER ; un choix égal au défaut n'est pas écrit dans une colonne vide. R-BUD-02..04, 10, 29.
- **Fenêtre d'activité** — fin = date de prévision, début = fin − lead time (activité → type → 0, négatif → 0, borne 1900-01-01) ; sans date : tout « Not dated ». R-BUD-30.
- **Spread START / END / EQUAL** — START/END : tout sur un mois. EQUAL : poids par jours (mois entier = 1, premier mois = jours restants/jours du mois, dernier = jour de fin/jours du mois), calcul exact sur dénominateur commun, troncature au cent, reste par BalancedParts ; repli sur parts égales. R-BUD-31, 32, C-BUD-24.
- **Spread MANUAL** — lignes montant ou % ; négatif/illisible = 0 ; même mois additionné ; cents des % remis sur les mois à % (le plus tardif d'abord) ; non daté = cible − mois si > 0 ; les mois comptent tels que tapés même au-delà de la cible. R-BUD-35, 36.
- **Fenêtre Spread** — parsing de nombre indépendant de la locale (ambiguïté refusée), bornes (% 0..100 à 10 décimales, montant < 10^12), mois affichés (fenêtre + hors fenêtre marqués), invariant Total = mois + Unallocated, conversion montant↔%, « Spread evenly », pré-remplissage depuis l'ancien mode. R-BUD-40..42, C-BUD-31.
- **Conversion du forecast** — par activité : mois et non daté convertis au cent, total converti arrondi, écart remis par BalancedParts sur [non daté, mois croissants] ; activité sans taux exclue et nommée (15 max), ce qui bloque tout ajustement FORECAST. R-BUD-37, 38.
- **Écriture d'un mois de FORECAST** — 12 réponses ordonnées (consolidation, plusieurs activités, non Manual, %, autre devise, Not dated…) ; nouveau coût = max(0, ancien − mois avant) + mois après ; écrit spread, coût, Updated On, devise. R-BUD-43, 44.
- **Copie DERIVED / instantané de baseline** — synchronisation en place (mise à jour / ajout / retrait) d'une ligne par activité et mois + non daté ; ajustements épargnés ; l'instantané ajoute les ajustements et les ACTUAL des activités annulées. R-BUD-39, 81.
- **Validité et écriture d'une entrée** — EntryProblem (8 refus ordonnés), Upsert en 14 étapes, champs écrits, fusion des jumelles du brouillon, plan multi-mois tout ou rien. R-BUD-06, 08, 11..13.
- **OverlapProblem** — niveau d'une entrée (ACTIVITY > TRANSITION > CATEGORY > BUDGET_TYPE) et incompatibilités pour mêmes type d'entrée, Budget Type, mois, version ; inclut les entrées masquées (message de restauration). R-BUD-07.
- **Chargement et visibilité** — lignes ignorées, version −1 = active, clé `#TOTAL` en mémoire, entrées masquées, garde du filtre par activité (HidesWrite, Activity ID de la première activité vivante retenue). R-BUD-14, 15, 73.
- **État d'un mois** — M = mois courant, plancher F = M − 2, C = max(réglage, F) plafonné à M − 1 ; FUTURE / CLOSED / OPEN ; Close = C + 1 (jamais le mois courant), Reopen = C si C > F ; offre dès le jour 20 ; seuls les gestes utilisateur sont contrôlés. R-BUD-21..24.
- **NeedsReason** — changement réel au cent d'un ACTUAL en mois clos ; une raison par geste, une ligne de journal par cellule/mois ; repointage du journal quand la clé change. R-BUD-25, 26, 58.
- **Cellule à plusieurs entrées** — question ajouter/remplacer/annuler selon le cas, sélecteur, refus de frappe dans la grille ; séquence du formulaire (déplacement de ligne, « Entry Leaves Its Activity », question PO sur le PN Level quitté) ; Delete Line. R-BUD-16..20.
- **Refus « un mois à la fois »** — colonne agrégée, collage multi-mois, changement de mois. R-BUD-19.
- **BuildColumns** — From/To, N mois détaillés depuis le mois courant (au moins From + N − 1), « Past yyyy », annuelles, année fractionnée « Remaining yyyy » + « Total yyyy » (année entière), « (partial) », 7 genres ; Before/After/Not dated si non nuls ; Total de ligne hors « Total yyyy ». R-BUD-63..66.
- **BuildRows** — ordre (totaux, « All PN Levels », « Project level », PN Levels dans l'ordre du schedule, « Unknown PN Level », lignes ADJUSTMENT), coupe à la profondeur, rôles, lignes de saisie ajoutées pendant un brouillon, bloc de totaux par type/catégorie. R-BUD-67, 68, 70.
- **CanEditMonth** — éditabilité par cellule. R-BUD-69.
- **Ajustement du total FORECAST** — base = total du mois sous le filtre, ajustements inclus, moins l'ajustement propre du type ; montant = tapé − base ; vide ou tapé = base retire ; unicité projet/type/mois ; choix du type sous ALL ; texte de la fenêtre (effet sur le total ALL). R-BUD-47..50, 52.
- **Ajustement de sous-total / total projet** — lignes éligibles, 11 contrôles ordonnés (dont relecture à neuf et tolérance 0.006), AdjustedType / SettledType (UNKNOWN, « nothing is deduced »), NodeTotal, base, décision (écrire / retirer / rien), règles ACTUAL (mois à venir, clos + journal `#ADJUSTMENT`/`#TOTAL-ADJUSTMENT`), distinction groupe vs total FORECAST. R-BUD-53..59, 62.
- **Off target** — total courant de la portée ≠ Target Amount au cent ; cas ambigu PN Level / Budget Type (sur cible si l'un des deux concorde) ; marques, notice (4 max), variante sous filtre. R-BUD-51, 61.
- **Contributeurs d'une cellule** — entrées FORECAST additionnées par (ligne, colonne), tri par montant décroissant stable, drapeau « to review ». R-BUD-46.
- **Filtre par activité** — classes de statut, écartement des entrées sans activité, mode « ACTUAL ONLY ». R-BUD-73.
- **Aiguillage frappe / collage / double-clic** — ordres de traitement, rapport de collage par motif. R-BUD-76..78.
- **Bons de commande** — validation en-tête et lignes, montant = somme des lignes, statut fermé, réouverture, projet figé, remplacement des lignes en gardant l'ID par PN Level, rapport d'impact, Check Orders (écarts, orphelines), engagements ouverts par PN Level et devise, avertissement de devise. R-BUD-85..91.
- **Baseline** — version active, Start (vide ou forecast), SaveDraft, Update Draft (liste de ce qui est perdu), Apply, Discard, Compare (dernière paire, totaux par poste, différences seules). R-BUD-80..84.
- **Listes de choix** — rang d'étape « NN - Stage Name », fournisseurs actifs + courant. R-BUD-98.
- **Composition de la notice et des lignes de filtres.** R-BUD-75.

## 4. Dimensions de configuration

- **Scénarios** (types d'entrée) et leur nature (saisi / calculé / snapshot) : BASELINE, FORECAST, ACTUAL (C-BUD-17). **Vues** : 5, défaut FORECAST (C-BUD-02).
- **Budget Types** : MANAGED, CAPITAL + réservé UNKNOWN, défaut MANAGED (C-BUD-18). **Expense Categories** : 7 ordonnées (SUBSTANTIATION, QUALITY, TOOLING… OTHER) + réservé ADJUSTMENT (C-BUD-19).
- **Défauts par type d'activité** : Budget Type, Expense Category, lead time (C-BUD-20..22).
- **Spread Modes** : START, END, EQUAL (défaut), MANUAL et libellés ; pondération du premier mois (C-BUD-23, 24).
- **Calendrier** : mois ouverts max 2, jour de l'offre 20, dernier mois clos (C-BUD-14..16).
- **Réglages de vue** : projet, filtre Budget Type, From/To (janvier courant → décembre + 2), Detailed Months 12 (1..60), Level ACTIVITY, Past Months « By Month », Baseline Version, total projet, totaux groupés, devise d'affichage, Activity Types, Activity Status (C-BUD-01..13).
- **Classes de statut d'activité** : Active = OPEN, IN PROGRESS, BLOCKED, vide ; Completed ; Cancelled (C-BUD-41).
- **Statuts** : baseline DRAFT/CURRENT/SUPERSEDED (C-BUD-35), PO 5 statuts dont 2 fermés (C-BUD-36), défauts d'une commande (C-BUD-37), fournisseur actif (C-BUD-55).
- **Provenance et portées** : Source Type (C-BUD-38), portées d'ajustement (C-BUD-39), clés réservées (C-BUD-40).
- **Devises** : devise du projet (USD si vide), taux (C-BUD-26, 27).
- **Seuils numériques** : arrondi, plafond 9e14, bornes du spread, tolérances 0.005 / 0.006, version max 9999, limites de troncature des messages (C-BUD-29..34).
- **Libellés** de lignes, en-têtes de colonnes, formats de nombre et de date (mois toujours en anglais), couleurs sémantiques (bleu = saisissable, crème = sous-total, jaune = hors cible), colonnes des listes (C-BUD-42, 43, 46, 47, 50).
- **Actions** : barre d'actions, menu contextuel et règles d'activation (C-BUD-52, 53) ; **textes** de messages et titres, environ 150 chaînes anglaises citées dans les règles (C-BUD-58).
- **Ordres** : étapes (Sort Order), PN Levels (ordre du schedule) (C-BUD-56, 57).

## 5. Propre à Excel

- Feuille protégée par mot de passe, cellules « ouvertes » non bleues, colonne de clé masquée, lignes figées, largeurs, police, traits (C-BUD-44, 45, 48, 59) → composant grille avec éditabilité par cellule et infobulle / message au clic.
- Plan Excel (C-BUD-49) → arbre pliable.
- Limite de 53 colonnes (R-BUD-64) → défilement horizontal virtualisé ; garder un garde-fou de performance.
- Fraîcheur du modèle, « out of date and has been redrawn », tables surveillées, repeinture partielle (R-BUD-79, C-BUD-51) → store réactif ; en serveur, verrou optimiste.
- Interception du collage et de la recopie → gestionnaire de collage explicite avec aperçu.
- Ruban et clic droit (C-BUD-52, 53) → barre d'outils et menu contextuel web.
- « Lecture seule » = classeur ouvert en lecture → rôles et permissions.
- « Une fois par session » (question PO, offre de clôture) → état de session navigateur.
- Copie DERIVED à l'enregistrement pour Power BI (F-BUD-48) → export ou vue matérialisée.
- Compatibilité schéma < 17 (C-BUD-54) → migration à l'import.
- Clés composites en texte et repointage du journal (R-BUD-05, 26) → identifiants stables.
- Code mort : allocation annuelle, spread du formulaire, total annuel (R-BUD-97, C-BUD-25) → ne pas porter.

## 6. Risques et points durs

1. **Ajustements à trois étages** (R-BUD-47..62) : bases différentes, UNKNOWN, « nothing is deduced », ambiguïté PN Level / Budget Type, dérive non recalculée. Le point le plus difficile à rendre générique.
2. **Arithmétique au cent exacte** (R-BUD-09, 32..37) : décimal exact obligatoire, pas de flottants JavaScript naïfs ; les troncatures et remises de reste doivent être identiques.
3. **Exclusivité de niveau** incluant les entrées masquées (R-BUD-07, 15) : contrainte inhabituelle pour un moteur générique.
4. **FORECAST dérivé avec retour d'écriture** vers l'activité (R-BUD-43, 44) et scénario non stocké.
5. **Ordres de contrôle longs** dont dépendent les messages (R-BUD-11, 43, 55, 76..78) : à porter comme pipelines, pas comme simples validations de champ.
6. **Vide ≠ zéro** et plusieurs ACTUAL par cellule (R-BUD-16, 17).
7. **Mois clos** : l'horloge du poste, les imports et migrations non contrôlés (R-BUD-21) ; en multi-utilisateurs il faudra horloge serveur, droits de clôture et d'approbation, contraintes d'unicité (aujourd'hui les doublons d'ajustement sont tolérés et additionnés).
8. **Filtre par activité et devise convertie** changent le mode de saisie de toute la grille (R-BUD-73, 74).
9. **Non couvert par l'inventaire** : règles de Dom_Baseline (activation Start/Update/Apply/Discard), validation de Dom_ProjectEvent, structure de Dat_Spread, taux de change, fenêtre Spread elle-même, Variance.
10. **Écarts documentation / code** (le code fait foi) : instantané incluant le non daté et les ACTUAL des activités annulées ; Detailed Months 60 contre 120 à la lecture ; 53 contre 54 colonnes. Aucun Undo ni authentification ; PO Number en texte libre.
