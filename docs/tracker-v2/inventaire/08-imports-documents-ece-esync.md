# Imports, documents, ECE, eSync, archives et éléments supprimés (IMP)

## 1. Fonctionnalités

### F-IMP-01 — Import d'un rapport WATS ("From WATS")
- **Déclencheur** : ruban, onglet "Import", groupe "From Excel", bouton "From WATS" (`Imp_FromWats`).
- **Ce que fait l'utilisateur** : choisit un classeur Excel (`*.xls;*.xlsx;*.xlsm;*.xlsb`, titre du dialogue "Select transition report") ; si le fichier (ou un classeur du même nom, ou sa fenêtre Protected View) est déjà ouvert, répond Yes (fermer sans enregistrer) ou No (arrêt) ; puis règle la fenêtre "Import Options" (F-IMP-02) et lit le rapport de fin (F-IMP-03).
- **Résultat** : création et/ou complétion de projets, parts, suppliers, PN Levels (avec leurs lignes de sourcing CURRENT / FUTURE et les activités PN Level du Phase Template du projet), affectation du TQE, demande annuelle de la part, activités projet "Gate A" et "IPT" créées, datées et closes. Rien n'est écrit si l'utilisateur annule ("Import cancelled: nothing was written."). L'import n'est pas annulable (Undo).
- **Sources** : `Imp_Wats.bas`, `Imp_WatsReader.bas`, `Imp_WatsPlan.cls`, `Imp_WatsCommit.bas`, `Imp_WatsChecks.bas`, `Imp_Common.bas`, `Imp_Ribbon.bas`, `ribbon/base.xml`, `docs/manuel/07-sop-imports-documents.md`.

### F-IMP-02 — Fenêtre "Import Options" (WATS)
- **Déclencheur** : après la lecture du fichier WATS, seulement s'il y a quelque chose à écrire (sinon la fenêtre est sautée).
- **Ce que fait l'utilisateur** : coche ou décoche quatre cases, chacune avec son compteur : "Create the records missing from the workbook (<n> project(s), <n> part(s), <n> supplier(s), <n> PN Level(s), <n> Gate A / IPT activity(ies))", "Fill the blank fields with the file values (<n> field(s))", "Replace existing values with the file values (<n> field(s))", "Clear the fields the file leaves blank (<n> field(s))" ; consulte la liste, une ligne par valeur que Replace ou Clear changerait ; valide ou annule.
- **Résultat** : seules les catégories cochées sont écrites. Défauts : Create coché, Fill coché, Replace décoché, Clear décoché.
- **Sources** : `Imp_Wats.bas`, `Imp_WatsPlan.cls`, `Dom_ImportDiff.bas`.

### F-IMP-03 — Rapport de fin d'import WATS
- **Déclencheur** : fin de l'import WATS (réussi, avec avertissements, ou interrompu).
- **Ce que fait l'utilisateur** : lit le rapport dans une fenêtre défilante (boutons OK et "Copy text").
- **Résultat** : rapport en anglais : "Source: ...", "Options: ...", "Rows read", "Rows eligible", "Projects created -- existing completed, unchanged", "Suppliers created -- existing updated", "Parts created -- existing updated", "PN Levels created -- existing completed, unchanged", "Errors -- warnings", section "Fields:" (une ligne par champ : écrit, identique, remplacé, effacé, différent, refusé), "Columns not in the file (their fields were left as they were): ...", "Values replaced or cleared (n):", "Not created -- Create was unchecked (n):", "Errors (n):", "Warnings (n):". Un avertissement répété ligne après ligne est regroupé en une seule ligne avec ses plages de lignes ("Book / Sheet / rows 37-63 (27 rows): ..."). En cas d'interruption : fenêtre "PN Level Import Interrupted" avec le conseil adapté (R-IMP-21). Le rapport est aussi écrit dans le journal.
- **Sources** : `Imp_WatsResult.cls`, `Imp_Wats.bas`, `Dom_WatsRules.bas`, `Imp_Common.bas`.

### F-IMP-04 — Import d'une estimation ECE ("ECE Estimate"), assistant en 5 étapes
- **Déclencheur** : ruban, onglet "Import", groupe "From Excel", bouton "ECE Estimate" (`Imp_EceEstimate`) ; aussi l'étape ECE du guide Getting Started (projet présélectionné).
- **Ce que fait l'utilisateur** : choisit le classeur ECE (dialogue Excel), puis parcourt UNE fenêtre "ECE Import" avec une barre d'étapes fixe "Source > Activity mapping > Part mapping > Project steps > Import", boutons "< Back", "Next >" (libellés : "Next >", "Next: Activity mapping >", "Next: Part mapping >", "Next: Project steps >", "Next: Import >", "Import"), "Cancel", "Copy text".
- **Résultat** : les lignes d'estimation du fichier sont écrites dans le dossier (folder) ECE du projet, les activités manquantes sont créées, l'Estimated Cost et le Forecasted Cost des activités touchées sont recalculés, les colonnes Information sont écrites sur les PN Levels / parts / projet, une référence externe de type ECE est créée pour le dossier, les mappings de colonnes sont mémorisés. Cancel à n'importe quelle étape : rien n'est importé (mais un type d'activité créé ou modifié depuis l'assistant reste au catalogue). Non annulable.
- **Sources** : `Imp_Ece.bas`, `Imp_EceWizard.bas`, `Imp_EceScreens.bas`, `Dom_EceWizard.bas`, `Imp_EceCommit.bas`, `docs/manuel/07-sop-imports-documents.md`.

### F-IMP-05 — ECE, "Step 1 - Source: the file and the project"
- **Déclencheur** : première page de l'assistant ECE.
- **Ce que fait l'utilisateur** : lit le résumé du fichier ("File: <nom> (sheet <feuille>) -- <n> column(s) to map, <n> part row(s), <n> row(s) without a part number."), choisit le projet cible dans une liste avec recherche ("P123 - Name" ; les projets supprimés ne sont pas offerts ; aucun projet n'est choisi à la place de l'utilisateur, sauf s'il n'y en a qu'un ou s'il est présélectionné par le guide), lit les avertissements du lecteur ("Warnings"), peut copier le tout ("Copy text" : fichier, projet, table des mappings "ECE Category | ECE Type | Tracker Activity | State", avertissements).
- **Résultat** : Next refusé sans projet ("Choose the target project before going on.").
- **Sources** : `Imp_EceSource.bas`, `Dom_EceWizard.bas`, `Imp_Ece.bas`.

### F-IMP-06 — ECE, "Step 1 - Source: another ECE file in the project"
- **Déclencheur** : affichée seulement si le projet ne contient que les dossiers d'AUTRES fichiers ECE et aucun du fichier importé.
- **Ce que fait l'utilisateur** : choisit, sans présélection, soit "Update of <dossier>" (un choix par dossier existant, avec la ligne "<dossier>: <n> row(s), estimated cost <montant>"), soit "Additional estimate (a separate folder)".
- **Résultat** : mise à jour = le fichier est comparé aux lignes de ce dossier, qui prend ensuite le nom du nouveau fichier ; estimation additionnelle = dossier distinct, dont les estimations s'additionnent à celles des autres dossiers sur chaque activité. Next refusé sans choix ("Choose how the file is imported -- the update of a folder, or an additional estimate -- before going on.").
- **Sources** : `Imp_EceSource.bas`, `Dom_EceRules.bas`, `Dom_EceWizard.bas`.

### F-IMP-07 — ECE, "Step 2 - Activity mapping"
- **Déclencheur** : après Source.
- **Ce que fait l'utilisateur** : pour chaque colonne du fichier (liste "ECE columns" : catégorie, type, activité tracker, état `saved` / `suggested` / `imported` / `chosen`), sélectionne un type d'activité actif (liste "Activity types" avec recherche, niveau affiché "Project" ou "PN Level") et clique "< Map" ; ou "Unmap" / "Do not map" ("(Do not map)") ; "New Activity Type..." crée un type prérempli depuis la colonne et le mappe ; "Edit type..." ouvre la fiche du type mappé.
- **Résultat** : plusieurs colonnes peuvent viser le même type (heures et montants additionnés) : au premier Next une notice "Several ECE columns target the same tracker activity: ..." s'affiche, un second Next avec les mêmes collisions les fusionne. Next refusé si aucune colonne n'est mappée ("Map at least one ECE column to a tracker activity before going on."). Un type rendu inactif depuis l'assistant démappe ses colonnes.
- **Sources** : `Imp_EceSource.bas`, `Imp_EceWizard.bas`, `Dom_EceWizard.bas`, `Imp_Ece.bas`, `Dom_EceTypeSeed.bas`.

### F-IMP-08 — ECE, "Step 2 - Activity mapping: activities without a part"
- **Déclencheur** : affichée seulement s'il existe des colonnes mappées d'heures par pièce ayant des heures dans la table du bas mais aucune pièce cochée dans la table des pièces.
- **Ce que fait l'utilisateur** : pour chaque colonne listée ("Engineering / Test A (120 hours, no part checked)"), choisit "Project level" ou "Ignore" ; "Clear" reprend la réponse.
- **Résultat** : "Project level" crée une ligne générale propre à la colonne, placée au niveau projet sous le project step choisi à l'étape 4 ; "Ignore" : non importé (nommé au rapport). Next refusé tant qu'une colonne est sans réponse ("<n> row(s) still without an answer: ...").
- **Sources** : `Imp_EceGeneral.bas`, `Dom_EceParts.bas`, `Dom_EceWizard.bas`.

### F-IMP-09 — ECE, "Step 3 - Part mapping"
- **Déclencheur** : toujours affichée après l'Activity mapping.
- **Ce que fait l'utilisateur** : voit les lignes du fichier "same number" (mappées automatiquement à la part du même numéro, verrouillées "mapped automatically") ; pour chaque autre ligne portant des données (numéro inconnu du projet, ou ligne générale sans numéro), choisit une part libre du projet ("Free parts of <projet>", avec recherche) puis Map, ou "Project level", ou "Ignore". La part dont le numéro COMMENCE le libellé du fichier est seulement présélectionnée ("suggested").
- **Résultat** : une part reçoit au plus une ligne du fichier ; chaque ligne demandée exige une réponse. Si aucune part n'est libre, les lignes de pièce inconnues ne sont pas demandées : le plan les refuse et le rapport les nomme.
- **Sources** : `Imp_EceParts.bas`, `Dom_EceParts.bas`, `Dom_EceWizard.bas`.

### F-IMP-10 — ECE, "Step 4 - Project steps"
- **Déclencheur** : toujours affichée après le Part mapping.
- **Ce que fait l'utilisateur** : pour chaque colonne mappée à un PN Level step qui aura des coûts sans pièce (lignes générales au niveau projet, heures génériques, tables Direct services / Material), choisit le project step qui reçoit ces coûts, ou "(no activity)" ; "New Activity Type..." crée un project step et le choisit pour la colonne.
- **Résultat** : les lignes sans pièce de la colonne portent ce project step ; "(no activity)" les écrit sans activité (listées au rapport). "(no activity)" n'est pas offert si un project step porte le même nom que le type de la colonne.
- **Sources** : `Imp_EceGeneral.bas`, `Dom_EceRules.bas`, `Dom_EceWizard.bas`.

### F-IMP-11 — ECE, "Step 5 - Import" (cases Add / Replace / Remove)
- **Déclencheur** : dernière page de l'assistant.
- **Ce que fait l'utilisateur** : lit le "Summary" (fichier, feuille, projet, mode de comparaison, nombre de lignes du dossier, lignes nouvelles / différentes / inchangées / disparues, lignes jamais touchées, colonnes non mappées et pièces refusées, ligne Information, mise en garde éventuelle) ; quand le dossier a déjà des lignes que le fichier change, coche "Add the rows missing from the folder (<compteur>)", "Replace the existing rows with the file values (<compteur>)", "Remove the rows the file no longer has (<compteur>)" et lit la liste "Rows Replace or Remove would change" ; clique "Import".
- **Résultat** : écriture selon les cases ; au moins une case doit être cochée ("Check at least one box -- Add, Replace or Remove -- before importing ..."). Pour un dossier rouvert qui ne change rien : pas de bouton Import, seulement "Close".
- **Sources** : `Imp_EceWizard.bas`, `Imp_EceScreens.bas`, `Dom_EceWizard.bas`, `Imp_EcePlan.cls`, `Imp_EceInfoPlan.cls`.

