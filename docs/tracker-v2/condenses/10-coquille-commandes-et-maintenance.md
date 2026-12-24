# Condensé 10 — Coquille applicative, commandes et maintenance (code APP)

Source : `docs/tracker-v2/inventaire/10-coquille-commandes-et-maintenance.md` (F-APP-01..40, R-APP-01..70, C-APP-01..73). Périmètre : ouverture/attachement de l'espace de données, registre de commandes (ruban, menus contextuels, raccourcis), lecture seule, Undo, messages et journal, versionnement (schéma, données livrées, application), maintenance (New / Demo / Rebuild / Reset / Verify / Restore Deleted), socle de rendu des vues, standard des fenêtres.

## 1. Concepts et entités

- **Classeur de données** (`<Nom>-Tracker.xlsx`, marqueur `Tracker_Data` + `tb_projects` ; un par équipe ; tables `tb_*` + 7 vues ; R-APP-01, 64) → **workspace** : document de données + pack de configuration appliqué ; créé vide, dupliqué, exporté/importé.
- **`tb_meta`** (`schema_version`, `min_addin_schema`, `created_on/by`, `last_opened_by_version/user/on`, `migration_step_done`, `data_update_done`) → **métadonnées du workspace** (version de schéma, moteur minimal, compteur de pack).
- **`tb_settings`** (~50 clés `Tracker_*` ; C-APP-60) → **réglages typés du workspace**, déclarés par le pack, marqués « oubliés au reset » ou non.
- **Classification des tables** : travail (24), référence (11), système (2) (R-APP-51) → **classe d'entité** `work` / `reference` / `system` dans le modèle configuré.
- **Commande `<P>_<Action>`** (id unique partagé par bouton, menu contextuel, raccourci ; R-APP-13, F-APP-38) → **registre de commandes** : id, libellé éventuellement dynamique, portée (vue), prédicats enabled/visible/pressed, drapeau `writes`.
- **Onglets et groupes du ruban**, visibilité par `tag` (R-APP-14, 15, 17) → **navigation + barre d'actions contextuelle par vue**, déclarées en configuration.
- **Ligne de menu** `category|caption|actionId|flags` (R-APP-32) → **menu contextuel déclaratif** par vue.
- **Geste Undo** : libellé + changements `SET` (table, clé, colonne, avant, après) et `ADD` (table, clé) (R-APP-20..27) → **transaction utilisateur journalisée**, une par commande.
- **Suppression logique** (`Deleted On` / `Deleted By` sur projets, pièces, PN Levels, activités, tâches ; un horodatage par geste ; ADR 0008) → **soft delete générique** avec identifiant de lot et corbeille.
- **Mise à jour de données livrées** n° 1..10 (numéro sans trou, description, procédure idempotente ; R-APP-57) → **révision numérotée du pack de configuration**.
- **Migration de structure** (étapes numérotées, sauvegarde préalable ; R-APP-09, 63) → **migration de schéma avec snapshot**.
- **Lecture seule + raison** (F-APP-02) → **mode lecture seule transversal avec motif**.
- **Journal** (`Tracker-log.txt`, `tb_log` : Timestamp, Level INFO/WARN/ERROR/PERF, Source, Message ; R-APP-40) → **journal applicatif** borné, consultable, copiable.
- **Vue** (feuille, préfixe propriétaire ; R-APP-18, 30) → **vue typée** (grille, matrice, gantt, agenda…) invalidée par changement de données.
- **Zone libre** à droite de chaque vue (F-APP-12, R-APP-33) → **colonnes de notes personnelles par vue** (voir §5, §6).
- **Fenêtres partagées** : `frm_entity_manager`, `Frm_Form`, `Frm_CheckList`, `Frm_DualList`, `Frm_BatchWizard`, `Frm_Spread`, `Frm_Guide`, `Frm_FieldPanel`, `Frm_Filters`, `frm_report`, `frm_date_picker`, sélecteur de couleur (F-APP-27..33, 40) → **composants UI génériques pilotés par métadonnées**.
- **Classeur de démonstration** (3 suppliers, 4 parts, 3 employees, 2 projects, 4 PN Levels, activités, coût 13 500, baseline en brouillon ; F-APP-04) → **jeu d'exemple du pack**, créé via les API métier.

