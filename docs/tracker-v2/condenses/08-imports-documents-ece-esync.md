# Condensé 08 — Imports, documents, ECE, eSync, archives, éléments supprimés (IMP)

Ids : F-IMP-01..26, R-IMP-01..94, C-IMP-01..57.

## 1. Concepts et entités

| Concept Tracker | Attributs / relations clés | Concept générique |
|---|---|---|
| Rapport WATS (F-IMP-01..03) | Classeur tabulaire ; 8 en-têtes de base + 16 optionnels ; une ligne = projet + part + 2 suppliers + attributs | **Profil d'import tabulaire** : mapping colonne → champ, multi-entités par ligne, clés d'appariement, plan create/fill/replace/clear |
| Estimation ECE (F-IMP-04..13) | Matrice pièces × colonnes d'activité (catégorie + type), table de travail (work category/type, heures, taux), tables de montants, totaux, colonnes Information, commentaires | **Profil d'import matriciel d'estimation de coûts** : parseur + assistant de mapping + diff par dossier |
| Ligne ECE (`tb_ece`) | Clé : dossier \| projet \| pièce \| colonne \| travail ; `Hours`, `Cost per hour`, `Value`, `Cost Category`, `Activity ID` | **Ligne d'estimation** (enfant d'un work item, agrégée en coût estimé) |
| Dossier ECE (folder) | = nom du fichier ; plusieurs dossiers par projet s'additionnent | **Version/lot d'estimation** avec identifiant explicite (alias nom de fichier) |
| Mémoire de mapping (`tb_ece_activity_map`) | (catégorie, type) → code de type ; vide = "(Do not map)" ; globale | **Mapping d'import mémorisé** par profil |
| Référence externe / document (`tb_external_refs`) | Type, Number, Status, Approved On, Owner, Comments, Source Type, Document Path ; parent = projet XOR PN Level | **Document rattaché** à un enregistrement d'un type d'entité autorisé (scope), avec statut et pièce jointe |
| Type de document (`tb_reference_types`) | Code (figé), Name, Form Number, Scope, Phase, Sort Order, Is Active | **Liste de référence configurable**, ordonnée, désactivable, à valeurs livrées restaurables |
| Devis / Quote (`tb_quotes`) | PN Level, Supplier, Quote #, Received/Expires On, Unit Price, NRE, Currency, fichier ; désigné par une ligne de sourcing | **Entité enfant configurable** avec état calculé et contrainte référentielle |
| Racine documentaire | Dossier OneDrive, ancre + chemin relatif | **Stockage de pièces jointes** (IndexedDB/File System Access, puis serveur) |
| Archive de projet | JSON par projet, 18 tables, identifiants conservés | **Export/import d'un agrégat racine** (JSON versionné) avec purge réelle |
| Élément supprimé | `Deleted On` / `Deleted By` sur 5 tables, cascade par horodatage | **Soft delete en cascade + corbeille/restauration** |
| Phase Template "eSync" | 11 lignes communes projet + 3 variantes par Substantiation Type ; lead time, prédécesseurs | **Template de work items** conditionné par un champ discriminant (contenu de pack) |
| Data updates eSync (1, 2, 3, 5, 6, 9) | Renommages, ajouts, changements de niveau, révision de milestones sans écraser le personnalisé | **Moteur de migration de pack de configuration** ("encore livré ?" → réviser, sinon conserver) |
| Import Tracker v1 | Recopie par en-tête + migrations | **Importeur de reprise** (classeur v1/v2 → nouveau modèle), outil ponctuel |
| Jalons Gate A / IPT, TQE, Yearly Demand | Champs du fichier portés par des activités, une affectation de rôle, une ligne de demande annuelle | **Cibles d'import indirectes** : champ d'un enregistrement lié (work item par type, assignment par rôle, série annuelle) |

## 2. Capacités que le moteur générique doit offrir

