# Condensé 04 — Schedule, logique métier

Source : `inventaire/04-schedule-metier.md` (F-SCH-01..42, R-SCH-01..137, C-SCH-01..61). Périmètre : projets, PN Levels, activités, tâches, dates, dépendances, Phase Templates, sourcing, changement de niveau, Project Events.

## 1. Concepts et entités

| Concept Tracker | Attributs et relations clés | Concept générique |
|---|---|---|
| **Project** | numéro, nom, `Budget Currency` (verrouillée dès qu'il y a des écritures, R-SCH-14), `Phase Template` suivi, `Milestone Template`, dates début/fin (ancres), statut/phase/gate (R-SCH-13) | Conteneur racine (entité « ligne de niveau 1 ») |
| **Part** | numéro, description, demande annuelle | Entité de référentiel |
| **PN Level** (`tb_transition`) = Project × Part, unique, un supprimé garde sa place (R-SCH-109) | `Status`, `Substantiation Type`, équipe, `Priority`, ~23 champs métier tapés, 6 champs ECE en lecture, façade fournisseurs dérivée (R-SCH-110, 115, 119) | Sous-élément de projet (« ligne de niveau 2 ») de type configurable, lié à une entité de référentiel, avec champs personnalisés et un attribut discriminant (variante) |
| **Activity Type** (catalogue) | code immuable généré (R-SCH-04), nom unique, `Level` PROJECT/TRANSITION, `Stage`, `Sort Order`, actif, `Default Status`, `Default Lead Time`, `Task Template`, `Predecessors`, `Parallel With Previous`, défauts budgétaires, `Reference Type` (C-SCH-01) | Type de work item = colonne de la matrice + nœud du réseau de dépendances + porteur des défauts |
| **Activity** | une par (ligne, type), même supprimée (R-SCH-86, C-SCH-29) ; statut, `Forecasted Completion Date`, `Lead Time` (vide = suit le type), Start Date dérivée, `Completed On`, `Next follow-up`, coût/devise/catégorie/budget type/spread, `Predecessors` propres, justification d'annulation | Work item typé, cellule d'une matrice ligne × type, avec surcharges facultatives des défauts du type |
| **Task** | titre unique par activité, statut, `Forecast Date`, `Completed On`, commentaires (R-SCH-101) | Élément de checklist d'un work item |
| **Stage** | id `Snn`, nom, couleur, `On Transitions`, ordre (R-SCH-17, C-SCH-22) | Groupe coloré de types (phase) |
| **Sourcing line** | PN Level × rôle (CURRENT/FUTURE) × fournisseur, ordonnée, part %, coûts, devise, quote désignée (R-SCH-116..120) | Lien N-N typé par rôle entre sous-élément et référentiel, avec attributs, rang et part |
| **Quote** | par PN Level et fournisseur ; prix, NRE, devise, expiration | Document de référence avec validité |
| **Phase Template** + éléments | élément = type + tâches + lead time + prédécesseurs + variantes réservées (R-SCH-63..67) | Gabarit de création de work items, filtré par variante |
| **Milestone Template** + Milestones | niveau, Closing Activity, types requis (R-SCH-18, 19, C-SCH-23) | Jalon/gate dérivé de l'état de work items requis |
| **Value list** | valeur, ordre, actif (R-SCH-01..03, 84) | Liste de valeurs configurable |
| **Role / Assignment** | portée PROJECT/TRANSITION/BOTH (R-SCH-11, 47) | Rôle affectable par niveau |
| **Project Event** | date, mois de budget, pièce, catégorie, description (R-SCH-74..77) | Annotation datée rattachée au projet, sans effet sur les totaux |

Relations à corriger au portage : Activity → Type par le **nom** ; Type → Type par le **code** ; Activity → PN Level par numéro projet + numéro pièce (§4.7). Passer à des clés étrangères, garder les libellés.

## 2. Capacités que le moteur générique doit offrir

1. **Matrice ligne × type à deux niveaux** : une feuille par niveau, colonnes = types actifs du niveau dans l'ordre du catalogue, groupées par stage ; cellule = le work item unique de la clé. Paramétrable : niveaux, types, ordre, stages, contrainte d'unicité. (F-SCH-01..09, R-SCH-78, 82, C-SCH-06, 29)
2. **Actions contextuelles avec table d'activation** : même commande depuis barre, clic droit, autres vues (Gantt, Agenda, Budget) par identifiant ; grisage déclaratif selon l'état de la cible et le mode de vue ; lecture seule. (F-SCH-02, 07, R-SCH-79, 80, C-SCH-47, 50, 51)
3. **Formulaires création/modification** : champs verrouillés en édition, validation ordonnée avec liste d'erreurs, saisie conservée après refus, recalcul en direct de champs liés, questions de confirmation intermédiaires. (F-SCH-12..15, R-SCH-94..98)
4. **Édition en place dans la grille** de champs du sous-élément et de ses liens, avec les mêmes validations que le formulaire. (F-SCH-29, 32, R-SCH-110)
5. **Listes maître avec gestes** Add/Edit/Remove/Open, sélection simple ou multiple, relecture après chaque geste, colonnes dérivées. (F-SCH-06, 16, 26, 30, R-SCH-114, C-SCH-41)
6. **Workflow de statuts** : statuts, sous-ensemble « fermant », statut de réouverture, statut par défaut par type, effets (dates automatiques, cascade vers la checklist, champs de justification avec auteur/date). (F-SCH-10, R-SCH-81, 88..90, 102, C-SCH-02..05)
7. **Suppression douce + restauration** avec cascade sous un horodatage commun, calcul d'impact chiffré avant confirmation, clés supprimées toujours « prises », suppression multiple qui ne s'arrête pas au premier échec et rend la liste des échecs ; garde « requis par un jalon ». (F-SCH-11, 27, R-SCH-83, 91, 92, 105, 113, C-SCH-61)
8. **Undo par geste nommé** (un commit = une entrée), avec gestes explicitement non annulables. (F-SCH-01, 22, 26, 28, 33, C-SCH-52)
9. **Checklists** semées depuis un gabarit du type ou de l'élément ; échéance suivante calculée. (F-SCH-16..18, R-SCH-09, 101..105)
10. **Héritage « vide = suit le type »** pour lead time, prédécesseurs, catégorie, budget type, spread, devise : surcharge stockée seulement si différente. (R-SCH-24, 67, 71, 97, 98)
11. **Réseau de dépendances** par type avec surcharges par work item et par élément de gabarit, détection de boucles, visualiseur en lecture seule (source de chaque lien, prédécesseur déterminant, float, critique). (F-SCH-34, R-SCH-05, 06, 32..42, 122..125, C-SCH-27, 28)
12. **Recalcul de dates en cascade avec aperçu** : 3 modes × 2 portées, diff ancien → nouveau, comptes par niveau, confirmation, journal. (F-SCH-19..23, R-SCH-106..108, C-SCH-46)
13. **Assistant de création en lot** en 3 étapes (cibles, types + valeurs communes, revue éditable avec verdicts), commit unique, tout-ou-rien si un refus subsiste. (F-SCH-35..37, R-SCH-126..131, C-SCH-42..44)
14. **Gabarits appliqués** : à la demande et automatiquement à la création d'un sous-élément ; n'ajoutent que ce qui manque ; rapport. (F-SCH-38, R-SCH-63..73, 112, 132..135, C-SCH-25)
15. **Opérations en masse** sur une sélection (lead time par types, variante, liens par rôle, création rapide, ancre de dates) : planifier tout, vérifier tout, puis écrire ; mode « plan seulement » ; ne réécrire que ce qui change. (F-SCH-22, 23, 28, 33, 40, R-SCH-107, 108, 121, 137)
16. **Liens N-N ordonnés avec rôle et part** entre sous-élément et référentiel, éditables ligne par ligne (écriture immédiate) ou en bloc dans le formulaire parent (écriture au Save), champs « principal » dérivés. (F-SCH-30..33, R-SCH-43..46, 116..121)
17. **Champs personnalisés par type d'entité** : groupes, disposition, types (texte, date, entier ≥ 0), trois modes tapé / miroir / lecture seule calculée avec infobulle de provenance. (F-SCH-39, R-SCH-136, C-SCH-38..40)
18. **Listes de valeurs** : désactiver au lieu de supprimer, comparaison par clé normalisée, valeur en place conservée même inactive, dernière valeur active non désactivable. (R-SCH-01..03, 84, 111, C-SCH-16..18)
19. **Référentiels ordonnés** : monter/descendre, tri par clé d'ordre, identifiants lisibles séquentiels jamais réattribués, noms uniques. (R-SCH-17, 18, 20, 38, 64, C-SCH-24)
20. **Changement structurel d'un type** (niveau) avec question à 4 issues, conversion des données et rapport par projet. (F-SCH-41, R-SCH-52..60, C-SCH-53)
21. **Journal d'annotations** par projet, filtrable par mois, indicateur dans les vues mensuelles. (F-SCH-42, R-SCH-74..77, C-SCH-55)
22. **Lecture tolérante des saisies** : dates, nombres, numéros (casse, espaces, zéros de tête). (R-SCH-10, 21, 22, 83, 85)
23. **Transactions atomiques et reprise** : un geste = un commit ; en cas d'échec, annulation et réaffichage de l'état réel. (R-SCH-93, R-SCH-51)

## 3. Algorithmes à coder

- **Clé de valeur et résolution de liste** — majuscules, sans espaces/`-`/`_` ; restitue l'orthographe de la liste ; liste fermée : vide → première valeur, inconnu → refus. R-SCH-01..03, 84.
- **Code de type depuis le nom** — majuscules, désaccentuation Latin-1, `[0-9A-Z]` seuls, autres suites → `_`, ≤ 30 caractères, vide → `TYPE`, préfixe `CUSTOM_` gardé par `TYPE_`, unicité `_2`, `_3` ; jamais recalculé. R-SCH-04, C-SCH-07.
- **Normalisation et validation de prédécesseurs** — séparateurs `;` ou `,`, dédoublonnage ; refus dans l'ordre : auto-référence, code inconnu, boucle (DFS, chemin « A -> B -> A » + conseil). R-SCH-05, 06.
- **Réseau d'une ligne** — nœuds = types dans l'ordre des colonnes ; prédécesseurs propres du work item, sinon ceux du type ; repli si aucun type n'a de lien : chaîne des colonnes avec groupes `Parallel With Previous` ; une étape de projet dans un PN Level hérite du texte propre de la ligne projet ; tri de Kahn stable. R-SCH-32..35.
- **Boucle des prédécesseurs propres** — sur le réseau réel de la ligne, puis sur chaque PN Level héritier ; variante groupée (gabarit) : refuser la dernière proposition bouclante, itérer, réessayer les refusées. R-SCH-36, 37, 69, 134.
- **Prédécesseurs d'un élément de gabarit** — vérifiés pour chaque variante de PN Level atteinte (par Substantiation Type, plus « sans type »). R-SCH-68.
- **Représentant d'un type et dates effectives** — ouvert > Completed (la plus tardive) > Cancelled ; date lue = `Completed On` si fermé, sinon fin prévue ; deux ouverts → ligne refusée ; entre niveaux : le PN Level lit la ligne projet, la ligne projet le plus tardif des PN Levels ; date Completed « tenue » ; nœud non planifié traversant ; prédécesseur déterminant = le plus tardif. R-SCH-41, 122, 123.
- **« Follows F »** — F = premier nœud porté par la ligne projet (sinon par la ligne) ; tout work item ouvert sans prédécesseur suit F, sauf F et ses ancêtres. R-SCH-40, 124.
- **Source des liens** — `Own` / `Project step` / `Type` / `Column order` / `Follows F` ; successeurs par réseau inversé ; float et critique. R-SCH-39, 42, 125.
- **CPM : recalcul des fins prévues** — From Selected / First / Last Date, pour un projet (deux niveaux) ou tous ; n'écrit que la fin prévue ; produit diff, lignes non calculées, floats, chemin critique. **Détail non inventorié ici** (`Dom_Cpm*`). R-SCH-106, F-SCH-20, 21.
- **Ancre de dates** — date écrite sur chaque activité ouverte du type (lead time non ajusté) puis calcul ; sinon départ d'une étape Completed datée, non écrite. R-SCH-108.
- **Start Date dérivée** — `début = fin − lead time effectif` (propre, sinon type, sinon 0), jours calendaires sans +1 ; fermée ou supprimée : valeur portée ; ouverte sans fin : valeur portée conservée. R-SCH-24, 28, 29.
- **Arbitrage début / fin / lead time (« G2 »)** — décidé à l'enregistrement par rapport aux valeurs d'ouverture (champ « donné », fin « fixe ») ; cinq cas, refus si les trois se contredisent ; lead time laissé vide s'il égale le défaut ; même fonction en direct et pour le lot. R-SCH-25..27, 130, F-SCH-14.
- **Fin saisie seule** — lead time := nouvelle fin − début affiché, 0 si fin avant début, cas « rien ne change » énumérés ; rouvre une activité fermée en `IN PROGRESS` en gardant `Completed On`. R-SCH-26, 90.
- **Transition de statut** — `Completed On` = aujourd'hui si vide ; à la fermeture : figer la Start Date, fermer les tâches ; hors `CANCELLED` : effacer la justification ; justification changée → auteur + date. R-SCH-88, 89, 102.
- **Conditions de création et valeurs initiales d'une activité** — six contrôles ordonnés, défauts du type, tâches semées. R-SCH-86, 87, 103.
- **Prochaine échéance** — min des `Forecast Date` des tâches vivantes non fermées. R-SCH-104.
- **Parsing de dates** — ISO, numéro de série, jour d'abord, fenêtre 1930-2029, jamais de report ; plancher 2000-01-01 en grille ; variante stricte pour les imports. R-SCH-21, 22.
- **Calendrier** — semaines ISO, `AddWorkdays`, `WorkdaysBetween` (lundi-vendredi, sans fériés), `AddMonths` bornée à la fin du mois. R-SCH-23.
- **Parsing de nombres** — point ou virgule, espaces de milliers, `$`, détection d'ambiguïté (`1,250`). R-SCH-85.
- **Parts multi-source d'un rôle** — doublon refusé ; un fournisseur : pas de part ; plusieurs : part obligatoire 0..100, somme 100 ± 0,001. R-SCH-43.
- **Réécriture d'un rôle en masse** — fournisseur gardé : toutes ses lignes ; sortant : ligne effacée ; part selon le nombre de lignes ; inactif nouveau refusé ; ordre final. R-SCH-44, 121.
- **Validation d'une ligne de sourcing** — neuf contrôles ordonnés. R-SCH-116, 117.
- **Champs « principal » dérivés (façade)** — première ligne CURRENT et FUTURE ; montants seulement si devise USD ou vide. R-SCH-15, 119.
- **État de la quote désignée** — `Missing` / `No expiry` / `Expired` / `Valid` / `Changed` / `Expired, changed` ; écart ≥ 0,005 ; copie prix, NRE, devise au choix. R-SCH-120, F-SCH-31.
- **Détection de changement des lignes** — comparaison champ par champ, texte normalisé ou numérique. R-SCH-45.
- **Plan d'application d'un Phase Template** — par élément : ignoré / inactif / projet / chaque PN Level dont la variante est admise ; existant intouché ; rapport et notes « en attente ». R-SCH-70..72, 132, 133, 135.
- **Recouvrement de variantes** — un type une fois par ensemble de Substantiation Types non recouvrants (vide recouvre tout). R-SCH-65, 66.
- **Assistant de lot** — construction, fusion des brouillons après Back/Next, verdict ordonné, résolution des dates, création. R-SCH-126..131.
- **Fusion PN Levels → Project** — statut fusionné par priorité, dates min/max, commentaires agrégés, tâches déplacées, coût additionné si homogène ; refus par projet. R-SCH-55.
- **Répartition Project → PN Levels** — copie sur chaque PN Level ouvert, parts égales exactes au centime, tâches au premier ; refus par projet. R-SCH-56.
- **Coupe du passé** — forecast des mois passés laissé sur l'ancienne activité, fermée et annotée ; reste converti ; trois totaux vérifiés au centime, sinon retour arrière du projet. R-SCH-57, 58.
- **Gardes de restauration et d'import hors niveau** — R-SCH-59, 60.
- **Avertissements de suppression** — impact chiffré d'un PN Level, avertissement budget. R-SCH-62, 92, 113.
- **Garde de rétrécissement de portée d'un rôle** — R-SCH-47.
- **Verrou de devise du projet** — compte des écritures BASELINE, ACTUAL et FORECAST d'ajustement. R-SCH-14.
- **Devise à écrire, écart à l'estimé, ventilation ECE, spread manuel** — R-SCH-97, 99, 100 (budget détaillé ailleurs).
- **Project Events** — validation, tri, choix de mois (−36 à +24), indicateur mensuel. R-SCH-74..77.
- **Identifiants séquentiels et noms libres** — `max + 1`, « nom (2) ». R-SCH-17, 18, 63.
- **Lead time en masse et variante en masse** — R-SCH-107, 137.
- **Migrations** (conversion des Start Dates, mises à jour 8 et 10, règles WATS sur dates et fournisseurs) — dans l'importeur. R-SCH-30, 31, 48..50, 61.

## 4. Dimensions de configuration

- **Types de work item** : tous les attributs de C-SCH-01. Le Tracker en livre 76 ; **contenu non listé dans cet inventaire** (`Set_Catalog`).
- **Niveaux** : `PROJECT`, `TRANSITION` (libellé « PN Level ») — C-SCH-06.
- **Statuts** : 5 (`OPEN`, `IN PROGRESS`, `BLOCKED`, `COMPLETED`, `CANCELLED`) ; fermants = les 2 derniers ; réouverture = `IN PROGRESS` ; alias lus `COMPLETE`, `CANCELED` — C-SCH-02..05.
- **Vocabulaires du projet** : 4 statuts, 6 phases, 4 statuts de gate — C-SCH-19..21.
- **Stages** : 5 livrés avec couleur et drapeau « sur les PN Levels » (S01 Sourcing Strategy, S02 Project Launch, S04 Development…) — C-SCH-22.
- **Listes de valeurs** : `PROJECT_TYPE` 12 valeurs (TRANSFER, RESOURCING, INSOURCING…) — C-SCH-16 ; `SUBSTANTIATION_TYPE` 8 valeurs (CR, CRAM, MD-CRAM…) — C-SCH-17 ; règle de liste — C-SCH-18.
- **Milestone Template** par défaut : 7 Milestones (Initiating, Gate A, Gate C…) avec type de clôture et types requis — C-SCH-23.
- **Phase Templates** : « eSync » ; éléments créés par l'utilisateur — C-SCH-25. Checklists historiques de 10 types (`LAUNCH_GATE_A` 12 titres, `LAUNCH_ECAR` 6, `TAKEOVER_GCA` 4…) — C-SCH-26.
- **Dépendances** : type de lien fin → début sans délai, lead time en jours calendaires, réseau de repli, libellés des sources — C-SCH-13, 27, 28.
- **Calendrier et saisie** : semaine ISO, lundi-vendredi sans fériés ; plancher 2000-01-01 ; pivot d'année 30 ; lead time ≥ 0, 9 chiffres, plafond 36500 — C-SCH-09..12.
- **Rôles de lien** : `CURRENT`, `FUTURE` ; défauts de ligne (CURRENT, USD) ; bornes ; 7 états de quote ; 14 champs de façade — C-SCH-30..36.
- **Champs personnalisés du sous-élément** : 12 champs General (C-SCH-38) ; vue en 4 colonnes et 10 groupes, environ 45 champs avec mode tapé/miroir/lecture (C-SCH-39) ; 6 champs ECE (C-SCH-40).
- **Budget d'un work item** : 7 Expense Categories (non listées ici), `MANAGED`/`CAPITAL`, spread `Start`/`End`/`Even`/`Manual`, 4 catégories ECE, devise par défaut `USD` — C-SCH-37, 58, 59.
- **Portées de rôle** et statut Active/Inactive — C-SCH-56, 57.
- **Tolérances et limites** : 0,001 ; 0,005 ; 50 erreurs ; 60 lignes ; 30000 caractères ; 5 lieux ; 8 pièces ; description 4000 ; −36/+24 mois — C-SCH-32, 44, 45, 55.
- **Modes de vue** bloquant les gestes de dates, mode Tasks, projet du Budget — C-SCH-47..49.
- **Table d'activation des commandes**, libellés de menus, gestes Undo, verdicts du lot, colonnes des listes, textes d'absence, séparateurs, préfixes d'identifiants, messages — C-SCH-08, 15, 24, 41, 42, 50..53, 60.
- **Politique de suppression par entité** (douce, ou réelle pour les lignes de sourcing) — C-SCH-61.

## 5. Propre à Excel

| Comportement Excel | Remplacement web |
|---|---|
| Cellule active comme contexte, cache de grille, « select the cell again » | Chaque action porte l'identifiant de sa cible |
| Ruban contextuel, cache d'activation 0,5 s, `StatusBar` | Barre d'outils et menu contextuel pilotés par l'état ; notifications |
| Classeur en lecture seule, formulaires auto-verrouillés | Permissions, verrou optimiste, détection de conflit |
| Commit table par table, « Close WITHOUT saving », R-SCH-50, 51 | Transaction atomique, sauvegarde automatique |
| Dates en numéros de série, colonnes absentes d'un classeur non migré | Dates ISO, schéma versionné |
| Copie stockée de la Start Date et façade fournisseurs pour Power BI (R-SCH-29, 46, 119) | Champs calculés, exposés à l'export |
| `Next Milestone Date` stockée puis vidée | Champ calculé seulement |
| Listes multi-valeurs en texte (`;`, `\|`) | Tableaux et relations |
| Lignes de sourcing effacées puis réécrites, ordre implicite | Rang explicite ou indicateur « principal », mises à jour ciblées |
| Nom d'utilisateur Office comme auteur | Utilisateur authentifié |
| Undo en mémoire de session | Journal d'opérations inversables + audit |
| Identifiants `max + 1` | Séquence serveur |
| Mises à jour de données 8, 10 et conversion schéma 19 (R-SCH-30, 48, 61) | Étapes de l'importeur d'anciens classeurs |
| Vue PN Level Fields construite à l'exécution (formulaires `.frx` figés) | Formulaire dynamique généré depuis la configuration |
| Fonctions du guide Getting Started sans interface propre | Actions en masse sur les listes |

## 6. Risques et points durs

1. **Calcul des dates non inventorié** : `Dom_Cpm*` (ancres, groupes, niveaux, float, chemin critique, texte de la question) n'est pas dans ce fichier ; les règles R-SCH-41, 122..125 n'en donnent que la lecture. À chercher dans l'inventaire du sous-système de calcul.
2. **Dépendances entre deux niveaux** (étape de projet nœud de chaque PN Level, ligne projet datée par le PN Level le plus tardif, dates « tenues », nœuds traversants, « Follows F ») : aucun modèle hiérarchique standard ne l'exprime.
3. **Changement de niveau d'un type** (R-SCH-52..60) : fusion, répartition, coupe du passé, retour arrière par projet ; état « gardé » détecté par le **texte des Comments** — à remplacer par un drapeau, en restant importable.
4. **Arbitrage G2** : dépend des valeurs d'ouverture et de ce que le code a affiché ; fonction pure à partager entre formulaire, grille, Mass Update, Select Date et lot.
5. **« Vide = suit le type »**, y compris « ne pas écrire si égal au défaut » : valeur effective et valeur stockée restent distinctes.
6. **Références par nom ou numéro** ; clé d'activité composée servant aussi au budget et à l'ECE ; unicité incluant les supprimés.
7. **Boucles de prédécesseurs** vérifiées à quatre endroits avec des réseaux différents (catalogue, propres, éléments de gabarit par variante, application groupée) : R-SCH-06, 36, 37, 68, 69, 134.
8. **Effets non évidents** : une date de fin rouvre une activité fermée ; rien ne rouvre les tâches ; le statut d'un PN Level ne cascade pas mais l'exclut des gabarits ; définir la variante en masse ne ré-applique pas le gabarit ; le lot ne crée que des activités de niveau PN Level ; Undo retiré quand un gabarit crée des activités.
9. **Multi-devise sans conversion** : façade en USD seulement, coût du lot verrouillé si plusieurs devises, fusion refusée si devises différentes, devise du projet verrouillée.
10. **Non couvert par l'inventaire** (§6) : contenu des 76 types, formulaires et leur disposition, référentiels (`Ref_*`, `Set_*`), grille du Schedule et Mass Update (`Smx_*`), budget (`Dom_Forecast`, `Dom_Spread`), `Dom_Batch`, `Dom_Agenda`, Undo, suppression/restauration (`Dat_Deleted`), imports, documents ; manuels et tests non lus ; `Sch_DependencyRows` lu partiellement ; certains messages tronqués.
