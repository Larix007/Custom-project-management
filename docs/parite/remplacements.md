# Remplacements des comportements propres à Excel

Ce que le Tracker v2 fait **à cause d'Excel** n'est pas porté tel quel : l'application le remplace par son
équivalent web (architecture § 8 et § 8 bis A). Ce fichier dit, pour chaque comportement, ce qui le remplace.

- Une entrée d'inventaire couverte par une ligne ci-dessous reçoit dans `matrice.csv` le statut `remplacé`
  (équivalent web), `amélioré` (limite d'Excel levée) ou `sans objet` (rien à porter), posé à la main par le lot
  qui livre le remplacement ; `tools/parity.mjs mark` ne modifie jamais ces trois statuts.
- Les identifiants sont ceux de `docs/tracker-v2/inventaire/` ; `R-DAT-28..30` désigne les entrées 28 à 30.
  « — » : le condensé ne cite aucune entrée pour ce comportement.
- Ce tableau est **amorcé** depuis les sections « 5. Propre à Excel » des condensés
  (`docs/tracker-v2/condenses/`). Il reprend leur texte ; il se complète à mesure que les lots décident
  (colonne « Remplacement web » à préciser quand le condensé dit « à trancher » ou « à reconsidérer »).

## 01 — Manuel utilisateur (MAN)

Source : `docs/tracker-v2/condenses/01-manuel-utilisateur.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Add-in + classeur, Rebuild Workbook / Interface, Verify Installation, Show/Hide Data Sheets, Development Mode | F-MAN-27..29 | Schéma interne + migrations ; diagnostic d'intégrité au plus |
| Ruban, onglets contextuels, clic droit, formulaires modaux, seconde instance | F-MAN-03, F-MAN-24, F-MAN-25 | Navigation, menus contextuels, panneaux non bloquants ; garder double-clic, frappe directe, collage, Delete, Alt+Enter |
| Refresh manuel par vue | F-MAN-02, R-MAN-02 | Recalcul réactif ; garder manuels Update Line / Update All |
| Free area | F-MAN-26, R-MAN-22 | Colonnes de notes personnelles ou champs personnalisés |
| Filtre Excel, Freeze Panes | — | Filtres mémorisés, colonnes figées |
| Ctrl+S, AutoSave désactivé, éditeur unique, copie avant migration | R-MAN-03, R-MAN-145 | Sauvegarde automatique locale puis concurrence par enregistrement côté serveur |
| Document Root SharePoint | R-MAN-132, R-MAN-184 | Abstraction de stockage des pièces jointes |
| Copie Power BI à la sauvegarde | F-MAN-111 | Export / API des données calculées |
| Log `%TEMP%`, Open Log, Timings | C-MAN-143 | Journal d'activité intégré |
| Import Tracker v1, data updates numérotées | R-MAN-149 | Mécanisme générique de pack versionné ; import v1 seulement si une migration est demandée |
| Limites de feuille : 1 500 lignes Gantt, colonnes omises, 255 caractères | — | Supprimer |

## 02 — Données et réglages (DAT)

Source : `docs/tracker-v2/condenses/02-donnees-et-reglages.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Classeur `.xlsx`, marqueur `Tracker_Data`, feuilles très cachées, liaison par en-tête | F-DAT-01, F-DAT-02, F-DAT-23, R-DAT-01, R-DAT-87 | Espace de données par équipe ; vue d'administration des données brutes ; export respectant le contrat. |
| Format `@`, dates en numéro de série, `_x000D_`, `Lead Time` vu comme date | R-DAT-02, R-DAT-88 | Codes en chaîne, dates ISO ; lectures tolérantes gardées pour l'import. |
| Garde de fraîcheur, état « à moitié écrit », écriture table par table | R-DAT-28..30 | Transactions atomiques. |
| Écrivain unique, co-éditeurs | R-DAT-25..27 | Local : un utilisateur ; serveur : verrou optimiste, invariants en contraintes. |
| Sauvegarde `_sauvegardes`, consigne de redémarrer Excel | F-DAT-04, R-DAT-21 | Point de reprise automatique avant migration destructive. |
| Traitements à l'enregistrement : Start Date, copie du forecast, nettoyage | R-DAT-34, R-DAT-71 | Calcul à l'écriture ; forme des lignes `DERIVED` gardée à l'export. |
| Lignes « vidées » du spread | R-DAT-77, R-DAT-78 | Suppression transactionnelle annulable. |
| Tolérance 0,5 s | C-DAT-67 | Identifiant de lot de suppression. |
| `tb_log` 500 lignes, `Tracker-log.txt` | F-DAT-22 | Journal applicatif. |
| Couleurs en entier RGB, `Tracker_DocumentRoot` à ancre `ONEDRIVE`/`PROFILE` | C-DAT-02, C-DAT-04..08 | Couleurs hex ; pièces jointes ou URL. |
| Reprise des feuilles de vues, « Home » | F-DAT-25, C-DAT-75 | Sans objet. |
| Nom d'utilisateur Office, heure locale | R-DAT-22 | Identité de compte, UTC. |
| `Tracker_ScheduleToday`, `Tracker_PredecessorsSeeded`, `Tracker_FormEngine` | C-DAT-17, C-DAT-18, C-DAT-51 | État technique interne ; clé retirée ignorée. |
| Clés naturelles, copies de noms, façade fournisseur | R-DAT-07, R-DAT-85, R-DAT-97 | Identifiants et jointures ; colonnes recalculées à l'export seulement. |

## 03 — Schedule : grille, vues, menus, saisie en place (SMX)

Source : `docs/tracker-v2/condenses/03-schedule-matrice-et-vues.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Détection de lignes/colonnes insérées, triées, écrasées ; saisie sur les en-têtes ; réparation des formats après collage | R-SMX-41, R-SMX-62 | Sans objet : grille contrôlée ; garder « collage = valeurs seules ». |
| Règle « cellule laissée telle quelle » | R-SMX-42 | Comparer valeur d'édition initiale/finale ; garder l'exception Lead Time. |
| Plafonds 2 000 / 50 000 cellules, 32 767 caractères, chunking d'adresses | — | Limites applicatives configurables ou supprimées. |
| Repère du jour par nom de classeur | R-SMX-38 | Date calculée à l'affichage + minuterie de minuit. |
| Zone libre glissante, frontière, troncature des types, report des redessins | R-SMX-13, R-SMX-93 | Notes/colonnes personnelles par ligne ou panneau ; défilement horizontal, donc plus de types coupés. |
| Note de coût portée par le format numérique, hauteur doublée | R-SMX-23 | Sous-libellé de cellule. |
| Filtre automatique réattaché par en-tête | R-SMX-40 | État de filtre lié à l'id de champ ; filtres par couleur → filtres par état. |
| Volets figés en ligne/colonne 0..16384 | R-SMX-39, R-SMX-78 | « colonnes épinglées » + en-tête collant. |
| Ruban, ids de contrôles, commandes Copy/Paste d'Excel | R-SMX-84, R-SMX-86 | Barre d'outils et menus web ; presse-papiers du navigateur. |
| Barre d'état, boîtes Oui/Non/Annuler | — | Toasts et dialogues modaux aux mêmes textes. |
| Patch de lignes et signature | R-SMX-15 | Rendu réactif ; garder « un rafraîchissement par geste ». |
| Réglages de classeur partagés | — | Préférences par utilisateur ou par espace (à trancher). |
| Couleurs BGR entières | — | Hexadécimal. |
| Bandes « centrées sur la sélection, jamais fusionnées » | — | En-têtes groupés natifs. |

## 04 — Schedule : logique métier (SCH)

Source : `docs/tracker-v2/condenses/04-schedule-metier.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Cellule active comme contexte, cache de grille, « select the cell again » | — | Chaque action porte l'identifiant de sa cible |
| Ruban contextuel, cache d'activation 0,5 s, `StatusBar` | — | Barre d'outils et menu contextuel pilotés par l'état ; notifications |
| Classeur en lecture seule, formulaires auto-verrouillés | — | Permissions, verrou optimiste, détection de conflit |
| Commit table par table, « Close WITHOUT saving » | R-SCH-50, R-SCH-51 | Transaction atomique, sauvegarde automatique |
| Dates en numéros de série, colonnes absentes d'un classeur non migré | — | Dates ISO, schéma versionné |
| Copie stockée de la Start Date et façade fournisseurs pour Power BI | R-SCH-29, R-SCH-46, R-SCH-119 | Champs calculés, exposés à l'export |
| `Next Milestone Date` stockée puis vidée | — | Champ calculé seulement |
| Listes multi-valeurs en texte (`;`, `\|`) | — | Tableaux et relations |
| Lignes de sourcing effacées puis réécrites, ordre implicite | — | Rang explicite ou indicateur « principal », mises à jour ciblées |
| Nom d'utilisateur Office comme auteur | — | Utilisateur authentifié |
| Undo en mémoire de session | — | Journal d'opérations inversables + audit |
| Identifiants `max + 1` | — | Séquence serveur |
| Mises à jour de données 8, 10 et conversion schéma 19 | R-SCH-30, R-SCH-48, R-SCH-61 | Étapes de l'importeur d'anciens classeurs |
| Vue PN Level Fields construite à l'exécution (formulaires `.frx` figés) | — | Formulaire dynamique généré depuis la configuration |
| Fonctions du guide Getting Started sans interface propre | — | Actions en masse sur les listes |

## 05 — Planification, baselines, Gantt, Milestones, Agenda (PLN)

Source : `docs/tracker-v2/condenses/05-planification-gantt-gates-agenda.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Vues construites à la première ouverture et figées jusqu'au Refresh, message « not redrawn by itself » | F-PLN-23, F-PLN-24, F-PLN-37, F-PLN-38, F-PLN-49, F-PLN-50, R-PLN-63 | Vues réactives recalculées à la lecture ; `Refresh` au plus comme action secondaire. |
| Protection par mot de passe, reconstruction pour défaire une frappe, remise de l'AutoFilter, volets figés, colonnes masquées de clés et `Shown Comment` | C-PLN-68 | Composants en lecture seule, état de filtre conservé, version de ligne pour la concurrence. |
| Plafond de 520 colonnes, seuil de 1500 lignes pour la baseline, limite de 500 cellules de commentaires, caches par génération | C-PLN-41, C-PLN-42, C-PLN-64 | Axe défilable et virtualisé. |
| Largeurs, polices, numéros de lignes de feuille | C-PLN-23, C-PLN-24, C-PLN-43, C-PLN-53, C-PLN-63 | Mise en page de l'application ; conserver ordre et libellés des colonnes. |
| Ruban, menus contextuels à sous-menus fixes, fenêtre de rapport « Copy text » | — | Barre d'actions, menu contextuel, panneau de détail copiable. |
| Héritage : migration de la cellule A5 de l'Agenda, ancien nom « Gates », libellé « Gate milestones » | — | Ne pas porter. |
| Liens de prédécesseurs non dessinés sur le Gantt (abandon Excel) | — | À reconsidérer. |
| « This tracker has no baseline tables yet », « no 'Postponed Until' column » | — | Migrations de schéma. |

## 06 — Budget (BUD)

Source : `docs/tracker-v2/condenses/06-budget.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Feuille protégée par mot de passe, cellules « ouvertes » non bleues, colonne de clé masquée, lignes figées, largeurs, police, traits | C-BUD-44, C-BUD-45, C-BUD-48, C-BUD-59 | Composant grille avec éditabilité par cellule et infobulle / message au clic. |
| Plan Excel | C-BUD-49 | Arbre pliable. |
| Limite de 53 colonnes | R-BUD-64 | Défilement horizontal virtualisé ; garder un garde-fou de performance. |
| Fraîcheur du modèle, « out of date and has been redrawn », tables surveillées, repeinture partielle | R-BUD-79, C-BUD-51 | Store réactif ; en serveur, verrou optimiste. |
| Interception du collage et de la recopie | — | Gestionnaire de collage explicite avec aperçu. |
| Ruban et clic droit | C-BUD-52, C-BUD-53 | Barre d'outils et menu contextuel web. |
| « Lecture seule » = classeur ouvert en lecture | — | Rôles et permissions. |
| « Une fois par session » (question PO, offre de clôture) | — | État de session navigateur. |
| Copie DERIVED à l'enregistrement pour Power BI | F-BUD-48 | Export ou vue matérialisée. |
| Compatibilité schéma < 17 | C-BUD-54 | Migration à l'import. |
| Clés composites en texte et repointage du journal | R-BUD-05, R-BUD-26 | Identifiants stables. |
| Code mort : allocation annuelle, spread du formulaire, total annuel | R-BUD-97, C-BUD-25 | Ne pas porter. |

## 07 — Écarts, valeur acquise, devises (VAR)

Source : `docs/tracker-v2/condenses/07-ecarts-valeur-acquise-devises.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Feuille protégée par mot de passe ; saisie annulée par reconstruction | F-VAR-17 | Vue non éditable par construction |
| Colonne cachée G portant `PO ID`, « MONTH\|yyyy-mm », projet | — | Identifiants et type de ligne dans le modèle de vue |
| Mémoire de session « ouvert tel quel », tampons de génération, reconstruction différée `OnTime` | R-VAR-44 | Recalcul réactif ou cache invalidé par versions de données |
| Notes de cellule pour les événements | F-VAR-12 | Infobulle ou panneau latéral |
| Ruban, onglet de feuille, clic droit Excel | — | Barre d'outils de vue, navigation, menu contextuel web |
| Écriture en bloc, unions de styles, volets figés, largeurs de colonnes, zone libre à droite, plancher de date 1900 | — | CSS, en-tête collant ; le reste est abandonné |
| Fenêtres modales successives « redemandées » | F-VAR-20, F-VAR-21 | Formulaire avec validation en ligne |
| Arrondi « au pair » de `Round` contre demi-supérieur de `RoundCents` | — | Une règle d'arrondi unique et documentée, arithmétique décimale exacte |
| Type monétaire à 4 décimales | — | Entiers en centimes ou bibliothèque décimale |
| Réglages du classeur partagés par tous | — | Préférences par utilisateur ou par vue ; seuils et devises restent globaux |
| Lecture seule = un seul éditeur à la fois | — | Droits par rôle ; actions d'écriture masquées |
| Message « no currency table yet » et mise à jour de données n° 4 | F-VAR-19 | Migration de schéma au chargement |

## 08 — Imports, documents, ECE, eSync, archives (IMP)

Source : `docs/tracker-v2/condenses/08-imports-documents-ece-esync.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Ouverture lecture seule, macros désactivées, Protected View, classeur déjà ouvert, valeurs en cache des liens | R-IMP-24 | Lecture d'un fichier téléversé par une bibliothèque xlsx côté navigateur. |
| Cellules fusionnées, "Center Across Selection", feuilles masquées, formules de total, valeurs d'erreur | R-IMP-26..28 | À conserver dans le parseur xlsx seulement si le gabarit ECE Excel reste la source ; sans valeur métier sinon. |
| Limite 32 767 caractères, tronçons de 240 caractères | — | Abandonner. |
| Commits multiples, "fermer sans enregistrer", "commité mais non enregistré" | R-IMP-21, R-IMP-94 | Transaction unique + sauvegarde automatique. |
| Racine OneDrive / SharePoint, ancres, registre | R-IMP-60 | Stockage local du navigateur ou dossier choisi, puis stockage serveur. |
| Dossier `archive` à côté du classeur | — | Téléchargement / téléversement JSON. |
| Clés par nom et copies de noms | R-IMP-23, R-IMP-75 | Références par identifiant ; la propagation disparaît. |
| Data updates 1..9 et import v1 | — | Utiles seulement comme importeur de reprise des trackers existants ; le pack livre directement l'état courant. |

## 09 — Référentiels et assistant de configuration (CFG)

Source : `docs/tracker-v2/condenses/09-referentiels-et-assistant-de-configuration.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Classeur de données + complément, feuilles masquées, nom caché `Tracker_Data`, New / Rebuild / Verify Workbook, nom `<stem>-Tracker.xlsx`, reconnaissance .xlsm = v1 | F-CFG-42, R-CFG-35, C-CFG-38 | Base locale initialisée par le pack, export/import de fichier, contrôle d'intégrité intégré. |
| Ruban et chemins de menus | — | Navigation et barre d'actions web. |
| Fenêtre non modale rattachée à un classeur, réessai de clic 2 s × 5, « autre tracker au premier plan », import terminé sur un autre tracker | R-CFG-37, R-CFG-45, C-CFG-49 | Panneau ou route de l'application, sans concurrence de commandes ; garder le contrôle « l'enregistrement sélectionné a disparu ». |
| Tailles en points | C-CFG-50 | Mise en page responsive. |
| « Close the tracker WITHOUT saving » après un commit raté | R-CFG-39 | Transaction atomique avec rollback. |
| Découpage des réglages en 10 morceaux, préfixe `Tracker_` | C-CFG-37 | Stockage JSON. |
| Booléens français, « Yes »/vide, entier RGB | C-CFG-56, R-CFG-34 | Types natifs et « #rrggbb » ; garder ces lectures uniquement dans l'import de données Tracker. |
| Réécriture de table entière au OK | R-CFG-15, R-CFG-27, R-CFG-28 | Écritures par ligne ou contrôle de version. |
| Développeur : `Tracker_Perf`, `Tracker_DeveloperMode`, lignes sans id réparées par UUID | R-CFG-22 | Journal de diagnostic ; ids garantis par le moteur. |
| Demo Workbook non enregistré | — | Espace de démonstration chargeable et jetable. |
| Refus de « 12,000 » | — | À conserver si la saisie libre de nombres subsiste. |

## 10 — Coquille, commandes et maintenance (APP)

Source : `docs/tracker-v2/condenses/10-coquille-commandes-et-maintenance.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Add-in + classeur séparés, reconnaissance par nom caché, attachement au classeur affiché | R-APP-01, R-APP-03 | Application unique ; un workspace actif par onglet. |
| AutoSave coupé, Ctrl+S seul moyen de persister, cache abandonné après sauvegarde | R-APP-04, R-APP-05 | Persistance transactionnelle par commande ; les dérivations « avant sauvegarde » se calculent à la validation. |
| Verrouillage des feuilles Schedule par mot de passe `schedule` | R-APP-06 | Droits par rôle côté serveur. |
| Chien de garde, récupération après reset VBA, Refresh Ribbon, garde écran/événements/calcul, redessin différé pendant un événement, onglets Excel masqués | F-APP-07, F-APP-26, F-APP-37, R-APP-19, R-APP-28, R-APP-29 | À supprimer ; rendu réactif. |
| App_Clip | F-APP-34 | Presse-papiers de grille natif, collage multiple garanti. |
| Ctrl+Z partagé avec l'Undo d'Excel | R-APP-26 | Un seul Undo applicatif, toutes vues. |
| Formules de mise en forme conditionnelle traduites, nom `Tracker_ScheduleToday` | R-APP-38 | Styles conditionnels calculés par le moteur. |
| Zone libre de cellules | F-APP-12 | Colonnes de notes par vue + export tableur ; formules libres : écart assumé. |
| Volets figés et filtre automatique | F-APP-13, F-APP-14 | Colonnes/lignes épinglées et filtres enregistrés par vue et utilisateur. |
| Feuilles de données très cachées, onglet Developer | F-APP-15, F-APP-16 | Vue « données brutes » réservée à l'administrateur. |
| Journal dans `%TEMP%`, `Tracker.version.txt` | R-APP-40, R-APP-62 | Journal en stockage local/serveur ; contrôle de version au chargement. |
| Sauvegarde = copie de fichier dans `_sauvegardes`, sans commande de restauration | R-APP-63 | Snapshot avant migration + export/import JSON complet avec restauration. |
| Reset par « Save As » | F-APP-20 | « dupliquer en gabarit vide » (nouveau workspace). |
| Fenêtres modales VBA, Backstage | F-APP-33, F-APP-38 | Dialogues responsives défilables ; menu d'application. |
| Livraison 17:00–09:00, SharePoint synchronisé, Power BI lisant les tables (ADR 0005 D4, D8, D9) | — | Exploitation serveur ; export tabulaire pour le reporting. |