## 2. Capacités que le moteur générique doit offrir

1. **Cycle de vie du workspace** : créer vide (seed complet du pack), créer une démo, ouvrir avec préparation ordonnée exécutée une fois. Paramétrable : nom proposé, ordre des vues, vue d'ouverture, offre du guide. F-APP-01, 03, 04 ; R-APP-01, 02, 64..66.
2. **Persistance avec crochets** « avant validation » (dérivations à matérialiser : spread, Start Date, copie de la prévision). F-APP-05 ; R-APP-04, 05.
3. **Lecture seule transversale avec motif** : commandes `writes` grisées, formulaires en disposition VIEW, ligne « Read-only: <reason> » en tête de menu, aucun journal écrit dans le workspace. F-APP-02 ; R-APP-07..12, 16, 68.
4. **Contrôle de concurrence** : écrivain unique, détection « données changées depuis la lecture », blocage après écriture partielle. R-APP-03, 07, 11, 12.
5. **Registre de commandes** : mêmes commandes depuis bouton, menu et raccourci ; prédicats d'état par fonctionnalité ; libellés et info-bulles dynamiques. F-APP-06..08, 38, 39 ; R-APP-13..17.
6. **Navigation et barres contextuelles par vue**, configurées. F-APP-06, 07 ; C-APP-39, 71, 72.
7. **Menus contextuels déclaratifs** (catégories, sous-menus, drapeaux, entrée Undo en fin). F-APP-10 ; R-APP-32 ; C-APP-37, 38.
8. **Routage des interactions de grille** (double-clic, édition, sélection, clic droit) vers la vue ; saisie identique = aucune écriture ; collage répété d'une cellule. F-APP-11, 34 ; R-APP-18, 31.
9. **Undo multi-niveaux par transaction** ; paramétrable : taille, entités exclues, libellés, dépendances. F-APP-09 ; R-APP-20..27 ; C-APP-10..15.
10. **Soft delete + corbeille « Restore Deleted »** avec restauration par lot et refus. F-APP-21 ; R-APP-53..56.
11. **Rafraîchissement** : par vue (« Refresh <View> »), toutes (« Rebuild Interface », rapport par vue), repeinture seulement si les données ont changé. F-APP-08, 17 ; R-APP-30.
12. **Préférences d'affichage persistantes par vue** : filtres conservés (sinon signalés), épinglage par défaut appliqué une fois puis choix utilisateur respecté, colonnes personnelles. F-APP-12..14 ; R-APP-33..37 ; C-APP-32..36.
13. **Migrations de schéma** : quatre verdicts, snapshot préalable. R-APP-09, 63 ; C-APP-07, 08.
14. **Mises à jour incrémentales du pack**, atomiques et rejouables. F-APP-22 ; R-APP-57..61.
15. **Avis de nouvelle version**. F-APP-23 ; R-APP-62 ; C-APP-27..29.
16. **Diagnostic d'intégrité (« Verify Installation »)** dérivé du modèle. F-APP-19 ; R-APP-43..47 ; C-APP-56, 57.
17. **Réparation idempotente (« Rebuild Workbook »)**. F-APP-18 ; R-APP-41, 42 ; C-APP-58.
18. **Duplication en gabarit vide (« Reset Workbook Data »)** : original intact, référentiels gardés ou restaurés, réglages oubliés. F-APP-20 ; R-APP-48..52 ; C-APP-51..55.
19. **Messagerie à trois canaux** (note discrète, boîte, rapport copiable), confirmations à défaut « Non », erreurs codées, refus métier montrés comme avertissements. F-APP-27, 35 ; R-APP-39, 69 ; C-APP-25, 26.
20. **Journal** (niveaux, rotation, « Open Log », PERF optionnel) et **About**. F-APP-24, 25, 36 ; R-APP-40 ; C-APP-18..23.
21. **Mode administrateur / données brutes** (« Development Mode », « Show/Hide Data Sheets ») avec avertissement ; une édition brute invalide les caches. F-APP-15, 16 ; R-APP-18.
22. **Composants UI génériques** : liste d'entités (filtre, Add/Edit/Activate/Deactivate/Action1/Action2/Delete/Close), formulaire généré, listes à cocher, double liste, assistant, guide non modal, date, couleur ; standard UX (bouton par défaut unique jamais destructeur, Cancel = Échap, copie de travail, refus qui rouvre la saisie, valeur hors liste conservée, fenêtre toujours dans l'écran). F-APP-27..33, 40 ; R-APP-68 ; C-APP-65..70.

