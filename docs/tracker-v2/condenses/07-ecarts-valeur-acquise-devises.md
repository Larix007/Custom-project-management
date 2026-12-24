# Condensé 07 — Écarts budgétaires (Budget Variance), valeur acquise (Earned value), devises (Currencies)

Source : `inventaire/07-ecarts-valeur-acquise-devises.md` (F-VAR-01..24, R-VAR-01..62, C-VAR-01..61). Le sous-système est un **rapport entièrement dérivé, en lecture seule, pour UN projet**, plus un **référentiel de devises**.

## 1. Concepts et entités

| Concept Tracker | Attributs et relations clés | Concept générique |
| --- | --- | --- |
| **Budget Variance** (rapport) | Un projet (partagé avec la feuille Budget), une version de référence, un **Status Month**, option **Show the project total** ; six sections dans un ordre fixe (R-VAR-45) ; rien n'est stocké (F-VAR-02, §4) | Vue « rapport calculé » : définition déclarative de sections, alimentée par des fonctions de calcul, recalcul réactif |
| **Écriture budgétaire** (`tb_budget_entries`) | Entry Type ∈ BASELINE / FORECAST (stocké ignoré) / ACTUAL ; Baseline Version, Amount, Period Month (vide = non daté), Budget Type, Expense Category, Activity Key (PROJET\|PIÈCE\|\|TYPE), Activity ID, Transition Key (PROJET\|PIÈCE), Source Type/Reference, PO Number (R-VAR-03) | Ligne de registre financier : type de mesure configurable, montant, période optionnelle, dimensions d'analyse, liens optionnels vers work item / élément parent / engagement |
| **Version de baseline** | Project, Version 0–99 999, Status ∈ DRAFT / CURRENT / SUPERSEDED ; « appliquée » = CURRENT ou SUPERSEDED (R-VAR-02, 19, 20) | Instantané versionné d'un plan, avec workflow de statut |
| **Prévision (FORECAST)** | Recalculée à chaque construction depuis les activités (étalement mensuel, convertie dans la devise du projet) ; jamais lue en base (R-VAR-04, 61) | Mesure calculée produite par un autre moteur (étalement) |
| **PN Level** | Couple projet/pièce = une transition ; ordre = ordre de la table des transitions (R-VAR-09, 10) | Premier niveau d'une hiérarchie de regroupement configurable (work item parent) |
| **Budget Type / Expense Category / ADJUSTMENT** | Types MANAGED, CAPITAL, UNKNOWN ; catégorie spéciale `ADJUSTMENT` ; clé `#TOTAL` (R-VAR-08..12) | Dimensions d'analyse à vocabulaire configurable + valeur réservée « ajustement » |
| **Activité** | Status, Forecasted Completion Date, Lead Time (sinon Default Lead Time du type), Completed On, Spread Mode, Currency, suppression douce (R-VAR-27, 29, 57) | Work item de type configurable, portant une fenêtre temporelle et un coût |
| **Bon de commande** + **lignes** | PO ID, PO Number, Supplier, Currency, Status, Amount ; lignes : Part Number, Amount, Transition ID (R-VAR-16, 21, 22) | Engagement (commitment) avec ventilation par élément parent |
| **Événement de projet** | Rattaché à un **Budget Month** ; sert de commentaire d'écart (R-VAR-42) | Entrée de journal liée à une période (annotation) |
| **Devise** (`tb_currencies`) | Code 3 lettres, **Rate** (unités de la devise par défaut pour 1 unité, > 0 ou vide), **Updated On** ; une devise par défaut = pivot (R-VAR-49..51) | Référentiel de devises à pivot unique, sans historique |
| **Réglages** (`tb_settings`) | 8 clés `Tracker_*` (§4 de l'inventaire) | Paramètres globaux (seuils, devises) contre préférences de vue par utilisateur (projet, version, mois de statut, total, devise d'affichage) |

## 2. Capacités que le moteur générique doit offrir