1. **Import tabulaire par profil** : détection de la ligne d'en-tête par libellés (profondeur paramétrable, alias), colonnes obligatoires/optionnelles, colonne absente = champ intact et listé. (F-IMP-01, R-IMP-01..08, C-IMP-01..10)
2. **Aperçu de plan avec cases à compteur** : Create / Fill / Replace / Clear (WATS), Add / Replace / Remove (ECE) ; liste détaillée des valeurs que Replace/Clear/Remove changeraient ; défauts paramétrables ; rien d'écrit sur Cancel. (F-IMP-02, F-IMP-11, R-IMP-09, R-IMP-40, C-IMP-04, C-IMP-25)
3. **Rapport d'import** défilant, copiable ("Copy text"), journalisé : compteurs par entité et par champ, avertissements regroupés par plages de lignes, sections "Not created", "Values replaced or cleared", conseils d'interruption. (F-IMP-03, F-IMP-12, R-IMP-21)
4. **Assistant multi-étapes** à barre d'étapes, Back/Next à libellés dynamiques, pages conditionnelles, validations bloquantes par page, présélections recalculées à chaque affichage mais réponses manuelles conservées. (F-IMP-04..11, R-IMP-54)
5. **Mapping mémorisé et suggéré** (états `saved` / `suggested` / `imported` / `chosen` / `preset`), jamais appliqué sans validation ; création/édition d'un type de catalogue depuis l'assistant, préremplie. (F-IMP-07, R-IMP-33, R-IMP-51, R-IMP-52)
6. **Réouverture d'un import sans son fichier** ("Edit ECE...") : reconstruction depuis les lignes stockées. (F-IMP-13, R-IMP-53)
7. **Documents rattachés** : liste par parent (colonnes Type, Number, Status, Approved On, Doc), New/Edit/Delete/Document.../Open, parent déduit du contexte sinon demandé, champs figés en édition, statuts, défaut de date à l'approbation. (F-IMP-14..16, R-IMP-55..57, R-IMP-62..63)
8. **Pièces jointes** : copie dans une arborescence logique `<projet>/<code type | QUOTE>`, refus d'extensions et de noms, non-écrasement par suffixe horodaté, attacher/remplacer/détacher/ouvrir, état du lien. Aucun fichier jamais supprimé. (F-IMP-16, F-IMP-18, R-IMP-60..63, C-IMP-29, C-IMP-35..37)
9. **Listes de référence gérées** : Add/Edit/Activate/Deactivate/Move Up/Move Down, pas de suppression, code figé, Sort Order par pas, "Restore Default ..." insérant seulement les absents, semis automatique si vide. (F-IMP-19..20, R-IMP-58..59, C-IMP-30, C-IMP-34)
10. **Entité enfant à état calculé et suppression protégée** (Quotes) : validation, tri, liste de choix incluant la valeur inactive déjà portée, refus de suppression si référencée. (F-IMP-17, R-IMP-64..68, C-IMP-38..39)
11. **Soft delete en cascade + "Restore Deleted..."** ; les imports ne réécrivent ni ne ressuscitent un supprimé. (F-IMP-23, R-IMP-15, R-IMP-89..91, C-IMP-53..55)
12. **Archivage/réimport d'agrégat** : sélection à cases avec filtre au-delà d'un seuil, JSON versionné vérifié par relecture, purge réelle, réimport à identifiants d'origine avec conversions de schéma. (F-IMP-21..22, R-IMP-81..88, C-IMP-49..52)
13. **Templates de work items à variantes** et prédécesseurs par défaut. (F-IMP-25, R-IMP-69..71, C-IMP-40..43)
14. **Migrations de pack versionnées, non destructives**, journalisées (DONE / TODO / KEPT). (F-IMP-26, R-IMP-72..80, C-IMP-44..48)
15. **Propagation des copies dénormalisées** (noms) si le modèle en garde ; sinon références par id. (R-IMP-23, R-IMP-75)
16. **Transactions et Undo** : écriture atomique d'un import ; opérations non annulables déclarées (imports, archive, suppression) et vidage d'historique. (R-IMP-21, R-IMP-42, R-IMP-85, R-IMP-88)
17. **Importeur de reprise v1** : lecture par en-tête avec renommages de colonnes, génération de clés manquantes, reprise des réglages, rejeu des migrations. (F-IMP-24, R-IMP-92..94, C-IMP-57)

## 3. Algorithmes à coder

**A1. Détection de mise en page tabulaire** — entrée : classeur ; sortie : feuille, ligne d'en-tête, index colonne par titre. Première feuille dont une des 50 premières lignes contient les 8 en-têtes ; jamais par position ; refus motivé sinon. R-IMP-01, R-IMP-02.