## 3. Algorithmes à coder

- **A1 — Préparation à l'ouverture.** Workspace → état préparé ou lecture seule + motif. 18 étapes ordonnées (valider l'en-cours précédent, refus d'écriture, écrivain, migration, horodatage, attachement, invalidation du cache, mises à jour du pack, avis, dessin) ; toute erreur → lecture seule ; une fois par session. R-APP-02, 03, 10.
- **A2 — Verdict de compatibilité.** `schema_version`, `min_addin_schema`, schéma du moteur (23) → CURRENT / MIGRATE / NEWER (écriture permise, avis unique) / TOO_OLD (lecture seule). R-APP-09.
- **A3 — Refus d'écriture.** Agrège : fichier en lecture seule, co-édition à l'ouverture, TOO_OLD, sauvegarde automatique non coupable, préparation échouée, « half written ». Un écrivain établi le reste si d'autres ouvrent ensuite. R-APP-04, 07, 08, 11.
- **A4 — Séquence de sauvegarde.** Half written → annuler + avertir ; lecture seule → abandonner le cache ; sinon dérivations (spread, Start Date, prévision) → commit global → re-test ; après : cache abandonné. Une autre erreur ne bloque pas. R-APP-05, 11, 12.
- **A5 — Enregistrement d'un geste Undo.** Différence avant/après de toutes les écritures d'une commande ; fusion par cellule (premier « avant », dernier « après ») ; `SameValue` (vides égaux, nombres/dates par valeur, textes exacts) ; exclus : tables non journalisées, suppressions physiques, tables sans clé ; pile de 10 ; erreur → rien n'entre. Libellé de commande ou « change of F12 (<vue>) » / « change of N cells », 60 caractères. R-APP-20..22, 27.
- **A6 — Exécution et refus d'un Undo.** Refus si valeur actuelle ≠ « après », ligne disparue, ligne créée modifiée ou ayant N enregistrements liés (carte parent→enfants de R-APP-25 ; FORECAST stocké et colonnes dérivées ignorés) ; le geste refusé quitte la liste. Sinon SET rétablis, ADD supprimés, un commit, redessin. Pas de Redo. R-APP-23..26.
- **A7 — Restore Deleted.** Candidats : soft-supprimés à parent vivant, plus récent d'abord, libellés uniques. Refus : parent supprimé depuis, place occupée (activité vivante du même type, tâche du même titre), type d'activité ayant changé de niveau. Cascade par horodatage commun ; les activités dont le type a changé de niveau restent supprimées ou deviennent étape de projet (budget et coût déplacés). Confirmation avec comptes réels ; un commit ; échec = tout abandonné. R-APP-53..56.
- **A8 — Exécuteur des mises à jour du pack.** Registre validé (sans trou, sinon rien). Conditions : inscriptible, schéma courant, pas de co-édition ; sinon report journalisé. Par mise à jour : préparer → commit des lignes → commit du compteur ; échec → rollback, suivantes en attente, workspace toujours inscriptible. « Depuis 0 » à la création et au reset avec restauration. Libellés « WARNING… » montrés en fenêtre. R-APP-57..61.
- **A9 — Fusion d'un seed.** Ajoute seulement le manquant (reconnu par code ou nom, casse ignorée) ; corrige une valeur seulement si elle est encore celle livrée ; sinon journalise. R-APP-58 ; exemple C-APP-41.
- **A10 — Verify.** Mise à niveau préalable (note si lecture seule) ; tables/colonnes manquantes = problèmes, colonnes hors schéma = notes ; clés dupliquées (casse ignorée) et clés générées vides ; orphelins sur 30 relations (vides ignorés, soft-supprimés non orphelins, parent soft-supprimé existant, FORECAST stocké ignoré) ; marqueurs (version, retard de pack). Bornes 5 exemples / 25 problèmes / 10 notes. R-APP-43..47.
- **A11 — Rebuild Workbook.** 14 passes ordonnées, silencieuses si rien à faire, rapport cumulatif ; refus en lecture seule. R-APP-41.
- **A12 — Réparations de blancs et héritage v1.** Zéros initiaux des numéros de pièce restitués et propagés aux clés composées (cas ambigu laissé) ; 14 anciennes colonnes fournisseur → lignes de sourcing CURRENT/FUTURE ; façade fournisseur resynchronisée ; blancs remplis (USD, Is Active vrai, modèle DEFAULT). Seules les cellules vides de lignes existantes sont touchées. R-APP-42.
- **A13 — Reset / duplication vidée.** Garde-fous (inscriptible, déjà enregistré), questions avant toute écriture ; sauvegarde de l'original → copie → purge des tables de travail (+ référence, re-seed et pack depuis 0 si « restaurer ») → oubli des réglages par motifs → rafraîchissement. Refus si même nom ou cible ouverte. Messages d'échec distincts avant/après la copie. R-APP-48..52.
- **A14 — Construction du menu contextuel.** Regroupement par catégorie et chemins `A>B` (profondeur 4), séparateurs, drapeaux W / C / E / O:<tag> / X:<tag>, sous-menus vides retirés, sous-menus entièrement grisés grisés. R-APP-32, 22.
- **A15 — État des commandes et barre contextuelle.** enabled = attaché ∧ (¬writes ∨ ¬lecture seule) ∧ prédicat de la fonctionnalité ; la barre contextuelle n'est sélectionnée que si l'utilisateur était sur celle de la vue quittée ou arrive par Navigate. R-APP-14..17.
- **A16 — Conservation du filtre utilisateur.** Avant : critère gardé s'il laisse les mêmes lignes visibles ; après : reposé sur la colonne de même en-tête et même genre de données, sinon avertissement. R-APP-37.
- **A17 — Frontière de la zone libre.** Vues fixes : colonne fixe ; vues variables : écart de 3 colonnes, zone déplacée quand le tableau change ; minimum 3 colonnes ; erreurs TRK+237..239 ; Budget ≤ 53 colonnes de montants. R-APP-33, 34.
- **A18 — Gel par défaut unique.** Appliqué au premier dessin si rien n'est figé, puis jamais retouché ; partie défilable ≥ moitié de la fenêtre ; « Freeze Panes Here ». R-APP-35, 36.
- **A19 — Repeinture paresseuse.** Redessin à l'activation si les données ont changé ; après commande, rafraîchir la vue affichée sauf si déjà fait. R-APP-30.
- **A20 — Avis de version.** Manifeste lu toutes les 5 min ; comparaison x.y.z ; avis si supérieure, ou égale avec build différent ; une fois par build et session ; mention si le schéma requis monte. R-APP-62.
- **A21 — Journal et canal de message.** Format de ligne, troncature 2000, rotation à 2 Mo, table bornée à 500, neutralisation des débuts `= + - @` ; canal selon longueur (8 lignes / 400 / 1000 / 250 caractères). R-APP-39, 40.
- **A22 — Analyse d'une couleur** : « R, G, B », `#RRGGBB` ou entier 0–16777215 ; pastille « ? » si illisible. C-APP-62.
- **A23 — Nom de fichier proposé** : extension retirée, suffixe non doublé, « New » si vide ; fichiers comparés par nom. R-APP-50, 64.
- **A24 — Générateur du jeu de démonstration** via les API métier, refus nommés dans le compte rendu (15 lignes max). F-APP-04.