1. **Rapport dérivé multi-sections en lecture seule** — sections, colonnes, libellés, ordre et notes explicatives paramétrables ; toute saisie refusée avec message ; filtrage et copie permis (F-VAR-01, 04..08, 10, 17 ; R-VAR-45 ; C-VAR-22, 30, 34, 36, 42, 56, 61).
2. **Recalcul et invalidation** — reconstruction quand une source change (écritures, activités, types, taux, étalements, événements, versions, bons, lignes de bons, filtres, seuils, mois calendaire courant) ; sinon réutilisation (F-VAR-02 ; R-VAR-44).
3. **Filtres de vue partagés entre vues** — Project (obligatoire, liste des projets vivants « NUMBER - Name »), Baseline Version, **Show the project total**, **Status Month** ; projet et version communs au Budget ; n'écrire que ce qui diffère, ne revalider que les champs modifiés, changer de projet vide la version sauf saisie simultanée (F-VAR-03 ; R-VAR-01, 26, 43 ; C-VAR-01..04).
4. **Arbre de regroupement avec cumul** — hiérarchie configurable, union de plusieurs mesures, sous-totaux, ligne de total optionnelle, ligne « reste non ventilé », lignes d'ajustement en fin, ordre de tri par niveau, indentation, gras par profondeur (R-VAR-07..13 ; C-VAR-16..21).
5. **Mesures calculées et formats** — formules, cellule VIDE si la donnée manque ou si le dénominateur est ≤ 0, format signé, tiret à zéro, rouge selon un sens « défavorable » propre à chaque mesure (R-VAR-06, 14, 35 ; C-VAR-23, 24, 37, 47..52).
6. **Notes dynamiques** — textes à gabarit avec montants, compteurs, pluriels, listes plafonnées (« and n more »), notes conditionnelles (R-VAR-15, 17, 37, 45, 47 ; C-VAR-31, 32).
7. **Alertes à seuils** — seuils globaux, opérateur strict, combinaison OU, périodes « jugeables », mise en évidence, légende avec compteur (F-VAR-10, 18 ; R-VAR-39..41 ; C-VAR-05, 06, 43, 44, 54).
8. **Annotation d'une période par un événement** — création pré-remplie depuis une ligne du rapport, compteur et infobulle par période, ouverture du journal filtré (F-VAR-11..13 ; R-VAR-42 ; C-VAR-45, 46).
9. **Navigation contextuelle (drill-through)** — double-clic et menu contextuel ouvrant la fiche de l'objet porté par la ligne (bon, mois, projet), actions rapides visibles seulement si actives, entrées grisées selon le contexte et le mode lecture seule, retour à la vue d'origine, comparaison de versions (F-VAR-09, 14..16 ; R-VAR-46 ; C-VAR-57, 58).
10. **Référentiel avec CRUD contrôlé** — liste, ajout, édition, suppression multiple « tout ou rien » avec contrôle d'usage inter-tables et liste des motifs, action « Set as Default » transactionnelle, horodatage, message de statut, mode lecture seule sans boutons (F-VAR-19..23 ; R-VAR-52..56 ; C-VAR-59, 60).
11. **Service de conversion de devises** — facteur par pivot, refus explicite sans taux, jamais de conversion silencieuse (R-VAR-49, 50, 57, 58, 60).
12. **Vue convertie en lecture seule** — devise d'affichage par projet, bandeau explicatif, saisie bloquée (F-VAR-24 ; R-VAR-59 ; C-VAR-09, 14).
13. **Listes fermées tolérantes** — valeur déjà portée mais hors liste ajoutée en fin ; repli quand la liste est vide (R-VAR-60 ; C-VAR-11).
14. **Suppression douce respectée dans les calculs** — écritures d'activités ou de PN Levels supprimés exclues, projets supprimés introuvables, lignes de bon d'un PN Level supprimé omises (R-VAR-01, 03, 22, 29).
15. **Verrou de champ conditionnel** — Budget Currency figée dès qu'il existe une écriture BASELINE, ACTUAL ou un ajustement (R-VAR-62).

## 3. Algorithmes à coder

