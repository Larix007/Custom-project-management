# Condensé 09 — Référentiels et assistant de configuration (CFG)

Source : `inventaire/09-referentiels-et-assistant-de-configuration.md` (F-CFG-01..42, R-CFG-01..47, C-CFG-01..57, contenus livrés A..E). Dépendances citées mais hors périmètre : Schedule (création de PN Levels, application de Phase Template, dates/CPM), sourcing, imports WATS/ECE, budget, Restore Deleted, Undo.

## 1. Concepts et entités

- **Project** (`tb_projects`, ~35 champs : numéros eCAR/IO/WBS/SAP, type, statut, phase, GWT Gate Status, Budget Currency, dates, Milestone Template, Phase Template) → **entité racine** d'un type configurable ; clé UUID + numéro métier unique immuable ; champs liste ; deux références de template. F-CFG-02, R-CFG-03..05.
- **Part** (numéro texte à zéros de tête, description, Status) et **Supplier** (numéro, nom, pays, Status) → **entités de référentiel** ; Part : soft delete ; Supplier : désactivation seule. R-CFG-08, 10.
- **PN Level / Transition** (`tb_transition`, clé métier « PROJECT|PART », Status, Substantiation Type) → **work item de second niveau** (Project × Part), dont une *variante* (Substantiation Type) pilote les activités reçues.
- **Employee** (id généré, numéro facultatif unique, nom, email, département, actif) → **personne/utilisateur** ; libellé dérivé « Last, First (number) ». R-CFG-11.
- **Role** (code immuable, nom, Role Scope PROJECT/TRANSITION/BOTH, actif, ordre) et **Role Assignment** (projet, PN Level facultatif, rôle, employé, Primary) → **rôles à portée par niveau** + **affectations** avec titulaire principal unique par (projet, niveau, rôle). R-CFG-12..14.
- **Value List** (List, Value, Sort Order, Is Active) → **liste de valeurs configurable** (ordre, activation, jamais de renommage ni de retrait). R-CFG-15.
- **Activity Type** (code dérivé du nom, nom, ordre, Default Lead Time, Level, Reference Type, actif, Stage, Predecessors, Default Status, Task Template, Default Expense Category / Budget Type) → **type de work item du catalogue**, avec valeurs par défaut, graphe de prédécesseurs et niveau d'attache. R-CFG-16..20.
- **Project Stage** (id S0n, nom, couleur, On Transitions, ordre) → **groupe/phase colorée** de types. R-CFG-27.
- **Milestone Template** + **Milestones** (nom, Level, Closing Activity, types requis, ordre) → **modèle de jalons** : un jalon = ensemble de types requis + un type qui le clôt. R-CFG-28, 29.
- **Phase Template** + **items** (type, Lead Time, Predecessors, Task Titles, Substantiation Types) → **modèle de génération de work items**, surchargeant les défauts du type, avec variantes par valeur de liste. R-CFG-30, 31.
- **Settings** (`tb_settings` clé/valeur `Tracker_*`) → **préférences** (seuils, couleurs, vues) ; `tb_meta` → version de schéma.
- **Getting Started** → **assistant pas à pas** déclaratif, avec état de session (source choisie, enregistrements « New »). R-CFG-36..45.
- **Demo Workbook**, **catalogue livré**, **data updates** → **jeu de démonstration**, **semis de pack** et **migrations de données versionnées**. F-CFG-22, 40, 41.

## 2. Capacités que le moteur générique doit offrir