## 4. Dimensions de configuration

- **Identité** : nom `Tracker`, version `2.4.2`, build (C-APP-01..03) ; suffixes `-Tracker` et ` - Demo` (C-APP-05, 55).
- **Vues et ordre** : 7 vues (Project Schedule, PN Level Schedule, Budget, Agenda, Gantt Chart, Milestones, Budget Variance) + `Baseline Comparison` à la demande (C-APP-06, 71) ; libellés « Refresh <View> » (C-APP-72).
- **Navigation et actions** : 9 onglets + menu d'application, environ 110 contrôles (ex. « Mass Update... », « Close Month... », « Apply Revision ») ; tableau complet F-APP-38 / C-APP-39.
- **Menus contextuels** : lignes par vue ; 11 catégories ordonnées (Activity, Task, Transition…) ; profondeur 4, info 80 caractères (C-APP-37, 38).
- **Undo** : taille 10, libellé 60, 11 libellés de gestes (« New Activity », « Mass Update », « Select Date »…), 6 tables exclues, dépendances parent→enfants (C-APP-10..15).
- **Classes d'entités** : 24 tables de travail, 11 de référence, 2 système (C-APP-51..53) ; réglages oubliés au reset par motifs (`Tracker_Gantt*`, `Tracker_Budget*`, `Tracker_DocumentRoot`… ; C-APP-54).
- **Relations d'intégrité** : 30 (ex. `tb_tasks.Activity ID→tb_activities`, `tb_sourcing.Supplier ID→tb_suppliers`, `tb_po_lines.PO ID→tb_purchase_orders` ; C-APP-56) ; bornes 5/25/10 (C-APP-57).
- **Entités restaurables** : projects, parts, PN Levels, activities, tasks ; unicité de restauration (type d'activité, titre de tâche) ; R-APP-53, 54.
- **Révisions du pack** : 10 (ex. n° 4 « Currencies: USD (rate 1) and CAD (no rate) », n° 7 type de document `RFA`, n° 10 « Default task lists removed where still as delivered » ; C-APP-40..50).
- **Valeurs de repli** : devise `USD`, modèle `DEFAULT`, rôles de sourcing `CURRENT`/`FUTURE`, Is Active vrai (C-APP-58).
- **Schéma** : version 23 / moteur minimal 23 ; dossier de snapshots `_sauvegardes` (C-APP-07, 08).
- **Journal et messages** : 2 000 000 octets, 500 lignes, 2000 caractères, extrait 300 lignes, PERF désactivé (C-APP-18..23) ; seuils de message long (C-APP-25) ; codes « TRK+n » (C-APP-26) ; textes anglais verbatim à internationaliser (R-APP-69).
- **Version** : manifeste (`version=`, `build=`, `schema_version=`, `min_addin_schema=`), période 5 min (C-APP-27..29).
- **Affichage des vues** : gel par défaut (Schedule ligne 4 ; Budget lignes 1–7 ; Gantt lignes 1–7 et colonnes A–N… ; C-APP-36) ; frontières de zone libre (C-APP-32..35).
- **Couleurs** : 5 familles de colonnes Schedule (Project, Part, Transition, Supplier, Computed), défaut unique `#305496`, non stocké si égal au défaut (C-APP-61) ; palette de 10 couleurs — navy (31,45,61), éditable (221,235,247), groupe (226,232,240)… (C-APP-63) ; grille de page (C-APP-64) ; fenêtres : bandeau `#7BA7BC`, tailles et marges (C-APP-65..67).
- **Composants** : liste partagée (24 lignes, 8 boutons ; C-APP-68) ; calendrier (dimanche en premier, années −2..+10, `yyyy-mm-dd` ; C-APP-69) ; assistant en 3 étapes, guide (C-APP-70).
- **Réglages** : Development Mode, Perf (C-APP-23, 24) ; seuils de variance 30 000 / 10 % et colonnes fixes (C-APP-73, détaillés ailleurs).
- **Formulaires** : 27 actifs (ex. `frm_activity`, `frm_project` à 3 onglets, `frm_purchase_order` ; F-APP-40), à générer par métadonnées d'entité.

## 5. Propre à Excel

- **Add-in + classeur séparés**, reconnaissance par nom caché, attachement au classeur affiché (R-APP-01, 03) → application unique ; un workspace actif par onglet.
- **AutoSave coupé, Ctrl+S seul moyen de persister**, cache abandonné après sauvegarde (R-APP-04, 05) → persistance transactionnelle par commande ; les dérivations « avant sauvegarde » se calculent à la validation.
- **Verrouillage des feuilles Schedule** par mot de passe `schedule` (R-APP-06) → droits par rôle côté serveur.
- **Chien de garde, récupération après reset VBA, Refresh Ribbon, garde écran/événements/calcul, redessin différé pendant un événement, onglets Excel masqués** (F-APP-07, 26, 37 ; R-APP-19, 28, 29) → à supprimer ; rendu réactif.
- **App_Clip** (F-APP-34) → presse-papiers de grille natif, collage multiple garanti.
- **Ctrl+Z partagé avec l'Undo d'Excel** (R-APP-26) → un seul Undo applicatif, toutes vues.
- **Formules de mise en forme conditionnelle traduites**, nom `Tracker_ScheduleToday` (R-APP-38) → styles conditionnels calculés par le moteur.
- **Zone libre de cellules** (F-APP-12) → colonnes de notes par vue + export tableur ; formules libres : écart assumé.
- **Volets figés et filtre automatique** (F-APP-13, 14) → colonnes/lignes épinglées et filtres enregistrés par vue et utilisateur.
- **Feuilles de données très cachées, onglet Developer** (F-APP-15, 16) → vue « données brutes » réservée à l'administrateur.
- **Journal dans `%TEMP%`, `Tracker.version.txt`** (R-APP-40, 62) → journal en stockage local/serveur ; contrôle de version au chargement.
- **Sauvegarde = copie de fichier dans `_sauvegardes`, sans commande de restauration** (R-APP-63) → snapshot avant migration + export/import JSON complet avec restauration.
- **Reset par « Save As »** (F-APP-20) → « dupliquer en gabarit vide » (nouveau workspace).
- **Fenêtres modales VBA, Backstage** (F-APP-33, 38) → dialogues responsives défilables ; menu d'application.
- **Livraison 17:00–09:00, SharePoint synchronisé, Power BI lisant les tables** (ADR 0005 D4, D8, D9) → exploitation serveur ; export tabulaire pour le reporting.

## 6. Risques et points durs

1. **Concurrence à décider** : écrivain unique, détection de données changées, état « half written » (R-APP-07, 11, 12). Le message de co-édition et la couche données ne sont pas relevés.
2. **Undo sûr** : refus si les données ont changé ou si une création a reçu des enregistrements liés (R-APP-24, 25) ; la carte de dépendances doit dériver du modèle, avec exceptions (FORECAST stocké, colonnes dérivées). Périmètre actuel : feuilles Schedule seulement ; le portage doit au moins l'égaler.
3. **Restore Deleted et changement de niveau d'un type** (R-APP-54, 55) : dépend de la mise à jour 8, dont le détail (`Set_LevelUpdate`) n'est pas lu.
4. **Deux versionnements distincts** : migrations de structure (moteur plus ancien toléré jusqu'à `min_addin_schema`) et révisions du pack qui n'écrasent jamais une valeur modifiée (R-APP-09, 57..61). Le contenu des mises à jour 5, 6, 8, 9 n'est pas couvert.
5. **Zone libre** : fonctionnalité visible sans équivalent web naturel (R-APP-33, 34) ; décision de produit requise.
6. **Lecture seule partout** : chaque commande, menu et formulaire porte son drapeau `writes` et affiche le motif ; à concevoir dès le registre de commandes.
7. **Reset** : le pack doit classer ses entités et ses réglages ; certaines listes ne sont réécrites « qu'à la première ouverture » (R-APP-51, 52).
8. **Réparations v1** (R-APP-42) : utiles à l'import de fichiers existants seulement, mais elles cachent des défauts (USD, DEFAULT, actif si blanc) et une façade fournisseur dénormalisée lue par la Schedule.
9. **Écarts docs / code** (inventaire §5 point 16) : 29 fenêtres et non 33, 6 onglets contextuels, couleur d'en-tête unique `#305496`, `MIN_ADDIN_SCHEMA` 23, « Development Mode » contre « Developer mode » ; le code fait foi.
10. **Non couvert** : modules `Rnd_*` lus partiellement ; champs des formulaires tirés des en-têtes seulement ; valeurs du jeu de démonstration non relevées ; gel par défaut par vue (C-APP-36) non confirmé dans le code ; fenêtre Settings... hors périmètre ; aucun test exécuté.
