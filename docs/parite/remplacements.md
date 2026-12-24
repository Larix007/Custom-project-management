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
| Compte rendu des refus plafonné à 5 textes (« ... and N more. ») | R-SMX-60 | Amélioré : la grille (`src/ui/kit/grid`, architecture § 9.1) regroupe les refus d'un geste par raison (« N cellules : raison ») sans plafond, dans un bandeau défilant ; les cellules acceptées sont écrites en une transaction. |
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
| Bouton Refresh, modèle périmé au moment d'un geste (redessin forcé puis « recommencez ») | F-SMX-03, R-SMX-15, R-SMX-16 | Amélioré : la vue « matrix » (`src/ui/views/matrix`) est recalculée à chaque changement de l'espace de travail ; il n'y a ni bouton Refresh ni modèle périmé. |
| Ordre des contrôles d'un geste propre à la feuille (lignes/colonnes entières, en-têtes, plafonds 2 000 / 50 000 cellules, listes plafonnées à 5 ou 10) | R-SMX-41, C-SMX-62..65, C-SMX-71 | Amélioré : plus de plafond ; un geste de la grille (saisie, collage, recopie, Delete) = un cas d'usage (`src/application/matrix`) = une entrée d'historique ; refus regroupés par motif. |
| Filtre automatique, noms des filtres perdus, opérateurs remis | F-SMX-18, R-SMX-40, C-SMX-75, C-SMX-76 | Amélioré : filtres de la grille générique tenus par identifiant de colonne dans l'état de la vue, filtre par état ou couleur ; rien n'est perdu à un recalcul. |
| Freeze Panes Here / Unfreeze, figeage par défaut au seuil de 0,5 fenêtre | F-SMX-19, R-SMX-39, C-SMX-60 | Colonnes clés figées à la livraison, total épinglé à droite ; le figeage choisi (menu d'en-tête) est gardé dans la vue enregistrée. |
| Double-clic qui ouvre le formulaire | F-SMX-30, R-SMX-90 | Amélioré : le double-clic édite sur place ; le formulaire adapté ou la création s'ouvre par le menu de cellule ou la touche d'ouverture, par la même règle (`openAction`). |
| Copies dénormalisées (nom de fournisseur, nom de projet) sur lesquelles l'affichage retombe, recopie du nom de projet renommé | R-SMX-33, R-SMX-59 | Valeurs lues à chaud par la référence : il n'y a pas de copie à tenir à jour (R-SMX-59 sans objet). |
| Formats numériques Excel, largeurs en caractères, tolérance du demi-cent | R-SMX-34, C-SMX-54, C-SMX-55 | Formats par genre de champ et formats régionaux de l'utilisateur ; largeurs redimensionnables gardées dans la vue ; montants en centimes entiers. |
| Validation des colonnes fixes par genre codé en dur, listes fermées de Dom_Rules | R-SMX-52, R-SMX-53 | Règle de champ partagée (formulaire, grille, collage, import) sur les champs et les listes du pack ; messages du moteur. |
| Charte des en-têtes (police, hauteurs de ligne, largeurs) | R-SMX-36, C-SMX-57..59 | Système de design de l'application ; les couleurs de famille et de stage restent des données du pack, modifiables par « Change Color… ». |
| Nom de classeur `Tracker_ScheduleToday` | R-SMX-38, C-SMX-61 | Horloge de l'application : couleurs d'échéance calculées à l'affichage. |
| Zone libre à droite de la table, sa marque, sa frontière, la troncature des types | F-SMX-39, R-SMX-13, R-SMX-93, C-SMX-77..79 | Notes de la vue (bouton Notes de la matrice), gardées avec la vue enregistrée ; aucun type n'est tronqué. |
| Menu View du ruban, ruban qui suit la cellule | R-SMX-84, R-SMX-91, C-SMX-74 | Barre de la vue (modes, Tasks, Stages, Columns…, Notes, Mass Update…, sélecteur de vues) ; menus de cellule et d'en-tête déclaratifs, évalués à l'ouverture, avec le motif des entrées grisées. |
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
| Fenêtre modale « Milestone Filters... » et réglage `Tracker_MilestoneProject` enregistré avec le classeur | F-PLN-41, C-PLN-52 | Compteurs cliquables au-dessus de la grille (le filtre Show, gardé par utilisateur ; re-cliquer revient à tout) et bascule « Ce projet / Tous les projets » de la vue, qui vit dans l'onglet du projet. |
| Couleurs RVB codées en dur des cellules State (Milestones) et des échéances (Agenda) | C-PLN-50, C-PLN-62 | Tons du thème clair/sombre de l'application, mêmes règles : retard en rouge, proche en ambre, fait en vert ; les lignes bloquées gardent le préfixe `[BLOCKED]`. |
| Liens de prédécesseurs non dessinés sur le Gantt (abandon Excel) | — | À reconsidérer. |
| « This tracker has no baseline tables yet », « no 'Postponed Until' column » | — | Migrations de schéma. |
| Question « This calculation cannot be undone » dans une boîte de message, écriture directe après le Oui, aperçu en texte | F-PLN-07, R-PLN-21 | Amélioré : fenêtre d'aperçu (ancre, chaque date ancienne -> nouvelle, lignes exclues et raison, notes, question) ; confirmer écrit les dates en UN geste de l'historique, annulable ; l'aperçu est refusé si une date a changé entre-temps. |
| Constantes codées en dur : modes de calcul, fin-à-début en jours calendaires, 15 passes, seuil critique à 0 jour | C-PLN-11, C-PLN-13, C-PLN-14, C-PLN-15 | Amélioré : options du pack (`features.planning`) modifiables dans l'application (commande « Options de planification ») ; le Tracker garde ses valeurs (jours calendaires exactement), un autre pack choisit une semaine ouvrée et ses jours chômés. |
| Version de baseline protégée par l'absence de commande Edit/Delete (une frappe dans la table restait possible, détectée après coup : Altered) | R-PLN-28 | Amélioré : règle du store, toute modification ou suppression d'une version ou de ses lignes est refusée quel que soit l'écran ; Intact / Altered reste calculé pour un fichier modifié hors de l'application. |
| Feuille « comparaison de baselines » générée dans le classeur, à relancer quand une version a disparu | F-PLN-15, C-PLN-23, C-PLN-24 | Remplacé : tableau de comparaison dans la fenêtre des versions (mêmes colonnes, même tri, même synthèse), recalculé à chaque lecture ; liste des versions dans le même ordre de colonnes. |
| Liens de prédécesseurs non dessinés sur le Gantt (abandon Excel) : reconsidéré | — | Amélioré : liens dessinés entre les barres (chemin critique en évidence), marges affichables, et lien créé en tirant de la poignée d'une barre vers une autre ligne (prédécesseur propre de l'élément, refus des boucles, un geste annulable). |
| Feuille Gantt Chart en lecture seule : « The Gantt chart is read-only: nothing typed here is saved… », reconstruction après une frappe | F-PLN-36 | Amélioré : déplacer ou redimensionner une barre (souris, ou Alt+flèches au clavier) passe par les cas d'usage de la planification, avec l'aperçu des dates qui suivent avant d'écrire ; un seul geste annulable. En espace en lecture seule, tout geste est refusé. |
| Axe du Gantt en colonnes de feuille (une colonne par semaine, mois, trimestre ou année ; coupure à 520 colonnes autour d'aujourd'hui ; bordure rouge sur la colonne d'aujourd'hui) | F-PLN-33, R-PLN-46 | Amélioré : axe continu en SVG virtualisé (lignes et temps), zoom fluide jour / semaine / mois / trimestre / année, Ctrl+molette, Ajuster, Aujourd'hui ; les règles de périodes de `Dom_GanttBar` restent portées et testées (`src/domain/gantt/axis.ts`) ; aucune coupure d'axe. |
| Fenêtre Gantt Settings imposée tant que `Tracker_GanttScope` est absent ; `Refresh` silencieux sans effet avant la première construction | R-PLN-52 | Amélioré : le diagramme se dessine sur les défauts du pack ; les réglages restent écrits dans les clés que le pack nomme (un geste), et l'état de la vue enregistrée (zoom, niveaux, filtres, colonnes, lignes repliées) prime. |
| Seuil « proche » de 14 jours codé en dur (`WARNING_DAYS`) | C-PLN-35 | Amélioré : valeur par défaut du pack, modifiable dans l'application (« Options du diagramme »), comme les couleurs, les symboles et le seuil « soon » des jalons. |
| Export du Gantt par copie de la feuille ou impression Excel | — | Export SVG et PNG du diagramme, feuille de style d'impression (PDF par le navigateur), tableau seul accessible (bascule « Tableau seul ») et export CSV / Excel du tableau. |