**A2. Lecture typée des cellules** — codes en majuscules, zéros de tête préservés, refus si |n| ≥ 1E15 ou notation scientifique ; dates vraies ou `yyyy-mm-dd` (jour seul) ; quantité entière 0..999 999 999 ; une cellule refusée nomme le champ et le laisse intact. R-IMP-03, R-IMP-04.

**A3. Appariement et plan WATS** — clés normalisées (projet, part, supplier ; "PROJECT|PART" ; "PROJECT|PART|TYPE"), jamais par nom, premier doublon gagne, écriture existante du numéro reprise. Création conditionnelle (nom/description requis, sinon ligne invalide) ; aucune création pour une entité nommée seulement par des lignes refusées ; enregistrement existant invalide = bloqué. R-IMP-05..08, R-IMP-11, R-IMP-22.

**A4. Classification champ par champ** — entrées `w` (base), `f` (fichier), effaçable, colonne présente, cellule refusée ; sortie CLEAR / FILL / SAME / REPLACE. La première ligne du fichier gagne, les suivantes divergentes sont regroupées en avertissement. R-IMP-09, R-IMP-10.

**A5. Rapprochement de valeurs de liste** — casse/espaces/tirets ignorés, inactives comprises, alias ("MDCRAM" = "MD-CRAM") ; non reconnu : refus regroupé ; repli d'un nouveau projet sur "Unknown" sinon première valeur active. R-IMP-12, R-IMP-13.

**A6. Contrôle supplier d'un PN Level existant** — compare le numéro du fichier à tous les suppliers du rôle (transition + lignes de sourcing multi-source) ; ne l'écrit jamais, avertit seulement. R-IMP-14.

**A7. Rapprochement de personne et affectation de rôle unique** — nom normalisé "First Last" / "Last, First", exactement un employé avec Employee ID ; un seul titulaire du rôle. R-IMP-16.