1. **Listes de référentiel** : filtre texte + compteur « N / M item(s) », sélection multiple, Add / Edit (une seule ligne) / Delete / Activate-Deactivate / Move Up-Down / action propre à la liste ; colonnes dérivées (Used). Paramétrable : colonnes, gestes autorisés par entité, message de refus. F-CFG-01, R-CFG-22.
2. **Fiches à onglets** avec validations cumulées (« Please correct the following errors: ») ; champs requis, listes fermées avec rapprochement d'orthographe, défauts à la création. F-CFG-02, 05, 07, 08, 12 ; R-CFG-04, 08, 10, 11, 17.
3. **Numéro métier unique et immuable**, unicité incluant les supprimés ; comparaison normalisée paramétrable. R-CFG-01, 03, 12.
4. **Trois politiques de retrait par entité** : soft delete restaurable avec cascade sous un même tampon (projet → PN Levels, activités, tâches), désactivation seule (Supplier, Employee, Role, Type), suppression réelle (Assignment) ; blocage si référencé. F-CFG-03, 06 ; R-CFG-07, 08, 10, 22.
5. **Gestes de masse avec rapport partiel** (« N of M … Not changed: … », « N deleted; failures: … »). F-CFG-06, 13 ; R-CFG-22.
6. **Ordre manuel** (Sort Order, pas configurable, renumérotation, boutons grisés sous filtre). R-CFG-21 ; C-CFG-24.
7. **Listes de valeurs** actives/inactives, jamais vides, « valeur portée mais plus offerte » conservée dans les choix. F-CFG-11 ; R-CFG-15, 46.
8. **Éditeurs « copie de travail »** validés en bloc au OK avec toutes les raisons (Value Lists, Stages, Milestone Templates) ; Restore Defaults. F-CFG-11, 15..18 ; R-CFG-15, 27, 28.
9. **Propagation de renommage** vers les copies dénormalisées (à remplacer par des références par id). R-CFG-06, 20.
10. **Rôles à portée** et affectations avec invariant Primary auto-maintenu. F-CFG-09, 10 ; R-CFG-12..14.
11. **Catalogue de types** avec défauts hérités (type → item de template → work item), graphe de dépendances sans cycle. F-CFG-12, 13 ; R-CFG-16..19.
12. **Templates** : jalons (Milestone) et génération (Phase) ; assigner (suivre) ≠ appliquer (créer ce qui manque, jamais modifier l'existant) ; duplication, affectation en lot aux projets sans template ; rapport d'application. F-CFG-17..21, 33 ; R-CFG-28..31, 42.
13. **Changement structurel guidé** (changement de niveau d'un type) : question à choix, mémo d'impact par projet, exécution par projet avec exclusions, rapport, non annulable. F-CFG-14 ; R-CFG-23..26.
14. **Assistant pas à pas** : pages, navigation conditionnelle, listes avec Search et New/All, formulaires rapides, fenêtre « Saved », collage de liste, aperçus, « What is left », mode lecture seule. F-CFG-25..39 ; R-CFG-36..45.
15. **Suivi de session** (« créé dans cette session ») et **retrait différencié** : effacement réel si rien d'extérieur n'en dépend, sinon soft delete. F-CFG-38 ; R-CFG-38, 39.
16. **Volet de correspondance générique** (lignes ↔ cibles, un-pour-un, lignes verrouillées). R-CFG-45.
17. **Undo par geste**, avec gestes explicitement hors Undo. F-CFG-02, 31 ; R-CFG-23, 39.
18. **Préférences** : seuils, couleurs par famille de colonnes, valeur égale au défaut stockée vide. F-CFG-23, 24 ; R-CFG-33, 34.
19. **Pack livré semé en insertion seule**, migrations versionnées idempotentes, jeu de démonstration, réinitialisation (garder / restaurer le livré), vérification d'intégrité référentielle. F-CFG-22, 40..42 ; R-CFG-32, 35, 47.
20. **Contexte « projet courant »** d'une vue (Open Budget). F-CFG-04 ; C-CFG-33.

## 3. Algorithmes à coder

- **Normalisations** — `NormalizeCode` (majuscules, sans espaces), `NormalizeKey` (majuscules, rogné), `ValueKey` (sans espaces, tirets, soulignés), `SameNumber` (égalité aux zéros de tête près, chiffres seuls), `ToBool` (TRUE/1/Yes/Vrai/Oui… ; autre ou vide → défaut, donc actif vide = actif). R-CFG-01.
- **Lecture de nombre** — point ou virgule décimale, milliers ; « 12,000 » (1-3 chiffres, virgule, 3 chiffres) ambigu → refus ; « $ » et espaces (normal, insécable, fine) retirés. R-CFG-02.
- **Code de type depuis le nom** — majuscules, accents retirés, tout autre caractère → un « _ », 30 caractères max, pas de « _ » final, vide → `TYPE`, préfixe `CUSTOM_` réservé → `TYPE_` ; unicité par suffixe _2, _3 dans la limite. R-CFG-16.
- **Générateurs d'id et de nom** — `NextPrefixedId` (`TPL-NN`, `PTPL-NN`, `<template>-NN`), `NextStageId` (S + max+1, ≥ S07, jamais un id encore nommé par un type ni livré), `FreeName` (« name (2) »). R-CFG-27, 28, 30.
- **Lecture d'une liste collée de parts** — une part par ligne ; séparateur = première tabulation, sinon « ; », sinon « , » ; guillemets, cellule multi-ligne, lignes vides, ligne d'en-tête reconnue (C-CFG-55) ; 6 refus par ligne ; création en un commit avec 4 motifs d'ignorance (doublon dans la liste, part supprimée, déjà présente, champ manquant) ; rapport Created / Skipped / Not read. R-CFG-09.
- **Validation de projet et verrou de devise** — Project Type parmi les actives (vide → première ; inactive déjà portée gardée) ; devise figée dès qu'existent des lignes BASELINE, ACTUAL ou ajustement FORECAST ; vide = USD. R-CFG-04, 05.
- **Restriction du scope d'un rôle** — compte les affectations qui perdraient leur niveau ; refus nommant 5 lieux max + « and N more » + supprimés. R-CFG-12.
- **Validation d'affectation et Primary** — PN Level appartenant au projet, scope accepté, doublon ; premier titulaire Primary ; cocher décoche les autres ; au départ du Primary, le premier restant le devient. R-CFG-13, 14.
- **Vérification des Value Lists** — ajout (doublon par ValueKey, inactif existant), dernière active non désactivable, contrôle global avant écriture, Sort Order = position × 10. R-CFG-15.
- **Prédécesseurs et détection de cycle** — parsing « A;B » (« , » accepté, dédoublonnage) ; refus auto-référence, code inconnu, boucle avec chemin « A -> B -> A » ; contrôle répété par groupe (projet / PN Level) dont les activités ont des prédécesseurs propres, et par variante pour les items de template. R-CFG-18, 31.
- **Placement d'un nouveau type** — après le dernier type de son stage, sinon du stage antérieur le plus proche, sinon en tête ; décalage +1 des ordres ≥ cible ; sans stage : max + 10. R-CFG-19.
- **Renommage de type** — refus si collision de clé d'activité PROJECT|PART||TYPE ; propagation à 4 tables (sans objet si référence par id, mais la collision reste à définir). R-CFG-20.
- **Move / renumérotation** — échange avec le voisin ; renumérotation 10, 20… si ordre vide ou en double ; tri stable, vides en dernier. R-CFG-21.
- **Question de changement de niveau** — inventaire d'impact (activités sur l'ancien niveau, Milestones qui liront « Missing », items réservés à des variantes, prédécesseurs propres) et choix offerts selon le cas. R-CFG-23.
- **Fusion PN Levels → Project** — une activité projet par projet ; statut fusionné par priorité (BLOCKED > IN PROGRESS > OPEN > COMPLETED ; CANCELLED si toutes) ; dates min/max ; commentaires agrégés « P1, P2: … » plafonnés à 30 000 ; coût sommé seulement si même devise, catégorie, type de budget et pas de spread MANUAL ; tâches transférées ; 5 refus par projet. R-CFG-24.
- **Éclatement Project → PN Levels** — copie sur chaque PN Level ouvert ; coût en parts égales tronquées au cent, reste sur la dernière ; tâches au premier ; 5 refus. R-CFG-25.
- **Conservation du passé et contrôle des totaux** — seul le forecast ≥ mois courant est converti ; activité avec passé gardée et fermée COMPLETED (fin du mois précédent, coût = mois passés) ; baseline, Estimated Cost et ECE intacts ; totaux avant/après par projet et devise égaux au cent, sinon projet remis en état, exclu, et rejeu (≤ projets + 1 tours). R-CFG-26.
- **Règles d'un Milestone** — Closing Activity toujours première des requis, non décochable ; changement de Level retire les codes hors niveau ; sans Closing Activity : jamais Done. R-CFG-29.
- **Recouvrement des variantes d'un item** — un type au plus une fois par ensembles de Substantiation Types qui se recouvrent (vide = tous) ; tri par rang de stage puis ordre. R-CFG-31.
- **Semis et chaînage initial** — insertion seule (code existant intact, nom déjà pris → non ajouté) ; chaînage des prédécesseurs une fois : type « parallèle » rejoint le groupe au-dessus, sinon suit tous les membres du groupe précédent. R-CFG-32.
- **Lecture de couleur / seuils** — « R, G, B », « #RRGGBB » ou entier ; hors plage → défaut ; seuil ≥ 0, vide/0 = coupé. R-CFG-33, 34.
- **Automate de pages de l'assistant** — première page, Next/Back conditionnés par la source WATS, libellés des boutons. R-CFG-36.
- **Filtre New/All + Search** — ensemble des clés créées en session, héritage « New » projet ← PN Level, défaut New s'il y en a, 3 textes de liste vide. R-CFG-38.
- **Plan de retrait (Remove...)** — décide effacer vs marquer selon 13 tables liées, origine des lignes, modifications hors assistant ; question chiffrée ; refus si part utilisée ailleurs. R-CFG-39.
- **PN Levels de l'assistant** — parts « in no project », création automatique unique si un seul projet, états de Set type (à écrire / déjà / disparu), statuts fermés. R-CFG-40.
- **Fournisseurs en lot** — 3 lignes par rôle, parts totalisant 100, pré-remplissage seulement si identique sur toute la sélection, fermés écartés, question d'effacement (12 lignes nommées). R-CFG-41.
- **Aperçu et application de template par projet / pour tous** — compteurs activités/tâches par PN Level et variante ; « Create for all » : un commit par projet, refus → suivant, échec → arrêt, un seul rapport. R-CFG-42.
- **Lead times groupés et ancre de date** — cellule « mixed (a-b) » ; écriture limitée aux activités ouvertes du projet ; choix de l'ancre proposée (4 replis) ; résumés « 12, 5 dated ». R-CFG-43.
- **Bilan Ready** — compteurs et six lignes « What is left ». R-CFG-44.
- **Liste ECE et volet de correspondance** — une ligne par fichier, réponses partagées par lignes liées, avance automatique. R-CFG-45.
- **Data update 8** — par projet : soft delete des activités PN Level de deux types, création d'une activité projet à la date la plus tardive, fusion additive des lignes ACTUAL/BASELINE par cellule (ligne gardée, absorbées à 0 et annotées), rejeu reconnu par Deleted By. R-CFG-47.
- **Générateur de démo** — dates relatives à aujourd'hui (C-CFG-53, contenu E).

## 4. Dimensions de configuration

- **Listes de valeurs** : Project Types, 12 valeurs (TRANSFER, RESOURCING, INSOURCING… C-CFG-01) ; Substantiation Types, 8 (CR, CRAM, MD-CRAM, QS, MID-TRACK, REMOVED, REJECT, LLS-NPI-MRP ; C-CFG-02). Le Tracker n'en gère que deux (C-CFG-03) : le moteur doit permettre d'en créer.
- **Listes fermées à ouvrir** : Project Status (4, défaut ACTIVE ; C-CFG-04), Project Phase (6 ; C-CFG-05), GWT Gate Status (4 ; C-CFG-06), statuts d'activité (5 ; C-CFG-07), Active/Inactive (C-CFG-08), statuts « fermés » d'un PN Level (C-CFG-48), rôles de sourcing CURRENT/FUTURE et modes VSM/USM (C-CFG-57).
- **Niveaux** : PROJECT et TRANSITION (« PN Level ») ; Role Scope PROJECT/TRANSITION/BOTH (C-CFG-09, 10).
- **Catalogue de types** : 76 Activity Types (INIT_SSRB, LAUNCH_GATE_A, TAKEOVER_GCA… ; un livré inactif ; ordres décimaux 15.5, 49.5) avec lead time, niveau, Reference Type, stage — contenu A, C-CFG-11 ; défauts d'un nouveau type C-CFG-25.
- **Rôles** : 23 (PROJECT_LEADER, PCE, TQE… ; contenu B, C-CFG-12).
- **Stages** : 5 (S01 « Sourcing Strategy » #1f2a44, S02, S04, S05, S06 ; S03 retiré ; C-CFG-13) ; stage « (none) » (C-CFG-14).
- **Milestone Template DEFAULT** : 7 Milestones (Initiating, Gate A, Gate C… ; contenu C, C-CFG-16).
- **Phase Template « eSync »** : 11 items communs + variantes CR (≈ 27 items), CRAM/MD-CRAM (10), QS (8), avec lead times et prédécesseurs propres (contenu D, C-CFG-18, 19).
- **Champs des entités** : colonnes de `tb_projects` etc. (§ 4 de l'inventaire) ; colonnes des listes (F-CFG-01).
- **Règles d'identifiants et de format** : préfixes (C-CFG-17), longueur de code 30 et préfixe réservé (C-CFG-20, 21), lead time ≤ 9 chiffres (C-CFG-22), séparateurs (C-CFG-23), pas d'ordre (C-CFG-24).
- **Seuils et préférences** : `VarianceAlertAmount` 30000, `VarianceAlertPercent` 10, `Perf` False (C-CFG-26..28) ; couleurs d'en-tête des 5 familles de colonnes, toutes #305496 (C-CFG-29, 30) ; devise par défaut USD (C-CFG-34) ; Document Root (C-CFG-35) ; ~35 réglages de vues rappelés (C-CFG-36) ; ordre des 7 vues (C-CFG-39).
- **Assistant** : pages et libellés (9 étapes ; C-CFG-43), URL et colonnes minimales du rapport WATS (C-CFG-41, 42), aide par Substantiation Type (C-CFG-44), ancre `LAUNCH_GATE_A` (C-CFG-45), mot « Missing » (C-CFG-46), 3 fournisseurs par rôle (C-CFG-47), tables suivies (C-CFG-54), en-têtes reconnus au collage (C-CFG-55).
- **Plafonds de messages** : 12 / 90 / 3 / 2 / 8 / 30 000 / 5 (C-CFG-51).
- **Migrations et démo** : types visés par le data update 8 (C-CFG-52) ; jeu de démo (2 projets, 4 parts, 3 suppliers, 3 employés, 12 activités ; contenu E, C-CFG-53).
- **Politique par entité** : supprimable / désactivable / effaçable, ordonnable, gestes de masse (R-CFG-22) ; relations d'intégrité (19 liens ; R-CFG-35) ; inventaire des tables (24 de travail, 11 de référence, 2 système ; C-CFG-40).
- **Textes** : tous les messages anglais cités sont à livrer verbatim dans le pack.

## 5. Propre à Excel

- Classeur de données + complément, feuilles masquées, nom caché `Tracker_Data`, New / Rebuild / Verify Workbook, nom « <stem>-Tracker.xlsx », reconnaissance .xlsm = v1 (F-CFG-42 ; R-CFG-35 ; C-CFG-38) → base locale initialisée par le pack, export/import de fichier, contrôle d'intégrité intégré.
- Ruban et chemins de menus → navigation et barre d'actions web.
- Fenêtre non modale rattachée à un classeur, réessai de clic 2 s × 5, « autre tracker au premier plan », import terminé sur un autre tracker (R-CFG-37, 45 ; C-CFG-49) → panneau ou route de l'application, sans concurrence de commandes ; garder le contrôle « l'enregistrement sélectionné a disparu ».
- Tailles en points (C-CFG-50) → mise en page responsive.
- « Close the tracker WITHOUT saving » après un commit raté (R-CFG-39) → transaction atomique avec rollback.
- Découpage des réglages en 10 morceaux, préfixe `Tracker_` (C-CFG-37) → stockage JSON.
- Booléens français, « Yes »/vide, entier RGB (C-CFG-56 ; R-CFG-34) → types natifs et « #rrggbb » ; garder ces lectures uniquement dans l'import de données Tracker.
- Réécriture de table entière au OK (R-CFG-15, 27, 28) → écritures par ligne ou contrôle de version.
- Développeur : `Tracker_Perf`, `Tracker_DeveloperMode`, lignes sans id réparées par UUID (R-CFG-22) → journal de diagnostic ; ids garantis par le moteur.
- Demo Workbook non enregistré → espace de démonstration chargeable et jetable.
- Refus de « 12,000 » : à conserver si la saisie libre de nombres subsiste.

## 6. Risques et points durs

1. **Conversion de niveau** (R-CFG-23..26) : algorithme le plus lourd, mêlant activités, tâches, budget, spread et mois clos, avec rejeu jusqu'à stabilisation. Le code d'écriture (`Ref_LevelConvert` lignes 420-842, `Ref_LevelPast`, `Ref_LevelStage`, `Ref_LevelWrite`) n'a **pas été lu** : seuls les règles pures et les en-têtes sont inventoriés.
2. **Data update 8** (R-CFG-47) : en-têtes et constantes seulement ; la fusion additive des lignes de budget est à re-spécifier depuis le code. Décider si le port rejoue ces migrations ou n'importe que des données déjà migrées.
3. **Référence par le nom** : activités, lignes de budget et ECE citent le type par son nom, les affectations par Role Code et copie d'Employee Number. Passer aux ids supprime la propagation, mais l'import de données Tracker doit résoudre ces noms, et la collision de renommage (R-CFG-20) doit rester.
4. **Deux niveaux codés en dur** (Project / PN Level) : scope des rôles, Level des types et des Milestones, variantes de template, conversion. Généraliser à N niveaux est tentant mais chaque règle est écrite pour deux.
5. **Héritage vivant des défauts** : un item de template vide suit le défaut *courant* du type (R-CFG-31) ; le lead time effectif = activité → type (R-CFG-43). Ne pas figer les valeurs à la création du template.
6. **Sémantiques de retrait incohérentes** : soft delete partout, mais effacement réel dans Remove... de l'assistant et pour les affectations ; conversion, Delete de niveau et Remove... hors Undo ; numéro d'un supprimé toujours réservé (R-CFG-03, 39).
7. **Assistant** : il n'écrit rien lui-même et s'appuie sur les API du Schedule, du sourcing et des imports (non lues : `Sch_*`, `Imp_*`, `Dom_Phases`) ; les corps des modules `Set_Guide*` et les fonctions privées des `Dom_Guide*` ne sont que partiellement lus. Le suivi « créé en session / modifié hors assistant » demande un marquage d'origine des lignes.
8. **Semis en insertion seule** (R-CFG-32) : un élément livré modifié n'est jamais rétabli ; il faut une politique de mise à jour du pack. Écarts documentaires : 76 types dans le code contre 74 et 72 dans les docs ; « Gate Templates » vs « Milestone Templates » ; Level affiché « Part » dans une liste.
9. **Contenu réel d'eSync** : seule la définition de `Dom_ESync` est lue ; l'état après les data updates 1 et 5 n'est pas vérifié. Règle implicite : une ligne sans prédécesseur reçoit la ligne précédente de sa variante.
10. **Mono-utilisateur** : un commit par geste, éditeurs « tout ou rien », « Create for all » qui s'arrête au premier échec et recrée une activité supprimée par l'utilisateur ; à repenser pour le serveur. Détails piégeux : Milestone sans Closing Activity jamais Done ; stage retiré laissant ses types sans stage ; fusion fermant l'ancienne activité en COMPLETED et non CANCELLED.