## 06 — Budget (BUD)

Source : `docs/tracker-v2/condenses/06-budget.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Feuille protégée par mot de passe, cellules « ouvertes » non bleues, colonne de clé masquée, lignes figées, largeurs, police, traits | C-BUD-44, C-BUD-45, C-BUD-48, C-BUD-59 | Composant grille avec éditabilité par cellule et infobulle / message au clic. |
| Plan Excel | C-BUD-49 | Arbre pliable. |
| Limite de 53 colonnes | R-BUD-64, C-BUD-28 | Défilement horizontal virtualisé : la vue Budget (pivot) n'a aucun plafond de colonnes (`maxColumns` sans limite) ; le plafond reste une option du moteur de grille pour qui veut un garde-fou. |
| Refresh Budget, fraîcheur du modèle, « out of date and has been redrawn », tables surveillées, repeinture partielle | F-BUD-02, R-BUD-79, C-BUD-51 | Store réactif : la vue Budget se recalcule à chaque version des données et à chaque changement de filtre, sans bouton Refresh ; en serveur, verrou optimiste. |
| Interception du collage et de la recopie | — | Gestionnaire de collage explicite avec aperçu. |
| Ruban et clic droit | R-BUD-94, R-BUD-95, C-BUD-52, C-BUD-53 | Barre d'actions et menu contextuel déclaratifs de la vue Budget : les mêmes lignes quelle que soit la cellule, chaque ligne indisponible grisée avec son motif ; le pack ajoute ses commandes par options. |
| Aucun geste du Budget sur la liste Undo (« This cannot be undone. ») | R-BUD-96 | Chaque geste du Budget (cellule, collage, effacement, Delete Line, mois de forecast, correction d'un mois clos) est une entrée d'historique annulable. |
| « Lecture seule » = classeur ouvert en lecture | — | Rôles et permissions. |
| « Une fois par session » (question PO, offre de clôture) | — | État de session navigateur. |
| Copie DERIVED à l'enregistrement pour Power BI | F-BUD-48 | Export ou vue matérialisée. |
| Compatibilité schéma < 17 | C-BUD-54 | Migration à l'import. |
| Clés composites en texte et repointage du journal | R-BUD-05, R-BUD-26 | Identifiants stables. |
| Code mort : allocation annuelle, spread du formulaire, total annuel | R-BUD-97, C-BUD-25 | Ne pas porter. |
| Couleurs RGB de la feuille Budget (primaire, texte, atténué, total, sous-groupe, crème, bleu, grille, jaune hors cible) | C-BUD-46 | Remplacé : la feuille de style de la vue Budget garde **ce que disent les couleurs**, dans les deux thèmes : sous-total crème (250,243,224 en clair), total et groupe gris, cellule qui prend un montant bleue, mois hors du total tapé jaune et gras (255,255,204 / 112,109,0 en clair) ; les autres teintes sont les jetons du thème. Jamais par la couleur seule : la grille dit pourquoi une cellule est verrouillée, la notice nomme les mois hors cible. |
| Formats de nombre Excel (« #,##0.00;[Red]-#,##0.00 », « mmm yyyy ») | C-BUD-47 | Amélioré : les montants de la grille suivent les **signes de nombre choisis par l'utilisateur** (séparateur de milliers, décimale) ; un montant négatif reste en rouge avec son signe ; les textes du pack (fenêtres, journal, commandes « #,##0.00 CUR »), les mois « Mar 2026 » et le facteur de conversion à 4 décimales gardent le format du Tracker. |
| Colonnes et largeurs en points des fenêtres de liste (Budget Entries, Forecast of the Cell, Project Events, Purchase Orders) | C-BUD-50 | Remplacé : les listes de la cellule et des entrées sont des tableaux dont les colonnes sont les dimensions du pack, le mois ou la période, le montant (et le spread pour un scénario calculé), à largeur automatique ; les commandes et les événements sont des vues de la grille partagée, dont chacun règle colonnes et largeurs. |
| Question « Open the Budget sheet to review them? » après l'enregistrement d'une commande | R-BUD-88 | Le rapport d'impact est dit après le geste qui a changé la commande (montant, statut, projet), même texte ; il ne propose plus d'ouvrir la feuille : l'onglet Budget du projet est à un clic, et le geste s'annule. |

## 07 — Écarts, valeur acquise, devises (VAR)

Source : `docs/tracker-v2/condenses/07-ecarts-valeur-acquise-devises.md`, § 5.

| Comportement Excel | Identifiants d'inventaire | Remplacement web |
|---|---|---|
| Feuille protégée par mot de passe ; saisie annulée par reconstruction | F-VAR-17 | Le rapport est dessiné sur la grille partagée **en lecture seule** : aucune cellule ne s'édite et sa lecture n'écrit rien (aucun geste dans l'historique) ; filtre, tri, copie et export restent offerts. Le message « read-only » et la reconstruction qui annulait la saisie n'ont plus d'objet. |
| Colonne cachée G portant `PO ID`, « MONTH\|yyyy-mm », projet | — | Identifiants et type de ligne dans le modèle de vue |
| Bouton Refresh Variance ; mémoire de session « ouvert tel quel », tampons de génération, reconstruction différée `OnTime` | F-VAR-02, R-VAR-44 | Le rapport est **recalculé à chaque lecture** depuis les données courantes et redessiné à chaque écriture du store (rien n'est stocké) : ni bouton de rafraîchissement, ni mémoire de session. |
| Notes de cellule pour les événements | F-VAR-12 | Le compteur « n events » du mois porte une **infobulle** (les événements du mois, le plus ancien d'abord, coupée à la longueur fixée par le pack) ; le double-clic ouvre le journal des événements filtré sur le mois. |
| Ruban, onglet de feuille, clic droit Excel | C-VAR-58 | Barre d'outils de la vue, commandes de la palette (`variance.open`, `variance.filters`, `variance.events`) et menu contextuel de la grille ; Compare Versions reste la commande du lot des versions, offerte depuis le rapport par l'option `links` du pack. |
| Écriture en bloc, unions de styles, couleurs RGB, police et tailles, volets figés, largeurs de colonnes, zone libre à droite, plancher de date 1900 | C-VAR-53, C-VAR-54, C-VAR-55 | CSS : les **tons du thème** (défavorable, alerte, atténué ; clair et sombre) remplacent les couleurs RGB, l'en-tête de la grille est collant, les largeurs suivent les titres, une feuille d'impression montre le rapport seul ; le reste est abandonné. |
| Fenêtres modales successives « redemandées » | F-VAR-20, F-VAR-21 | Formulaire avec validation en ligne |
| Arrondi « au pair » de `Round` contre demi-supérieur de `RoundCents` | — | Une règle d'arrondi unique et documentée, arithmétique décimale exacte |
| Type monétaire à 4 décimales | — | Entiers en centimes ou bibliothèque décimale |
| Réglages du classeur partagés par tous | — | Préférences par utilisateur ou par vue ; seuils et devises restent globaux |
| Lecture seule = un seul éditeur à la fois | — | Droits par rôle ; actions d'écriture masquées |
| Message « no currency table yet » et mise à jour de données n° 4 | F-VAR-19 | Migration de schéma au chargement |
| Projet du rapport choisi dans Variance Filters (réglage `Tracker_BudgetProject`) | C-VAR-01 | Le rapport est une vue **du projet ouvert** : son projet est celui de l'onglet, les filtres n'ont pas de champ Project. La version de baseline, elle, reste le réglage partagé avec le Budget. |
| Version de baseline inconnue annoncée par une boîte de message ; fenêtre des filtres redemandée après un refus | — | Un bandeau dans le rapport dit que la version active est montrée ; le refus d'un filtre s'affiche sous son champ, la fenêtre restant ouverte. |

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

## Annulation et historique (architecture § 8 bis A)

Décision : **pas d'option de pack « parité stricte »**. Le comportement amélioré est le comportement, dans le
pack Tracker comme dans le pack générique. Les règles du Tracker ci-dessous sont remplacées ; leurs lignes de
`matrice.csv` portent le statut `amélioré` et une note (posés par `node tools/parity.mjs set`).

| Règle du Tracker remplacée | Identifiants d'inventaire | Ce qui la remplace |
|---|---|---|
| Liste Undo de 10 gestes, en mémoire de session, vidée à la fermeture ou au changement de classeur | F-MAN-55, R-MAN-42, C-MAN-44, F-SMX-37, R-SMX-92, F-APP-09, R-APP-20, C-APP-10, F-DAT-21 | Historique **illimité par défaut**, enregistré avec l'espace de travail et retrouvé au rechargement. Un plafond se règle (`history.limit`) : les gestes les plus anciens sont alors compactés en un **point de contrôle** (combien de gestes, combien d'enregistrements, de quand à quand). |
| Pas de Redo | F-MAN-55, R-APP-23 | **Rétablir** (Ctrl+Y, Ctrl+Maj+Z), y compris après rechargement ; une annulation se rétablit depuis sa note ou depuis le panneau. |
| Tables jamais journalisées : `tb_settings`, `tb_schedule_views`, `tb_schedule_baselines`, `tb_schedule_baseline_dates` | R-DAT-31, C-DAT-68, C-APP-14, R-APP-20 | **Toute écriture est journalisée** : réglages, surcharges de configuration et de pack, champs personnalisés, valeurs de listes, vues, baselines. Seuls le journal (`tb_log`) et les métadonnées techniques (`tb_meta` : compteurs de version, registre d'amorçage) restent hors historique : aucun geste de l'utilisateur ne les écrit. |
| Non annulables : suppressions, restaurations, imports, Mass Update partiel, Update Line / Update All, Apply To Project, assistants, gestes du Budget (« This cannot be undone. ») | R-MAN-42, R-SMX-92, R-DAT-43, R-BUD-96, R-APP-20 | **Tout geste s'annule.** La suppression douce et sa restauration sont des entrées d'historique comme les autres (Restore Deleted reste offert). Les lots qui porteront les calculs de dates, les imports, les gabarits et le Budget journalisent leurs écritures par le même moteur ; un cas d'usage fait de plusieurs transactions est **une** entrée (groupe de gestes). Les confirmations « cannot be undone » citées par R-MAN-11, R-MAN-57, R-MAN-89, R-MAN-92, F-SCH-20, F-PLN-07, R-PLN-21, R-PLN-39, F-BUD-24, R-BUD-45, F-IMP-12, F-CFG-14 et R-CFG-41 disparaîtront avec ces lots : une note « Annuler » les remplace. |
| Un geste qui supprime physiquement des lignes casse le journal | R-DAT-31, R-APP-20 | Le retrait d'un enregistrement est journalisé (avant / après) et s'annule. |
| Amorçage et mises à jour de données (`data updates`) hors de tout historique | R-MAN-149, R-APP-20 | Journalisés comme **entrées de l'application** (« Données livrées », « Mise à jour du pack N ») : visibles dans le panneau, annulables depuis lui ; Ctrl+Z les enjambe et annule le dernier geste de l'utilisateur. |
| Import d'un classeur et changement de classeur : rien à annuler, la liste est vidée | R-MAN-42, R-APP-20 | Avant d'importer un fichier par-dessus l'espace de travail, d'en démarrer un autre ou d'en restaurer un, l'espace entier (historique compris) est mis de côté comme **point de restauration** ; la liste « Points de restauration » (panneau Historique, écran de premier lancement) le ramène, et la note de fin d'import offre « Annuler ». Nombre de points gardés : réglage `history.restorePoints`. |
| Annulation dans l'ordre inverse seulement | F-MAN-55, F-SMX-37, F-APP-09, R-APP-23 | Panneau **Historique** : « Annuler jusqu'ici » et « Revenir à ce point » (tout ce qui suit, en un pas atomique), « Annuler seulement ceci » (une entrée isolée, quand aucun geste postérieur n'a écrit les mêmes champs — sinon les gestes en conflit sont nommés et l'on propose de les annuler aussi), « Rétablir ». |
| Refus d'un Undo : le geste refusé quitte la liste | R-APP-24, R-APP-25 | Règle **conservée** pour Ctrl+Z (mêmes contrôles, mêmes messages). Depuis le panneau, un pas refusé ne change rien et l'entrée reste dans l'historique. |
| Une frappe = un geste | R-APP-21, R-SMX-92 | Les éditions rapides de la **même cellule** par le même utilisateur fusionnent en une entrée (fenêtre réglable, `history.coalesceSeconds`, 2 s par défaut ; 0 pour les garder séparées). |
| Ctrl+Z réservé aux feuilles Schedule, Undo d'Excel ailleurs | R-APP-26, C-APP-12, F-MAN-55 | Ctrl+Z, Ctrl+Y et Ctrl+Maj+Z **partout**, y compris dans une grille après validation d'une cellule ; seule une zone de texte en cours de frappe garde l'annulation du texte. |
| Libellés anglais figés des gestes | R-APP-22 | Libellés dans la langue du pack, 60 caractères au plus (C-APP-11 conservé) ; les libellés propres au Tracker (C-APP-13, C-SCH-52) viendront avec les commandes qui les portent. |
| Infobulle « Undo <label> » pour seule vue de l'historique | F-MAN-55, R-APP-22 | Panneau Historique (barre du haut, Ctrl+Maj+H) : qui, quand (relatif et exact), libellé, nombre d'enregistrements par entité, détail dépliable (enregistrement, champ, avant → après), filtres par entité, projet, utilisateur et texte. Après chaque écriture, une note avec « Annuler ». |

Seule exception admise : un geste qui **détruit une ressource externe** à l'espace de travail. Il n'y en a qu'un
aujourd'hui — effacer définitivement un point de restauration — et sa commande le dit et attend une
confirmation avant de s'exécuter (`Command.irreversible`).

## Vues enregistrées, préférences et configuration de l'espace (architecture § 8 bis D)

Les vues enregistrées du Schedule deviennent un mécanisme **générique** : toute grille (et, par un état opaque,
tout écran à venir : rapport, Gantt) a son menu des vues. Les règles du Tracker sont conservées, ses limites
dues au classeur sont levées ; les lignes de `matrice.csv` portent `amélioré`, `remplacé` ou `sans objet`.

| Règle ou limite du Tracker | Identifiants d'inventaire | Ce qui la remplace |
|---|---|---|
| Vues nommées des deux feuilles Schedule seulement, communes à toute l'équipe | F-SMX-14..17, C-SMX-16 | Vues de **chaque écran**, avec un propriétaire : **personnelles** ou **partagées** ; seul le propriétaire modifie, renomme, supprime ou partage sa vue, un autre la **duplique**. Retirer un profil rend ses vues partagées au profil courant. |
| Une vue ne garde ni filtre, ni tri, ni largeur | R-SMX-78 | La vue garde tout l'état de l'écran : ordre, largeur, masquage et épinglage des colonnes, tri, filtres, groupes, sous-totaux, lignes figées, densité. |
| Vue de départ : la dernière appliquée, par feuille, pour tout le classeur | C-SMX-14, C-SMX-15 | **Défaut personnel** par écran, sinon **défaut de l'équipe** (une vue partagée), sinon la vue livrée ; la vue affichée est gardée par écran et par profil sur le poste, hors historique. « Revenir à la vue livrée » efface le défaut personnel. |
| « Standard », jamais stockée ni modifiable ; nom obligatoire, 60 caractères, unique par feuille sans casse | R-SMX-76, R-SMX-77, C-SMX-17, C-SMX-18 | **Conservé** tel quel, par écran ; « Standard » est réservé dans les deux langues de l'interface. |
| Signe « \| » interdit dans un nom (séparateur de stockage) | C-SMX-19 | Sans objet : accepté. |
| Volets figés bornés à 0..16384 | C-SMX-20 | Lignes figées et colonnes épinglées de la grille, assainies quand une vue est appliquée. |
| « (modified) » dans la ligne d'information ; colonnes disparues ignorées et signalées en barre d'état | R-SMX-79, R-SMX-80 | Marque **(modifié)** dans le menu des vues ; note « Colonnes disparues ignorées : … » à l'application. La part propre au Schedule (mode, stages cachés) reste à faire avec ce lot. |
| Save View confirmé, refusé pour Standard ; Manage Views : une ligne pour Apply / Edit, au moins une pour Delete ; supprimer la vue active ramène à Standard ; lecture seule : appliquer seulement | F-SMX-15, R-SMX-82, R-SMX-83 | **Conservé** ; chaque geste sur une vue est écrit dans l'historique et s'annule. |
| Éditeur Value Lists en copie de travail validée au OK | F-CFG-11 | Écran Configuration > Listes de valeurs : chaque geste (ajout, libellé, couleur, rôles, activation, ordre) est écrit et annulable aussitôt ; R-CFG-15 et R-CFG-46 conservées (jamais de retrait ni de réécriture, au moins une valeur active, valeur portée toujours proposée). |
| Réglages du classeur partagés par tous, raccourcis figés | — | **Préférences par profil** (thème, densité, langue, formats de date et de nombre, premier jour de la semaine, page d'accueil, onglets d'un projet, favoris, raccourcis clavier avec détection des conflits, notes), chacune avec son défaut livré et « Rétablir le défaut ». Les réglages de l'espace restent communs. |
| Onglet de ruban Schedule, clic droit, activation des boutons selon la cellule active, libellés du ruban | F-SCH-01, F-SCH-02, R-SCH-79, C-SCH-50, C-SCH-51 | Registre de commandes et palette : `work.applyTemplate`, `work.levelChange`, `work.predecessors` ; chaque commande dit pourquoi elle est grisée (`enabled`) selon la sélection. |
| Menus Home > Data, fenêtres de liste (All Activities…), modification du projet ou de la pièce de la ligne, saisie d'un champ de PN Level dans la grille, champs figés du formulaire PN Level | F-SCH-03, F-SCH-04, F-SCH-06, F-SCH-29, C-SCH-38, C-SCH-41 | Pages, grilles et tiroir d'enregistrement génériques (colonnes, tri, filtres, dispositions de formulaire configurables) ; les règles du moteur `work` s'appliquent à chaque écriture, quel que soit l'écran. |
| Select Date… (calendrier posé sur la cellule) | F-SCH-19 | Champ date de la grille et du tiroir. |
| Reprise après l'échec d'un geste, avertissement en quittant un tracker dont des changements n'ont pas pu être enregistrés | R-SCH-51, R-SCH-93 | Transactions atomiques du store : un geste est écrit en entier ou pas du tout, en une entrée d'historique annulable ; il n'y a plus d'état partiel à reprendre. |
| Vues du Schedule qui refusent les calculs de dates (Comments, Lead Time, Forecasted Cost, Next Deadline) et le sélecteur de date | R-SCH-80, C-SCH-47 | Les calculs ne lisent plus ce que la cellule affiche : la commande juge l'activité de la cellule, quel que soit le mode, et l'aperçu nomme l'ancre, sa date et chaque date changée avant toute écriture. Update Line / Update All sont donc offerts dans tous les modes (menu de la cellule, palette) ; From Selected Date reste refusé hors d'une cellule d'activité. |
| Lignes masquées (filtre ou à la main) retirées de la saisie, du collage et de Delete, avec note « N hidden rows ignored » | R-SMX-61 | La grille n'affiche que les lignes gardées par ses filtres : saisie, collage, recopie et Suppr portent sur les lignes affichées, qui se suivent ; une ligne filtrée n'est jamais sous un bloc collé, il n'y a donc ni valeur abandonnée ni note. Mass Update compte et ignore les lignes masquées de sa sélection (R-SMX-69). |
| Milestones : filtre Project gardé dans un réglage (`Tracker_MilestoneProject`, fenêtre Milestone Filters...) | C-SMX-83, C-DAT-47 | La vue Milestones est un onglet de la page d'un projet : la bascule **This project / All** tient lieu de filtre Project (défaut : le projet de la page), sans réglage gardé ; la ligne d'information nomme le projet montré. La règle de comparaison par code (`rowOfProject`) reste portée et testée. |
| Budget : copie du forecast dans `tb_budget_entries` à chaque enregistrement du classeur (plan de copie, copie sautée, échec annoncé une fois par session), cache du forecast par horodatage des tables | R-DAT-71, R-DAT-75 | Le scénario calculé est lu **en direct** depuis les éléments de travail (mémoire invalidée à chaque écriture du store) : rien n'est copié à l'enregistrement. La copie matérialisée (Power BI, exports) est un **geste à la demande** (commande « Materialise the forecast »), une transaction annulable écrite en entier ou pas du tout : il n'y a ni copie sautée ni échec partiel à annoncer. |
| Budget : coût d'un classeur pas encore converti (schéma 17), mode de spread et allocation annuelle du formulaire d'entrée restés dans le code sans pouvoir être déclenchés | R-DAT-60, R-BUD-97, C-BUD-25, C-BUD-54 | Sans objet : l'application n'a qu'un schéma courant (les anciens classeurs passent par l'import, qui convertit avant d'écrire) et ne porte pas le code inatteignable ; le seul spread est celui de l'élément de travail (fenêtre Spread). |
| Budget : plafond d'arrondi d'un montant `Currency` (9e14), tolérances de comparaison (0.005 / 0.006) entre montants flottants | C-BUD-30, C-BUD-32 | Les montants sont des **centimes entiers** et les taux des décimaux exacts : deux montants se comparent exactement, sans tolérance ni débordement d'arrondi. La borne d'un montant tapé reste celle de la fenêtre Spread (C-BUD-31). |
| Budget : menu contextuel de la feuille et activation des boutons du ruban (classeur de données ouvert, ligne sous le curseur, modèle à jour) | R-BUD-94, R-BUD-95 | Chaque geste du budget est une **commande** (`budget.entry`, `budget.spread`, `budget.periods`, `budget.currencies`, `budget.orders.check`, `budget.materialize`) : son état activé / désactivé porte le motif en clair, la palette de commandes et les menus des vues la listent (le menu de la matrice est une liste de commandes du pack). Les entrées propres à la grille Budget s'ajoutent avec elle. |
| Devises : « Set as Default » non annulable, rebasage des taux arrondi à 10 décimales en flottant | R-VAR-56, C-VAR-13 | Le changement de devise par défaut est **un geste annulable** (réglage et taux rebasés dans la même transaction) ; les taux sont des décimaux exacts, rebasés à 10 décimales sans erreur binaire. |
| Budget : après Start Revision ou Update Draft, la feuille bascule sur la vue BASELINE (ALL pour un brouillon vide) ; les gestes Start / Update / Apply / Discard sont désactivés tant qu'une version choisie est affichée | F-BUD-32, F-BUD-34, F-BUD-38, R-BUD-80, R-BUD-81 | Remplacé : les révisions se mènent dans la fenêtre **Versions de la baseline** (`budget.versions`), indépendante de ce que la grille affiche : la vue ne change pas d'elle-même, le rapport du geste est montré, et la version choisie dans les filtres reste une simple consultation en lecture seule. Les refus de Dom_Baseline (un seul brouillon, approbateur requis, rien à appliquer) sont gardés à l'identique. |
| Budget : lignes de structure du brouillon de baseline dessinées dans la feuille (`#STRUCTURE`, une par activité comptée, par catégorie, PN Level et type de niveau projet), fusion des lignes jumelles à la frappe | R-PLN-38, R-BUD-82, C-PLN-27 | Remplacé : la grille montre les lignes que le brouillon tient et les prend à la frappe et au collage (tout ou rien) ; les lignes sans montant se saisissent dans l'**éditeur du brouillon** de la fenêtre des versions, qui liste chaque élément prévu et chaque ligne de niveau (catégorie, PN Level, type), avec « ajouter un mois ». Mêmes contrôles, même règle « un niveau par type et par mois », mêmes textes. |
| Budget : « this cannot be undone » dans les questions Update Draft et Discard Revision ; frappe du brouillon sans Undo | R-PLN-39, R-BUD-82, R-BUD-83 | Amélioré : chaque geste de révision (Start, Update, Apply, Discard, frappe ou collage du brouillon) est **une entrée d'historique annulable** ; les questions gardent le décompte LOST (montants tapés à la main et leur total) sans la mention d'irréversibilité. |
| Budget : un total tapé ne se corrige qu'en le retapant ; une ligne hors cible reste signalée jusque-là | F-BUD-31, R-BUD-51, R-BUD-61 | Amélioré : la liste **Ajustements des totaux** (`budget.adjustments`) montre chaque ajustement, son total tapé, le total d'aujourd'hui et sa dérive, avec « Recalculer » (un geste, la raison gardée) et « Tout recalculer » ; non utilisés, les montants restent ceux du Tracker au centime. La notice « ADJUSTMENT OFF TARGET » et les marques de cellule sont conservées (les colonnes d'année ne sont pas marquées : seul le mois l'est). |
| Budget : « Edit Adjustment... » du clic droit et « Open » d'une ligne Adjustment de la liste de la cellule | F-BUD-27, R-BUD-52 | Remplacé : double-clic sur le mois de la ligne ADJUSTMENT (même fenêtre, mêmes textes) et « Ouvrir » dans la liste des ajustements ; la liste de la cellule nomme l'ajustement mais n'ouvre pas cette fenêtre. |
| Budget : collage qui atteint une ligne Adjustment ou la ligne ADJUSTMENT, refusé en entier | R-BUD-60 | Un collage qui change un sous-total ou un total est refusé en entier, même texte. Les lignes d'ajustement ne se tapent pas (même texte à la frappe, double-clic = la fenêtre ou les faits de l'ajustement) : la grille les **saute** dans un collage et les compte dans son rapport, le reste du collage est écrit. |
| Budget : sous-total « périmé » détecté par un écart supérieur à 0.006 entre la cellule et les données relues, suivi d'un redessin | R-BUD-55, C-BUD-32 | Remplacé : la grille est réactive et les montants sont des centimes entiers ; le total montré est comparé **au centime** à celui que donnent les données, et le refus garde le texte exact du Tracker dans son pack. |
| Budget : ligne ADJUSTMENT d'un instantané de baseline et lignes masquées par Excel dans un collage du brouillon | R-PLN-38 | Sans objet pour les lignes masquées (la grille n'a pas de ligne masquée à la main) ; la ligne ADJUSTMENT d'une version se lit, elle ne se tape pas (même refus). |