**A1 — Version de référence** (R-VAR-02). Entrées : version choisie, versions du projet. Choisie et existante → elle (même DRAFT) ; choisie inconnue → message, réglage conservé, repli ; puis CURRENT ; sinon DRAFT ; sinon 0 (aucune).

**A2 — Sélection des écritures** (R-VAR-01, 03, 04). ACTUAL du projet + BASELINE de la version de référence + FORECAST calculée ; FORECAST stockée ignorée ; exclusions de suppression douce ; montant illisible = 0 ; mois illisible = non daté mais compté. Ajustements de prévision rangés sur ADJUSTMENT de leur type, sans PN Level ; ceux de l'ACTUAL gardent leur PN Level.

**A3 — Réels des activités annulées dans l'EAC** (R-VAR-05, 38). Pour chaque ACTUAL posé sur une activité annulée et sans Transition Key : FORECAST fictive de même montant, type, catégorie et clé (sans mois dans le tableau ; dans le mois du réel pour la vue mensuelle). Reconnaissance par Activity ID, sinon par clé ; une clé partagée n'est annulée que si toutes ses activités le sont. Total mémorisé pour la note. ETC de l'activité = 0.

**A4 — Arbre des lignes** (R-VAR-06..13). Sorties : lignes avec BAC, EAC, AC, VAC = BAC − EAC, ETC = EAC − AC. Niveau d'une écriture (R-VAR-09) : catégorie vide → « Project level » ; sinon Transition Key, sinon deux premiers segments de la clé d'activité ; `#TOTAL` → « Unknown PN Level ». Cumul sur PN Level, type, catégorie, puis activité ou « montant propre » ; ligne « Not broken down to activity » seulement si montant propre ET activités (R-VAR-11). Ordre (R-VAR-10) : Project level, ordre de la table des transitions, autres clés triées, Unknown ; types MANAGED, CAPITAL, UNKNOWN ; ADJUSTMENT / type en fin. Tri en majuscules, octet par octet, stable. PROJECT TOTAL tiré des écritures BRUTES, types hors vocabulaire compris (R-VAR-07).

**A5 — Indicateurs de coût** (R-VAR-14, 15). Niveaux Project, MANAGED, CAPITAL (si au moins une écriture). % spent = AC/BAC ; % of EAC spent = AC/EAC ; VAC % = (BAC − EAC)/BAC ; vide si dénominateur ≤ 0. Deux notes, trois sans baseline.

**A6 — Engagements et changements de budget** (R-VAR-16..20). Bon ouvert = statut ∉ {CLOSED, CANCELLED}. Open commitments = Σ max(0, Committed − Invoiced) des bons ouverts dans la devise du budget ; les autres sont nommés (10 au plus). Available = BAC − AC − open ; Left to commit = EAC − AC − open ; vides si bons illisibles (Available aussi sans baseline). Original budget = BAC de la plus petite version ≥ 1 appliquée. Approved changes = BAC référence − original, vide si la référence est antérieure à l'originale ; nombre de révisions = versions appliquées de numéro > originale et ≤ référence.

**A7 — Rapprochement Committed vs invoiced** (R-VAR-21..25). Invoiced d'un bon = Σ ACTUAL de même PO Number normalisé. Ventilation par ligne de bon : ACTUAL citant le bon ET situés dans le PN Level (Transition Key ou clé d'activité, rapprochées du Transition ID) ; différence → ligne « Outside its PN Levels ». Lignes lues par PO ID, sinon par PO Number parmi les lignes sans PO ID. Statut : premier cas vrai parmi 7, dans l'ordre (R-VAR-24). TOTAL UNDER ORDER sur les seuls bons comparables ; réels sans bon toujours affichés, réels citant un bon inconnu seulement si ≠ 0 ; section omise entièrement si les tables sont illisibles.

**A8 — Status Month** (R-VAR-26). Analyse `yyyy-mm`, `yyyy/mm` ou toute date ; année ≥ 1900 ; défaut = dernier mois complet ; stocké en date ISO du 1er ; asOf = dernier jour du mois.