**A8. Demande annuelle** — upsert (`Part ID`, année de l'import), `Source Type` "WATS". R-IMP-17.

**A9. Jalons importés** — création de l'activité projet si absente (via la création standard, tâches du template) ; clôture : `Completed On`, statut COMPLETED, tâches ouvertes non supprimées closes à la même date ; CANCELLED garde son statut ; Start Date écrite seulement si l'activité est close, close par cet import, ou ouverte sans date de fin prévue ; jamais de modification de lead time. R-IMP-18..20.

**A10. Séquence d'écriture WATS et idempotence** — ordre des commits, "Not created" si Create décoché, trois conseils d'interruption, réimport n'apportant que le manquant (sourcing et activités de template uniquement avec un PN Level nouveau). R-IMP-21.

**A11. Parseur ECE** — localisation par libellés (en-tête "Part number" dans 60 lignes, ligne des types, ligne des catégories fusionnées au-dessus, bornes "Test repeats" / "Total cost per dept"), choix de la feuille (visible avec données d'abord, avertissement si plusieurs), nature de colonne par catégorie, noms générés "Empty activity [N]", doublons distingués par position. R-IMP-25..27.

**A12. Classification d'une cellule de données** — valeur numérique ou formule non-total acceptée ; formule de total, erreur, texte : non lus, comptés, un avertissement par raison avec plages de lignes ; taux horaire lu en valeur. R-IMP-28.

**A13. Table de travail, tables de montants, totaux** — work type vs work category (taux ou heures saisies), fin de table par préfixes, tables "Direct service(s)" / "Material(s)" jusqu'à "Total", quatre totaux lus par libellé. R-IMP-29, R-IMP-30.

**A14. Lignes de pièce / générales / muettes** — liste de mots généraux normalisés (accents, pluriel, ponctuation), exception si le mot est un Part Number vivant ; coche = 1, nombre non nul ou texte ; 0 explicite ne coche pas. R-IMP-31.

**A15. Mode de comparaison par dossier** — first import / re-import / update of <dossier> / additional estimate ; renommage du dossier en mise à jour. R-IMP-32.

**A16. Suggestion de mapping** — règle mémorisée si type actif, sinon nom identique, sinon inclusion (≥ 3 caractères) ; note si un project step reçoit des lignes sur pièces. R-IMP-33, R-IMP-34.

**A17. Part mapping** — auto "same number" verrouillé ; lignes à demander ; parts libres (une part = une ligne) ; présélection par préfixe le plus long suivi d'un séparateur, aucune en cas d'égalité ; invalidation des réponses devenues impossibles. R-IMP-35.

**A18. Project step des coûts sans pièce** — choix, preset (type déjà porté dans le dossier, sinon même nom), "(no activity)" conditionnel, reprise des réponses invalides. R-IMP-36.

**A19. Normalisation en lignes** — produit pièces cochées × lignes de travail (Labour), heures génériques, montants par pièce, tables de montants ; fusion des doublons de travail (addition), autres doublons ignorés et signalés. R-IMP-37.

**A20. Diff en cinq piles** — to add / to replace / unchanged / to remove / untouched ; clé sans l'activité ; tolérance 0,000001 ; Cost Category ignorée si vide côté dossier ; colonne mappée sans données = mappée. Pièces refusées en entier (pas de PN Level vivant et actif). R-IMP-38, R-IMP-39.

**A21. Nature de la page Import et état des cases** — unchanged / premier import / sans changement mais écrit / cases ; activation par compteur ; mise en garde Add sans Remove. R-IMP-40.

**A22. Validation et écriture ECE** — validation de toutes les lignes avant écriture ; création d'activités ; un commit pour estimations, lignes du dossier (réécriture en place), Information, référence, mappings. R-IMP-41, R-IMP-42.

**A23. Liaison ligne → activité** — une activité par (projet, pièce, type), retrouvée jamais dupliquée ; homonymes départagés par niveau ; activité supprimée jamais réécrite. R-IMP-43.

**A24. Coût d'une ligne et Estimated Cost** — Labour = heures × taux ; montants = `Value` ; Information = 0 ; estimation = somme tous dossiers ; `Cost Source` "ECE", `Source Reference` = dossiers joints par "; " ; effacement seulement si `Cost Source` = "ECE" ; négatif conservé et signalé. R-IMP-44, R-IMP-45.

**A25. Forecasted Cost suit l'estimation** — suit tant qu'il n'a pas été changé à la main (vide ou égal à l'ancienne estimation) ; sinon conservé et listé (15 lignes max, écart) ; jamais négatif. R-IMP-46.

**A26. Contrôle de coût** — coût du dossier par catégorie vs totaux du fichier ; total ingénierie sans Tooling ; écart > 1,00 → avertissement. R-IMP-47.

**A27. Colonnes Information** — signature de titre (mots normalisés, synonymes, mots ignorés, triés) → champ cible ; règle fill/replace par valeur ; Part Description remplie seulement si vide ; texte coupé. R-IMP-48.

**A28. Fusion de blocs de commentaires** — un bloc "[<fichier>]" par dossier dans ECE Comments du projet ; ne réécrit que son bloc, préserve texte libre et autres blocs ; renommage du bloc en mise à jour. R-IMP-49.

**A29. Référence externe du dossier** — upsert type "ECE", statut "SUBMITTED" ; renommage ou fusion en mise à jour. R-IMP-50.

**A30. Valeurs de départ d'un type créé** — nom libre par suffixes, Level, Default Expense Category, Stage. R-IMP-52.

**A31. Reconstruction d'un dossier rouvert** — colonnes, pièces, travaux (taux de la première ligne, heures majoritaires), mapping déduit, essai à blanc ; toute ligne non redonnée exactement est "conservée". R-IMP-53.

**A32. Navigation de l'assistant** — graphe d'écrans conditionnel, Back inverse. R-IMP-54.

**A33. Validation document, type, devis** — parent unique, scope, type actif à la création ; montants ≥ 0 et écritures ambiguës ("1,250") refusées ; `Expires On` ≥ `Received On`. R-IMP-55..58, R-IMP-64.

**A34. Classement d'une pièce jointe** — chemin cible, segments interdits, extensions refusées, suffixe `_yyyymmdd-hhnnss`, état du lien dans l'ordre NONE / No root / Offline / Yes / Gone. R-IMP-60..63.

**A35. État et désignation d'un devis** — Valid (date incluse) / Expired / No expiry ; tri ; statut de désignation "Missing", "Changed", "Expired, changed" (tolérance 0,005, même supplier). R-IMP-65..68.

**A36. Template eSync** — prédécesseurs par défaut (ligne précédente de la liste, sinon dernière commune) ; valeurs égales au catalogue stockées vides ; prédécesseurs invalides (inconnu, boucle) vidés. R-IMP-69..71.

**A37. Migrations de catalogue** — insertion par ancre (Sort Order au milieu), retrait de stage, renommage DONE/TODO/KEPT avec contrôle de collisions et propagation, changement de niveau (usage, épinglage), révision de template et de milestones "encore livrés", états CLOSING_*. R-IMP-72..79 ; traduction des noms d'archive R-IMP-80.

**A38. Archive** — candidats (statut fermant ou supprimé), sérialisation typée, nom de fichier assaini avec suffixes, écriture vérifiée (tmp, relecture, validation), purge réelle en un commit. R-IMP-81..86.

**A39. Import d'archive** — huit refus (présent, identifiants pris, lignes étrangères, parts supprimées...), insertion parents d'abord, conversions de schéma < 17 et < 19. R-IMP-87, R-IMP-88.

**A40. Cascade de suppression et restauration** — même horodatage (± 0,5 s) sur les descendants vivants ; candidats dont le parent est vivant ; refus (jumeau vivant, parent supprimé, niveau changé). R-IMP-89..91.

**A41. Import v1** — lecture par en-tête, conversions, clés générées, réglages, post-traitements ordonnés. R-IMP-92..94.

## 4. Dimensions de configuration

- **Profil d'import WATS** : 8 en-têtes de base (C-IMP-01), 16 optionnels → champs (C-IMP-02, table R-IMP-02), profondeur 50 (C-IMP-03), cases par défaut (C-IMP-04), 10 champs effaçables (C-IMP-05), types de jalon `LAUNCH_GATE_A`, `GA_IPT_MEETING` (C-IMP-06), rôle `TQE` (C-IMP-07), source "WATS" (C-IMP-08), valeurs initiales des entités créées (C-IMP-09, C-IMP-10).
- **Listes de valeurs** : `PROJECT_TYPE` 12 valeurs (TRANSFER, RESOURCING, "Unknown"... C-IMP-11) ; `SUBSTANTIATION_TYPE` 8 valeurs (CR, CRAM, MD-CRAM... C-IMP-12) ; statuts fermants COMPLETED / COMPLETE / CANCELLED / CANCELED (C-IMP-13).
- **Profil d'import ECE** : marqueurs de mise en page (C-IMP-14), catégories → nature de colonne (C-IMP-15), fonctions de total (C-IMP-16), libellés de fin (C-IMP-17), 26 mots de ligne générale (GENERAL, ALL, PROJET... C-IMP-18), 5 Cost Categories (C-IMP-19), libellés des totaux (C-IMP-20), tolérances 1,00 et 0,000001 (C-IMP-21, C-IMP-22), 7 cibles Information (C-IMP-23), mémoire de mapping (C-IMP-24), cases par défaut (C-IMP-25), marquages "ECE" / "SUBMITTED" / "LEGACY" (C-IMP-26), valeurs de départ d'un type (C-IMP-27), limites d'affichage 15 / 10 / 5 (C-IMP-28).
- **Documents** : emplacement de stockage (C-IMP-29) ; 28 types livrés (ERF, RFQ, FORM_5012... C-IMP-30) ; statuts DRAFT, SUBMITTED, APPROVED, REJECTED, CANCELLED (C-IMP-31) ; scopes PROJECT / TRANSITION affiché "PN Level" (C-IMP-32) ; 6 phases Initiating..Closing (C-IMP-33) ; pas de Sort Order 10 (C-IMP-34) ; règles de noms, dossier "QUOTE" (C-IMP-35) ; 33 extensions refusées (exe, bat, js... C-IMP-36) ; marques Doc (C-IMP-37).
- **Quotes** : devise par défaut USD (C-IMP-38), états et tolérance 0,005 (C-IMP-39).
- **Templates** : Phase Template "eSync" — 11 lignes communes (C-IMP-40), variante CR 25 lignes (C-IMP-41), "CRAM; MD-CRAM" 10 lignes (C-IMP-42), QS 8 lignes (C-IMP-43) ; Milestone Template DEFAULT, 7 milestones (C-IMP-47).
- **Migrations de pack** : 11 renommages (C-IMP-44), nouveaux types et changements de niveau (C-IMP-45), update 2 (C-IMP-46), milestones antérieurs de référence (C-IMP-48).
- **Archive et suppression** : format "tracker-project-archive" v1 (C-IMP-49), emplacement et nommage (C-IMP-50), seuil de filtre 15 (C-IMP-51), 18 tables de l'agrégat (C-IMP-52), 5 entités à soft delete (C-IMP-53), fenêtre 0,5 s (C-IMP-54), textes (C-IMP-55).
- **Formats de fichier** acceptés (C-IMP-56) ; limites de l'import v1 (C-IMP-57).

## 5. Propre à Excel

- Ouverture lecture seule, macros désactivées, Protected View, classeur déjà ouvert, valeurs en cache des liens (R-IMP-24) → lecture d'un fichier téléversé par une bibliothèque xlsx côté navigateur.
- Cellules fusionnées, "Center Across Selection", feuilles masquées, formules de total, valeurs d'erreur (R-IMP-26..28) → à conserver dans le parseur xlsx seulement si le gabarit ECE Excel reste la source ; sans valeur métier sinon.
- Limite 32 767 caractères, tronçons de 240 caractères → abandonner.
- Commits multiples, "fermer sans enregistrer", "commité mais non enregistré" (R-IMP-21, R-IMP-94) → transaction unique + sauvegarde automatique.
- Racine OneDrive / SharePoint, ancres, registre (R-IMP-60) → stockage local du navigateur ou dossier choisi, puis stockage serveur.
- Dossier `archive` à côté du classeur → téléchargement / téléversement JSON.
- Clés par nom et copies de noms (R-IMP-23, R-IMP-75) → références par identifiant ; la propagation disparaît.
- Data updates 1..9 et import v1 → utiles seulement comme importeur de reprise des trackers existants ; le pack livre directement l'état courant.

## 6. Risques et points durs

1. **Parseur ECE** (A11..A14) : heuristiques nombreuses sur un gabarit d'entreprise ; dépend du texte des formules. Or l'inventaire n'a lu que commentaires et constantes de `Imp_EceReader`, `Imp_EcePlan` (sauf `Normalize`), `Imp_EceCommit`, `Imp_EceAmounts`, `Imp_EceInfo`, `Imp_EceStored` : détail d'implémentation à relire dans le code VBA.
2. **Généricité des deux imports** : cibles indirectes (activité par type, rôle, série annuelle, bloc de commentaires) dépassent un simple mapping colonne → champ ; prévoir des "cibles calculées" configurables, sinon du code de pack.
3. **Diff ECE et dossier rouvert** (A20, A31) : piles untouched / conservées, essai à blanc, colonnes "(Do not map)" et lignes ignorées non rouvrables.
4. **Forecasted Cost "suit tant que non surchargé"** (A25) : nécessite de savoir si la valeur a été modifiée à la main ; règle métier à conserver.
5. **Soft delete vs purge** : tout est logique sauf l'archivage (effacement réel) et les documents/devis (suppression définitive) ; préférer un identifiant de lot de suppression à l'horodatage ± 0,5 s.
6. **Non annulable et mono-utilisateur** : imports, archive, suppression hors Undo ; aucun contrôle de concurrence entre aperçu et écriture ; identifiants d'archive jamais renumérotés. À revalider en mode serveur.
7. **Migrations de pack sans écraser le personnalisé** (A37) : exige de comparer à chaque état livré antérieur (C-IMP-48) ; états CLOSING_* subtils ; l'état d'un Milestone n'est jamais stocké.
8. **Surprises métier** : supplier d'un PN Level existant jamais modifié ; sourcing et activités de template seulement pour un PN Level nouveau ; demande rattachée à l'année de l'import ; sourcing créé en USD ; types homonymes aux deux niveaux ; Milestone 7 sans Closing Activity ; aucun export CSV/Excel.
9. **Désaccord doc/code** : devise d'un devis (manuel "USD or CAD", code : toute la liste). Aucune règle de transition entre statuts de document.
10. **Non couvert par l'inventaire** : `Dom_Json` non lu ; corps de `Dom_EceInfo`, `Dom_EceParts`, `Dom_EceStored` non lus ; écrans de l'assistant non lus ; messages exacts d'archive, de suppression et de `Doc_Rules` non relevés ; 31 codes requis de l'ancien Milestone "Gate C" ; dépendances (`Dat_Archive`, `Dat_Deleted`, `Dom_Forecast`...) vues par extrait ; aucun test consulté ; eSync, archive, suppression et import v1 absents du manuel.