### F-IMP-12 — Rapport de fin d'import ECE
- **Déclencheur** : après l'écriture de l'import ECE.
- **Ce que fait l'utilisateur** : lit / copie le rapport (titre "ECE import complete" ou "ECE import complete with warnings").
- **Résultat** : cases cochées, feuille lue, mode de comparaison, lignes ajoutées / remplacées / retirées / conservées, colonnes non mappées, pièces refusées, activités créées et liées (note : les activités créées n'ont pas de date), estimations recalculées ou effacées, coût du dossier par catégorie ("Labour ... ; Direct services ... ; Material ... ; Tooling ... (not in the totals of the file)"), contrôle de coût contre les totaux du fichier, lignes générales mises au niveau projet / ignorées, section Information, section des Forecasted Cost conservés sous une estimation changée, estimations négatives, détail de chaque ligne remplacée ou retirée, rappel que l'import est non annulable.
- **Sources** : `Imp_EceResult.cls`, `Imp_EceCommit.bas`, `Dom_EceRules.bas`.

### F-IMP-13 — "Edit ECE..." : rouvrir un dossier ECE sans son fichier Excel
- **Déclencheur** : bouton "Edit ECE..." du guide Getting Started, actif seulement sur la ligne d'un fichier ECE déjà importé (le guide lui-même est hors périmètre).
- **Ce que fait l'utilisateur** : parcourt le même assistant, sur un contenu reconstruit depuis les lignes du dossier dans le tracker ; le projet est imposé ; il peut changer le mapping d'une colonne, les réponses des lignes sans pièce et les project steps.
- **Résultat** : seules les lignes concernées par un changement sont réécrites ; "Replace" est coché par défaut, "Remove" jamais ; si rien ne change, rien n'est écrit (pas même les mappings) et la page Import propose seulement "Close". Seuls les mappings modifiés par l'utilisateur sont mémorisés.
- **Sources** : `Imp_EceStored.bas`, `Dom_EceStored.bas`, `Imp_Ece.bas`, `Imp_EceFile.cls`.

### F-IMP-14 — Liste des documents d'un projet ou d'un PN Level ("Documents...", "Project Documents...")
- **Déclencheur** : ruban Home > groupe Documents : "Documents..." (`Doc_References`, parent déduit de la ligne active des feuilles Schedule, Gates, Projects, Transitions) et "Project Documents..." (`Doc_ProjectReferences`, niveau projet). Sans contexte, un formulaire demande le projet puis la part (choix "(project level)").
- **Ce que fait l'utilisateur** : consulte la liste (colonnes Type, Number, Status, Approved On, Doc) et utilise New, Edit, Delete, Document..., Open.
- **Résultat** : gestion des références externes du parent (F-IMP-15, F-IMP-16). Un projet ou PN Level supprimé n'est pas un contexte valide.
- **Sources** : `Doc_Main.bas`, `Doc_References.bas`, `ribbon/base.xml`.

### F-IMP-15 — Créer, modifier, supprimer une référence de document
- **Déclencheur** : boutons New / Edit / Delete de la fenêtre des documents.
- **Ce que fait l'utilisateur** : New : choisit un type (types actifs dont le Scope correspond au parent), saisit Number (obligatoire), Status (défaut Draft), Approved On, Owner, Comments. Edit : modifie numéro, statut, date, propriétaire, commentaires (type, parent, source et chemin du document figés). Delete : confirme.
- **Résultat** : ligne créée / modifiée / supprimée définitivement dans `tb_external_refs` ; à la suppression le fichier attaché reste sur disque.
- **Sources** : `Doc_References.bas`, `Doc_Rules.bas`.

### F-IMP-16 — Attacher, remplacer, détacher, ouvrir le fichier d'un document ou d'un devis
- **Déclencheur** : boutons "Document..." et "Open" des fenêtres Documents et Quotes.
- **Ce que fait l'utilisateur** : sans fichier : choisit un fichier à attacher. Avec fichier : dialogue Yes = remplacer, No = détacher, Cancel (défaut). Open ouvre le fichier attaché.
- **Résultat** : le fichier est COPIÉ dans `<racine documentaire>\<Project Number>\<code du type | QUOTE>\`, puis le chemin relatif est enregistré (et Updated On), commit immédiat. Détacher efface seulement le lien. La colonne Doc affiche "Yes", "Gone", "Offline", "No root" ou vide.
- **Sources** : `Doc_Holders.bas`, `Doc_Files.bas`, `Doc_Rules.bas`.

### F-IMP-17 — Devis fournisseur d'un PN Level ("Quotes...")
- **Déclencheur** : ruban Home > Documents > "Quotes..." (`Doc_Quotes`), sur un PN Level.
- **Ce que fait l'utilisateur** : consulte la liste (colonnes Supplier, Quote #, Expires, Unit Price, State, Doc), crée / modifie / supprime un devis (Supplier, Quote Number, Received On, Expires On, Unit Price, NRE, Currency, Comments), attache son fichier.
- **Résultat** : lignes de `tb_quotes` ; état calculé "Valid" / "Expired" / "No expiry" ; suppression refusée si une ligne de sourcing du PN Level désigne le devis.
- **Sources** : `Doc_Quotes.bas`, `Doc_Rules.bas`.

### F-IMP-18 — Racine documentaire ("Document Root...", "Forget Document Root")
- **Déclencheur** : ruban Setup > groupe Documents : "Document Root..." (`Doc_DocumentRoot`), "Forget Document Root" (`Doc_ClearRoot`).
- **Ce que fait l'utilisateur** : choisit un dossier synchronisé OneDrive / SharePoint ; ou oublie la racine.
- **Résultat** : réglage `Tracker_DocumentRoot` enregistré sous forme `<ANCHOR>|<chemin relatif>` ; sans racine, les liens affichent "No root". Aucun fichier n'est jamais supprimé.
- **Sources** : `Doc_Files.bas`, `Doc_Main.bas`, `Doc_Rules.bas`.

### F-IMP-19 — Gestion des types de documents ("Document Types...")
- **Déclencheur** : ruban Setup > Documents > "Document Types..." (`Doc_ReferenceTypes`).
- **Ce que fait l'utilisateur** : Add (Code, Name, Form Number, Scope, Phase), Edit, Activate / Deactivate, Move Up / Move Down.
- **Résultat** : lignes de `tb_reference_types` ; pas de suppression (seulement désactivation) ; l'ordre d'affichage est le Sort Order.
- **Sources** : `Doc_Types.bas`, `Doc_Rules.bas`.

### F-IMP-20 — "Restore Default Document Types"
- **Déclencheur** : ruban Setup > Documents > "Restore Default Document Types" (`Doc_RestoreTypes`) ; aussi automatiquement quand la table des types est vide.
- **Ce que fait l'utilisateur** : lance la commande.
- **Résultat** : les 28 types livrés absents sont réinsérés (insertion seulement : un type existant n'est jamais modifié).
- **Sources** : `Doc_Types.bas`, `Doc_Rules.bas`.

### F-IMP-21 — Archiver des projets ("Archive Projects...")
- **Déclencheur** : ruban Setup > groupe Referentials > "Archive Projects...".
- **Ce que fait l'utilisateur** : coche un ou plusieurs projets candidats (COMPLETED, CANCELLED ou supprimés, avec un Project Number) dans une liste triée ; au-delà de 15 candidats, un filtre "Project Number or name contains" est demandé d'abord ; confirme.
- **Résultat** : un fichier JSON par projet dans le dossier `archive` à côté du classeur de données, vérifié par relecture ; puis TOUTES les lignes du projet sont réellement effacées du tracker (un seul commit, Undo vidé, vues redessinées) ; rapport. Les référentiels et les fichiers de documents restent.
- **Sources** : `Set_Archive.bas`, `Dom_Archive.bas`, `Dom_Json.bas`, `src/data/Dat_Archive.bas` (dépendance).

### F-IMP-22 — Réimporter une archive de projet ("Import Archive...")
- **Déclencheur** : ruban Setup > Referentials > "Import Archive...".
- **Ce que fait l'utilisateur** : choisit un fichier "Tracker project archives (*.json)", lit la question de confirmation, confirme.
- **Résultat** : les lignes du projet reviennent avec leurs identifiants d'origine (un seul commit, Undo vidé) ; le fichier d'archive reste en place ; le rapport signale colonnes ignorées / manquantes, parts absentes, noms eSync traduits, activités hors niveau.
- **Sources** : `Set_ArchiveImport.bas`, `Dom_Archive.bas`, `Set_ESyncUpdate.bas`.

### F-IMP-23 — Restaurer un élément supprimé ("Restore Deleted...")
- **Déclencheur** : ruban Setup > Referentials > "Restore Deleted..." (module `Set_Restore.bas`, dépendance hors périmètre strict ; règles dans `Dom_Deleted.bas`).
- **Ce que fait l'utilisateur** : choisit dans la liste des éléments supprimés dont le parent est vivant (du plus récent au plus ancien, libellé "Project P1 - Name (deleted 2026-11-23 by J. Smith)"), confirme.
- **Résultat** : l'élément et les descendants supprimés avec le MÊME horodatage redeviennent vivants. S'il n'y a rien : "Nothing is deleted."
- **Sources** : `Dom_Deleted.bas`, `Set_Restore.bas`, `src/data/Dat_Deleted.bas`.

### F-IMP-24 — Importer un Tracker v1 ("Import Tracker v1")
- **Déclencheur** : ruban Setup > "Import Tracker v1".
- **Ce que fait l'utilisateur** : choisit un classeur v1 (`.xlsm` / `.xlsb`) ; choisit la cible (nouveau classeur de données, ou le classeur courant seulement s'il est inscriptible et ne contient aucune donnée de travail).
- **Résultat** : toutes les tables v1 sont recopiées (lecture par en-tête), les réglages v1 repris, les migrations et data updates rejoués ; le résultat est commité mais NON enregistré ; un rapport est écrit au journal.
- **Sources** : `Set_Import.bas`.

### F-IMP-25 — Phase Template livré "eSync"
- **Déclencheur** : livré avec le catalogue (data update 1) ; utilisable ensuite comme tout Phase Template (application à un projet : sous-système Schedule / référentiels).
- **Ce que fait l'utilisateur** : choisit le template "eSync" pour un projet ; il peut le modifier comme tout template.
- **Résultat** : le projet reçoit 11 activités communes de niveau projet, et chaque PN Level reçoit la variante de son Substantiation Type (CR ; CRAM ou MD-CRAM ; QS), avec lead times et prédécesseurs livrés.
- **Sources** : `Dom_ESync.bas`.

### F-IMP-26 — Mises à jour de données eSync (data updates 1, 2, 3, 5, 6, 9)
- **Déclencheur** : automatique, par le mécanisme des data updates (`Set_DataUpdates.bas`, hors périmètre) quand un tracker existant est amené à la version courante ; rejouées aussi par l'import v1.
- **Ce que fait l'utilisateur** : rien (lit le journal).
- **Résultat** : le catalogue d'activités, le template eSync, les stages et le Milestone Template DEFAULT d'un tracker existant sont alignés sur la liste révisée, sans écraser ce que l'utilisateur a personnalisé ; chaque décision est journalisée ("Data update 5: ...").
- **Sources** : `Set_ESyncUpdate.bas`, `Dom_ESyncList.bas`, `Dom_ESync.bas`.

## 2. Règles et logique métier

### R-IMP-01 — WATS : reconnaissance de la mise en page
La feuille lue est la première feuille du classeur qui porte la mise en page. La ligne d'en-tête est la première des 50 premières lignes qui contient les 8 en-têtes de base : "Instance number", "Project Name", "Part Number", "Description", "Incumbent Vendor Name", "Incumbent Vendor Code", "Future Supplier name" (variante acceptée : "Future Vendor Name"), "Future vendor code". Les colonnes sont trouvées par leur titre, jamais par leur position. Sans cette mise en page, le fichier est refusé avec un message ; si le fichier est un classeur de données Tracker, le message le dit.
- **Sources** : `Imp_WatsReader.bas` : lecture de l'en-tête ; `Imp_Common.bas` : `LayoutMissing`.

### R-IMP-02 — WATS : colonnes optionnelles et champs cibles
16 colonnes optionnelles, chacune lue seulement si son en-tête est présent ; une colonne absente laisse son champ tel quel et est listée au rapport. Correspondance :

| En-tête du fichier | Cible dans le tracker | Effaçable (Clear) |
|---|---|---|
| Instance number | `tb_projects."Project Number"` (clé) | - |
| Project Name | `tb_projects."Project Name"` | non |
| Part Number | `tb_parts."Part Number"` (clé) | - |
| Description | `tb_parts."PN Description"` | non |
| Incumbent Vendor Code / Name | supplier actuel (`tb_suppliers`, ligne de sourcing CURRENT) | non |
| Future vendor code / Future Supplier name | supplier futur (`tb_suppliers`, ligne de sourcing FUTURE) | non |
| Project Type | `tb_projects."Project Type"` | non |
| Business Unit | `tb_projects."Business Unit"` | oui |
| Department Number | `tb_projects."Department Number"` | oui |
| Department Name | `tb_projects."Department Name"` | oui |
| Required Starting Date | `tb_projects."Project Start date (Handoff de WATS)"` | oui |
| Required Ending Date | `tb_projects."Project End Date"` | oui |
| Decision | `tb_transition."Substantiation Type"` | oui |
| Project Leader | `tb_transition."Project Coordinator"` | oui |
| Design PCE Name | `tb_transition."PCE name"` | oui |
| STO-PE Name | `tb_transition."STO name"` | oui |
| MA/ME Name | `tb_transition."MA name"` | oui |
| TQE Name | affectation de rôle TQE (`tb_assignments`) | non |
| Volume (Yearly) | `tb_part_demand."Quantity"` de l'année d'import | non |
| Gate A Created Date | Start Date de l'activité projet LAUNCH_GATE_A (champ "Gate A Start Date") | non |
| GateA Completion Date | Completed On de l'activité projet LAUNCH_GATE_A ("Gate A Completed On") | non |
| Date of Meeting (IPT) | Completed On de l'activité projet GA_IPT_MEETING ("IPT Meeting Date") | non |

- **Sources** : `Imp_WatsReader.bas` : constantes `H_*` ; `Imp_WatsPlan.cls` : `NoteExistingProject`, `NoteExistingTransition`, `NoteTqe`, `NoteYearlyDemand`, `NoteMilestones`.

### R-IMP-03 — WATS : lecture des cellules
- Codes (numéro de projet, de part, de supplier) : nettoyés et mis en MAJUSCULES ; un nombre formaté avec un masque de zéros garde ses zéros de tête ; refusé si |n| >= 1E15 ou écrit en notation scientifique / avec virgule ("this value has no writing that every machine shares").
- Dates : une vraie date Excel ou un texte `yyyy-mm-dd` ; seule la partie jour est gardée ; autre chose : cellule refusée (le champ est nommé dans les refus de la ligne et reste vide).
- Volume : entier de 0 à 999 999 999 ; en texte, chiffres seulement, 9 caractères au plus ; jamais une date.
- Textes : rognés.
- **Sources** : `Dom_ImportDiff.bas` : `ReadCode`, `TryReadImportDate`, `TryReadQuantity` ; `Imp_WatsRow.cls`.

### R-IMP-04 — WATS : lignes ignorées et lignes en erreur
Une ligne dont les 8 valeurs de base sont toutes vides est ignorée. Une ligne est en erreur (rien n'en est importé, message précédé de "Book / Sheet / row N") si : "Instance number is required." ; "Part Number is required.". "Rows eligible" compte les lignes valides après les contrôles de R-IMP-06, R-IMP-07 et R-IMP-15.
- **Sources** : `Imp_WatsRow.cls` : `IsBlank`, `Problem` ; `Imp_WatsPlan.cls` : `PrepareMasters`.

### R-IMP-05 — WATS : clés d'appariement
Projet, part et supplier sont appariés par leur numéro normalisé (`Dom_Text.NormalizeCode` : casse et blancs ignorés). Un PN Level par la clé "PROJECT|PART". Une activité par "PROJECT|PART|NOM DU TYPE" (part vide pour une activité projet). Jamais par le nom. Quand un numéro existe déjà dans le classeur, c'est l'écriture du classeur qui est reprise sur les nouvelles lignes. En cas de doublon dans une table, la première ligne gagne.
- **Sources** : `Dom_ImportDiff.bas` : `TransitionKey`, `ActivityKey` ; `Imp_WatsPlan.cls` : `BuildIndex`, `StoredNumber`.

### R-IMP-06 — WATS : création d'un projet
Un numéro de projet inconnu crée un projet si "Project Name" est renseigné ; sinon erreur "Project Name is required to create project '<n>'." et la ligne est invalide. Valeurs initiales : `Project Status` = "ACTIVE", `Project Phase` = "INITIATING", `GWT Gate Status` = "NOT_STARTED", `Budget Currency` = devise par défaut du tracker, `Milestone Template` = "DEFAULT" si ce template existe (il est semé d'abord s'il n'y a aucun template), `Project Type` = valeur du fichier si elle est dans la liste ; valeur non reconnue : repli de R-IMP-12 ; colonne vide ou absente : première valeur active de la liste. Les champs optionnels du projet (Business Unit, Department Number, Department Name, dates) prennent la première valeur non vide rencontrée dans les lignes du fichier.
- **Sources** : `Imp_WatsPlan.cls` : `PrepareProject`, `ApplyNewProjectFields` ; `Imp_WatsCommit.bas` : `AddProject`.

### R-IMP-07 — WATS : création d'une part et d'un supplier
Part inconnue : créée si "Description" est renseignée (sinon erreur "Invalid part '<n>': - Part Description is required.") avec `Status` = "Active". Supplier inconnu (numéro non vide) : créé si son nom est renseigné (sinon erreur "Supplier name is required to create supplier '<n>'.") avec `Status` = "Active". Un numéro de supplier vide ne dit rien (pas d'erreur).
- **Sources** : `Imp_WatsPlan.cls` : `PreparePart`, `PrepareSupplier`.

### R-IMP-08 — WATS : création d'un PN Level
Pour chaque couple (projet, part) valide et inconnu : nouvelle ligne `tb_transition` avec `Transition ID` (UUID), `Project Number`, `Project Name`, `Part Number`, `Project ID`, `Part ID`, `PN current supplier code` / `PN Current supplier name` / `Actual Supplier ID`, `PN future Supplier code` / `PN future supplier name` / `Future Supplier ID`, `Substantiation Type` (Decision valide, sinon vide), `Status` = "OPEN", `Project Coordinator`, `MA name`, `PCE name`, `STO name` (valeurs du fichier ou vides), `PN Comments` = "Imported from <Book / Sheet / row N>". Deux lignes de sourcing (`tb_sourcing`) sont créées quand le numéro de supplier est renseigné : rôle "CURRENT" et rôle "FUTURE", avec `Supplier Number`, `Supplier Name`, `Supplier ID`, `Currency` = "USD". Si le projet suit un Phase Template, le nouveau PN Level reçoit les activités PN Level du template ; sans Substantiation Type il ne reçoit que les activités communes (note au rapport : "<n> new PN Level(s) ... no Substantiation Type: ... received the common activities of the Phase Template only.").
- **Sources** : `Imp_WatsPlan.cls` : `BuildTransition`, `ApplyNewTransitionFields` ; `Imp_WatsCommit.bas` : `AddTransition`, `AddSourcingLine`, `StagePhaseTemplates`.

### R-IMP-09 — WATS : règle de remplissage champ par champ
Pour un champ d'un enregistrement EXISTANT, avec `w` = valeur du classeur et `f` = valeur du fichier :
1. `f` vide : rien ; sauf si le champ est effaçable ET la colonne est présente dans le fichier ET la cellule n'a pas été refusée ET `w` non vide : changement CLEAR.
2. `w` vide et `f` non vide : FILL.
3. `w` = `f` (texte, casse ignorée) : SAME (compté, rien d'écrit).
4. sinon : REPLACE.
Un changement n'est écrit que si sa case est cochée : FILL -> "Fill", REPLACE -> "Replace", CLEAR -> "Clear". Un REPLACE non autorisé produit l'avertissement "<lieu>: <enregistrement> already has <champ> '<w>'. File value '<f>' was not written.".
- **Sources** : `Dom_ImportDiff.bas` : `ClassifyChange`, `DecideFill`, `OptionsAllow` ; `Imp_WatsCommit.bas` : `ApplyChanges`.

### R-IMP-10 — WATS : la première ligne du fichier gagne
Pour un même enregistrement et un même champ, la première ligne du fichier qui les nomme fixe la valeur ; une ligne ultérieure qui dit autre chose produit un avertissement regroupé ("... from an earlier row of the file is kept. Other values in the file, not applied: ..."). Même règle pour les enregistrements à créer ("<Kind> '<clé>' already has value '<v>'. Other values in the file, not applied: ...").
- **Sources** : `Imp_WatsPlan.cls` : `NoteChange`, `WarnIfDifferent`, `FillNewField`.

### R-IMP-11 — WATS : enregistrement invalide dans le classeur
Un projet existant sans `Project Name`, ou un PN Level existant dont le `Substantiation Type` n'est pas dans la liste de valeurs ou dont le `Status` n'est pas un statut d'activité valide, est "bloqué" : l'import ne le modifie pas et l'avertit ("... is not valid in the workbook (...): the import does not change it.").
- **Sources** : `Imp_WatsPlan.cls` : `NoteExistingProject`, `NoteExistingTransition`, `IsTransitionStatus`.

### R-IMP-12 — WATS : Project Type
La valeur du fichier est rapprochée de la liste de valeurs `PROJECT_TYPE` (valeurs inactives comprises ; casse, espaces et tirets ignorés). Reconnue : traitée par la règle de remplissage, jamais effacée. Non reconnue : refusée avec avertissement regroupé ; un projet existant garde son type ; un projet NOUVEAU reçoit "Unknown" si cette valeur est active dans la liste, sinon la première valeur active.
- **Sources** : `Imp_WatsPlan.cls` : `NoteProjectType`, `FillNewProjectType` ; `Dom_ImportDiff.bas` : `FallbackProjectType`.

### R-IMP-13 — WATS : Decision -> Substantiation Type
La colonne "Decision" est rapprochée de la liste `SUBSTANTIATION_TYPE` (inactives comprises ; "MDCRAM" = "MD-CRAM"). Reconnue : règle de remplissage (effaçable). Non reconnue : refusée, avertissement regroupé "Decision '<v>' is not in the list of substantiation types (Setup > Referentials > Value Lists...). Not written on PN Level(s): ...".
- **Sources** : `Imp_WatsPlan.cls` : `NoteExistingTransition`, `RefuseDecision`.

### R-IMP-14 — WATS : le supplier d'un PN Level existant n'est jamais écrit
Sur un PN Level existant, le numéro de supplier du fichier est comparé (numéro normalisé, jamais le nom) aux suppliers que le PN Level possède pour le rôle : `PN current supplier code` / `PN future Supplier code` de `tb_transition` et toutes les lignes `tb_sourcing` de rôle CURRENT / FUTURE (multi-source). Cellule vide : rien. L'un d'eux : identique. Aucun : avertissement regroupé "<Current|Future> supplier differs, not changed: the import never changes the supplier of an existing PN Level." suivi de "<clé> (tracker: <numéros | none>; file: <numéro>)". Le NOM d'un supplier existant, lui, suit la règle de remplissage (non effaçable).
- **Sources** : `Imp_WatsChecks.bas` : `NoteSuppliers` ; `Dom_WatsRules.bas` : `SupplierOutcome`, `SupplierHead`, `SupplierGap`.

### R-IMP-15 — Imports et éléments supprimés
Un import ne réécrit ni ne ressuscite un élément supprimé (suppression logique). WATS : une ligne nommant un projet ou une part supprimés est refusée ; un PN Level supprimé est bloqué. ECE : un projet supprimé n'est pas offert ; une part dont le PN Level est supprimé est refusée (ses lignes déjà présentes ne sont jamais retirées) ; une ligne dont l'activité est supprimée (aucune activité vivante de ce type, une supprimée le détient) n'est ni ajoutée, ni remplacée, ni retirée. Une tâche supprimée n'est pas réécrite lors de la clôture d'un jalon. Le message donne quand, par qui, et comment restaurer ("restore it with Setup > Restore Deleted...").
- **Sources** : `Imp_Common.bas` : `RefusedAsDeleted`, `DeletedProjectRefusal`, `ProjectRow` ; `Imp_EcePlan.cls` ; `Imp_WatsCommit.bas` : `CloseTasks` ; `Dom_Deleted.bas`.

### R-IMP-16 — WATS : TQE
Le nom "TQE Name" est rapproché des employés (`tb_employees`) par nom normalisé, formes "First Last" ou "Last, First". Exactement un employé doit correspondre, et il doit avoir un `Employee ID` ; sinon le champ est refusé ("matches no employee", "matches <n> employees", "matches an employee without Employee ID") et rien n'est affecté. Le changement suit la règle de remplissage (valeur actuelle = noms des titulaires du rôle TQE sur le PN Level ; non effaçable). À l'écriture : les autres titulaires du rôle "TQE" sur ce PN Level sont retirés et l'employé est affecté (`Project Number`, `Transition Key`, `Role Code` = "TQE", `Employee ID`, `Employee Number`, `Is Primary` = True) : un seul TQE par PN Level ; s'il détient déjà le rôle, son affectation est conservée telle quelle.
- **Sources** : `Imp_WatsPlan.cls` : `NoteTqe` ; `Imp_WatsCommit.bas` : `ApplyTqe` ; `Dom_ImportDiff.bas` : `NormalizePersonName`.

### R-IMP-17 — WATS : Volume (Yearly) -> demande annuelle de la part
Le volume de la ligne devient la demande de la part pour l'ANNÉE DE L'IMPORT (année de la date du jour) : ligne `tb_part_demand` (`Part ID`, `Year`) ajoutée ou mise à jour, `Quantity` = volume, `Source Type` = "WATS". Le champ s'appelle "Yearly Demand <année>" dans le rapport et suit la règle de remplissage (non effaçable). Une part existante sans `Part ID` est refusée avec avertissement.
- **Sources** : `Imp_WatsPlan.cls` : `NoteYearlyDemand`, `DemandFieldName` ; `Imp_WatsCommit.bas` : `ApplyDemand`.

### R-IMP-18 — WATS : jalons Gate A et IPT
Les trois dates Gate A / IPT sont des champs du PROJET portés par deux activités de niveau projet : type `LAUNCH_GATE_A` (Gate A Start Date -> `Start Date` ; Gate A Completed On -> `Completed On`) et type `GA_IPT_MEETING` (IPT Meeting Date -> `Completed On`). Les types doivent exister et être actifs au catalogue, sinon la date est ignorée avec une note. Une activité absente est un enregistrement à créer (comptée par la case Create ; créée par la fonction de création d'activité du Schedule, avec les tâches du template ; `Source Type` = "WATS") ; si la création est refusée (type inactif ou pas un project step, type détenu par une activité supprimée) c'est un avertissement, jamais un retour arrière du reste. Les dates suivent la règle de remplissage (non effaçables).
- **Sources** : `Imp_Wats.bas` : `TYPE_GATE_A_COMPLETION`, `TYPE_IPT_MEETING` ; `Imp_WatsPlan.cls` : `NoteMilestoneDate`, `LoadMilestoneDefs` ; `Imp_WatsCommit.bas` : `StageMilestone`, `WriteOneMilestone`.

### R-IMP-19 — WATS : clôture d'un jalon par sa date de complétion
Une date de complétion écrite sur l'activité : `Completed On` = date ; si l'activité n'est pas déjà COMPLETED, son `Status` devient "COMPLETED" et toutes ses tâches ouvertes non supprimées passent "COMPLETED" avec `Completed On` = la même date. Une activité CANCELLED garde son statut (avertissement "... is <statut>: its date was written, its status kept."). `Updated On` n'est mis à jour que si quelque chose a été écrit.
- **Sources** : `Imp_WatsCommit.bas` : `CloseMilestone`, `CloseTasks`.

### R-IMP-20 — WATS : Start Date de Gate A
La "Gate A Created Date" n'est stockée comme `Start Date` que si l'activité est déjà close, OU si cet import la clôt (une date de complétion différente de la sienne est écrite dans le même import), OU si elle est ouverte sans date de fin et conserve sa Start Date. Une activité ouverte avec une `Forecasted Completion Date` a une Start Date dérivée (fin moins lead time) : le fichier ne change rien, et si les cases avaient laissé passer la date, l'avertissement "Gate A Start Date '<d>' ... not applied: the step stays open with a Forecasted Completion Date ..." est émis. L'import ne modifie jamais un lead time ni une date de fin. Si aucune Start Date n'est fournie, l'activité close prend la Start Date du moment de la clôture.
- **Sources** : `Imp_WatsCommit.bas` : `WriteStepStart`, `WriteMilestones` ; `src/domain/Dom_StartDate.bas` : `ImportStoresStart`, `ImportClosesStep` (dépendance).

### R-IMP-21 — WATS : ordre d'écriture, atomicité, import interrompu
Ordre : (1) le Milestone Template DEFAULT, seulement si des projets sont créés dans un tracker sans aucun template (commit propre) ; (2) TOUS les enregistrements créés et champs modifiés (projets, suppliers, parts, PN Levels, sourcing, affectations, demande, activités du Phase Template) en UN commit ; (3) un commit par activité Gate A / IPT créée, puis un commit pour leurs dates. Avec Create décoché, chaque enregistrement que le fichier aurait créé est nommé ("Not created"). Conseils d'interruption : écriture coupée à mi-chemin -> "This import is incomplete and cannot be completed in the open tracker. Close the tracker WITHOUT saving it and open it again ... then import the same file again." ; enregistrements écrits mais jalons manquants -> "... Save the tracker (Ctrl+S), then import the same file again: it brings only what is missing." ; rien d'écrit -> "Nothing of the file was written in the tracker. Once the cause is corrected, import the same file again.". Réimporter le même fichier est idempotent pour les enregistrements (seul ce qui manque est apporté), mais les lignes de sourcing et les activités de Phase Template ne viennent qu'avec un PN Level NOUVEAU.
- **Sources** : `Imp_WatsCommit.bas` : `Commit`, `CommitRecords`, `ReportNotCreated` ; `Dom_WatsRules.bas` : `InterruptedAdvice`, `StepsNotWritten`.

### R-IMP-22 — WATS : aucune création pour des lignes refusées
Un projet, une part ou un supplier nommé SEULEMENT par des lignes refusées n'est pas créé. Une ligne refusée ne donne à un nouveau projet que son nom (aucun autre champ).
- **Sources** : `Imp_WatsChecks.bas` : `KeepNamedCreations` ; `Imp_WatsPlan.cls` : `PrepareMasters`.

### R-IMP-23 — Copies de noms tenues à jour par numéro
Quand un import (ou toute autre saisie) renomme un projet ou un supplier, le nouveau nom est recopié dans les lignes qui en gardent une copie, appariées par NUMÉRO : `tb_projects."Project Name"` -> `tb_transition` et `tb_activities` (par Project Number) ; `tb_suppliers."Supplier Name"` -> `tb_sourcing` (par Supplier Number) et colonnes de nom de supplier actuel / futur de `tb_transition`. Un simple changement de casse compte comme un renommage ; un nouveau nom vide n'en est pas un.
- **Sources** : `Dom_NameCopies.bas` : `IsRenamed`, `TakesName` ; `Imp_WatsCommit.bas` : `ApplyChange`.

### R-IMP-24 — Ouverture d'un fichier source d'import
Le fichier source est ouvert en lecture seule, macros désactivées, liens non rafraîchis (les valeurs en cache sont lues), événements coupés ; il est toujours refermé sans enregistrement. Un classeur de données Tracker n'est jamais importé ni fermé par un import. Si le même fichier (ou un classeur du même nom, ou une fenêtre Protected View) est ouvert, une question unique propose de le fermer sans enregistrer (mention des modifications non enregistrées perdues) ; No arrête l'import. Messages : "A source file path is required.", "The selected source file does not exist.". Un tracker en lecture seule est refusé avant tout import ECE.
- **Sources** : `Imp_Common.bas` : `PickWorkbook`, `FileProblem`, `OpenSource`, `ReadyToOpen`, `AlreadyOpenProblem`, `CloseSource` ; `Imp_Ece.bas`.

### R-IMP-25 — ECE : reconnaissance de la mise en page
Rien n'est à position fixe. L'en-tête "Part number" (cherché dans les 60 premières lignes) donne la ligne des types ECE, la ligne des catégories (juste au-dessus, cellules fusionnées) et la colonne des pièces. Les colonnes d'activité commencent après le dernier en-tête connu de la table du haut : "Total rate / hr", "Total cost per P/N", "Total hours per P/N". Les lignes de pièces s'arrêtent à "Test repeats", sinon juste au-dessus de la table du bas, jamais sous "Total cost per dept". La table du bas (table de travail) commence sous "Total cost per dept". Comparaison des libellés : sauts de ligne et espaces insécables ramenés à un espace, espaces compactés, casse ignorée.
- **Sources** : `Imp_EceReader.bas` : constantes `HEADER_*`, `MARKER_REPEATS`, `MAX_HEADER_SCAN_ROWS` ; `Dom_ImportDiff.bas` : `NormalizeLabel`.

### R-IMP-26 — ECE : choix de la feuille
La feuille lue est la première feuille VISIBLE portant la mise en page et donnant des données, sinon une feuille masquée. Si plusieurs feuilles portent la mise en page : avertissement "Several worksheets hold the ECE layout (A, B): 'A' was read (a visible sheet that gives data comes first). Keep a single estimate sheet, or hide the others, to be sure of the sheet read.".
- **Sources** : `Imp_EceReader.bas` ; `Dom_EceRules.bas` : `SeveralSheetsWarning`.

### R-IMP-27 — ECE : colonnes, catégories et nature d'une colonne
Chaque colonne a une catégorie ECE (cellule fusionnée au-dessus ; une catégorie "Center Across Selection" donne sa valeur aux cellules vides qu'elle couvre) et un type ECE. La NATURE de la colonne suit sa catégorie, pas sa position : catégorie "MATERIAL" ou "TOOLING" = montants par pièce ; "Information" = attribut sans coût ; "Generic Activities" = heures sans pièce ; toute autre catégorie = heures par pièce. Une colonne n'est gardée que si elle porte des données. Une colonne sans nom de type reçoit le nom "Empty activity [N]" (numérotation par position, à confirmer par l'utilisateur) ; les noms en double sont distingués par leur position ; les deux cas sont signalés ("Columns with no name, given one by their position (to confirm): ...", "Duplicate activity names, told apart by their position (to confirm)"). Une colonne typée sans catégorie, à gauche de la dernière catégorie, est signalée. Clé d'une colonne = catégorie + type normalisés (`ColumnKey`) ; libellé "Category / Type".
- **Sources** : `Dom_EceRules.bas` : `ClassifyEceCategory` ; `Imp_EceReader.bas` ; `Dom_ImportDiff.bas` : `ColumnKey`, `ColumnLabel` ; `Dom_EceWizard.bas`.

### R-IMP-28 — ECE : lecture d'une cellule de données
Une cellule de données est lue par sa valeur : un nombre, un nombre saisi en texte, ou la valeur calculée d'une formule. Ne sont PAS lus (comptés et signalés, un avertissement par raison avec les lignes : "<feuille> rows 12-14, 30 (5 cell(s)): <raison>.") : une formule de total (contenant `SUM(`, `SUMIF(`, `SUMIFS(`, `SUMPRODUCT(`, `SUBTOTAL(`, `AGGREGATE(`) = "a total formula (SUM, SUBTOTAL...), a compilation of the file: not imported" ; une valeur d'erreur = "an error value (#REF!, #N/A...): read as empty, nothing imported from it" ; un texte là où des heures, un taux ou un montant sont attendus = "a text where hours, an hourly rate or an amount are expected: not imported". Exception : le taux horaire d'une ligne de travail est lu par sa valeur en cache quelle que soit sa formule. Une cellule de numéro de pièce en erreur sur une ligne portant des données est refusée ("the part number cell is an error value").
- **Sources** : `Dom_EceRules.bas` : `ClassifyDataCell`, `IsTotalFormula`, `CellIssueWarning`, `RefusedNumbersWarning` ; `Imp_EceReader.bas`.

### R-IMP-29 — ECE : table de travail (bas du fichier)
Une ligne de la table du bas est un WORK TYPE quand elle porte un taux ou des heures, une WORK CATEGORY quand elle ne porte ni l'un ni l'autre. Une ligne sans taux n'est une ligne de travail que si ses heures sont SAISIES (constantes) : une ligne dont les heures sont toutes des formules est une ligne de catégorie avec ses sous-totaux. Les lignes de travail s'arrêtent au premier libellé qui commence par "HOURS FOR ", "COST FOR ", "TOTAL" (seul ou suivi d'un espace), "ESTIMATE", ou qui vaut exactement "DIRECT SERVICES" ou "MATERIAL". Un travail avec heures et taux horaire 0 est signalé. Une colonne "Generic Activities" dont les heures totalisent 0 ne porte aucune donnée.
- **Sources** : `Imp_EceReader.bas` ; `Dom_EceRules.bas` : `IsWorkTableEnd`.

### R-IMP-30 — ECE : tables de montants et totaux du fichier
Sous la table de travail, une ligne libellée (dans la colonne des numéros de pièce) "Direct service(s)" ou "Material(s)" (casse ignorée, ":" final ignoré) ouvre une table de montants, lue une fois, jusqu'à sa ligne "Total ..." (tout libellé contenant le mot Total), jusqu'à un libellé "Estimate..." SANS montant saisi (avec un montant saisi, c'est une ligne de la table), ou jusqu'à la table suivante. Chaque ligne libellée donne, par colonne d'activité (pas Information), la cellule qui est un nombre non nul (constante ou formule non-total). Signalés : "an error or a text where an amount is expected: not imported", "an amount on a row without a label: not imported", "a total formula where an amount is expected: not imported" (pas signalé dans une colonne de montants). Totaux du fichier, trouvés par libellé et lus dans la colonne de "Total cost per dept" (le premier gagne) : "Estimate(s) total cost" = Labour ; "Total Direct service(s) cost" = Direct services ; "Total Material(s) cost" = Material ; "ENGINEERING Total Cost" = total ingénierie.
- **Sources** : `Imp_EceAmounts.bas` ; `Dom_EceRules.bas` : `SectionCostCategory`, `EndsAmountTable`, `IsAmountTableEnd`, `FileTotalKind`.

### R-IMP-31 — ECE : lignes de pièce, lignes générales, lignes muettes
Une ligne de la table du haut qui ne nomme aucune pièce n'est jamais une pièce. Elle ne nomme aucune pièce si son numéro est vide, "-", "--", ou un mot général (casse, accents, espaces, ponctuation finale `.:;,!?` et pluriel en "S" ignorés) : GENERAL, GENERALE, GENERAUX, GENERIC, ALL, TOUS, TOUTES, TOUTES LES PIECES, GLOBAL, GLOBALE, PROJECT, PROJET, COMMON, COMMUN, COMMUNE, N/A, NA, ALL PART(S), ALL P/N, ALL PN(S), WHOLE PROJECT. C'est une ligne GÉNÉRALE si elle porte une coche (heures par pièce) ou un montant (MATERIAL, TOOLING) ; sinon une ligne muette (jamais demandée ; son Information est signalée une fois). Exception : un mot général qui est le Part Number d'un PN Level vivant du projet redevient une pièce. Une colonne "Generic Activities" n'est pas lue sur la table des pièces ; une formule donnant 0 et FALSE ne sont pas des valeurs. Dans une colonne d'heures par pièce, une pièce est "cochée" par 1, un nombre non nul ou un texte ; un 0 explicite ne coche pas.
- **Sources** : `Dom_EceRules.bas` : `IsGeneralPartLabel`, `GENERAL_LABELS` ; `Imp_EceGeneral.bas` ; `Dom_ImportDiff.bas` : `IsActivityRequired`.

### R-IMP-32 — ECE : dossier (folder) et mode de comparaison
Le dossier d'un fichier est son NOM (casse et blancs ignorés) : un fichier renommé est un nouveau dossier. Mode : le dossier du fichier a déjà des lignes dans le projet -> re-import, comparé à son propre dossier, aucune question ; sinon, s'il existe des dossiers d'autres fichiers -> question (F-IMP-06) ; sinon -> premier import, nouveau dossier. Une ligne de `tb_ece` sans `ECE Dossier` appartient à son `Source File`. En mode mise à jour, les lignes du dossier ciblé prennent le nom du nouveau fichier (un seul dossier subsiste) ; si Replace / Remove laissent des valeurs de l'ancien fichier, le rapport le dit. Textes du mode : "first import: a new folder", "re-import of <fichier>, compared with its folder", "additional estimate: a separate folder, added up with the other folders", "update of <dossier>: compared with that folder, which takes the name <fichier>".
- **Sources** : `Dom_EceRules.bas` : `ImportMode`, `ModeText`, `FolderLine`, `UpdateChoice` ; `Dom_ImportDiff.bas` : `DossierKey` ; `Imp_EcePlan.cls`.

### R-IMP-33 — ECE : proposition de mapping des colonnes
Pour chaque colonne : (1) la règle mémorisée par un import antérieur (`tb_ece_activity_map`, par catégorie + type) si son type est encore actif, état "saved" ; un "(Do not map)" mémorisé est reproposé tel quel ; (2) sinon le type actif au nom le plus proche : même nom d'abord, sinon inclusion d'un nom dans l'autre (au moins 3 caractères), état "suggested". Jamais appliqué silencieusement : l'utilisateur valide. Seuls les types ACTIFS du catalogue sont offerts (`Is Active` vide = actif), dans l'ordre du catalogue. Les colonnes Information ne sont jamais dans le mapping.
- **Sources** : `Imp_Ece.bas` : `BuildProposals` ; `Dom_ImportDiff.bas` : `SuggestTypeIndex`, `NamesOverlap`.

### R-IMP-34 — ECE : project step mappé à des lignes sur pièces
Si une colonne ayant des lignes sur pièces est mappée à un type de niveau projet, ces lignes seront écrites SANS activité (un project step ne va pas sur une pièce) ; note : "'<type>' is a project step: the rows on parts of <n> column(s) mapped to it will be written without activity ... Map these columns to a PN Level step, or set its Level back to PN Level.".
- **Sources** : `Dom_EceWizard.bas` : `StepOnPartsText` ; `Imp_Ece.bas`.

### R-IMP-35 — ECE : Part mapping
- Une ligne dont le numéro (normalisé) est une part du projet, vivante ou supprimée, est mappée automatiquement ("same number"), non modifiable ; les refus de R-IMP-39 s'appliquent ensuite.
- Sont demandées, dans l'ordre du fichier : les autres lignes de pièce portant des données (coche d'une colonne mappée avec heures, montant d'une colonne mappée, valeur Information) et les lignes générales pas encore répondues. Réponses : une part libre du projet, "Project level", "Ignore" ; aucune valeur par défaut ; réponse obligatoire.
- Parts offertes : celles dont le PN Level est vivant et actif dans le projet, dans l'ordre de la table, moins celles mappées automatiquement ou déjà choisies (une part = une ligne du fichier).
- Présélection ("suggested") : la part dont le numéro (majuscules, sans espaces) COMMENCE le libellé du fichier et est suivi d'une fin, d'un espace ou d'un caractère non alphanumérique ; la plus longue ; aucune en cas d'égalité. "ABC123-REV" et "ABC123 rev B" -> ABC123 ; "ABC1234" et "ABC123REV" -> aucune.
- Si une réponse devient invalide (part plus libre) quand la page revient : "Answers taken back, the part is no longer free ...: ... Choose again.".
- Rien n'est mémorisé d'un import à l'autre.
- **Sources** : `Imp_EceParts.bas` ; `Dom_EceParts.bas` : `PartChoices`, `PrefixPart` ; `Dom_EceWizard.bas` : `InvalidPartAnswers`, `DroppedText`.

### R-IMP-36 — ECE : project step des coûts sans pièce
Pour chaque colonne mappée à un PN Level step et ayant des lignes sans pièce : choix parmi les project steps actifs du catalogue, puis "(no activity)" (non offert si un project step porte le nom du type mappé). Présélection ("preset") : le premier type que ses lignes sans pièce portent déjà dans le dossier comparé, s'il est un project step ; sinon le project step du même nom que le type de la colonne ; sinon rien (l'utilisateur doit choisir). Sans aucun project step actif : "(no activity)" et une note au rapport. Rien n'est sauvegardé : un re-import retrouve le choix dans les lignes du dossier. Une réponse dont le project step a disparu du catalogue est reprise ("Answers taken back, the project step is no longer in the catalogue ...").
- **Sources** : `Dom_EceRules.bas` : `ProjectTypeChoices`, `PresetProjectType` ; `Imp_EceGeneral.bas` ; `Dom_EceWizard.bas` : `InvalidStepAnswers`.

### R-IMP-37 — ECE : lignes produites par le fichier (normalisation)
Pour chaque colonne MAPPÉE, selon sa nature :
- heures par pièce : une ligne par (pièce cochée non refusée) x (ligne de travail ayant des heures non nulles dans la colonne) : heures, taux de la ligne de travail, Cost Category "Labour". Une ligne générale mise au niveau projet produit les mêmes lignes sans numéro de pièce, sous le project step de la colonne ; deux lignes générales sur une colonne s'additionnent (une ligne du rapport "General rows 14, 15 added up on <colonne>").
- heures génériques : une ligne sans pièce par ligne de travail ayant des heures, sous le project step, seulement si le total d'heures de la colonne est non nul.
- montants (MATERIAL / TOOLING) : une ligne par pièce non refusée ayant un montant non nul (`Value` = montant, Cost Category "Material" ou "Tooling") ; idem sans pièce pour une ligne générale au niveau projet.
- tables de montants : pour chaque colonne mappée non-Information, une ligne projet (sans pièce) par ligne de table ayant un montant non nul : `Work Category` = libellé de la table, `Work Type` = libellé de la ligne, Cost Category de la table.
Deux lignes de même clé ne coexistent pas : les heures (et montants) d'un travail listé deux fois s'additionnent ; tout autre doublon est ignoré ; les deux cas sont signalés (une pièce listée deux fois est nommée).
- **Sources** : `Imp_EcePlan.cls` : `Normalize`, `WorkEntry`, `AddOrMerge`.

### R-IMP-38 — ECE : clé d'une ligne et piles de comparaison
Clé = dossier | projet | pièce | colonne (catégorie + type ECE) | travail (Work Category + Work Type) ; l'activité tracker n'en fait PAS partie (un mapping changé est une différence, pas une nouvelle ligne). Chaque ligne tombe dans une pile : "to add" (le fichier la produit, le dossier ne l'a pas) ; "to replace" (les deux l'ont et heures, taux, valeur [tolérance 0,000001], activité ou Cost Category diffèrent ; la Cost Category ne compte pas quand celle du dossier est vide) ; "unchanged" ; "to remove" (le dossier l'a, dans une colonne mappée cette fois [ou, pour une mise à jour, disparue de l'en-tête du nouveau fichier], pour une pièce non refusée ni ignorée, et le fichier ne la produit plus) ; "untouched" (colonne laissée non mappée ou pièce refusée : jamais remplacée ni retirée). Une colonne de l'en-tête sans données mais encore mappée compte comme mappée (ses anciennes lignes partent avec Remove).
- **Sources** : `Dom_ImportDiff.bas` : `EceEntryKey`, `EceRowsDiffer` ; `Imp_EcePlan.cls`.

### R-IMP-39 — ECE : pièces refusées
Une pièce sans PN Level vivant et actif dans le projet (aucun, supprimé, `Status` COMPLETED / COMPLETE / CANCELLED / CANCELED) est refusée en entier : aucune ligne ajoutée, remplacée ni retirée, activité ni liée ni ré-estimée. Quand une pièce a deux PN Levels, un actif gagne. Les heures génériques passent toujours. Le rapport nomme les dix premières ("P123 (no transition...), P456 (transition COMPLETED)"), une ligne par raison.
- **Sources** : `Imp_EcePlan.cls` : `FindRefusedParts`, `StaysAsIs`, `IsPartRefused` ; `Dom_ImportDiff.bas` : `IsClosingStatus`.

### R-IMP-40 — ECE : page Import, nature et cases
Nature de la page : dossier rouvert (Edit ECE) sans aucun changement -> "unchanged" (pas d'Import) ; dossier sans ligne -> premier import (pas de cases, Add seul) ; dossier avec lignes mais aucun changement -> Import écrit quand même (recalcule les estimations, crée / lie l'activité d'une ligne qui n'en a pas, sauvegarde les mappings) ; sinon -> cases. Une case est active seulement si son compteur (lignes + changements Information) est > 0. État coché à l'affichage : tel que l'utilisateur l'a laissé (après un Import refusé ou Back) ; sinon Add coché, Replace coché seulement pour un dossier rouvert, Remove jamais coché. Compteur : "3 row(s)" ou "3 row(s), 2 information change(s)". Mise en garde quand une activité a à la fois des lignes à ajouter et à retirer : "Activities with both new rows and rows the file no longer has (a part or a work renamed?): with Add alone, their estimate counts both -- check Remove too (n): ...".
- **Sources** : `Dom_EceWizard.bas` : `ImportKind`, `OptionEnabled`, `OptionChecked`, `KeptOption`, `ImportRefusal` ; `Dom_EceRules.bas` : `AddedAndRemoved`, `AddedAndRemovedWarning` ; `Dom_EceInfo.bas` : `OptionCount`.

### R-IMP-41 — ECE : validation d'une ligne avant écriture
Toutes les lignes du contenu final sont validées avant la moindre écriture ; un refus arrête l'import sans rien écrire : "Project Number is required.", "ECE Category is required.", "ECE Type is required.", "An ECE dossier is required.", "Hours are required on a work entry." (ligne de travail sans heures numériques), "Part Number is required on an attribute entry." (ligne sans pièce, sans Work Type et hors catégorie de montant). Aucune colonne mappée : refus.
- **Sources** : `Dom_ImportDiff.bas` : `EceEntryProblem` ; `Imp_EceCommit.bas`.

### R-IMP-42 — ECE : ordre d'écriture
(1) Le contenu final du dossier est composé en mémoire selon les cases et validé. (2) Les activités manquantes sont créées par la fonction de création d'activité du Schedule (chaque création se commite elle-même). (3) En UN commit : estimation de chaque activité touchée, lignes du dossier (seul ce dossier est réécrit : lignes écrasées en place, supplémentaires ajoutées, surplus supprimé), Information, référence externe ECE, mappings mémorisés. Une erreur à l'étape 3 abandonne tout ce qui était en attente. Rien n'est écrit dans le budget : l'import fixe des ESTIMATIONS.
- **Sources** : `Imp_EceCommit.bas`.

### R-IMP-43 — ECE : création et liaison des activités
Une activité par (projet, pièce, type) : une activité saisie à la main est retrouvée, jamais dupliquée, et garde son `Source Type`. Une activité créée par l'import reçoit `Source Type` = "ECE" et `Source Reference` = nom du fichier ; elle n'a pas de date (note du rapport : dater via Schedule > Dates ; le budget la compte en "Not dated"). Une ligne sur pièce va à l'activité du premier PN Level ACTIF de la pièce ; une ligne sans pièce à l'activité de niveau projet. Deux types de même nom (un project step et un PN Level step) sont départagés par le niveau : ligne sans pièce -> project step, sinon PN Level step ; l'autre seulement s'il est seul. Types actifs d'abord, puis tout le catalogue. Une ligne du dossier sans activité, ou dont l'activité n'est plus vivante, est reliée (sauf activité supprimée ou pièce refusée). Une activité supprimée n'est jamais réécrite (une vivante du même type peut être créée).
- **Sources** : `Imp_EceCommit.bas` : `LinkActivities` et fonctions voisines.

### R-IMP-44 — ECE : catégories de coût et coût d'une ligne
`Cost Category` d'une ligne : "Labour", "Direct services", "Material", "Tooling", "Information". Colonne de catégorie MATERIAL -> Material ; TOOLING -> Tooling ; Information -> Information ; autre -> Labour. Ligne d'avant l'introduction de la colonne (valeur vide) : Labour si elle a un Work Type, sinon la catégorie de sa colonne ECE (Material, Tooling, sinon Information). Coût d'une ligne : Labour = `Hours` x `Cost per hour` (0 si l'un n'est pas un nombre) ; Direct services / Material / Tooling = `Value` (0 si non numérique) ; Information = 0. Comptent dans l'estimation : Labour et les trois catégories de montant ; jamais Information.
- **Sources** : `Dom_EceRules.bas` : `ColumnCostCategory`, `RowCostCategory`, `RowCost`, `WorkCost`, `IsAmountCategory`, `CountsInEstimate`.

### R-IMP-45 — ECE : Estimated Cost d'une activité
Sont recalculées : les activités touchées (lignes ajoutées, remplacées, retirées, reliées) et toutes les activités des lignes du dossier, sauf celles qui "restent telles quelles" (R-IMP-39, R-IMP-15). `Estimated Cost` = somme des coûts de TOUTES les lignes ECE de l'activité, tous dossiers du projet confondus. Si l'activité a au moins une ligne comptée : écrire l'estimation, `Cost Source` = "ECE", `Source Reference` = noms des dossiers joints par "; " (chaque nom une fois), `Updated On` ; ceci quel que soit le Cost Source précédent. Si elle n'en a aucune : effacer l'estimation (et `Cost Source`) seulement si `Cost Source` = "ECE" ; sinon la conserver. Une estimation négative est conservée telle quelle et nommée au rapport (le budget la compte 0) ; "négatif" s'apprécie au centime. Une activité sans devise reçoit la devise retenue de l'activité (`Currency`).
- **Sources** : `Dom_EceRules.bas` : `EstimateAction`, `AddWorkRow`, `AddFolderName` ; `Imp_EceCommit.bas`.

### R-IMP-46 — ECE : Forecasted Cost (Forecasted Total Cost) suit l'estimation
Quand l'import écrit ou efface l'estimation d'une activité (ancienne -> nouvelle) : si le Forecasted Cost n'a jamais été changé à la main (pas de montant, ou exactement le montant que l'ancienne estimation lui avait donné), il prend le coût initial de la nouvelle estimation (0 pour aucune estimation ou une négative) ; un Forecasted Cost vide est toujours rempli. S'il a été changé à la main et que l'estimation change (au centime ; une estimation vide n'est pas 0), il est CONSERVÉ et le rapport liste l'activité : "P/N 123 - Design: estimate 1,000.00 CAD -> 1,200.00 CAD, Forecasted Cost 900.00 CAD kept (gap -300.00 CAD)", sous le titre "Estimates changed under a Forecasted Cost changed by hand (n): the budget keeps counting the Forecasted Cost; type the new estimate in it, on the activity, to follow the estimate again:", 15 lignes au plus puis "... and N other(s)". Jamais de Forecasted Cost négatif.
- **Sources** : `Dom_EceRules.bas` : `CostAction`, `OverrideMasksChange`, `OverrideLine`, `OverrideSection`, `OVERRIDE_SHOWN` ; `Imp_EceCommit.bas` ; `Dom_Forecast.bas` (dépendance).

### R-IMP-47 — ECE : contrôle de coût contre les totaux du fichier
Pour chaque total trouvé dans le fichier (R-IMP-30), le coût du dossier dans la catégorie est comparé au total ; le total ingénierie = Labour + Direct services + Material, SANS Tooling (le fichier l'exclut de son total). Écart > 1,00 (en valeur absolue) : avertissement "Cost check, <catégorie>: the folder holds <x>, the file's '<libellé>' says <y> (gap <x-y>): check the unmapped columns, the refused parts, the general rows ignored, the rows not added or kept, and the columns the total of the file leaves out.". Un total absent du fichier ne dit rien.
- **Sources** : `Dom_EceRules.bas` : `TotalGapWarning`, `TOTAL_TOLERANCE` ; `Imp_EceResult.cls` : `CheckTotals`.

### R-IMP-48 — ECE : colonnes Information
Une colonne de catégorie "Information" ne va jamais à une activité ni à `tb_ece` : sa cible est trouvée par la signature de son titre (mots en majuscules, chacun une fois, triés ; P/N et PART = PN ; HARDWARE et H/W = HW ; QUANTITY = QTY ; COMMENTS = COMMENT ; REQ'D = REQUIRED ; NUMBER, OF, THE, PIECES, Y, N, YES... ignorés) :

| Signature du titre | Cible |
|---|---|
| "HW NEW QTY" (ex. "QTY new HW") | `tb_transition."ECE QTY New HW"` (nombre) |
| "HW OLD QTY" | `tb_transition."ECE QTY Old HW"` (nombre) |
| "CRAM", "CHANGE REQUEST", "CHANGE CRAM REQUEST" | `tb_transition."ECE Change Request"` |
| "NEW PN REQUIRED" | `tb_transition."ECE New PN Required"` |
| "CONSUMED MATERIAL", "CONSUMED MATERIAL QTY" | `tb_transition."ECE Consumed Material Qty"` (nombre) |
| "COMMENT" | `tb_transition."ECE Comments"` |
| "DESCRIPTION PN" (ex. "P/N description") | `tb_parts."PN Description"` |

Tout autre titre : ignoré, nommé une fois ("Information columns not imported (no column in the tracker)"). Pour chaque pièce non refusée ayant un PN Level vivant et actif : cellule vide -> la valeur en place reste ; valeur en place vide -> remplie (case Add) ; valeur différente (nombres comparés comme nombres ; textes casse, espaces et sauts de ligne ignorés) -> remplacée seulement avec Replace, sinon conservée et signalée. Un texte là où une quantité est attendue est signalé et non écrit. Une pièce listée deux fois garde sa première valeur. La Part Description n'est remplie QUE si elle est vide ; une différente est signalée, jamais remplacée. Un texte plus long que 32 767 caractères est coupé (marque " (cut)"). Un premier import d'un dossier applique Add seul.
- **Sources** : `Dom_EceInfo.bas` : `InformationTarget`, `ReadValue`, `ValueAction`, `CapText` ; `Imp_EceInfo.bas` ; `Imp_EceInfoPlan.cls`.

### R-IMP-49 — ECE : commentaires de la table de travail -> ECE Comments du projet
La colonne dont l'en-tête (sur la ligne de "Total cost per dept") est "Comments" ou "Comment" est lue sur chaque ligne de la table de travail ; chaque commentaire devient une ligne "<département ou travail>: <commentaire>" (sauts de ligne remplacés par des espaces ; une ligne sans libellé est nommée par son numéro de ligne). Ces lignes forment UN bloc par dossier dans le champ ECE Comments du projet, précédé de l'en-tête "[<nom du fichier>]". Un import ne réécrit que le bloc de son dossier : le texte avant le premier en-tête, les notes saisies à la main après un bloc (séparées par une ligne vide) et les blocs des autres dossiers restent en place. Cases : Add écrit le bloc quand il n'existe pas ; Replace remplace un bloc différent ; Remove retire le bloc quand le fichier n'a plus de commentaire. En mise à jour sans réécriture du bloc, ses lignes sont conservées sous l'en-tête du nouveau fichier.
- **Sources** : `Dom_EceInfo.bas` : `CommentLine`, `BlockHead`, `BlockOf`, `MergeComments`, `RenameBlock`, `CommentsAction` ; `Imp_EceInfo.bas` : `ReadWorkComments`.

### R-IMP-50 — ECE : référence externe du dossier
Chaque dossier apparaît une fois parmi les références externes du projet : `Reference Type Code` = "ECE", `Reference Number` = nom du fichier, `Status` = "SUBMITTED", `Source Type` = "ECE", `Project ID`, `Created On`, `Updated On`. Un re-import retrouve sa référence. Pour un dossier mis à jour par un fichier d'un autre nom, la référence prend ce nom (ou disparaît si le fichier a déjà la sienne, son `Document Path` étant repris). Un échec ici est un avertissement, pas une erreur.
- **Sources** : `Imp_EceCommit.bas` : constantes `REFERENCE_TYPE_ECE`, `REFERENCE_STATUS_SUBMITTED`, `SOURCE_ECE`.

### R-IMP-51 — ECE : mémoire des mappings
À chaque import, une règle par colonne du fichier est enregistrée dans `tb_ece_activity_map` (`ECE Category`, `ECE Type`, `Activity Type Code`) ; un code vide mémorise "(Do not map)". Pour un dossier rouvert (Edit ECE), seules les colonnes dont l'utilisateur a changé le mapping sont enregistrées. La mémoire est globale au tracker (pas par projet).
- **Sources** : `Imp_EceCommit.bas` : `SaveMappings` ; `Imp_Ece.bas`.

### R-IMP-52 — ECE : valeurs de départ d'un type créé depuis l'import
"New Activity Type..." ouvre la fiche du catalogue préremplie (tout reste modifiable) : Nom = type de la colonne, sinon sa catégorie quand le type est vide ou généré ; rendu libre s'il est pris : "<nom> (Project)", "<nom> (Project 2)"... pour un project step, "<nom> (2)", "<nom> (3)"... sinon. Level = PN Level step si la colonne a des lignes sur pièces, project step pour des heures génériques ou une colonne sans ligne sur pièce (forcé à project step depuis la page Project steps). Default Expense Category = celle que nomme la catégorie ECE (ex. Engineering -> ENGINEERING), sinon par catégorie de coût : Labour -> SUBSTANTIATION, Tooling -> TOOLING, Material -> RAW_MATERIALS, aucune pour Information. Stage = le stage du classeur dont le nom (lettres et chiffres seuls, casse ignorée) est la catégorie ECE, sinon cette expense category, sinon (none). Un type créé inactif n'est pas offert et la colonne garde son mapping.
- **Sources** : `Dom_EceTypeSeed.bas` : `SeedTypeName`, `FreeTypeName`, `SeedLevel`, `SeedCategory`, `SeedStage` ; `Imp_Ece.bas`.

### R-IMP-53 — ECE : dossier rouvert (Edit ECE), lignes conservées
Le contenu est reconstruit à partir des lignes d'UN dossier de `tb_ece` : colonnes (catégorie, type, nature par catégorie), pièces et ce que chacune porte, lignes de travail (taux = celui de la première ligne ; heures de chaque colonne = valeur que la majorité des lignes portent, la première en cas d'égalité), UNE ligne générale au niveau projet (libellé "Rows without part kept in the tracker"), lignes des tables de montants. Mapping d'une colonne : type actif du nom de l'activité de ses lignes sur pièces (source "imported") ; colonne sans ligne sur pièce : sa règle mémorisée si elle redonne ses lignes (source "saved"), sinon le type du nom de leur activité (project step d'abord) ; aucun : "(Do not map)", nommé. Toute ligne que la reconstruction ne redonne pas EXACTEMENT (clé absente, autres heures / taux / valeur / catégorie de coût, autre activité que la majorité de sa colonne, ligne Information, ligne que l'import n'écrit jamais), et toute ligne qu'un essai à blanc ajouterait, remplacerait ou retirerait, est "conservée" : jamais ajoutée, remplacée ni retirée. Ne sont pas conservés dans le tracker, donc non rouvrables : les colonnes laissées à "(Do not map)", les lignes générales ignorées, les colonnes Information, les commentaires, les totaux du fichier.
- **Sources** : `Dom_EceStored.bas` : `BuildLayout`, `Expand`, `RowKind` ; `Imp_EceStored.bas`.

### R-IMP-54 — ECE : navigation de l'assistant
Ordre : Source -> (dossier, si question) -> Activity mapping -> (activités sans pièce, s'il y en a) -> Part mapping -> Project steps -> Import. Back refait le chemin inverse ; pas de Back sur la première page. Une présélection (états "suggested", "preset") est recalculée à chaque affichage de sa page ; seules les réponses données à la main sont gardées. Les types actifs sont relus à chaque page. Les cases de la page Import restent telles que l'utilisateur les a laissées.
- **Sources** : `Dom_EceWizard.bas` : `NextScreen`, `BackScreen`, `DropPreselections`, `StageOf`.

### R-IMP-55 — Documents : parent d'une référence
Une référence a exactement UN parent : un projet (`Project ID`) OU un PN Level (`Transition ID`), jamais les deux ni aucun. Scopes : PROJECT et TRANSITION (affiché "PN Level"). Le parent vient de la ligne active (feuilles Schedule, Gates, Projects, Transitions) ; sinon un formulaire demande le projet puis la part, avec le choix "(project level)". Un projet ou un PN Level supprimé n'est pas un contexte.
- **Sources** : `Doc_Rules.bas` : `ReferenceProblem` ; `Doc_Main.bas`.

### R-IMP-56 — Documents : validation d'une référence
Type obligatoire, Number obligatoire, exactement un parent. Le type doit exister, être actif pour une NOUVELLE référence (un type désactivé reste valide sur une référence existante) et son Scope doit correspondre au parent. En édition : type, parent, Source Type et Document Path sont figés. `Source Type` d'une référence saisie = "MANUAL". Suppression : définitive après confirmation (pas de suppression logique) ; le fichier attaché reste.
- **Sources** : `Doc_Rules.bas` : `ReferenceProblem`, `ReferenceTypeProblem` ; `Doc_References.bas`.

### R-IMP-57 — Documents : statuts d'une référence
Statuts permis : DRAFT, SUBMITTED, APPROVED, REJECTED, CANCELLED. Vide = DRAFT ; valeur inconnue refusée. Défaut à la création : Draft. Quand le statut devient APPROVED et que `Approved On` est vide, la date du jour est proposée. Aucune règle de transition entre statuts n'a été trouvée dans `Doc_Rules.bas` : tout statut de la liste peut être choisi.
- **Sources** : `Doc_Rules.bas` : liste des statuts, `ApprovedOnDefault`.

### R-IMP-58 — Documents : types de documents
Champs : `Reference Type Code` (mis en majuscules, doit être un nom de dossier valide, FIGÉ après création), `Reference Type Name`, `Form Number`, `Scope` (PROJECT / TRANSITION), `Phase` (une des six phases de R-IMP-59), `Sort Order`, `Is Active`. Add : Sort Order = plus grand existant + 10. Edit : le Scope ne peut pas changer si des documents utilisent le type. Pas de suppression : Activate / Deactivate. Move Up / Move Down échangent les Sort Order de deux voisins ; en cas d'égalités, tout est renuméroté i x 10. Les types livrés sont semés si la table est vide ; "Restore Default Document Types" n'insère que les codes absents.
- **Sources** : `Doc_Types.bas` : `ORDER_STEP`, `SeedDefaults` ; `Doc_Rules.bas` : `TypeDefinitionProblem`.

### R-IMP-59 — Documents : phases d'un type
Liste fixe des phases d'un type de document : Initiating, Defining, Planning, Launching, Executing, Closing.
- **Sources** : `Doc_Rules.bas` : `PhaseList`.

### R-IMP-60 — Documents : racine documentaire
La racine doit être un dossier synchronisé OneDrive / SharePoint (contrôle par le registre ; à défaut par la forme "<Organisation> - <Bibliothèque>"). Elle est stockée RELATIVE à une ancre dans le réglage `Tracker_DocumentRoot` : `<ANCHOR>|<chemin relatif>`, ancres ONEDRIVE ou PROFILE ; une valeur sans "|" est lue comme ONEDRIVE. Ainsi chaque utilisateur résout la même racine sur sa propre machine. Un chemin stocké est refusé s'il nomme un lecteur (contient ":") ou sort de la racine (segment "." ou "..").
- **Sources** : `Doc_Files.bas` : `StoredPathRefusal` ; `Doc_Rules.bas` : `DOC_SETTING_ROOT`.

### R-IMP-61 — Documents : classement d'un fichier attaché
Dossier cible : `<racine>\<Project Number>\<Reference Type Code>` pour un document, `<racine>\<Project Number>\QUOTE` pour un devis. Un segment de chemin est refusé s'il est vide, contient `\ / : * ? " < > |`, ou est un nom réservé (CON, PRN, AUX, NUL, COM1 à COM9, LPT1 à LPT9). Extensions refusées (programmes) : exe, bat, cmd, com, scr, pif, msi, msp, ps1, psm1, vbs, vbe, js, jse, wsf, wsh, wsc, sct, hta, lnk, url, scf, reg, cpl, msc, inf, chm, xll, jar, gadget, application, appref-ms, settingcontent-ms. Le fichier est d'abord copié, puis le chemin relatif enregistré avec `Updated On` (commit immédiat). Si le nom est pris (fichier existant, ou chemin revendiqué par un autre document / devis), le nom reçoit un suffixe horodaté : `nom_yyyymmdd-hhnnss.ext`.
- **Sources** : `Doc_Holders.bas` ; `Doc_Files.bas` ; `Doc_Rules.bas` : `SuffixName`, `DOC_QUOTE_FOLDER`.

### R-IMP-62 — Documents : état du lien (colonne Doc)
Testé dans cet ordre : pas de document -> "" (NONE) ; racine non réglée -> "No root" (ROOT_UNSET) ; racine injoignable -> "Offline" (ROOT_UNAVAILABLE) ; fichier trouvé -> "Yes" (PRESENT) ; sinon -> "Gone" (FILE_MISSING). Open est refusé avec un message propre à chaque état autre que "Yes".
- **Sources** : `Doc_Rules.bas` : états et marques ; `Doc_Holders.bas`.

### R-IMP-63 — Documents : remplacer et détacher
Sur un document déjà attaché, "Document..." demande : Yes = remplacer, No = détacher, Cancel (défaut). Remplacer par un fichier du même nom = écrasement après confirmation ; par un fichier d'un autre nom = classé à côté, l'ancien fichier reste sur disque. Détacher n'efface que le lien. L'application ne supprime jamais un fichier.
- **Sources** : `Doc_Holders.bas` ; `Doc_Files.bas`.

### R-IMP-64 — Quotes : validation d'un devis
Au moins une information doit être saisie. Les dates doivent être lisibles ; `Expires On` >= `Received On`. `Unit Price` et `NRE` : nombres >= 0 ; une écriture ambiguë telle que "1,250" est refusée avec un message. `Currency` : doit être une devise de la liste du tracker (`tb_currencies`) ; vide = USD. (Désaccord doc / code : le manuel dit "USD or CAD" ; le code accepte toute devise de la liste.) Le supplier doit être dans la liste offerte, sauf le supplier déjà porté par le devis.
- **Sources** : `Doc_Rules.bas` : `QuoteProblem`, `AmountProblem` ; `Doc_Quotes.bas`.

### R-IMP-65 — Quotes : état, libellé, tri
État : "No expiry" sans date d'expiration ; "Valid" jusqu'à la date d'expiration INCLUSE ; "Expired" à partir du lendemain. Liste triée par `Received On` croissant, les devis non datés en dernier. Prix affiché `#,##0.00 CUR`.
- **Sources** : `Doc_Rules.bas` : état du devis, `QuoteLabelOf` ; `Doc_Quotes.bas`.

### R-IMP-66 — Quotes : liste des suppliers offerts
"(none)" + les suppliers de `Status` = Active + le supplier propre au devis même s'il n'est plus offert, marqué " (inactive)" ou " - (not in the supplier list)".
- **Sources** : `Doc_Quotes.bas`.

### R-IMP-67 — Quotes : suppression d'un devis désigné
Un devis désigné par une ligne de sourcing du PN Level (`tb_sourcing."Quote ID"`) ne peut pas être supprimé ; le message nomme "ROLE (numéro - nom)". Sinon suppression définitive après confirmation ; le fichier reste.
- **Sources** : `Doc_Quotes.bas`.

### R-IMP-68 — Quotes : cohérence entre un devis et la ligne de sourcing qui le désigne
Un devis ne peut être désigné que par une ligne de sourcing du MÊME supplier (texte identique, casse ignorée ; une ligne sans supplier ne désigne aucun devis). Différences relevées entre la ligne de sourcing et son devis : Unit Cost, NRE (tolérance 0,005), Currency. Statut de désignation : "" (aucun devis désigné), "Missing" (devis introuvable), l'état du devis (Valid / Expired / No expiry), "Changed" (montants ou devise différents), "Expired, changed". L'affichage de ce statut est fait par le sous-système Sourcing.
- **Sources** : `Doc_Rules.bas` : `DesignationDifferences`, `DesignationStatus`, `DesignationDetail`, `IsQuoteForSupplier`, `AMOUNT_TOLERANCE`.

### R-IMP-69 — eSync : définition livrée du Phase Template
Le template "eSync" ("Resourcing Template for Active Projects") est une liste ordonnée de lignes (code de type, lead time en jours, prédécesseurs, Substantiation Types). Les lignes sans Substantiation Type sont COMMUNES (activités de projet) ; les autres appartiennent à une variante PN Level : "CR", "CRAM; MD-CRAM", "QS". Un lead time vide = le lead time par défaut du type. Contenu complet : voir C-IMP-40 à C-IMP-43.
- **Sources** : `Dom_ESync.bas` : `ESyncDefinition`.

### R-IMP-70 — eSync : prédécesseurs par défaut
Une ligne sans prédécesseur propre prend la ligne précédente de sa liste : pour une ligne commune, la ligne commune précédente ; pour une ligne de variante, la ligne précédente de la même variante, sinon la dernière ligne commune. La première ligne commune est la racine (aucun prédécesseur).
- **Sources** : `Dom_ESync.bas` : `WithDefaultPredecessors`.

### R-IMP-71 — eSync : construction des items du template
Chaque ligne devient un item (code, lead time, prédécesseurs, Substantiation Types, tâches = Task Template du type). Un lead time ou des prédécesseurs égaux à ceux du type au catalogue sont stockés VIDES (l'item suit alors le catalogue). Un code absent du catalogue est omis et noté "<code>: not in the activity catalogue.". Des prédécesseurs que l'application refuserait (code inconnu, boucle) sur le projet ou une variante PN Level sont vidés et notés.
- **Sources** : `Dom_ESync.bas` : `ESyncItemsOf`.

### R-IMP-72 — eSync : data update 1 (création du template et des types manquants)
Les types du template absents du catalogue sont ajoutés avec leur définition livrée, sauf si leur NOM est déjà celui d'un autre type (journalisé, non ajouté). Place d'un type ajouté dans un catalogue existant : FAIR Validation après FAIR Inspection (`SUBSTANTIATION_FAIR`) ; Transition project request (`INIT_TRANSITION_REQUEST`) après `INIT_HANDOFF`, sinon après le dernier type du stage S01 ; `Sort Order` = milieu entre l'ancre et le suivant, ancre + 1 si l'ancre est le dernier. Le Phase Template "eSync" est créé seulement si aucun template ne porte ce nom ; les ajustements sont journalisés.
- **Sources** : `Dom_ESync.bas` : `UpdateAnchor`, `InsertedOrder` ; `Set_DataUpdates.bas` : `Update1` (dépendance).

### R-IMP-73 — eSync : data update 2 (retrait du stage S03)
Le stage S03 ("Execution", anciennement "CRAM/CR Approval") est retiré : les types LAUNCH_LINK_CR, LAUNCH_CRAM_CR_APPRO, LAUNCH_5012_APPROVAL, LAUNCH_GATE_B, GB_EUS passent de S03 à S02 (Project Launch) seulement si leur stage vaut encore S03 et que S02 existe (ou que la table des stages est vide). S03 n'est supprimé que si plus aucun type ne le porte et que son nom est encore un nom livré ("CRAM/CR Approval" ou "Execution").
- **Sources** : `Dom_ESync.bas` : `ExecutionTypeCodes` et règles de l'update 2.

### R-IMP-74 — eSync : data update 3 (stage des types sans stage)
Un type livré dont le stage est vide (et non "NONE") reçoit son stage livré si la table des stages du projet le contient ; les autres sont rapportés (`UnstagedTypes`).
- **Sources** : `Dom_ESync.bas`.

### R-IMP-75 — eSync : data update 5, renommage de 11 types
Renommages (ancien nom livré -> nouveau nom), appliqués par code : voir C-IMP-44. Pour chaque type : "DONE" si le nom est déjà exactement le nouveau ; "TODO" si le nom est encore le nom livré (casse et espaces ignorés) ; "KEPT" sinon (nom personnalisé conservé). Refus (type laissé tel quel, journalisé) : le nouveau nom est déjà porté par un autre type ; l'ancien nom est porté par un autre type ; deux lignes d'un même PN Level porteraient le même nom (contrôlé table par table). Propagation du nouveau nom, par nom : `tb_activities."Activity Type"`, `tb_budget_entries."Activity Key"` (la clé seulement, aucun montant), journal des corrections d'actuals, `tb_ece."Activity Type"`. Les baselines de Schedule ne sont PAS réécrites.
- **Sources** : `Dom_ESyncList.bas` : `TypeRenames`, `RenameStep`, `RenameCollision`, `RenamedKeyOf` ; `Set_ESyncUpdate.bas` : `RunListUpdate`.

### R-IMP-76 — eSync : data update 5, nouveaux types
Deux types ajoutés : INIT_QUOTE_RECEIVED (placé après Source Selected) et DEV_NRE (placé juste avant le premier de DEV_DVP / DEV_RM_ALLOC). `Sort Order` calculé par l'ancre ; le type est chaîné à son ancre comme prédécesseur seulement si le réglage "prédécesseurs chaînés" est actif et qu'aucune boucle n'en résulte.
- **Sources** : `Dom_ESyncList.bas` : `NewTypeCodes`, `NewTypeAnchor` ; `Set_ESyncUpdate.bas`.

### R-IMP-77 — eSync : data update 5, passage de deux types au niveau projet
LAUNCH_CRAM_CR_APPRO et LAUNCH_GATE_B deviennent des project steps : "DONE" si déjà PROJECT ; "KEPT" si le type est utilisé sur des PN Levels (usage > 0) ou "épinglé" à son niveau par un item de template ou un Milestone (conservé pour tous les projets, journalisé) ; sinon "TODO" (niveau changé).
- **Sources** : `Dom_ESyncList.bas` : `ProjectStepCodes`, `LevelStep`, `TemplateItemPinsLevel`, `MilestonePinsLevel` ; `Set_ESyncUpdate.bas`.

### R-IMP-78 — eSync : data update 5, template, stage et Milestones
- Template eSync : remplacé par la nouvelle définition s'il est encore identique à l'ancienne livrée ; sinon seuls les prédécesseurs par défaut des items non touchés sont posés.
- Stage S06 : renommé "Production Take-Over" -> "Project Take over" s'il porte encore le nom livré.
- Milestone Template DEFAULT seulement : chaque Milestone encore identique à sa définition livrée précédente reçoit la définition révisée (nom, Level, Closing Activity, types requis) ; voir C-IMP-47 (état courant) et C-IMP-48 (état antérieur).
- **Sources** : `Dom_ESyncList.bas` : `SameTemplateItems`, `DefaultPredecessorPlan`, `RevisedMilestone`, `DeliveredESync1`, `DeliveredGateRow1/5` ; `Set_ESyncUpdate.bas`.

### R-IMP-79 — eSync : data updates 6 et 9 (Closing Activity du dernier Milestone)
Update 6 : le Milestone 7 "Post-Gate C - Project Closing" reçoit Level TRANSITION, Closing Activity TAKEOVER_SAPPC, requis TAKEOVER_SAPPC, selon l'état de sa ligne dans le template DEFAULT : CLOSING_NONE (le Milestone n'a pas été révisé par l'update 5, ou la ligne est déjà celle de l'update 6 ou de l'update 9 : rien à faire) ; CLOSING_TEAM (la ligne n'est plus celle écrite par l'update 5 : Level, Closing Activity ou types requis modifiés par l'équipe, conservés) ; CLOSING_IN_USE (le tracker contient des activités de sa Closing Activity, supprimées comprises : un Milestone Done ou en cours la garde, car l'état d'un Milestone se lit sur ces activités et n'est jamais stocké) ; CLOSING_ABSENT (la nouvelle Closing Activity n'est pas un type actif du nouveau niveau) ; CLOSING_TODO sinon (la ligne est réécrite). Update 9 (état courant livré) : ce même Milestone revient à Level PROJECT, SANS Closing Activity ni type requis (il n'est jamais "Done" et ne bloque rien), avec le contrôle jumeau.
- **Sources** : `Dom_ESyncList.bas` : `ClosingChangeAllowed`, `ClosingStep`, `UnclosedStep`, `DeliveredGateRow6/9` ; `Set_ESyncUpdate.bas` : `RunClosingUpdate`, `RunUnclosedUpdate`.

### R-IMP-80 — eSync : traduction des noms dans une archive importée
À l'import d'une archive antérieure à la liste révisée, les anciens noms de types du projet importé sont traduits vers les noms courants du catalogue (`CurrentNameByOldKey`), dans les mêmes colonnes que R-IMP-75.
- **Sources** : `Set_ESyncUpdate.bas` : `TranslateArchivedNames` ; `Dom_ESyncList.bas`.

### R-IMP-81 — Archive : projets archivables et sélection
Candidats : projets dont le statut est COMPLETED / COMPLETE / CANCELLED / CANCELED, ou supprimés (suppression logique), ET qui ont un Project Number. Refusé si le classeur est en lecture seule, jamais enregistré, ou si le dossier d'archive est injoignable. Liste à cases triée par libellé ; au-delà de 15 candidats, un filtre "Project Number or name contains" est demandé. Au moment d'agir, chaque choix est re-résolu (par Project ID, même numéro, toujours candidat) ; un projet doit avoir exactement une ligne projet et aucune ligne ne peut appartenir à deux projets cochés.
- **Sources** : `Dom_Archive.bas` : `IsArchivableStatus` ; `Set_Archive.bas` : `MAX_CHOICES`, `ResolveChosen`, `PlanSelections`.

### R-IMP-82 — Archive : format du fichier
JSON UTF-8, objet avec : `format` = "tracker-project-archive", `formatVersion` = 1, `schemaVersion`, `projectNumber`, `projectId`, `projectName`, `archivedOn`, `archivedBy`, `sourceWorkbook`, `addinVersion`, `tables` = liste de { `name`, `columns` [noms], `rows` [listes de cellules] }. Cellules selon le type de colonne (text / number / date / bool / id) : vide = `null` ; date = `yyyy-mm-dd`, avec `Thh:mm:ss` s'il y a une heure et `.fff` s'il y a des millisecondes ; un nombre dans une colonne text / id est écrit comme texte invariant.
- **Sources** : `Dom_Archive.bas`.

### R-IMP-83 — Archive : nom et emplacement du fichier
Dossier `archive` à côté du classeur de données. Nom `<souche>-<yyyy-mm-dd>.json` ; si pris, suffixes `-2`, `-3`... (99 tentatives au plus). Souche = Project Number assaini (`\ / : * ? " < > |` et caractères de contrôle -> `_`, points et espaces finaux retirés, 80 caractères au plus), sinon le Project ID, sinon "project". Taille maximale d'un fichier : 200 000 000 octets.
- **Sources** : `Dom_Archive.bas` ; `Set_Archive.bas` : `MAX_NAME_ATTEMPTS`, `MAX_FILE_BYTES`.

### R-IMP-84 — Archive : tables emportées
Parents d'abord, liées par Project ID, Project Number, clé Transition / Activity, Transition ID, Activity ID, PO ID, Baseline ID : `tb_projects`, `tb_transition`, `tb_activities`, `tb_tasks`, `tb_activity_spread`, `tb_budget_entries`, `tb_actual_corrections`, `tb_project_events`, `tb_ece`, `tb_baseline_versions`, `tb_purchase_orders`, `tb_po_lines`, `tb_quotes`, `tb_sourcing`, `tb_external_refs`, `tb_assignments`, `tb_schedule_baselines`, `tb_schedule_baseline_dates`. Les référentiels (parts, suppliers, employees, demande des parts, catalogues, templates) restent dans le tracker.
- **Sources** : `src/data/Dat_Archive.bas` (dépendance, en-tête et spécifications de tables) ; `Set_Archive.bas`.

### R-IMP-85 — Archive : sécurité d'écriture et effacement réel
Pour chaque projet : écriture en `.tmp`, relecture, comparaison octet par octet, analyse JSON, validation (R-IMP-86), contrôle du nombre de lignes, renommage en `.json`, nouveau contrôle. Au premier échec, tous les fichiers créés sont supprimés et rien ne quitte le tracker. Ensuite seulement, les lignes des projets archivés sont RÉELLEMENT effacées (exception à la suppression logique), en UN commit ; l'historique Undo est vidé ; les vues sont redessinées. Les fichiers de documents restent sur disque.
- **Sources** : `Set_Archive.bas` : `EraseSelections`.

### R-IMP-86 — Archive : validation d'un document d'archive
Refusé si : pas un objet ; `format` absent ou incorrect ; numéros de version non entiers ou hors 1..100000 ; `formatVersion` plus récent que celui de l'application ; pas de `projectNumber` ; `tables` n'est pas une liste ; un nom de table en double ; des colonnes vides ou en double ; une ligne dont la longueur diffère du nombre de colonnes ; une cellule non scalaire ; `tb_projects` n'a pas exactement une ligne portant le Project Number. Un `schemaVersion` plus récent que le tracker est refusé séparément.
- **Sources** : `Dom_Archive.bas` : `DocumentProblem`, `NewerSchemaRefusal`.

### R-IMP-87 — Import Archive : refus
Refusé si : JSON ou archive invalide ; schéma plus récent ; le projet est déjà présent (vivant : "never imported twice" ; supprimé : utiliser Restore Deleted) ; le tracker contient déjà des lignes de ce projet ; une table manque (-> Rebuild Workbook) ; un identifiant de l'archive est déjà utilisé (les identifiants ne sont jamais renumérotés) ; l'archive contient des lignes d'un autre projet ; des PN Levels utilisent des parts supprimées dans ce tracker.
- **Sources** : `Set_ArchiveImport.bas` : `TakenKeys`, `ForeignRowsProblem`.

### R-IMP-88 — Import Archive : insertion et conversions
Après confirmation, les lignes sont insérées parents d'abord avec leurs identifiants, en UN commit ; Undo vidé ; le fichier reste. Colonnes inconnues de l'archive ignorées, colonnes manquantes laissées vides (rapporté). Parts absentes du tracker : notées ("PN Levels come back without a link to a part"). Noms eSync traduits (R-IMP-80). Activités dont le type n'est plus au bon niveau : notées. Archive de schéma < 17 : une activité sans Forecasted Cost reçoit son estimation. Archive de schéma < 19 : les Start Dates sont traduites vers le modèle courant.
- **Sources** : `Set_ArchiveImport.bas`.

### R-IMP-89 — Suppression logique : principe et cascade
Cinq tables portent `Deleted On` (date-heure) et `Deleted By` : `tb_projects`, `tb_parts`, `tb_transition`, `tb_activities`, `tb_tasks`. Une suppression pose UN même horodatage sur l'élément et ses descendants vivants : projet -> PN Levels, activités, tâches ; PN Level -> ses activités (Project Number + Part Number) et leurs tâches ; activité -> ses tâches. Les lignes des tables liées (budget, sourcing, documents...) ne sont pas marquées : elles sont masquées à travers leur parent. Deux horodatages sont "le même" à moins de 0,5 seconde d'écart. Une suppression n'est jamais annulable par Undo ; elle se défait par Restore Deleted.
- **Sources** : `Dom_Deleted.bas` : `SameStamp` ; `src/data/Dat_Deleted.bas` (dépendance).

### R-IMP-90 — Restore Deleted : liste des candidats
Sont listés les éléments supprimés dont le parent est vivant (un enfant supprimé avec son parent revient avec lui), du plus récent au plus ancien. Genres : Project, Part, PN Level, Activity, Task. Libellé "<Genre> <identité> (deleted <yyyy-mm-dd> by <auteur>)" ; les libellés identiques sont suffixés " #2", " #3"...
- **Sources** : `Dom_Deleted.bas` ; `Set_Restore.bas` (dépendance).

### R-IMP-91 — Restore Deleted : restauration et refus
La restauration ramène la ligne et ses descendants portant le MÊME horodatage (pas ceux supprimés séparément avant). Refus : l'élément n'est plus supprimé ; son parent est supprimé ; un jumeau vivant existe (activité du même type sur le même parent, tâche du même titre) ; activité dont le type a changé de niveau depuis (elle reste supprimée ou relève de l'adoption de la data update 8 ; exception pour une activité "conservée avec passé").
- **Sources** : `Dom_Deleted.bas` : `RestoreQuestion`, refus ; `Set_Restore.bas`.

### R-IMP-92 — Import Tracker v1 : cible et ouverture
Cible : un NOUVEAU classeur de données, ou le classeur courant seulement s'il est inscriptible et ne contient aucune donnée de travail (il est alors vidé et le drapeau "prédécesseurs chaînés" remis à zéro). Le v1 est ouvert en lecture seule, macros désactivées de force. Refusé s'il ne contient ni `tb_projects` ni `tb_parts`.
- **Sources** : `Set_Import.bas`.

### R-IMP-93 — Import Tracker v1 : lecture des tables
Tables lues PAR EN-TÊTE, avec les renommages de colonnes du schéma ; valeurs converties selon le type de colonne du schéma ; colonnes inconnues et tables absentes du v1 (laissées vides) rapportées, 12 noms au plus par ligne de rapport. Les clés existantes sont conservées ; une clé manquante est générée : préfixe + numéro continuant après le plus grand (format à 2 chiffres), sinon UUID. Avertissement si le v1 porte encore des groupes d'activités.
- **Sources** : `Set_Import.bas` : `MAX_LISTED`.

### R-IMP-94 — Import Tracker v1 : réglages et post-traitements
Les noms masqués `Tracker_*` du v1 deviennent des lignes de `tb_settings` (les tronçons de 240 caractères de `Tracker_ScheduleFixedColumns` sont recollés) ; sans aucun réglage v1, les défauts s'appliquent. Puis, dans l'ordre : rejeu des migrations v1, remplissage des coûts initiaux (Forecasted Cost = estimation), semis du catalogue livré, traduction des Start Dates v1, toutes les data updates depuis 0. Le résultat est commité mais NON enregistré (l'utilisateur enregistre) ; le rapport va au journal.
- **Sources** : `Set_Import.bas` : `CopySettings`, `FillInitialCosts`, `TranslateV1StartDates`.

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré | Où c'est réglé aujourd'hui | Effet |
|---|---|---|---|---|---|
| C-IMP-01 | En-têtes de base du rapport WATS | 8 libellés de colonne | "Instance number", "Project Name", "Part Number", "Description", "Incumbent Vendor Name", "Incumbent Vendor Code", "Future Supplier name" (alias "Future Vendor Name"), "Future vendor code" | codé en dur (`Imp_WatsReader.bas`) | Reconnaît la mise en page ; sans eux le fichier est refusé |
| C-IMP-02 | En-têtes optionnels du rapport WATS et leur champ cible | 16 libellés -> champ | "Project Type", "Business Unit", "Department Number", "Department Name", "Required Starting Date", "Required Ending Date", "Decision", "Project Leader", "Design PCE Name", "STO-PE Name", "MA/ME Name", "TQE Name", "Volume (Yearly)", "Gate A Created Date", "GateA Completion Date", "Date of Meeting (IPT)" (cibles : R-IMP-02) | codé en dur (`Imp_WatsReader.bas`, `Imp_WatsPlan.cls`) | Mapping colonne source -> champ ; un import générique devrait rendre ce mapping configurable |
| C-IMP-03 | Profondeur de recherche de la ligne d'en-tête WATS | entier | 50 lignes | codé en dur | Au-delà, mise en page non trouvée |
| C-IMP-04 | Cases par défaut de "Import Options" (WATS) | 4 booléens | Create = coché, Fill = coché, Replace = décoché, Clear = décoché | codé en dur (`Imp_Wats.bas`) | Ce qui est écrit sans intervention |
| C-IMP-05 | Champs effaçables par Clear (WATS) | liste de champs | Business Unit, Department Number, Department Name, Project Start date, Project End Date, Substantiation Type, Project Coordinator, PCE name, STO name, MA name | codé en dur (`Imp_WatsPlan.cls`) | Seuls ces champs peuvent être vidés par une cellule vide |
| C-IMP-06 | Types d'activité des jalons importés de WATS | 2 codes de type | `LAUNCH_GATE_A` (Gate A Start Date, Gate A Completed On), `GA_IPT_MEETING` (IPT Meeting Date) | codé en dur (`Imp_Wats.bas`) | Activités projet créées / datées / closes par l'import |
| C-IMP-07 | Rôle affecté par "TQE Name" | code de rôle | `TQE` ; `Is Primary` = True ; un seul titulaire par PN Level | codé en dur | Affectation écrite dans `tb_assignments` |
| C-IMP-08 | Provenance et année de la demande annuelle | texte, entier | `Source Type` = "WATS" ; année = année de la date d'import | codé en dur | Ligne `tb_part_demand` de l'année courante |
| C-IMP-09 | Valeurs initiales d'un projet créé par import | constantes | `Project Status` = "ACTIVE", `Project Phase` = "INITIATING", `GWT Gate Status` = "NOT_STARTED", `Milestone Template` = "DEFAULT", `Budget Currency` = devise par défaut du tracker, `Project Type` = première valeur active | codé en dur (`Imp_WatsCommit.bas`) | Identiques à un projet créé à la main |
| C-IMP-10 | Valeurs initiales d'une part, d'un supplier, d'un PN Level créés par import | constantes | part `Status` = "Active" ; supplier `Status` = "Active" ; PN Level `Status` = "OPEN", `PN Comments` = "Imported from <lieu>" ; lignes de sourcing de rôle "CURRENT" et "FUTURE" avec `Currency` = "USD" | codé en dur | |
| C-IMP-11 | Liste de valeurs `PROJECT_TYPE` | liste éditable (valeurs actives / inactives) | TRANSFER, RESOURCING, INSOURCING, NEW_SOURCE, OTHER, "P&WC Strategic Transition", "Supplier Initiated - T1 Subtier Resourcing", "Low Level Spares Transition", "Supplier Initiated - T1 Relocation", "Supplier Initiated - T1 Subtier Relocation", "Non-WT/ Distributor VC Change (Add, Remove, Change)", "Unknown" | `tb_value_lists` (colonne List), Setup > Referentials > Value Lists... ; valeurs de départ dans `Dom_ImportDiff.bas` | Valide "Project Type" ; "Unknown" est le repli d'un nouveau projet |
| C-IMP-12 | Liste de valeurs `SUBSTANTIATION_TYPE` | liste éditable | CR, CRAM, MD-CRAM, QS, MID-TRACK, REMOVED, REJECT, LLS-NPI-MRP | `tb_value_lists`, Setup > Referentials > Value Lists... | Valide "Decision" ; choisit la variante du Phase Template |
| C-IMP-13 | Statuts qui ferment (PN Level, activité, tâche, projet) | liste | COMPLETED, COMPLETE, CANCELLED, CANCELED | codé en dur (`Dom_ImportDiff.bas`, `Dom_Archive.bas`) | Refus des pièces ECE, tâches non refermées, projets archivables |
| C-IMP-14 | Marqueurs de mise en page d'un fichier ECE | libellés | "Part number", "Total rate / hr", "Total cost per P/N", "Total hours per P/N", "Test repeats", "Total cost per dept", colonne "Comments" / "Comment" ; recherche de l'en-tête sur 60 lignes | codé en dur (`Imp_EceReader.bas`) | Localise tables, colonnes et lignes |
| C-IMP-15 | Catégories ECE qui fixent la nature d'une colonne | mots-clés | "MATERIAL", "TOOLING" = montants par pièce ; "INFORMATION" = attribut ; "GENERIC ACTIVITIES" = heures sans pièce ; autre = heures par pièce | codé en dur (`Dom_EceRules.bas`) | Détermine les lignes produites et leur Cost Category |
| C-IMP-16 | Fonctions de total non lues | liste | `SUM(`, `SUMIF(`, `SUMIFS(`, `SUMPRODUCT(`, `SUBTOTAL(`, `AGGREGATE(` | codé en dur | Une formule qui en contient une n'est jamais importée |
| C-IMP-17 | Libellés de fin de la table de travail et des tables de montants | préfixes / libellés | "HOURS FOR ", "COST FOR ", "TOTAL", "ESTIMATE", "DIRECT SERVICES", "MATERIAL" ; tables : "Direct service(s)", "Material(s)" | codé en dur | Bornes de lecture |
| C-IMP-18 | Mots d'une ligne générale (sans pièce) | liste | vide, "-", "--", GENERAL, GENERALE, GENERAUX, GENERIC, ALL, TOUS, TOUTES, TOUTES_LES_PIECES, GLOBAL, GLOBALE, PROJECT, PROJET, COMMON, COMMUN, COMMUNE, N_A, NA, ALL_PART, ALL_PARTS, ALL_P_N, ALL_PN, ALL_PNS, WHOLE_PROJECT (pluriel en S et ponctuation finale `.:;,!?` ignorés) | codé en dur (`Dom_EceRules.bas`) | Ligne traitée comme générale, pas comme pièce |
| C-IMP-19 | Catégories de coût d'une ligne ECE | énumération | "Labour", "Direct services", "Material", "Tooling", "Information" | codé en dur | Calcul du coût et de l'estimation |
| C-IMP-20 | Libellés des totaux du fichier ECE | libellé -> catégorie | "Estimate(s) total cost" -> Labour ; "Total Direct service(s) cost" -> Direct services ; "Total Material(s) cost" -> Material ; "ENGINEERING Total Cost" -> "Engineering total" (Labour + Direct services + Material, sans Tooling) | codé en dur | Contrôle de coût |
| C-IMP-21 | Tolérance du contrôle de coût | nombre | 1,00 (unité monétaire) | codé en dur (`TOTAL_TOLERANCE`) | Écart <= 1 non signalé |
| C-IMP-22 | Tolérance de comparaison de deux lignes ECE | nombre | 0,000001 sur heures, taux, valeur | codé en dur (`Dom_ImportDiff.bas`) | Ligne "différente" ou non |
| C-IMP-23 | Cibles des colonnes Information | signature de titre -> colonne | "HW NEW QTY" -> `ECE QTY New HW` ; "HW OLD QTY" -> `ECE QTY Old HW` ; "CRAM" / "CHANGE REQUEST" / "CHANGE CRAM REQUEST" -> `ECE Change Request` ; "NEW PN REQUIRED" -> `ECE New PN Required` ; "CONSUMED MATERIAL" / "CONSUMED MATERIAL QTY" -> `ECE Consumed Material Qty` ; "COMMENT" -> `ECE Comments` ; "DESCRIPTION PN" -> `PN Description` de la part | codé en dur (`Dom_EceInfo.bas`) | Un générique devrait permettre de mapper des colonnes d'attribut vers des champs personnalisés |
| C-IMP-24 | Mémoire des mappings de colonnes ECE | table (catégorie ECE, type ECE) -> code de type d'activité ; code vide = "(Do not map)" | vide à la livraison | `tb_ece_activity_map`, alimentée par chaque import | Proposition "saved" au prochain import |
| C-IMP-25 | Cases par défaut de la page Import ECE | 3 booléens | Add = coché ; Replace = coché seulement pour un dossier rouvert (Edit ECE) ; Remove = jamais coché | codé en dur (`Dom_EceWizard.bas`) | |
| C-IMP-26 | Marquage ECE des enregistrements | constantes | référence : type "ECE", statut "SUBMITTED", `Source Type` "ECE" ; activité : `Cost Source` "ECE", `Source Type` "ECE" ; `ECE Scope` = "LEGACY" | codé en dur (`Imp_EceCommit.bas`, `Dom_ImportDiff.bas`) | Traçabilité de l'origine de l'estimation |
| C-IMP-27 | Valeurs de départ d'un type créé depuis l'import ECE | règles | Labour -> SUBSTANTIATION ; Tooling -> TOOLING ; Material -> RAW_MATERIALS ; Information -> aucune ; suffixes "(Project)", "(Project 2)", "(2)", "(3)" ; nom généré "Empty activity [N]" | codé en dur (`Dom_EceTypeSeed.bas`) | Préremplissage de la fiche de type |
| C-IMP-28 | Limites d'affichage et de texte ECE | entiers | 15 lignes dans la section des Forecasted Cost conservés ; 10 pièces refusées nommées ; 5 valeurs citées par avertissement de numéro refusé ; texte de cellule coupé à 32 767 caractères | codé en dur | |
| C-IMP-29 | Racine documentaire | texte `<ANCHOR>` + barre verticale + `<chemin relatif>` ; ANCHOR = ONEDRIVE ou PROFILE (sans barre verticale = ONEDRIVE) | non réglée | réglage `Tracker_DocumentRoot` ; Setup > Documents > "Document Root..." / "Forget Document Root" | Emplacement des fichiers attachés ; propre à chaque poste via l'ancre |
| C-IMP-30 | Types de documents | table : Code, Name, Form Number, Scope (PROJECT / TRANSITION), Phase, Sort Order, Is Active | 28 types livrés (Code / Name / Form Number / Scope / Phase / Sort Order) : ERF / Export Review Form / 11341 / PROJECT / Initiating / 100 ; SOURCING_CHECKLIST / Sourcing Checklist / 12431 / PROJECT / Initiating / 110 ; RFQ / Request for Quotation / 11089 / TRANSITION / Initiating / 120 ; RFQ_ANALYSER / RFQ Analyser / 12010 / PROJECT / Initiating / 130 ; CRAM_EXCLUSION / CRAM Exclusion List / 10523 / PROJECT / Defining / 200 ; BUSINESS_WRITEUP / Business Write-up / 12496 / PROJECT / Defining / 210 ; QCE / Quality Cost Estimate / 12112 / PROJECT / Planning / 300 ; ECE / Engine Cost Estimate / (aucun) / PROJECT / Planning / 305 ; MAME_ESTIMATE / MA/ME Estimate / 12166 / PROJECT / Planning / 310 ; RSG_PREFIX / RSG Prefix Request / 11212 / PROJECT / Planning / 320 ; MID_TRACK / MID-TRACK / 12304 / TRANSITION / Planning / 330 ; CR / Change Request / (aucun) / TRANSITION / Planning / 340 ; CRAM / CRAM / (aucun) / TRANSITION / Planning / 350 ; LLS / Low Level Spare / 11703 / TRANSITION / Planning / 360 ; FORM_5012 / Form 5012 / 5012 / TRANSITION / Launching / 400 ; FORM_5011 / Form 5011 / 5011 / TRANSITION / Launching / 410 ; SHOPPING_CART / Shopping Cart / (aucun) / TRANSITION / Launching / 420 ; NNPO / NNPO / (aucun) / TRANSITION / Launching / 430 ; EUS / End User Statement / (aucun) / TRANSITION / Launching / 440 ; MATERIAL_MASTER / Material Master / (aucun) / TRANSITION / Launching / 450 ; MATERIAL_FLOW_EMERGENCY / Material Flow Emergency / 12162 / TRANSITION / Launching / 460 ; DVP / DVP / (aucun) / TRANSITION / Executing / 500 ; DVPM / DVPM / (aucun) / TRANSITION / Executing / 510 ; FORM_3 / Form 3 / 3 / TRANSITION / Executing / 520 ; QN / QN / (aucun) / TRANSITION / Executing / 530 ; RFA / RFA / (aucun) / TRANSITION / Executing / 535 ; MCL / MCL / 604 / TRANSITION / Executing / 540 ; PCR / Project Change Request / 10255 / PROJECT / Executing / 550 | `tb_reference_types` ; Setup > Documents > "Document Types..." et "Restore Default Document Types" ; contenu livré dans `Doc_Rules.bas` (`DefaultTypeDefinitions`) | Types offerts à la création d'un document ; le code nomme le sous-dossier de classement |
| C-IMP-31 | Statuts d'un document | énumération | DRAFT (défaut ; vide = DRAFT), SUBMITTED, APPROVED, REJECTED, CANCELLED | codé en dur (`Doc_Rules.bas`) | Un générique devrait en faire une liste configurable |
| C-IMP-32 | Scopes d'un type de document | énumération | PROJECT, TRANSITION (affiché "PN Level") | codé en dur | Niveau du parent autorisé |
| C-IMP-33 | Phases d'un type de document | énumération | Initiating, Defining, Planning, Launching, Executing, Closing | codé en dur (`PhaseList`) | Classement des types |
| C-IMP-34 | Pas du Sort Order des types de documents | entier | 10 | codé en dur (`ORDER_STEP`) | Ordre d'un type ajouté ; renumérotation i x 10 |
| C-IMP-35 | Règles de nom de dossier et de fichier | listes | caractères interdits : barre oblique inverse, barre oblique, deux-points, astérisque, point d'interrogation, guillemet double, chevrons, barre verticale ; noms réservés CON, PRN, AUX, NUL, COM1-COM9, LPT1-LPT9 ; sous-dossier des devis "QUOTE" ; suffixe de nom pris `_yyyymmdd-hhnnss` | codé en dur (`Doc_Rules.bas`) | Validité du code d'un type, classement |
| C-IMP-36 | Extensions de fichier refusées à l'attachement | liste | exe, bat, cmd, com, scr, pif, msi, msp, ps1, psm1, vbs, vbe, js, jse, wsf, wsh, wsc, sct, hta, lnk, url, scf, reg, cpl, msc, inf, chm, xll, jar, gadget, application, appref-ms, settingcontent-ms | codé en dur (`Doc_Files.bas`) | Sécurité |
| C-IMP-37 | Marques de la colonne Doc | énumération | "" (NONE), "Yes" (PRESENT), "Gone" (FILE_MISSING), "Offline" (ROOT_UNAVAILABLE), "No root" (ROOT_UNSET) | codé en dur | |
| C-IMP-38 | Devise d'un devis | code de devise de la liste du tracker | vide = USD | liste `tb_currencies` (sous-système devises) ; défaut USD codé en dur | Le manuel dit "USD or CAD" ; le code accepte toute la liste |
| C-IMP-39 | États d'un devis et tolérance de désignation | énumération, nombre | "Valid", "Expired", "No expiry" ; statuts de désignation "Missing", "Changed", "Expired, changed" ; tolérance sur Unit Cost et NRE = 0,005 | codé en dur (`Doc_Rules.bas`) | |
| C-IMP-40 | Phase Template "eSync" : lignes communes (niveau projet) | liste ordonnée (code, lead time en jours, prédécesseurs) | ("précédent" = prédécesseur posé par la règle par défaut R-IMP-70 ; "défaut" = lead time par défaut du type) INIT_SOURCE_SELECTION (défaut ; aucun) ; INIT_QUOTE_RECEIVED (défaut ; précédent) ; INIT_TRANSITION_REQUEST (1 ; précédent) ; LAUNCH_PRE_GATE_A (30 ; INIT_TRANSITION_REQUEST) ; LAUNCH_ECE (20 ; LAUNCH_PRE_GATE_A) ; LAUNCH_MAM (60 ; LAUNCH_PRE_GATE_A) ; LAUNCH_BC (30 ; LAUNCH_ECE;LAUNCH_MAM) ; LAUNCH_ECAR (30 ; LAUNCH_BC) ; LAUNCH_GATE_A (20 ; LAUNCH_ECAR) ; LAUNCH_CRAM_CR_APPRO (25 ; LAUNCH_GATE_A) ; LAUNCH_GATE_B (15 ; LAUNCH_GATE_A). Nom "eSync", description "Resourcing Template for Active Projects" | livré par data update 1 / 5 dans `tb_phase_templates` + `tb_phase_template_items` ; définition codée en dur dans `Dom_ESync.bas` ; ensuite éditable comme tout Phase Template | Activités données au projet |
| C-IMP-41 | Phase Template "eSync" : variante Substantiation Type "CR" | liste ordonnée | DEV_NRE (défaut ; précédent) ; DEV_DVP (60 ; LAUNCH_CRAM_CR_APPRO) ; DEV_RM_ALLOC (1 ; LAUNCH_GATE_B) ; DEV_SHD (120 ; DEV_DVP) ; DEV_PPAP (30 ; DEV_SHD) ; DEV_HPOD (10 ; DEV_PPAP) ; SUBSTANTIATION_FAIR_VALIDATION (120 ; DEV_DVP;DEV_HPOD) ; puis 14 activités à 1 jour, prédécesseurs DEV_DVP;DEV_HPOD : SUBSTANTIATION_KCC, _SXS, _TF, _OJQC, _OJFC, _SPT, _FTAB, _ETAB, _PETAB, _3DOWTC, _PTC, _WC, _ABETITC, _FPV ; DEV_DVPM (20 ; SUBSTANTIATION_FAIR_VALIDATION + les 14) ; TAKEOVER_CHO (60 ; DEV_DVPM) ; TAKEOVER_PPAPIA (30 ; TAKEOVER_CHO) ; TAKEOVER_GCA (20 ; TAKEOVER_PPAPIA) ; TAKEOVER_SAPPC (10 ; TAKEOVER_GCA) | idem | Activités données à un PN Level CR |
| C-IMP-42 | Phase Template "eSync" : variante "CRAM; MD-CRAM" | liste ordonnée | DEV_RM_ALLOC (1 ; LAUNCH_GATE_B) ; DEV_SHD (120 ; LAUNCH_CRAM_CR_APPRO) ; DEV_PPAP (30 ; DEV_SHD) ; DEV_HPOD (10 ; DEV_PPAP) ; SUBSTANTIATION_FAIR_VALIDATION (120 ; précédent) ; SUBSTANTIATION_SXS (1 ; précédent) ; TAKEOVER_CHO (60 ; précédent) ; TAKEOVER_PPAPIA (30 ; TAKEOVER_CHO) ; TAKEOVER_GCA (20 ; TAKEOVER_PPAPIA) ; TAKEOVER_SAPPC (10 ; TAKEOVER_GCA) | idem | Activités données à un PN Level CRAM ou MD-CRAM |
| C-IMP-43 | Phase Template "eSync" : variante "QS" | liste ordonnée | DEV_RM_ALLOC (1 ; LAUNCH_GATE_B) ; DEV_SHD (120 ; LAUNCH_CRAM_CR_APPRO) ; DEV_PPAP (30 ; DEV_SHD) ; DEV_HPOD (10 ; DEV_PPAP) ; TAKEOVER_CHO (60 ; DEV_HPOD) ; TAKEOVER_PPAPIA (30 ; TAKEOVER_CHO) ; PGC_BUYER_CHECKLIST (20 ; TAKEOVER_PPAPIA) ; TAKEOVER_SAPPC (10 ; PGC_BUYER_CHECKLIST) | idem | Activités données à un PN Level QS |
| C-IMP-44 | Renommages de types de la liste révisée (data update 5) | 11 couples ancien -> nouveau nom | INIT_SOURCE_SELECTION "Source Selection" -> "Source Selected" ; INIT_TRANSITION_REQUEST "Transition Project Request" -> "Transition project request" ; LAUNCH_ECE "ECE - Engineering Cost Estimate" -> "ECE- Engineering Cost Estimate" ; LAUNCH_GATE_B "NNPO Placed" -> "Gate B Completion (NNPO Placed)" ; DEV_PPAP "PPAP Interim B Development" -> "PPAP Interim B Completion" ; DEV_HPOD "Hardware Promise on Dock" -> "Hardware Promise on dock" ; SUBSTANTIATION_SXS "Side By Side" -> "Side by Side" ; SUBSTANTIATION_TF "Trial Fit" -> "Trial fit" ; SUBSTANTIATION_ABETITC "A/B/E&Ti Test/Check" -> "A/B E&Ti Test/Check" ; DEV_DVPM "DVPM Completion" -> "DVPM Approval" ; TAKEOVER_PPAPIA "PPAP Interim A or Full Completion" -> "PPAP Interim A or full Completion" | codé en dur (`Dom_ESyncList.bas`) | Migration des noms dans le catalogue et les données |
| C-IMP-45 | Autres constantes de la data update 5 | codes | nouveaux types : INIT_QUOTE_RECEIVED, DEV_NRE ; types passés au niveau projet : LAUNCH_CRAM_CR_APPRO, LAUNCH_GATE_B ; stage S06 "Production Take-Over" -> "Project Take over" | codé en dur (`Dom_ESyncList.bas`) | |
| C-IMP-46 | Constantes de la data update 2 | codes | types déplacés de S03 à S02 : LAUNCH_LINK_CR, LAUNCH_CRAM_CR_APPRO, LAUNCH_5012_APPROVAL, LAUNCH_GATE_B, GB_EUS ; noms livrés du stage S03 : "CRAM/CR Approval", "Execution" | codé en dur (`Dom_ESync.bas`) | |
| C-IMP-47 | Milestones livrés du Milestone Template DEFAULT (état courant) | 7 lignes : nom / Level / Closing Activity / types requis | 1 Initiating / PROJECT / INIT_TRANSITION_REQUEST / INIT_TRANSITION_REQUEST;INIT_SOURCE_SELECTION ; 2 Pre-Gate A / PROJECT / LAUNCH_PRE_GATE_A / LAUNCH_PRE_GATE_A ; 3 Gate A / PROJECT / LAUNCH_GATE_A / LAUNCH_GATE_A;LAUNCH_ECE;LAUNCH_BC;LAUNCH_MAM;LAUNCH_ECAR ; 4 Gate B / PROJECT / LAUNCH_GATE_B / LAUNCH_GATE_B ; 5 Gate C / TRANSITION / TAKEOVER_GCA / TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;TAKEOVER_PPAPIA ; 6 Post-Gate C - Transition Completed / TRANSITION / TAKEOVER_SAPPC / TAKEOVER_SAPPC ; 7 Post-Gate C - Project Closing / PROJECT / (aucune) / (aucun) | `tb_milestone_template_milestones` (template DEFAULT) ; états livrés successifs codés en dur dans `Dom_ESyncList.bas` (`DeliveredGateRow5/6/9`) | Gates d'approbation par défaut ; le Milestone 7 n'est jamais "Done" |
| C-IMP-48 | Milestones livrés avant la liste révisée (référence de migration) | 7 lignes | Initiating fermé par INIT_HANDOFF (requis : INIT_HANDOFF;INIT_SSRB;INIT_PN_LIST;INIT_ERF;INIT_RFQ;INIT_RFQ_ANALYSIS;INIT_SOURCE_SELECTION;INIT_WATS_PROJECT;INIT_SOURCING_CHECKLIST) ; Pre-Gate A (LAUNCH_PRE_GATE_A;PGA_PRELIM_IO;PGA_NHA;PGA_CHECKLIST;PGA_MEETING) ; Gate A (LAUNCH_GATE_A;LAUNCH_ECE;GA_QCE;GA_MAME;LAUNCH_BC;LAUNCH_MAM;GA_WRITEUP;LAUNCH_ECAR;GA_IPT_MEETING) ; Gate B fermé par GB_GATE_B (GB_GATE_B;GB_WBS_IO;GB_SUPPLIER_KICKOFF) ; Gate C fermé par TAKEOVER_GCA (31 codes, voir `DeliveredGateRow1`) ; Transition Completed fermé par TAKEOVER_TRANSITION_DONE (+ PGC_BUYER_CHECKLIST;TAKEOVER_SAPPC;TAKEOVER_POST_GC_PO;PGC_PRODUCTION_STORE;TAKEOVER_PN_COMPLETION) ; Project Closing (TAKEOVER_POST_GC_CLOSE;PGC_POST_MORTEM) | codé en dur (`Dom_ESyncList.bas`) | Sert à reconnaître un Milestone "encore livré" avant de le réviser |
| C-IMP-49 | Identité du format d'archive | texte, entier | `format` = "tracker-project-archive" ; `formatVersion` = 1 ; versions admises 1..100000 | codé en dur (`Dom_Archive.bas`) | |
| C-IMP-50 | Emplacement et nom d'une archive | chemin, gabarit | dossier `archive` à côté du classeur ; `<Project Number assaini>-<yyyy-mm-dd>.json` ; souche de 80 caractères au plus ; suffixes `-2`... jusqu'à 99 tentatives ; 200 000 000 octets au plus | codé en dur (`Dom_Archive.bas`, `Set_Archive.bas`) | Un générique devrait rendre l'emplacement configurable |
| C-IMP-51 | Seuil de filtrage de la liste d'archivage | entier | 15 candidats | codé en dur (`MAX_CHOICES`) | Au-delà, un filtre est demandé |
| C-IMP-52 | Tables emportées par une archive | liste | les 18 tables de R-IMP-84 | codé en dur (`Dat_Archive.bas`) | Périmètre "données d'un projet" |
| C-IMP-53 | Tables à suppression logique | liste | `tb_projects`, `tb_parts`, `tb_transition`, `tb_activities`, `tb_tasks` ; colonnes `Deleted On`, `Deleted By` | codé en dur (`Dom_Deleted.bas`) | |
| C-IMP-54 | Fenêtre d'un "même horodatage" de suppression | durée | 0,5 seconde | codé en dur (`SameStamp`) | Détermine ce qui revient ensemble |
| C-IMP-55 | Textes fixes de la suppression | textes | "restore it with Setup > Restore Deleted...", "Nothing is deleted." | codé en dur | |
| C-IMP-56 | Formats de fichier acceptés | extensions | imports WATS / ECE : `*.xls;*.xlsx;*.xlsm;*.xlsb` ; Tracker v1 : `.xlsm`, `.xlsb` ; archive : `*.json` | codé en dur | |
| C-IMP-57 | Import v1 : limites | entiers | 12 noms au plus par ligne de rapport ; tronçons de 240 caractères pour `Tracker_ScheduleFixedColumns` | codé en dur (`Set_Import.bas`) | |

## 4. Données

Tables lues ou écrites par ce sous-système (noms et colonnes tels qu'ils existent ; seules les colonnes utilisées ici sont listées).

| Table | Colonnes utilisées (type) | Clé / relations | Usage ici |
|---|---|---|---|
| `tb_projects` | `Project ID` (id), `Project Number` (texte, clé métier), `Project Name`, `Project Type`, `Business Unit`, `Department Number`, `Department Name`, `Project Start date (Handoff de WATS)` (date), `Project End Date` (date), `Project Status`, `Project Phase`, `GWT Gate Status`, `Budget Currency`, `Milestone Template`, `ECE Comments` (texte, un bloc par dossier ECE), `Deleted On`, `Deleted By` | clé `Project ID` ; apparié par `Project Number` normalisé | créé / complété par WATS ; cible de l'ECE ; archivé ; suppression logique |
| `tb_parts` | `Part ID`, `Part Number`, `PN Description`, `Status`, `Deleted On`, `Deleted By` | clé `Part ID` ; apparié par `Part Number` | créé / complété par WATS ; `PN Description` remplie par ECE si vide ; référentiel NON archivé |
| `tb_suppliers` | `Supplier ID`, `Supplier Number`, `Supplier Name`, `Status` | apparié par `Supplier Number` | créé / nom complété par WATS ; liste des devis |
| `tb_transition` (PN Level) | `Transition ID` (UUID), `Project ID`, `Project Number`, `Project Name` (copie), `Part ID`, `Part Number`, `PN current supplier code`, `PN Current supplier name`, `Actual Supplier ID`, `PN future Supplier code`, `PN future supplier name`, `Future Supplier ID`, `Substantiation Type`, `Status`, `Project Coordinator`, `MA name`, `PCE name`, `STO name`, `PN Comments`, `ECE QTY New HW` (nombre), `ECE QTY Old HW` (nombre), `ECE Change Request`, `ECE New PN Required`, `ECE Consumed Material Qty` (nombre), `ECE Comments`, `Deleted On`, `Deleted By` | clé `Transition ID` ; clé métier "PROJECT\|PART" | créé / complété par WATS ; colonnes "ECE ..." écrites par l'ECE |
| `tb_sourcing` | `Sourcing ID`, `Transition ID`, `Sourcing Role` (CURRENT / FUTURE), `Supplier Number`, `Supplier Name`, `Supplier ID`, `Currency`, `Unit Cost`, `NRE`, `Quote ID` | -> `tb_transition`, -> `tb_quotes` | 2 lignes créées avec un nouveau PN Level ; comparée au fichier WATS ; désignation d'un devis |
| `tb_assignments` | `Assignment ID`, `Project Number`, `Transition Key` ("PROJECT\|PART"), `Role Code`, `Employee ID`, `Employee Number`, `Is Primary`, `Comments` | -> `tb_employees` | TQE écrit par WATS |
| `tb_employees` | `Employee ID`, `Employee Number`, `First Name`, `Last Name` | | rapprochement du TQE |
| `tb_part_demand` | `Demand ID`, `Part ID`, `Year` (entier), `Quantity` (entier), `Source Type` | unique par (`Part ID`, `Year`) | volume annuel WATS |
| `tb_activities` | `Activity ID` (UUID), `Project Number`, `Part Number`, `Activity Type` (NOM du type), `Status`, `Start Date`, `Completed On`, `Forecasted Completion Date`, `Estimated Cost`, `Cost Source`, `Source Reference`, `Forecasted Total Cost`, `Currency`, `Source Type`, `Updated On`, `Deleted On`, `Deleted By` | clé métier (projet, part, nom du type) ; une seule activité vivante par clé | jalons WATS ; estimations ECE ; renommages eSync |
| `tb_tasks` | `Task ID`, `Activity ID`, `Title`, `Status`, `Completed On`, `Updated On`, `Deleted On`, `Deleted By` | -> `tb_activities` | fermées avec un jalon WATS ; suppression logique |
| `tb_activity_types` | `Activity Type Code`, `Activity Type Name`, `Level` (PROJECT / TRANSITION), `Is Active`, `Default Lead Time`, `Predecessors`, `Task Template`, `Sort Order`, `Stage`, `Default Expense Category` | clé `Activity Type Code` | cibles du mapping ECE ; catalogue révisé par les data updates eSync |
| `tb_ece` | `Project Number`, `Part Number` (vide = ligne projet), `ECE Category`, `ECE Type`, `Activity Type` (nom), `Work Category`, `Work Type`, `Hours` (nombre), `Cost per hour` (nombre), `Value` (nombre ou texte), `Source File`, `Imported On` (date-heure), `Activity ID`, `ECE Dossier`, `ECE Scope`, `Cost Category` | clé logique : dossier \| projet \| part \| colonne (catégorie + type) \| travail (catégorie + type) ; -> `tb_activities` par `Activity ID` | lignes d'estimation, une par (pièce ou projet, colonne, travail) |
| `tb_ece_activity_map` | `ECE Category`, `ECE Type`, `Activity Type Code` (vide = ne pas mapper) | clé (catégorie, type) | mémoire des mappings |
| `tb_external_refs` | `Reference ID` (UUID), `Reference Type Code`, `Project ID` XOR `Transition ID`, `Reference Number`, `Status`, `Approved On` (date), `Owner`, `Comments`, `Source Type` (MANUAL / ECE), `Created On`, `Updated On`, `Document Path` (relatif à la racine) | -> `tb_reference_types`, -> projet ou PN Level | documents ; trace d'un dossier ECE |
| `tb_reference_types` | `Reference Type Code`, `Reference Type Name`, `Form Number`, `Scope`, `Phase`, `Sort Order`, `Is Active` | clé `Reference Type Code` | types de documents |
| `tb_quotes` | `Quote ID`, `Transition ID`, `Supplier ID`, `Supplier Number`, `Quote Number`, `Received On` (date), `Expires On` (date), `Unit Price` (nombre), `NRE` (nombre), `Currency`, `Comments`, `Created On`, `Updated On`, `Document Path` | -> `tb_transition`, -> `tb_suppliers` | devis fournisseur |
| `tb_value_lists` | `List` (nom de liste), `Value`, `Sort Order`, `Is Active` | | listes PROJECT_TYPE, SUBSTANTIATION_TYPE |
| `tb_currencies` | `Currency` (code), `Rate`, `Updated On` | | validation de la devise d'un devis ; devise par défaut d'un projet |
| `tb_settings` | `Key`, `Value` | | `Tracker_DocumentRoot` ; réglages repris du v1 |
| `tb_phase_templates`, `tb_phase_template_items` | `Template ID`, `Template Name` ; `Item ID`, `Template ID`, `Activity Type Code`, `Task Titles`, `Lead Time`, `Predecessors`, `Substantiation Types`, `Sort Order` | item -> template, -> type | template eSync |
| `tb_project_stages` | `Stage ID`, `Stage Name` | | stages S02 / S03 / S06 révisés ; stage proposé pour un type créé depuis l'ECE |
| `tb_milestone_templates`, `tb_milestone_template_milestones` | `Template ID`, `Milestone Name`, `Level`, `Milestone Type Code` (Closing Activity), `Required Type Codes` | | template DEFAULT semé par WATS, révisé par les data updates |
| `tb_budget_entries` | `Activity Key` | | clé renommée par la data update 5 (aucun montant touché) |
| `tb_log` | journal | | rapports d'import, data updates |
| Tables d'archive | les 18 tables de R-IMP-84 | | lues à l'archivage, effacées, réinsérées à l'import |

Valeurs dérivées (non stockées ou recalculées) : coût d'une ligne ECE (R-IMP-44) ; `Estimated Cost` d'une activité = somme sur `tb_ece` (stockée, recalculée à chaque import) ; état d'un devis (R-IMP-65) ; marque Doc (R-IMP-62) ; statut de désignation d'un devis (R-IMP-68) ; liste des éléments restaurables (R-IMP-90).

Fichiers hors base : fichiers de documents sous la racine documentaire (`<racine>\<Project Number>\<code>\<fichier>`) ; archives JSON (`archive\<souche>-<date>.json`).

## 5. Points d'attention pour le portage

- **"eSync" n'est pas une synchronisation.** C'est le nom d'un Phase Template livré et d'une série de migrations de données. Dans l'application générique : un template d'exemple (contenu C-IMP-40 à C-IMP-43) et un mécanisme de migration de catalogue ; les data updates 1 à 9 ne sont utiles que pour reprendre des trackers existants.
- **Imports à format figé.** Les deux imports reconnaissent des mises en page d'entreprise précises (rapport WATS, gabarit ECE) par des libellés codés en dur. Le besoin métier générique est : (a) un import tabulaire avec mapping colonne -> champ, clés d'appariement, aperçu "créer / remplir / remplacer / effacer" et rapport ; (b) un import d'estimation de coûts à deux dimensions (pièces x activités, travaux x heures x taux) avec mapping mémorisé. Les libellés, mots-clés de catégorie, mots de ligne générale et cibles Information devraient devenir de la configuration.
- **Contournements propres à Excel, sans valeur métier** : détection des formules de total et des valeurs d'erreur, "Center Across Selection", cellules fusionnées, feuilles masquées, Protected View, désactivation des macros, lecture des valeurs en cache des liens, limite de 32 767 caractères par cellule, tronçons de 240 caractères des noms masqués, commit "à moitié écrit" qui interdit l'enregistrement, résultat de l'import v1 "commité mais non enregistré".
- **Atomicité.** L'import WATS n'est PAS une transaction unique (template DEFAULT, puis enregistrements, puis un commit par jalon) ; d'où les conseils d'import interrompu. Sur un serveur, une transaction unique supprime ces cas ; garder toutefois l'idempotence (réimporter le même fichier n'apporte que ce qui manque).
- **Non annulable.** Imports, archivage, import d'archive et suppression ne passent pas par Undo ; l'archivage et l'import d'archive vident l'historique. À décider explicitement dans le portage.
- **Hypothèse mono-utilisateur.** Aucun verrou ni contrôle de concurrence : le plan est calculé puis écrit en supposant que personne d'autre ne modifie les données entre l'aperçu et l'écriture ; les identifiants d'archive ne sont jamais renumérotés (refus si déjà pris) ; `Updated On` n'est pas utilisé comme contrôle optimiste. En multi-utilisateur il faudra verrouiller ou revalider le plan à l'écriture.
- **Clés métier par NOM.** `tb_activities."Activity Type"`, `tb_ece."Activity Type"` et `tb_budget_entries."Activity Key"` référencent le type par son nom, d'où la propagation des renommages (R-IMP-75) et des copies de noms (R-IMP-23). Un modèle relationnel par identifiant supprime ce besoin.
- **Dossier ECE = nom de fichier.** Renommer un fichier crée un nouveau dossier (d'où la question "Update / Additional estimate"). Un identifiant de version d'estimation explicite serait plus robuste ; conserver la notion d'estimations additionnelles qui s'additionnent.
- **Estimation contre budget.** L'ECE n'écrit jamais dans le budget : il fixe `Estimated Cost`, et `Forecasted Total Cost` ne suit que s'il n'a jamais été changé à la main. Cette règle "suit tant que non surchargé" est un vrai besoin métier à conserver.
- **Surprises relevées** : l'import WATS ne change jamais le supplier d'un PN Level existant (il avertit seulement) ; les lignes de sourcing et les activités du Phase Template ne sont créées qu'avec un PN Level NOUVEAU ; la demande annuelle est toujours rattachée à l'année de l'import ; les lignes de sourcing créées sont en USD quel que soit le projet ; un type de même nom peut exister aux deux niveaux (projet et PN Level) et est départagé par le niveau ; le dernier Milestone livré ("Post-Gate C - Project Closing") n'a volontairement aucune Closing Activity ; l'archivage efface RÉELLEMENT les données alors que tout le reste est en suppression logique ; la suppression d'un document ou d'un devis est définitive (pas de suppression logique) et ne supprime jamais le fichier.
- **Documents.** Le stockage repose sur un dossier OneDrive / SharePoint synchronisé et un chemin relatif à une ancre par poste : c'est un contournement de l'absence de serveur. Sur un serveur : stockage de fichiers côté serveur ; garder l'arborescence logique projet / type, le refus des exécutables, le non-écrasement (suffixe horodaté) et les états du lien.
- **Désaccords documentation / code** : devise d'un devis (le manuel dit "USD or CAD", le code accepte toute la liste des devises, vide = USD). Le manuel `07-sop-imports-documents.md` ne couvre ni eSync, ni l'archivage, ni les éléments supprimés, ni l'import v1 : ces parties viennent du code seul.
- **Aucun export tabulaire** (CSV / Excel) n'existe dans ce périmètre : les seules sorties sont l'archive JSON d'un projet, le bouton "Copy text" des rapports et fenêtres, et le journal.

## 6. Non couvert

Toutes les lectures "en entier" ont été faites sur des copies condensées des sources (lignes vides, déclarations `Dim`, gestion d'erreur et lignes `Else` / `End If` isolées retirées). Fichiers du périmètre NON lus intégralement (commentaires d'en-tête, constantes et messages seulement, ou lecture partielle) ; les règles ci-dessus qui en dépendent viennent de ces commentaires, des modules de règles `Dom_*` et du manuel :
- `src/domain/Dom_Json.bas` : non lu (analyseur / écrivain JSON ; seul son rôle est connu).
- `src/domain/Dom_EceInfo.bas`, `Dom_EceParts.bas`, `Dom_EceStored.bas` : commentaires, constantes et signatures lus ; corps des fonctions non lus (sauf `InformationTarget`).
- `src/features/imports/Imp_EceReader.bas`, `Imp_EcePlan.cls` (sauf `Normalize`, lu en entier), `Imp_EceCommit.bas`, `Imp_EceGeneral.bas`, `Imp_EceAmounts.bas`, `Imp_EceInfo.bas`, `Imp_EceInfoPlan.cls`, `Imp_EceParts.bas`, `Imp_EceStored.bas`, `Imp_Ece.bas`, `Imp_EceSource.bas`, `Imp_EceResult.cls`, `Imp_Common.bas`, `Imp_WatsResult.cls` : commentaires et constantes seulement.
- `src/features/imports/Imp_EceWizard.bas`, `Imp_EceScreens.bas`, `Imp_EceFile.cls`, `Imp_EceChoices.cls`, `Imp_WatsIndex.cls`, `Imp_WatsChange.cls`, `Imp_Ribbon.bas` : non lus (plomberie d'écrans et d'index) ; le comportement de l'assistant vient de `Dom_EceWizard.bas`, lu en entier.
- `src/features/imports/Imp_WatsReader.bas`, `Imp_Wats.bas`, `Imp_WatsChecks.bas`, `src/features/documents/Doc_Types.bas`, `Doc_Holders.bas` : lus en version condensée (déclarations et lignes vides retirées), non vérifiés ligne à ligne.
- `src/features/documents/Doc_Files.bas`, `Doc_Main.bas` : survolés (commentaires et messages).
- Messages exacts non relevés : textes de `Dom_Archive.DocumentProblem`, `ArchiveQuestion` / `ImportQuestion`, `Dom_Deleted.DeleteProjectQuestion` / `RestoreQuestion`, refus de `Doc_Rules` (`ReferenceProblem`, `QuoteProblem`, `AmountProblem`, `TypeDefinitionProblem`), refus d'ouverture par état de lien ; liste complète des 31 codes requis de l'ancien Milestone "Gate C".
- Dépendances hors périmètre vues seulement par leur en-tête ou un extrait : `src/data/Dat_Archive.bas`, `src/data/Dat_Deleted.bas`, `src/features/setup/Set_Restore.bas`, `Set_DataUpdates.bas` (seulement `Update1`), `src/domain/Dom_StartDate.bas`, `Dom_Forecast.bas`, `Set_GuideEce.bas` (point d'entrée de "Edit ECE...").
- Aucun test de `src/tests` n'a été consulté.