**A9 — Fenêtre d'activité et TimeShare** (R-VAR-27, 28). Fenêtre = [date de prévision − lead time ; date], lead time négatif → 0. TimeShare : asOf ≥ fin → 1 ; sinon (asOf − début + 1)/(fin − début + 1), bornes comprises ; ≤ 0 → 0.

**A10 — Avancement estimé** (R-VAR-29). Annulée → 0 ; terminée (COMPLETED/COMPLETE) : Completed On vide ou ≤ asOf → 1, sinon TimeShare sur [Completed On − lead time ; Completed On] ; autre statut avec date → TimeShare ; sans date → INCONNU.

**A11 — Rattachement écriture → activité** (R-VAR-30). Par Activity ID, sinon par clé si une seule activité la porte ; clé ambiguë → non liée.

**A12 — Fenêtre planifiée** (R-VAR-33). Entrées : premier et dernier mois datés de la baseline de l'activité, fenêtre d'aujourd'hui, Spread Mode. Start/End/Even : décaler début et fin d'aujourd'hui du nombre de mois dont la baseline s'écarte des mois d'étalement actuels (un 31 ramené à la fin d'un mois plus court) ; fin < début ou pas de fenêtre → du 1er du premier mois au dernier jour du dernier mois. Manual : mois de baseline entiers, sauf si la fenêtre d'aujourd'hui commence ET finit dans ces mois (jours exacts). Sans mois de baseline : aucune fenêtre.

**A13 — PV, EV, AC to date, AC counted** (R-VAR-31, 32, 34). EV += baseline × avancement (connu) ; avancement inconnu → hors EV et hors PV ; non liée → gagnée comme planifiée si mois daté ≤ mois de statut. PV += baseline × part écoulée de la fenêtre planifiée ; sans fenêtre planifiée → hors PV mais dans l'EV. AC to date = ACTUAL de mois ≤ statut OU non daté ; AC counted = AC to date − réels d'activités d'avancement inconnu.

**A14 — CV, SV, CPI, SPI, TCPI** (R-VAR-35, 36, 37). Par niveau Project / MANAGED / CAPITAL ; TCPI = (BAC − EV)/(BAC − AC counted) ; indice vide si dénominateur ≤ 0 ; PV et EV sommés en flottant puis arrondis au centime par niveau ; sans baseline, seuls AC to date et AC counted ; 7 notes fixes et 2 conditionnelles.

**A15 — Variance mensuelle et alertes** (R-VAR-38..41). Une ligne par mois portant une écriture datée ; Forecast du mois inclut ajustements et réels d'activités annulées ; écart = Forecast − Actual ; non datés en ligne de synthèse. Jugeable : mois passé, ou mois courant avec un réel non nul au centime. Signalé : écart > seuil montant (strict, au centime) OU écart × 100 > |Forecast| × seuil % (strict, décimal exact) ; Forecast nul → montant seul. Lecture des seuils : absent → défaut ; vide → 0 ; illisible ou négatif → défaut.

**A16 — Ligne d'information et légende** (R-VAR-45, 47). Projet, devise, référence, total, mois de statut, activités sans taux (15 au plus), légende des alertes.

**A17 — Conversion** (R-VAR-49, 50). Facteur A→B = 1 si A = B, sinon taux(A)/taux(B) ; impossible si un taux manque ; message nommant les devises (singulier/pluriel).

**A18 — Rebasage de la devise par défaut** (R-VAR-56). Nouveau taux = ancien / ancien taux de la nouvelle devise par défaut, arrondi à 10 décimales ; sans taux reste sans taux ; réglage et taux dans une transaction ; refus si la cible n'a pas de taux.

**A19 — Devise retenue et devise écrite d'une activité** (R-VAR-57, 58). Retenue : propre → Budget Currency du projet → devise par défaut → USD. Écrite seulement si déjà propre, OU choix ≠ retenue, OU l'activité porte un montant.

**A20 — Conversion à l'affichage du Budget** (R-VAR-59). Chaque écriture × facteur, arrondie à 2 décimales, puis sommée ; facteur affiché à 4 décimales.

**A21 — Conversion de la prévision au centime** (R-VAR-61 ; dépendance non lue). Mois + non daté = total converti exact ; centimes résiduels au dernier mois ; aucun mois négatif.

**A22 — Validations devises** (R-VAR-52, 53, 55). Code normalisé, 3 lettres A–Z, unique ; taux > 0 ou vide ; comptage d'usage sur cinq tables (vide = USD, sauf activités).

## 4. Dimensions de configuration

- **Préférences de vue** : projet, version de baseline (1–99 999, vide = active), **Show the project total** (faux), **Status Month** (vide = dernier mois complet) — C-VAR-01..04, 40, 41.
- **Seuils d'alerte globaux** : **Alert amount** 30000, **Alert % of forecast** 10 ; vide ou 0 = désactivé ; opérateur strict ; règle du mois jugeable — C-VAR-05, 06, 43, 44.
- **Devises** : table livrée `USD` (taux 1, défaut) et `CAD` (sans taux) ; devise par défaut `USD` ; devise lue pour une valeur vide `USD` (en dur) ; format de code ; précisions 10 / 2 / 4 décimales ; devise d'affichage par projet ; tables contrôlées à la suppression (5) — C-VAR-07..14, 59, 60.
- **Vocabulaires** : types d'écriture (BASELINE, FORECAST, ACTUAL) ; budget types en lignes (MANAGED, CAPITAL, UNKNOWN) et en niveaux d'indicateurs (MANAGED, CAPITAL) ; catégorie `ADJUSTMENT` ; clé `#TOTAL` — C-VAR-15..18, 21.
- **Hiérarchie de regroupement** : PN Level → Budget Type → Expense Category → Activity ; 6 libellés de regroupement (« PROJECT TOTAL », « Project level », « Not broken down to activity »…) — C-VAR-19, 20.
- **Ensembles de statuts sémantiques** : annulé (`CANCELLED`, `CANCELED`), terminé (`COMPLETED`, `COMPLETE`), bon non ouvert (`CLOSED`, `CANCELLED`), versions (`DRAFT`, `CURRENT`, `SUPERSEDED`) — C-VAR-26..29.
- **Mesures et formules** : colonnes du tableau (6), VAC/ETC, indicateurs de coût (3), mesures d'engagement (5), mesures de valeur acquise (9), sens défavorable, inclusion des réels annulés — C-VAR-22..25, 30, 36, 37.
- **Libellés de rapprochement** : 7 statuts (« OVER-INVOICED », « SETTLED », « IN PROGRESS »…), en-têtes et lignes de synthèse des bons — C-VAR-33, 34.
- **Méthode d'avancement** : temps écoulé de la fenêtre (seule méthode livrée) ; mode d'étalement par défaut Even parmi Start, End, Even, Manual ; Default Lead Time par type d'activité — C-VAR-35, 38, 39.
- **Plafonds** : 10 bons nommés, 15 activités sans taux, 2000 caractères de note Events — C-VAR-31, 32, 46.
- **Section mensuelle** : titre, 6 en-têtes, préfixe « Variance of <Mon yyyy>: » (mois anglais abrégés) — C-VAR-42, 45.
- **Formats** : `#,##0.00`, `+#,##0.00`, tiret à zéro, `0.0%`, `0.00`, format propre à Approved changes — C-VAR-47..52.
- **Couleurs et typographie** : primaire RGB(31,45,61), atténué RGB(92,102,106), dépassement RGB(192,0,0), alerte fond RGB(255,205,206) texte RGB(158,0,0) ; police Aptos, tailles 16/12/9, largeurs de colonnes — C-VAR-53..55.
- **Actions** : menu contextuel (10 entrées en 3 sous-menus), 6 boutons de l'onglet Variance — C-VAR-57, 58.
- **Textes** : tous les messages, refus et notes — C-VAR-61.

## 5. Propre à Excel

| Comportement Excel | Remplacement attendu |
| --- | --- |
| Feuille protégée par mot de passe ; saisie annulée par reconstruction (F-VAR-17) | Vue non éditable par construction |
| Colonne cachée G portant `PO ID`, « MONTH\|yyyy-mm », projet | Identifiants et type de ligne dans le modèle de vue |
| Mémoire de session « ouvert tel quel », tampons de génération, reconstruction différée `OnTime` (R-VAR-44) | Recalcul réactif ou cache invalidé par versions de données |
| Notes de cellule pour les événements (F-VAR-12) | Infobulle ou panneau latéral |
| Ruban, onglet de feuille, clic droit Excel | Barre d'outils de vue, navigation, menu contextuel web |
| Écriture en bloc, unions de styles, volets figés, largeurs de colonnes, zone libre à droite, plancher de date 1900 | CSS, en-tête collant ; le reste est abandonné |
| Fenêtres modales successives « redemandées » (F-VAR-20, 21) | Formulaire avec validation en ligne |
| Arrondi « au pair » de `Round` contre demi-supérieur de `RoundCents` | Une règle d'arrondi unique et documentée, arithmétique décimale exacte |
| Type monétaire à 4 décimales | Entiers en centimes ou bibliothèque décimale |
| Réglages du classeur partagés par tous | Préférences par utilisateur ou par vue ; seuils et devises restent globaux |
| Lecture seule = un seul éditeur à la fois | Droits par rôle ; actions d'écriture masquées |
| Message « no currency table yet » et mise à jour de données n° 4 (F-VAR-19) | Migration de schéma au chargement |

## 6. Risques et points durs

1. **Fenêtre planifiée (A12)** : la baseline garde des mois, pas des dates ; reconstruction par décalage de mois, dépendante du Spread Mode ; un déplacement dans les mêmes mois est invisible ; un changement de Spread Mode fausse SV/SPI (R-VAR-33).
2. **Avancement estimé par le temps, jamais mesuré** : 100 % au dernier jour même si l'activité est Open ou Blocked ; prévoir un point d'extension pour un % saisi (C-VAR-35 ; R-VAR-29).
3. **Périmètres incohérents à reproduire tels quels** : AC (tous les mois) contre AC to date contre AC counted ; somme des lignes ≠ PROJECT TOTAL ; UNKNOWN en lignes mais absent des indicateurs ; écriture sans catégorie rangée « Project level » malgré son PN Level ; baseline non liée et non datée hors PV et EV (R-VAR-07, 09, 34 ; §5 de l'inventaire).
4. **Clés textuelles composites** (PROJET|PIÈCE||TYPE) en repli d'Activity ID ; ambiguïté → « non liée » ; deux bons de même numéro reçoivent chacun tous les réels (R-VAR-21, 30).
5. **Devises sans historique** : une conversion suit le taux du jour, la baseline fige ses montants ; un changement de taux crée un écart VAC/CV artificiel ; le rapport ne convertit ni BASELINE, ni ACTUAL, ni bons (R-VAR-48, 61).
6. **USD en dur** comme lecture d'une valeur vide, alors qu'une devise par défaut configurable existe ; USD jamais supprimable (R-VAR-55 ; C-VAR-10).
7. **Arrondis** : deux règles coexistent ; les seuils se comparent strictement après arrondi au centime ; la conversion à l'affichage arrondit par écriture avant de sommer (R-VAR-35, 40, 59).
8. **Vide ≠ zéro** : nombreuses cellules volontairement vides, sections omises si les bons sont illisibles, exclusions toujours nommées (R-VAR-14, 17, 18, 25).
9. **Dépendances non lues par l'inventaire** (§6) : calcul, étalement et conversion au centime de la prévision (`Dat_Forecast`, `Dom_Forecast` : R-VAR-04, 47, 61), lead time effectif (`Dom_Cpm`), clé `#TOTAL` (`Dom_GroupAdjust`), ajustements, validation des filtres, événements de projet, édition des bons, comparaison de versions, verrou de devise (R-VAR-62 d'après la documentation) ; tests non consultés.
10. **Désaccords documentation / code** : protection d'USD, « Back to Matrix » contre « Back to Budget », versions 9999 contre 99 999, feuille jamais masquée ; version choisie inconnue : message sans effacement du réglage (R-VAR-02 ; §5).
