# Manuel utilisateur — catalogue des fonctionnalités du Tracker v2 (Project Tracker Tool)

## 1. Fonctionnalités

### F-MAN-01 — Six vues + feuilles annexes (navigation)
- **Déclencheur** : ruban **Home → Navigate** : **Agenda**, **Gantt Chart**, **Project Schedule**, **PN Level Schedule**, **Budget**, **Variance** (ouvre la feuille **Budget Variance**), **Milestones**.
- **Ce que fait l'utilisateur** : ouvre une vue. Saisie dans Project Schedule / PN Level Schedule (dates, statuts, colonnes fixes) et Budget (montants, cellules bleues) ; lecture seule pour Agenda (sauf **Comments**), Gantt Chart, Budget Variance, Milestones, **Baseline Comparison** (apparaît à la première comparaison de versions).
- **Résultat** : Agenda, Gantt et Milestones s'ouvrent « as it stands » (construits seulement à la première ouverture) ; rien ne se rafraîchit seul sauf le Budget (voir R).
- **Sources** : 00-at-a-glance.md, 03-features.md.

### F-MAN-02 — Bouton de rafraîchissement contextuel
- **Déclencheur** : **Home → View** (libellé selon la feuille active : Refresh Schedule / Refresh Agenda / Refresh Gantt / Refresh Budget / Refresh Variance / Refresh Milestones / Refresh Comparison) ; aussi clic droit **Refresh …**.
- **Ce que fait l'utilisateur** : régénère la vue active à partir des données.
- **Résultat** : la table est redessinée ; la « free area » à droite est conservée.
- **Sources** : 00-at-a-glance.md, 03-features.md, 04-sop-schedule.md.

### F-MAN-03 — Onglets de ruban contextuels
- **Déclencheur** : automatique selon la feuille active.
- **Ce que fait l'utilisateur** : dispose de **Home**, **Import**, **Setup** (toujours) ; **Schedule** (Project/PN Level Schedule), **Budget**, **Variance**, **Gantt**, **Agenda**, **Milestones** (feuille correspondante active). Sans classeur de données : **File → Tracker** n'offre que **New Data Workbook**, **Settings...**, **Open Log**, **About**.
- **Résultat** : seules les commandes pertinentes sont visibles ; les commandes sans objet sont grisées.
- **Sources** : 03-features.md.

### F-MAN-04 — Menus Home → Data (référentiels)
- **Déclencheur** : **Home → Data** : menus **Projects**, **Parts**, **Suppliers**, **Employees**, **PN Levels**, **Activities**, **Purchase Orders**, **Budget Entries**, **Activity Types** ; boutons **Project Stages**, **Milestone Templates**, **Phase Templates**, **Open Budget...**, **Check Milestone Template...**.
- **Ce que fait l'utilisateur** : **Add...** (créer), **All ...** (gestionnaire de liste), **Edit** / **Delete** sur l'enregistrement que désigne la cellule sélectionnée (Schedules ; Gantt pour Projects, Parts, PN Levels, Activities). Pas de variante **View** : on consulte par **Edit** (formulaire verrouillé si lecture seule).
- **Résultat** : les menus suivent l'ordre du travail ; commandes grisées si la cellule ne désigne aucun enregistrement du type.
- **Sources** : 03-features.md.

### F-MAN-05 — Fenêtre de liste « All ... »
- **Déclencheur** : **Home → Data → <menu> → All ...** ; clic droit **Lists** (All Projects..., All Parts..., All PN Levels..., All Activities...).
- **Ce que fait l'utilisateur** : filtre par texte (**Filter**, compteur de lignes), sélectionne, **Edit** (ou Enter, bouton par défaut), **Add**, **Delete** (multi-sélection, après confirmation), **Close**. En-têtes de colonnes au-dessus de la liste.
- **Résultat** : même fenêtre pour toutes les entités ; un geste non permis par l'entité reste grisé.
- **Sources** : 03-features.md.

### F-MAN-06 — Activate / Deactivate (au lieu de Delete)
- **Déclencheur** : fenêtre **All ...** de **Activity Types**, **Suppliers**, **Employees**, **Roles** : boutons **Deactivate** / **Activate**.
- **Ce que fait l'utilisateur** : sélectionne une ou plusieurs lignes et désactive/réactive.
- **Résultat** : la liste se recharge sans confirmation ni fermeture ; colonne **Active** = **Yes**/**No** ; si une ligne est refusée : « *N of M selected row(s) changed. Not changed: …* ». **Edit** n'agit que si exactement une ligne est sélectionnée.
- **Sources** : 03-features.md.

### F-MAN-07 — Formulaire Project
- **Déclencheur** : **Home → Data → Projects → Add... / Edit** ; clic droit **Project → Edit Project...** ; double clic sur une ligne projet du Gantt.
- **Ce que fait l'utilisateur** : onglet **General** : **Project number (RSG/PID)**, **Project name**, **Project Space (project)**, **Project Start date (Handoff de WATS)**, **Project Scope**, **Project Leader name**, liste **Milestone Template**, section **Phase Template** (+ case **Create the missing activities now (Apply)**), Project Type, Status ; onglet **Finance** : **MAM #**, **Business Case #**, **eCAR #**, **Project IO # (Budget and Capital)** (et Budget Currency) ; onglet **Comments & Documents** : **ECE Comments** (blocs [file] de l'import ECE + notes libres au-dessus de la première ligne [file] ou après une ligne vide).
- **Résultat** : numéro et nom obligatoires ; choisir un Milestone Template annonce le nombre d'activités requises manquantes (informatif) ; **(none)** retire le template ; nouveau projet = template par défaut.
- **Sources** : 03-features.md, 01-getting-started.md.

### F-MAN-08 — Open Budget du projet
- **Déclencheur** : **Home → Data → Projects → Open Budget** ; bouton **Home → Data → Open Budget...** ; clic droit **Project → Open Budget**.
- **Ce que fait l'utilisateur** : choisit le projet du Budget.
- **Résultat** : la feuille Budget est reconstruite sur ce projet.
- **Sources** : 03-features.md, 06-sop-budget.md.

### F-MAN-09 — Check Milestone Template...
- **Déclencheur** : **Home → Data → Check Milestone Template...** ; clic droit Milestones → **Project → Check Milestone Template...**.
- **Ce que fait l'utilisateur** : lance le contrôle pour un projet.
- **Résultat** : compte des activités requises manquantes avec son Milestone Template (comme la feuille Milestones) ; rien n'est écrit.
- **Sources** : 03-features.md, 04-sop-schedule.md.

### F-MAN-10 — Création manuelle Part / Supplier / PN Level
- **Déclencheur** : **Home → Data → Parts / Suppliers / PN Levels → Add...**.
- **Ce que fait l'utilisateur** : Part : numéro, description, statut (obligatoires), commentaire optionnel. Supplier : numéro, nom, statut (obligatoires). PN Level : projet, part(s), détail From (current supplier) → To (future).
- **Résultat** : ordre imposé : projet, part et supplier doivent exister avant le PN Level ; la ligne apparaît dans le PN Level Schedule après refresh.
- **Sources** : 01-getting-started.md.

### F-MAN-11 — Guide Getting Started (assistant pas à pas)
- **Déclencheur** : **Setup → Data Workbook → Getting Started...** ; réponse **Yes** à la fin de **New Data Workbook**.
- **Ce que fait l'utilisateur** : suit les étapes **Start** (Welcome si aucun projet ; question WATS : *Yes, I have a WATS report* / *No, I'll enter my project by hand* / *I'm not sure*), **Projects**, **Parts**, **PN Levels**, **Suppliers**, **Templates**, **ECE**, **Dates**, **Ready**. Navigation **< Back** / **Next** ; **Close guide** (ou Esc) à tout moment.
- **Résultat** : fenêtre non modale (Excel reste utilisable, un seul guide à la fois, lié à « son » tracker) ; tout ce qui est enregistré reste ; le guide redémarre à la question WATS dès que le tracker a un projet.
- **Sources** : 01-getting-started.md.

### F-MAN-12 — Guide : branche WATS
- **Déclencheur** : guide, étape Start, réponse *Yes, I have a WATS report*.
- **Ce que fait l'utilisateur** : **Open WATS report** (navigateur), filtre, **Export to Excel**, enregistre, puis **Import from WATS...**.
- **Résultat** : résumé : nombre de projets, parts, PN Levels créés, et PN Levels sans Substantiation Type.
- **Sources** : 01-getting-started.md.

### F-MAN-13 — Guide : étapes Projects et Parts
- **Déclencheur** : guide, étapes **Projects** / **Parts**.
- **Ce que fait l'utilisateur** : **Add project...** (Project Number, Project Name ; Project Type et Status préréglés) ; **Add part...** (Part Number, Part Description) ; case **Add more details now** (ouvre le formulaire complet après Save) ; **Edit...** ; **Remove...** ; **Paste a list...** (Parts) ; fenêtre **Saved** : **Add another project/part/list**, **Next step: … >**, Esc reste sur l'étape.
- **Résultat** : enregistrements créés ; **Remove...** grisé sur ce que le guide n'a pas créé (« *Removes only projects added here.* »).
- **Sources** : 01-getting-started.md.

### F-MAN-14 — Guide : Paste a list... (parts en masse)
- **Déclencheur** : guide, étape Parts, **Paste a list...** puis **Create parts**.
- **Ce que fait l'utilisateur** : colle deux colonnes Excel (numéro, description), une part par ligne ; accepte aussi `number;description` ou `number,description`.
- **Résultat** : parts créées ; celles déjà présentes sont sautées et nommées ; ligne illisible nommée avec son numéro de ligne.
- **Sources** : 01-getting-started.md.

### F-MAN-15 — Guide : étape PN Levels
- **Déclencheur** : guide, étape **PN Levels**.
- **Ce que fait l'utilisateur** : (1) choisit un projet (liste avec nombre de PN Levels) ; (2) liste gauche *PN Levels of <project> (n)* : multi-sélection, **Substantiation Type** + **Set type** (question de confirmation avec comptes), **Edit...**, **Remove...** ; (3) liste droite *Parts in no project (n)* : multi-sélection, Substantiation Type, **Add**.
- **Résultat** : chaque part ajoutée devient un PN Level du projet, avec les activités de son Phase Template si le projet en suit un ; la liste des types indique pour chacun sa signification et le nombre d'activités/tâches reçues du template eSync.
- **Sources** : 01-getting-started.md.

### F-MAN-16 — Guide : étape Suppliers (Set suppliers...)
- **Déclencheur** : guide, étape **Suppliers** (optionnelle) : **Set suppliers...**, **New supplier...**.
- **Ce que fait l'utilisateur** : sélectionne un ou plusieurs PN Levels (de plusieurs projets possible, Search, Ctrl/Shift+clic), choisit jusqu'à 3 **Current** et 3 **Future** suppliers actifs avec **%**, **Save** ; **New supplier...** demande **Supplier Number**, **Supplier Name** et le rôle.
- **Résultat** : formulaire titré *Suppliers of <PN Level>* ou *Suppliers of N PN Levels* ; tous les PN Levels écrits en une fois ; plusieurs suppliers d'un rôle s'affichent *Acme 60%, Beta 40%*.
- **Sources** : 01-getting-started.md.

### F-MAN-17 — Guide : étape Templates
- **Déclencheur** : guide, étape **Templates** : **Change templates...**, **Create for <project>**, **Create for all N projects**.
- **Ce que fait l'utilisateur** : par projet, voit **Phase template** (*eSync (proposed)* si aucun), **Milestone template** (DEFAULT pour un nouveau projet), **Activities** (*to create* ou nombre) ; **Change templates...** ouvre **Templates of <project>** (Phase template + Milestone template, **Save**) ; aperçu sous la liste : activités du projet puis une ligne par PN Level (*<part> · <type>: N activities, M tasks* / *no Substantiation Type: common activities only* / *closed, receives nothing*).
- **Résultat** : création des activités manquantes (rapport habituel) ; pour « all » un seul rapport avec le compte par projet ou la raison du refus.
- **Sources** : 01-getting-started.md.

### F-MAN-18 — Guide : étape ECE
- **Déclencheur** : guide, étape **ECE** (optionnelle) : **Import ECE...**, **Edit ECE...**.
- **Ce que fait l'utilisateur** : liste = une ligne par fichier ECE importé (**Project**, **ECE file**, **Rows**, **Estimated cost**, **Imported On** ; projet sans fichier = ligne *none*) ; **Import ECE...** lance l'import habituel avec le projet présélectionné ; **Edit ECE...** rouvre le fichier depuis le tracker (sans le fichier Excel) pour changer le mapping des colonnes.
- **Résultat** : la liste montre les nouveaux chiffres, la ligne importée est sélectionnée et une ligne dit ce qui a été importé (ou rien).
- **Sources** : 01-getting-started.md.

### F-MAN-19 — Guide : étape Dates (lead times et date de départ)
- **Déclencheur** : guide, étape **Dates** : **Edit lead time...**, **Set a start date...** → **Calculate dates**.
- **Ce que fait l'utilisateur** : par projet voit **Activities** (combien, combien datées) et **Start date** (date de *Gate A Completion* ou *not set*) ; table des lead times : **Activity**, **Lead time (days)** (*mixed* si divergent), **After** ; modifie le lead time des lignes sélectionnées pour ce projet seulement ; choisit l'activité d'ancrage (*Gate A Completion* proposée) et sa date.
- **Résultat** : aperçu de toutes les dates à écrire, rien n'est écrit avant **Yes** ; **Undo** reprend tout le calcul ; **Undo** (*Change Lead Time*) reprend le changement de lead time.
- **Sources** : 01-getting-started.md.

### F-MAN-20 — Guide : étape Ready (bilan)
- **Déclencheur** : guide, étape **Ready**.
- **Ce que fait l'utilisateur** : lit le bilan ; **Open Project Schedule**, **Open PN Level Schedule**, **Add another project**.
- **Résultat** : nombres de projets, PN Levels, activités, datées et *Missing* ; liste de ce qui reste réellement à faire : PN Levels sans Substantiation Type, PN Levels sans supplier (optionnel), projets sans activités, projets sans ECE (optionnel), projets sans date (optionnel), avec où le faire.
- **Sources** : 01-getting-started.md.

### F-MAN-21 — Guide : listes Search / Show New-All / Remove
- **Déclencheur** : au-dessus de chaque liste d'étape du guide.
- **Ce que fait l'utilisateur** : **Search** (filtre à la frappe sur toutes les colonnes, insensible à la casse ; Enter passe à la liste, Esc vide) ; **Show: New / All** ; **Remove...**.
- **Résultat** : **New** (défaut) = créé depuis l'ouverture du guide ; **All** = tout ; le choix persiste d'étape en étape ; liste ouverte sur **All** quand rien n'est nouveau.
- **Sources** : 01-getting-started.md.

### F-MAN-22 — Onglet Schedule : groupe Activity
- **Déclencheur** : **Schedule → Activity** : **Add Parts Activities**, **Add Project Activity**, **Create Here**, **Edit Activity**, **Close Activity**, **Delete Activity**.
- **Ce que fait l'utilisateur** : crée en lot, crée une étape projet, crée sur la cellule, édite, ferme, supprime l'activité de la cellule.
- **Résultat** : groupe grisé sur une cellule de tâche.
- **Sources** : 03-features.md.

### F-MAN-23 — Onglet Schedule : groupe Task
- **Déclencheur** : **Schedule → Task** : **Add Task...**, **Edit Task...**, **Tasks...**.
- **Ce que fait l'utilisateur** : ajoute une tâche à l'activité de la cellule ; en Tasks mode, formulaire de la tâche de la cellule (ajout sur cellule vide, édition sur cellule remplie) ; **Tasks...** ouvre la checklist de l'activité.
- **Résultat** : tâche créée/modifiée, matrice redessinée si enregistré.
- **Sources** : 03-features.md, 04-sop-schedule.md.

### F-MAN-24 — Menu contextuel des cellules (toutes vues)
- **Déclencheur** : clic droit sur une cellule de Schedule, Gantt Chart, Agenda, Milestones, Budget, Budget Variance.
- **Ce que fait l'utilisateur** : actions rapides en tête (la première = celle du double clic), sous-menus par catégorie, puis **Refresh**, **Copy**, **Paste**. Schedules : sous-menus **Activity**, **Task**, **PN Level**, **Part**, **Project**, **Documents**, **Dates**, **View**, **Lists**, **Baseline** ; **Mass Update...** et **Refresh Schedule** au premier niveau ; dernière entrée **Undo …**.
- **Résultat** : tout ce que le ruban offre pour la cellule ; en lecture seule une ligne « *Read-only: …* » en tête et les entrées qui écrivent grisées (**Edit** reste actif). Après Ctrl+C la plage copiée reste active après chaque collage.
- **Sources** : 03-features.md.

### F-MAN-25 — Formulaires modaux et seconde instance
- **Déclencheur** : tout formulaire de saisie (project, PN Level, activity, budget, All ...).
- **Ce que fait l'utilisateur** : **Save** ou **Cancel** avant toute autre action ; pour consulter ailleurs : seconde instance d'Excel (Alt + clic sur l'icône).
- **Résultat** : une valeur copiée se colle en texte dans un champ du formulaire.
- **Sources** : 03-features.md.

### F-MAN-26 — Free area à côté de chaque table
- **Déclencheur** : saisie libre dans les colonnes à droite de la table d'une vue.
- **Ce que fait l'utilisateur** : tape valeurs/formules/notes.
- **Résultat** : conservé au refresh (formats compris) ; glisse avec la table quand elle change de largeur (Schedules, Budget, Gantt) ; début fixe : Budget Variance colonne **H**, Agenda **L**, Milestones **N**, Baseline Comparison **K** ; ailleurs 2 colonnes après la dernière colonne de la table.
- **Sources** : 03-features.md.

### F-MAN-27 — Setup : création de classeurs
- **Déclencheur** : **Setup → Data Workbook** : **New Data Workbook**, **Import Tracker v1**, **Demo Workbook**.
- **Ce que fait l'utilisateur** : crée un classeur vide ; copie un tracker v1 dans le classeur ouvert (s'il n'a aucune donnée de travail) ou dans un nouveau ; crée un classeur de données fictives pour la formation.
- **Résultat** : rien n'est enregistré automatiquement (Save As `.xlsx`, nom `<Name>-Tracker.xlsx`) ; **Import Tracker v1** refuse un fichier sans table projets ni table parts v1.
- **Sources** : 03-features.md, 01-getting-started.md.

### F-MAN-28 — Setup : Rebuild Workbook / Rebuild Interface / Verify Installation
- **Déclencheur** : **Setup → Data Workbook**.
- **Ce que fait l'utilisateur** : reconstruit feuilles, tables et colonnes manquantes sans toucher aux données ; reconstruit toutes les vues ; vérifie et rapporte ce qui manque sans rien changer.
- **Résultat** : remède à « Table not found » ; les migrations de structure s'exécutent seules à la première ouverture en écriture ; exception unique : lors du passage des purchase orders aux PN Levels, les commandes rattachées aux activités sont supprimées (rapport) ; redonne leur zéro initial aux part numbers.
- **Sources** : 03-features.md.

### F-MAN-29 — Setup : Show / Hide Data Sheets, Freeze / Unfreeze Panes, Development Mode, Refresh Ribbon
- **Déclencheur** : **Setup → Display** / **Tracker**.
- **Ce que fait l'utilisateur** : révèle les feuilles de données ; fige/libère les volets ; garde l'onglet Developer ; redessine le ruban.
- **Résultat** : aucun effet sur les données.
- **Sources** : 03-features.md, 01-getting-started.md.

### F-MAN-30 — Setup : Document Root... et Document Types...
- **Déclencheur** : **Setup → Documents**.
- **Ce que fait l'utilisateur** : fixe où sont classés les documents joints (une fois par classeur) ; maintient le catalogue des types de documents.
- **Résultat** : voir SOP documents.
- **Sources** : 03-features.md.

### F-MAN-31 — Setup : Roles... et Role Assignments...
- **Déclencheur** : **Setup → Referentials**.
- **Ce que fait l'utilisateur** : maintient les rôles des projets et PN Levels et qui tient quel rôle.
- **Résultat** : rôles désactivables (jamais supprimés).
- **Sources** : 03-features.md.

### F-MAN-32 — Setup : Restore Deleted...
- **Déclencheur** : **Setup → Referentials → Restore Deleted...**.
- **Ce que fait l'utilisateur** : choisit dans la liste (plus récents d'abord, ex. « *Project P1 - Name (deleted 2026-11-23 by J. Smith)* ») un projet, part, PN Level, activité ou tâche supprimé dont le parent existe.
- **Résultat** : restaure l'élément avec ce qui a été supprimé en même temps que lui.
- **Sources** : 03-features.md.

### F-MAN-33 — Setup : Archive Projects... / Import Archive...
- **Déclencheur** : **Setup → Referentials** (ou Data Workbook).
- **Ce que fait l'utilisateur** : coche des projets COMPLETED, CANCELLED ou supprimés (15 cases max, sinon filtre préalable sur Project Number ou nom) ; réimporte un fichier d'archive.
- **Résultat** : un fichier `archive\<Project Number>-<date>.json` par projet à côté du tracker, puis retrait du projet et de tout ce qui en dépend (lignes supprimées comprises) ; les fichiers documents restent en place.
- **Sources** : 03-features.md.

### F-MAN-34 — Setup : Settings... (Tracker Settings)
- **Déclencheur** : **Setup → Settings → Settings...** ; **File → Tracker → Settings...**.
- **Ce que fait l'utilisateur** : règle les timings dans le log, **alert amount** et **alert % of forecast**.
- **Résultat** : enregistré dans le classeur ; le rapport Variance est reconstruit.
- **Sources** : 03-features.md, 06-sop-budget.md.

### F-MAN-35 — Setup : About / Open Log
- **Déclencheur** : **Setup → Tracker** ; **File → Tracker**.
- **Ce que fait l'utilisateur** : lit la version (x.y.z et build) et le classeur attaché ; lit la fin du log, **Copy text**.
- **Résultat** : information ; nouvelle version annoncée une fois par session.
- **Sources** : 03-features.md, 01-getting-started.md.

### F-MAN-36 — Setup : Schedule Colors...
- **Déclencheur** : **Setup → Settings → Schedule Colors...** ; clic droit en-tête colonne fixe → **Change Color...**.
- **Ce que fait l'utilisateur** : **Change...** (sélecteur de couleur) par famille de colonnes fixes (Project, Part, PN Level, Supplier, Computed) ; **Default**.
- **Résultat** : couleur d'en-tête par famille, pour tout le classeur.
- **Sources** : 03-features.md, 04-sop-schedule.md.

### F-MAN-37 — Setup : Currencies...
- **Déclencheur** : **Setup → Settings → Currencies...**.
- **Ce que fait l'utilisateur** : **Add...**, **Edit...** (le taux), **Delete...**, **Set as Default**.
- **Résultat** : liste des devises, taux de chacune vers la devise par défaut, devise par défaut.
- **Sources** : 03-features.md.

### F-MAN-38 — Setup : Value Lists...
- **Déclencheur** : **Setup → Referentials → Value Lists...**.
- **Ce que fait l'utilisateur** : ajoute, désactive, réactive, ordonne les **project types** et **substantiation types**.
- **Résultat** : valeurs offertes par les formulaires Project et PN Level.
- **Sources** : 03-features.md.

### F-MAN-39 — Setup : Reset Workbook Data...
- **Déclencheur** : **Setup → Data Workbook → Reset Workbook Data...**.
- **Ce que fait l'utilisateur** : réinitialise les données.
- **Résultat** : seule commande qui détruit des données.
- **Sources** : 03-features.md.

### F-MAN-40 — Agenda : lecture par semaines
- **Déclencheur** : **Home → Navigate → Agenda** ; **Refresh Agenda**.
- **Ce que fait l'utilisateur** : lit le bloc **`-- Overdue --`** puis une table par semaine **`-- Week of yyyy-mm-dd --`** ; une ligne par activité en gras suivie de ses tâches ouvertes indentées ; colonnes **Activity**, **Task**, **Due date**, **Start by**, **Next action**, **Status**, **Flag**, **Comments**.
- **Résultat** : ligne d'information : jour/heure de génération, nombre d'activités en retard dont bloquées, nombre d'éléments sans date.
- **Sources** : 05-sop-agenda.md.

### F-MAN-41 — Agenda Filters... (Weeks shown)
- **Déclencheur** : **Agenda → View → Agenda Filters...** ; clic droit → **Agenda Filters...**.
- **Ce que fait l'utilisateur** : tape **Weeks shown**.
- **Résultat** : page redessinée une fois ; ligne 4 en lecture seule « **Weeks shown: N** » ; valeur enregistrée dans le classeur.
- **Sources** : 05-sop-agenda.md, 03-features.md.

### F-MAN-42 — Agenda : écrire un commentaire en cellule
- **Déclencheur** : saisie (ou collage, Delete, double clic) dans la cellule **Comments** (encadrée de gris).
- **Ce que fait l'utilisateur** : tape le commentaire de l'activité ou de la tâche.
- **Résultat** : enregistré dans l'activité/tâche (visible dans son formulaire et la vue Comments du Schedule), barre d'état « *Comment saved.* », page non régénérée ; annulable par **Undo ...**.
- **Sources** : 05-sop-agenda.md.

### F-MAN-43 — Agenda : agir sur une ligne
- **Déclencheur** : double clic (formulaire activité ou tâche, sauf dans Comments) ; clic droit : *Edit Activity…* / *Edit Task…*, *Postpone Follow-up…*, *Show in Schedule*, sous-menus **Activity**, **Task**, **PN Level**, **Project**, *Refresh Agenda*, *Copy*, *Undo …*.
- **Ce que fait l'utilisateur** : agit sur la ligne cliquée.
- **Résultat** : la page se régénère après un enregistrement.
- **Sources** : 05-sop-agenda.md.

### F-MAN-44 — Agenda : Show in Schedule
- **Déclencheur** : clic droit → ***Show in Schedule***.
- **Ce que fait l'utilisateur** : demande à localiser la ligne.
- **Résultat** : Project Schedule (activité projet) ou PN Level Schedule affiché (redessiné si périmé), cellule de l'activité sélectionnée (celle de la tâche en Tasks mode) ; rien n'est écrit ; avertissement si ligne filtrée, colonne cachée ou activité absente.
- **Sources** : 05-sop-agenda.md.

### F-MAN-45 — Agenda : Postpone Follow-up…
- **Déclencheur** : clic droit → ***Postpone Follow-up…*** ; champ **Next follow-up (does not change dates)** du formulaire d'activité.
- **Ce que fait l'utilisateur** : choisit au calendrier la date à laquelle revoir la ligne ; vider la date annule le report.
- **Résultat** : la ligne est classée à cette date, quitte `-- Overdue --`, **Next action** porte la date de report.
- **Sources** : 05-sop-agenda.md.

### F-MAN-46 — Project Schedule et PN Level Schedule (matrices)
- **Déclencheur** : **Home → Navigate → Project Schedule / PN Level Schedule**.
- **Ce que fait l'utilisateur** : lit et saisit dans une matrice : une ligne par projet (activités sans Part Number) ou par PN Level (groupés par projet) ; colonnes fixes puis une colonne par type d'activité, groupées par **Stage** (bande colorée au-dessus des titres, « (no stage) » sinon) ; ligne d'info (ligne 2) : « Last refreshed », « *View: <name>* », « *(modified)* », « *Hidden stages: …* », mode.
- **Résultat** : une cellule = « cette activité pour ce projet / ce PN Level » ; une colonne n'apparaît que lorsqu'une activité de son type existe.
- **Sources** : 04-sop-schedule.md.

### F-MAN-47 — Schedule Columns (choix des colonnes fixes)
- **Déclencheur** : **Schedule → View → Columns...** ; clic droit **View → Columns...** ; en-tête → **Choose Columns...**.
- **Ce que fait l'utilisateur** : deux listes **Available columns** (cachées, groupées par famille) / **Shown columns** (dans l'ordre) ; **Add >**, **< Remove**, double clic, **Move Up**, **Move Down**, **Default**, **OK**, **Cancel**.
- **Résultat** : la matrice se régénère avec ce choix, enregistré dans le classeur feuille par feuille (pour tous les utilisateurs) ; volets figés inchangés.
- **Sources** : 04-sop-schedule.md.

### F-MAN-48 — Menu d'en-tête du Schedule
- **Déclencheur** : clic droit sur un en-tête (titre de colonne ligne 4, bande stage/activité ligne 3, bande stage ligne 2 en Tasks mode).
- **Ce que fait l'utilisateur** : **Hide This Column**, **Choose Columns...**, **Add Activity...**, **Add Task...**, **Change Stage...**, **Change Color...**, **Freeze Panes Here** / **Unfreeze Panes**, **Refresh Table**, **Hide Stage**, **Show Stage** (sous-menu), **Show All Stages**, **Save View As...**, **Views** (sous-menu), **Manage Views...**, **Undo …**.
- **Résultat** : seules les entrées applicables à l'en-tête apparaissent ; rien n'est écrit avant OK/Save de la fenêtre ouverte, sauf Hide This Column, stages cachés et volets (affichage seulement).
- **Sources** : 04-sop-schedule.md, 03-features.md.

### F-MAN-49 — Hide Stage / Show Stage / Show All Stages
- **Déclencheur** : menu d'en-tête ; sous-menu **View** de la cellule (**Show Stage...** = petite fenêtre) ; **Schedule → View**.
- **Ce que fait l'utilisateur** : cache toutes les colonnes d'activité et de tâche des types d'un stage sur la feuille courante ; les réaffiche.
- **Résultat** : colonnes non dessinées (données inchangées) ; ligne d'info « *Hidden stages: …* ».
- **Sources** : 04-sop-schedule.md.

### F-MAN-50 — Vues nommées du Schedule
- **Déclencheur** : **Schedule → View** : liste « Views » (**Standard** + vues nommées, active cochée), **Save View**, **Save View As...**, **Manage Views...** (**Apply**, **Save View**, **Add**, **Edit** = renommer, **Delete**) ; sous-menu **Views** de l'en-tête.
- **Ce que fait l'utilisateur** : enregistre sous un nom ce que la feuille montre et le rappelle en un clic.
- **Résultat** : applique colonnes, mode, stages cachés et volets puis régénère ; vues stockées dans le classeur, partagées par l'équipe.
- **Sources** : 04-sop-schedule.md.

### F-MAN-51 — Modes d'affichage des cellules du Schedule
- **Déclencheur** : **Schedule → View** : **Dates**, **Next Deadline Date**, **Comments**, **Lead Time**, **Forecasted Cost**, bascule **Tasks**.
- **Ce que fait l'utilisateur** : choisit ce que montrent (et éditent) les cellules d'activité.
- **Résultat** : Dates : date/statut ; Next Deadline : échéance ; Comments : commentaire ; Lead Time : lead time (défaut du type en gris italique) ; Forecasted Cost : coût (gris italique = fermé ou spread manuel, verrouillé ; jaune pâle = converti d'une autre devise ; dernière colonne **Total Forecasted Cost** par ligne) ; **Tasks** ajoute les colonnes de tâches devant chaque activité.
- **Sources** : 03-features.md, 04-sop-schedule.md.

### F-MAN-52 — Filtrer le Schedule (filtre Excel persistant)
- **Déclencheur** : flèches de la ligne d'en-tête.
- **Ce que fait l'utilisateur** : filtre les lignes.
- **Résultat** : le filtre survit aux redessins (aussi sur Milestones et Baseline Comparison), sauf cas listés en règle.
- **Sources** : 04-sop-schedule.md.

### F-MAN-53 — Saisie dans les colonnes fixes
- **Déclencheur** : frappe ou collage dans une cellule de colonne fixe.
- **Ce que fait l'utilisateur** : modifie un champ du projet, de la part, du PN Level ou du supplier.
- **Résultat** : valeur enregistrée dans l'enregistrement propriétaire ; toutes les lignes qui le montrent se redessinent ; collage multi-lignes = une seule sauvegarde et un seul redessin.
- **Sources** : 04-sop-schedule.md.

### F-MAN-54 — Mass Update...
- **Déclencheur** : **Schedule → Update → Mass Update...** ; clic droit **Mass Update...**.
- **Ce que fait l'utilisateur** : sélectionne des cellules fixes/lignes (PN Level Schedule), des cellules d'activité ou des cellules de tâche ; coche les champs à changer et leur valeur ; **Replace**/**Append** pour Comments ; choix **Update the existing activities only** / **Create the missing activities** ; confirmation avec comptes.
- **Résultat** : « *N … updated (M values written)* » en barre d'état, une sauvegarde, un redessin ; fenêtre listant les échecs s'il y en a.
- **Sources** : 04-sop-schedule.md.

### F-MAN-55 — Undo (liste propre au Tracker)
- **Déclencheur** : **Schedule → Update → Undo** ; **Ctrl+Z** sur un Schedule ; clic droit **Undo …** (Schedules, Gantt, Agenda).
- **Ce que fait l'utilisateur** : reprend le dernier changement manuel, jusqu'à dix, en ordre inverse ; l'infobulle nomme le changement (« *Undo Edit Activity* », « *Undo change of 12 cells (Project Schedule)* »).
- **Résultat** : valeurs d'avant rétablies en une sauvegarde, Schedule redessiné, « *Undone: …* ».
- **Sources** : 04-sop-schedule.md.

### F-MAN-56 — Add Parts Activities (assistant de création en lot)
- **Déclencheur** : **Schedule → Activity → Add Parts Activities** ; clic droit ; en-tête **Add Activity...** (PN Level Schedule, type et PN Level présélectionnés).
- **Ce que fait l'utilisateur** : étape **PN Levels** (Available → Selected ; **Add**, **Add All**, **Remove**, **Remove All**, filtres **Project**, **Search**, **Clear Filters**) ; étape **Activity Types and Defaults** (types part-level, filtre **Stage**, **Search**, colonne **Already On** « 3 of 12 », **New Activity Type...**, **Values for every new activity** : statut, Start Date, Forecasted Completion Date, Forecasted Cost) ; étape **Review and Create** (une ligne par activité, **Result**, **Why**, **Show**, **Edit...**, **Remove**, **Remove Refused**, **< Back**, **Create N Activities**).
- **Résultat** : « *N activities created.* » ; ligne de compte : « *4 PN Levels x 3 Activity Types = 12 activities: 10 to create, 2 already exist (not changed)* ».
- **Sources** : 04-sop-schedule.md.

### F-MAN-57 — Create Here (une activité depuis une cellule)
- **Déclencheur** : **Schedule → Activity → Create Here** ; clic droit **Activity → Create Activity Here...**.
- **Ce que fait l'utilisateur** : sélectionne l'intersection ligne × type.
- **Résultat** : formulaire d'activité prérempli ; sur le Project Schedule crée une étape projet.
- **Sources** : 04-sop-schedule.md.

### F-MAN-58 — Add Project Activity
- **Déclencheur** : **Schedule → Activity → Add Project Activity** (grisé sur le PN Level Schedule) ; clic droit **Activity → Add Project Activity...** ; en-tête **Add Activity...** (Project Schedule).
- **Ce que fait l'utilisateur** : choisit l'**Activity Type** (étapes projet seulement ; **Stage** affiché), **Save**.
- **Résultat** : le Schedule se régénère et la nouvelle colonne apparaît.
- **Sources** : 04-sop-schedule.md.

### F-MAN-59 — Formulaire d'activité (Edit Activity)
- **Déclencheur** : **Schedule → Activity → Edit Activity** ; double clic ; clic droit ; Gantt ; Agenda ; Budget (double clic FORECAST).
- **Ce que fait l'utilisateur** : **Activity Information** (type parmi les types actifs du niveau, **Stage** lecture seule, **Status**, **Lead Time**) ; **Schedule Information** (**Start Date**, **Forecasted Completion Date**, **Completed On**, **Next follow-up (does not change dates)**) ; **Budget** (Estimated Cost, Forecasted Cost, Gap to Estimate, Currency, Expense Category, Budget Type, Spread, Budget (months), Budget (not dated), ligne ECE, **Spread...**) ; **Cancellation Justification** / **Cancelled By** ; commentaire ; section **Tasks** (**Add Task**, **Task Details**, **Delete**).
- **Résultat** : la matrice ne se redessine à la fermeture que si quelque chose a été enregistré.
- **Sources** : 04-sop-schedule.md.

### F-MAN-60 — Fenêtre Spread... (répartition manuelle mensuelle)
- **Déclencheur** : formulaire d'activité, **Spread = Manual** puis **Spread...** ; fenêtre **Spread** depuis la vue Forecasted Cost.
- **Ce que fait l'utilisateur** : **Total**, **Spread**, **Unallocated (Not dated)** ; mode **Amounts** / **Percentages of the Total** ; liste des mois ; boîte de saisie ; **Add month...**, **Spread evenly**, **Clear**, **OK**, **Cancel**.
- **Résultat** : les mois sont rendus au formulaire et écrits au **Save** du formulaire (un seul Undo pour l'activité et son spread).
- **Sources** : 04-sop-schedule.md.

### F-MAN-61 — Close Activity
- **Déclencheur** : **Schedule → Activity → Close Activity** ; choisir **COMPLETED** / **CANCELLED** dans le formulaire ; taper `Completed` / `Cancelled` dans la cellule.
- **Ce que fait l'utilisateur** : ferme l'activité.
- **Résultat** : **Completed On** = aujourd'hui si vide ; les tâches ouvertes sont fermées avec elle.
- **Sources** : 04-sop-schedule.md.

### F-MAN-62 — Justification d'annulation
- **Déclencheur** : formulaire d'activité, **Status = CANCELLED**, champ **Cancellation Justification** (2 lignes).
- **Ce que fait l'utilisateur** : écrit la raison, **Save**.
- **Résultat** : **Cancelled By** (verrouillé) montre le nom d'utilisateur Office et la date du jour.
- **Sources** : 04-sop-schedule.md.

### F-MAN-63 — Delete Activity / touche Delete
- **Déclencheur** : **Schedule → Activity → Delete Activity** ; clic droit ; touche *Delete* sur une ou plusieurs cellules.
- **Ce que fait l'utilisateur** : supprime (masque) l'activité ou efface la date selon ce que la cellule montre.
- **Résultat** : rapport dès qu'une activité a été supprimée : combien parties, combien de dates effacées, échecs et raisons ; un échec n'arrête pas le lot.
- **Sources** : 04-sop-schedule.md.

### F-MAN-64 — Tâches d'une activité (checklist)
- **Déclencheur** : section **Tasks** du formulaire d'activité ; **Schedule → Task** ; clic droit **Task** ; fenêtre **Tasks...** ; saisie en cellule en Tasks mode.
- **Ce que fait l'utilisateur** : **Add Task** (titre obligatoire et unique sur l'activité, statut, forecast date, completion date, commentaire multi-lignes) ; le formulaire se rouvre après chaque sauvegarde pour enchaîner ; **Task Details** ; **Delete** (une ou plusieurs, après confirmation).
- **Résultat** : tâches créées/modifiées/masquées ; sur une activité en création le libellé est *Tasks (available after save)*.
- **Sources** : 04-sop-schedule.md.

### F-MAN-65 — Formulaire PN Level (transition form)
- **Déclencheur** : clic droit **PN Level → Edit PN Level...** ; **Home → Data → PN Levels** ; **New PN Level**.
- **Ce que fait l'utilisateur** : deux vues **General** (sections **Project & Parts**, **Sourcing** / **Sourcing & ECE information**, **Team**, **Comments**, **Documents**, **Quotes**) et **PN Level Fields** (groupes Identification, Team and status, Numbers, RFA and QN, Quantities, Current supplier, Future supplier, PPAP and tooling, Raw material, Comments) ; **Save** / **Cancel** portent sur les deux vues.
- **Résultat** : à la création avec plusieurs parts, un PN Level par part.
- **Sources** : 04-sop-schedule.md.

### F-MAN-66 — Suppliers... (lignes de sourcing)
- **Déclencheur** : **Schedule → PN Level → Suppliers...** ; clic droit **PN Level → Suppliers...** ; section **Sourcing** du formulaire PN Level.
- **Ce que fait l'utilisateur** : **Add...** (formulaire **Sourcing Line**, par défaut `CURRENT` et `USD`), **Edit...** (double clic), **Delete** ; colonnes **Role**, supplier, USM/VSM, Plant, devise, **Unit Cost**, quota, **Quote**.
- **Résultat** : via **Suppliers...** chaque geste est écrit aussitôt ; via le formulaire PN Level, écrit au **Save**.
- **Sources** : 04-sop-schedule.md.

### F-MAN-67 — Désigner la quote d'une ligne de sourcing
- **Déclencheur** : formulaire **Sourcing Line**, liste **Quote**.
- **Ce que fait l'utilisateur** : choisit parmi les quotes du PN Level pour ce supplier (avec leur état) ou **(none)**.
- **Résultat** : **Unit Cost**, **NRE**, **Currency** prennent les valeurs de la quote ; **Quote State** « *Valid until …* ».
- **Sources** : 04-sop-schedule.md.

### F-MAN-68 — Delete PN Level
- **Déclencheur** : **Schedule → PN Level → Delete PN Level** (grisé sur le Project Schedule) ; clic droit **PN Level → Delete**.
- **Ce que fait l'utilisateur** : confirme.
- **Résultat** : PN Level masqué avec tout ce qu'il porte.
- **Sources** : 03-features.md, 04-sop-schedule.md.

### F-MAN-69 — Dater une activité (cellule ou Select Date...)
- **Déclencheur** : frappe de la date dans la cellule ; **Schedule → Dates → Select Date...** (calendrier).
- **Ce que fait l'utilisateur** : fixe la **Forecasted Completion Date** de l'activité.
- **Résultat** : cellule colorée selon l'échéance.
- **Sources** : 04-sop-schedule.md.

### F-MAN-70 — Taper un statut dans une cellule
- **Déclencheur** : frappe de `Open`, `In Progress`, `Blocked`, `Completed`, `Cancelled` dans une cellule d'activité.
- **Ce que fait l'utilisateur** : change le statut ou crée l'activité si la cellule est vide.
- **Résultat** : activité créée avec les clés de la cellule ; un closing status arrive avec la date du jour dans *Completed On*.
- **Sources** : 04-sop-schedule.md.

### F-MAN-71 — Update Line (recalcul des dates du projet de la ligne)
- **Déclencheur** : **Schedule → Dates → Update Line → From Selected Date... / From First Date... / From Last Date...** ; clic droit **Dates**.
- **Ce que fait l'utilisateur** : lance le calcul, lit l'aperçu (« *N forecast date(s) will be replaced…* »), confirme.
- **Résultat** : *Forecasted Completion Date* recalculées pour tout le projet de la ligne, deux niveaux.
- **Sources** : 04-sop-schedule.md.

### F-MAN-72 — Update All (recalcul de tous les projets)
- **Déclencheur** : **Schedule → Dates → Update All → From Selected Date... / From First Date... / From Last Date...**.
- **Ce que fait l'utilisateur** : idem pour tous les projets.
- **Résultat** : aperçu global avec lignes non calculées et projets sans date de départ, puis écriture après confirmation.
- **Sources** : 04-sop-schedule.md.

### F-MAN-73 — Dependencies... (fenêtre de dépendances)
- **Déclencheur** : **Schedule → Dates → Dependencies...** ; clic droit (cellule d'activité, sous-menu **Activity**).
- **Ce que fait l'utilisateur** : liste haute : activités de la ligne (*Activity*, *Code*, *Status*, *Due*, *Float*, *Critical*) ; liste basse : liens de l'activité sélectionnée (*Before*/*After*, activité liée, code, *Source*, date, float, *Note*) ; boutons **Go to linked activity**, **Show in Schedule**, **Refresh**, **< Lines** / **Open line >**.
- **Résultat** : fenêtre non modale, lecture seule ; s'ouvre sur l'activité de la cellule, sinon la ligne, sinon la liste des lignes.
- **Sources** : 04-sop-schedule.md.

### F-MAN-74 — Take Schedule Baseline...
- **Déclencheur** : **Home → Data → Projects → Take Schedule Baseline...** ; clic droit Schedule **Baseline** ; **Add** dans la liste des versions.
- **Ce que fait l'utilisateur** : renseigne 4 champs obligatoires : **Project** (ou **(All open projects)**), **Version Name**, **Reason**, **Approved By** (employé de la liste ou nom tapé) ; **OK**.
- **Résultat** : version figée ; barre d'état : numéro, nombre d'activités et tâches figées.
- **Sources** : 04-sop-schedule.md.

### F-MAN-75 — Schedule Baselines... (liste des versions)
- **Déclencheur** : **Home → Data → Projects → Schedule Baselines...**.
- **Ce que fait l'utilisateur** : lit **Version**, **Name**, **Taken On**, **Taken By**, **Approved By**, **Reason**, **State** ; **Add**, **Compare...**, **Details...** (double clic).
- **Résultat** : ni Edit ni Delete.
- **Sources** : 04-sop-schedule.md.

### F-MAN-76 — Compare Baselines... / feuille Baseline Comparison
- **Déclencheur** : **Home → Data → Projects → Compare Baselines...** ; clic droit **Baseline** ; **Compare...**.
- **Ce que fait l'utilisateur** : choisit la version **A** et **B** (autre version ou **Current dates**).
- **Résultat** : feuille **Baseline Comparison** (lecture seule, filtrable) : en-tête (projet, A, B, version altérée en rouge), **Late activities**, **Biggest slip (days)**, **Slips most**, **End date (A)**, **End date (B)**, **End date gap (days)**, lignes ajoutées/retirées, puis une ligne par activité et tâche : **Project**, **PN Level**, **Activity**, **Date A**, **Date B**, **Gap (days)**, **Added / Removed**, **Status A**, **Status B**. Refresh = **Refresh Comparison**.
- **Sources** : 04-sop-schedule.md.

### F-MAN-77 — Gantt Chart
- **Déclencheur** : **Home → Navigate → Gantt Chart** ; **Gantt → Refresh Gantt** ; **Gantt → Gantt Settings...**.
- **Ce que fait l'utilisateur** : règle **Scope**, **Time scale**, **Show closed activities**, **Show critical path**, niveaux **Project rows**, **Part rows**, **Activity rows**, **Task rows**, **Stage rows**, **Gate milestones** ; **OK**.
- **Résultat** : ligne projet en gras, ses étapes projet, puis chaque part indentée suivie de ses activités ; colonnes **Item**, **Stage** (3e colonne), axe du temps ; ligne d'info : scope, échelle, nombre de lignes, activités sans date de fin ; légende ; ligne rouge « aujourd'hui ».
- **Sources** : 04-sop-schedule.md, 03-features.md.

### F-MAN-78 — Gantt : Baseline...
- **Déclencheur** : **Gantt → Baseline...** ; clic droit **View → Baseline...**.
- **Ce que fait l'utilisateur** : choisit pour un projet la version de Schedule baseline à dessiner ou **(none)**.
- **Résultat** : ligne épaisse gris foncé sous les barres des activités, parts, stages et projet ; la ligne sous la ligne d'info nomme les versions montrées (en rouge si **Altered**).
- **Sources** : 04-sop-schedule.md.

### F-MAN-79 — Gantt : agir sur une ligne
- **Déclencheur** : double clic (formulaire de la ligne) ; clic droit (menus **Project**, **PN Level**, **Part**, **Activity**, **Task**, **Documents**, **View** : **Show This Project Only**, **Show All Projects**, **Gantt Settings...**, **Baseline...** ; **Lists** ; **Refresh Gantt** ; **Copy** ; **Undo ...**).
- **Ce que fait l'utilisateur** : édite les enregistrements par leurs fenêtres habituelles.
- **Résultat** : le Gantt n'est pas redessiné après un Save (barre d'état « *Saved. The Gantt chart is not redrawn by itself…* ») ; **Delete Activity** confirmé redessine aussitôt.
- **Sources** : 04-sop-schedule.md.

### F-MAN-80 — Feuille Milestones
- **Déclencheur** : **Home → Navigate → Milestones** ; **Refresh Milestones**.
- **Ce que fait l'utilisateur** : lit ligne 4 (filtre en vigueur : **Show**, **Project**, « 12 of 45 Milestone(s) »), ligne 5 (cinq compteurs : **Late**, **Due in 4 weeks**, **Missing required**, **Cancelled without justification**, **Done**), puis une ligne par Milestone (par part pour un Milestone de part) : **Project**, **Milestone**, **Part**, **Milestone Date**, **State**, **Required Closed** (« 3/5 »), **Missing**, **Missing Types**, **Cancelled Without Justification**, **Days Late**.
- **Résultat** : les plus en retard en haut ; ligne d'info : nombre de Milestones et projets, date du calcul, durée.
- **Sources** : 04-sop-schedule.md.

### F-MAN-81 — Milestone Filters...
- **Déclencheur** : **Milestones → View → Milestone Filters...** ; clic droit **View** (cinq filtres d'état, **Show All Milestones**, **Milestone Filters...**).
- **Ce que fait l'utilisateur** : choisit **Show** et **Project** (vide = tous).
- **Résultat** : feuille redessinée une fois ; filtres enregistrés dans le classeur et conservés par Refresh.
- **Sources** : 04-sop-schedule.md.

### F-MAN-82 — Milestone Detail...
- **Déclencheur** : double clic sur une ligne Milestone ; clic droit **Milestone Detail...**.
- **Ce que fait l'utilisateur** : lit un texte défilant (**Copy text**, **OK**) : nom du Milestone, part, état, date, puis chaque activité requise avec son état : **Closed**, **Open**, **Open, due after the gate**, **Cancelled without justification**, **Missing**.
- **Résultat** : si des activités manquantes peuvent être créées, une question courte suit.
- **Sources** : 04-sop-schedule.md.

### F-MAN-83 — Add Missing Activities...
- **Déclencheur** : question après Milestone Detail ; clic droit **Activity → Add Missing Activities...**.
- **Ce que fait l'utilisateur** : répond **Yes** à « Add Missing: create the N missing activities of <Milestone>, open and without date? ».
- **Résultat** : une activité **Open** sans date par type manquant (sur le projet ou sur la part), avec le lead time par défaut du type ; message du nombre créé ; feuille reconstruite.
- **Sources** : 04-sop-schedule.md.

### F-MAN-84 — Feuille Budget (matrice hiérarchique)
- **Déclencheur** : **Home → Navigate → Budget** ; **Project → Open Budget**.
- **Ce que fait l'utilisateur** : lit/saisit une matrice projet (lignes de total) → **PN Level** → **Budget Type** → **Expense Category** → **Activity**, colonne **View** (type d'entrée), colonnes mensuelles puis annuelles, **Before**, **After**, **Not dated**, **Total** ; boutons +/− de plan.
- **Résultat** : lignes 4 et 5 en lecture seule rappelant les filtres en vigueur (et « *Actuals closed through: Oct 2026* ») ; notice au-dessus de la table (devise, avertissements).
- **Sources** : 06-sop-budget.md.

### F-MAN-85 — Budget Filters...
- **Déclencheur** : **Budget → View → Budget Filters...** ; clic droit **View → Budget Filters...**.
- **Ce que fait l'utilisateur** : règle **Project**, **View**, **Budget Type**, **Activity Status**, **Activity Types...** (fenêtre : **Search**, **Tick Shown**, **Clear All**), **From** / **To**, **Detailed Months**, **Baseline Version**, **Level**, **Past Months**, **Currency**, **Show the project total**, **Show totals by Budget Type and Expense Category** ; **OK** / **Cancel**.
- **Résultat** : table redessinée une seule fois ; filtres conservés dans le classeur.
- **Sources** : 06-sop-budget.md.

### F-MAN-86 — Saisir un montant ACTUAL en cellule
- **Déclencheur** : frappe dans une cellule **bleue** d'un mois détaillé d'une ligne **ACTUAL** (vues ACTUAL, FORECAST + ACTUAL, ALL).
- **Ce que fait l'utilisateur** : tape, modifie ou vide le montant.
- **Résultat** : matrice régénérée ; vider supprime l'entrée.
- **Sources** : 06-sop-budget.md.

### F-MAN-87 — Add Entry (formulaire d'entrée ACTUAL)
- **Déclencheur** : **Budget → Entries → Add Entry** ; double clic sur un mois ACTUAL (**Edit Month...**) ; **Entries of this Cell** → **Open**.
- **Ce que fait l'utilisateur** : choisit **PN Level (part)** ou l'activité (filtre **Stage filter**, recherche), **Period Month**, montant, **PO Number** (liste des PO du projet avec statut), **Create PO**, **Source Reference**, **Comments** ; **Save** / **Delete** / **Cancel**.
- **Résultat** : entrée ACTUAL créée/modifiée/supprimée.
- **Sources** : 06-sop-budget.md.

### F-MAN-88 — Delete Line
- **Déclencheur** : **Budget → Entries → Delete Line** ; clic droit **Budget → Delete Line...**.
- **Ce que fait l'utilisateur** : supprime les entrées directes de la ligne sélectionnée.
- **Résultat** : entrées ACTUAL supprimées (raison demandée pour les mois clos).
- **Sources** : 06-sop-budget.md.

### F-MAN-89 — Close Month... / Reopen Month...
- **Déclencheur** : **Budget → Entries → Close Month... / Reopen Month...** ; clic droit **Budget** ; rappel automatique à l'activation du Budget à partir du 20.
- **Ce que fait l'utilisateur** : répond **Yes** à « *Close Oct 2026 for the actuals?* » / « *Reopen Oct 2026 for the actuals?* ».
- **Résultat** : ligne des filtres « *Actuals closed through: Oct 2026* » ; cellules du mois non bleues ; ligne au log (qui, quel mois, quand).
- **Sources** : 06-sop-budget.md.

### F-MAN-90 — Correct a Closed Month
- **Déclencheur** : automatique lors d'une modification d'un ACTUAL d'un mois clos (frappe, effacement, collage, Delete, formulaire, Delete Line).
- **Ce que fait l'utilisateur** : tape **Reason for the correction** (obligatoire), **Save Correction**.
- **Résultat** : montant écrit ; une ligne de journal (ancien → nouveau montant, auteur, date, heure, raison).
- **Sources** : 06-sop-budget.md.

### F-MAN-91 — Corrections... / Corrections of this Month...
- **Déclencheur** : **Budget → Entries → Corrections...** ; clic droit **Budget → Corrections...** ; clic droit sur un mois clos ACTUAL → **Corrections of this Month...**.
- **Ce que fait l'utilisateur** : lit (lecture seule, plus récentes d'abord) date/heure, auteur, mois, ligne (budget type, expense category, activity), ancien → nouveau montant, raison.
- **Résultat** : aucune écriture.
- **Sources** : 06-sop-budget.md.

### F-MAN-92 — Entries of this Cell
- **Déclencheur** : double clic sur une cellule ACTUAL qui contient plusieurs entrées.
- **Ce que fait l'utilisateur** : choisit une entrée (montant, **PO Number**, **Comments**), **Open**.
- **Résultat** : formulaire de l'entrée.
- **Sources** : 06-sop-budget.md.

### F-MAN-93 — Taper le forecast d'une activité (Manual en montants)
- **Déclencheur** : frappe dans un mois détaillé de la ligne FORECAST d'une activité dont le Spread est Manual en montants.
- **Ce que fait l'utilisateur** : tape le montant du mois.
- **Résultat** : le mois du spread manuel prend le montant ; total et Forecasted Cost suivent ; Budget redessiné.
- **Sources** : 06-sop-budget.md.

### F-MAN-94 — Forecast of the Cell (d'une cellule à ses activités)
- **Déclencheur** : double clic sur une cellule FORECAST (activité → formulaire d'activité ; total/sous-total → fenêtre) ; clic droit **Open Activity...**, **Activities of this cell...**, **Edit Adjustment...**.
- **Ce que fait l'utilisateur** : lit la liste (plus gros montant d'abord) : **Activity**, **Expense Category**, **Budget Type**, **Month**, **Amount**, **Spread** (« *to review* ») ; **Open** (ou double clic).
- **Résultat** : à la fermeture du formulaire la liste est relue ; à la fermeture de la liste le Budget est redessiné.
- **Sources** : 06-sop-budget.md.

### F-MAN-95 — Fixer le total FORECAST d'un mois (ADJUSTMENT)
- **Déclencheur** : frappe dans une cellule mensuelle bleue du total FORECAST.
- **Ce que fait l'utilisateur** : fenêtre **Forecast Total - Mar 2027** (total calculé sans ajustement, montant tapé, différence ; **Budget Type of the adjustment** sous ALL) ; **Reason** (obligatoire) ; **Save adjustment** / **Remove adjustment** / **Cancel**.
- **Résultat** : ligne **ADJUSTMENT** du budget type en fin de table portant la différence ; le total du mois montre exactement le montant tapé.
- **Sources** : 06-sop-budget.md.

### F-MAN-96 — Ajuster un sous-total (Adjust a Subtotal)
- **Déclencheur** : frappe dans une cellule mensuelle d'un sous-total ACTUAL ou FORECAST (category, budget type, PN Level).
- **Ce que fait l'utilisateur** : fenêtre **Adjust a Subtotal - Nov 2026** (ce que font les lignes, total tapé, différence, où elle est enregistrée) ; **Reason** ; **Save adjustment**.
- **Résultat** : ligne **Adjustment** en dernier sous le sous-total ; chaque ligne au-dessus compte la différence.
- **Sources** : 06-sop-budget.md.

### F-MAN-97 — Ajuster un total de projet
- **Déclencheur** : frappe dans le total ACTUAL ou dans une ligne du bloc de totaux par budget type / catégorie.
- **Ce que fait l'utilisateur** : même fenêtre et raison que pour un sous-total.
- **Résultat** : différence enregistrée dans le groupe **Unknown PN Level**, en fin de table.
- **Sources** : 06-sop-budget.md.

### F-MAN-98 — Afficher le Budget dans une autre devise
- **Déclencheur** : **Budget Filters... → Currency**.
- **Ce que fait l'utilisateur** : choisit une autre devise.
- **Résultat** : tous les montants convertis ; notice « *READ-ONLY -- amounts converted from USD (the currency of the project) to CAD at 1 USD = 1.3514 CAD…* » ; table en lecture seule.
- **Sources** : 06-sop-budget.md.

### F-MAN-99 — Coller un bloc de cellules dans le Budget
- **Déclencheur** : collage, **Delete** ou poignée de recopie sur des colonnes mensuelles.
- **Ce que fait l'utilisateur** : applique plusieurs montants en une opération.
- **Résultat** : « *N cell(s) updated. Cells skipped: …* » (écrit + sauté = tout le collage) ou refus global selon les règles.
- **Sources** : 06-sop-budget.md.

### F-MAN-100 — Replier la table par niveau
- **Déclencheur** : filtre **Level** ; boutons **+/−** de la marge.
- **Ce que fait l'utilisateur** : coupe la table au niveau voulu.
- **Résultat** : les lignes restantes portent la somme ; on lit, on ne saisit pas à un niveau replié.
- **Sources** : 06-sop-budget.md.

### F-MAN-101 — Cycle de révision de la baseline budgétaire
- **Déclencheur** : **Budget → Baseline** : **Start Revision**, **Update Draft from Forecast**, **Apply Revision**, **Discard Revision** ; clic droit **Baseline**.
- **Ce que fait l'utilisateur** : ouvre un draft (**Start the draft from** : **The forecast of today** / **Blank: no amount, typed in the Budget**), le retape ou le reprend du forecast, l'approuve (qui approuve obligatoire ; référence de changement et commentaire optionnels), ou l'abandonne.
- **Résultat** : « *Baseline vN approved. It is now read-only: start a revision to change it again.* » ; rapport court après prise depuis le forecast (lignes, total, not dated, actuals des annulées, NOT COUNTED).
- **Sources** : 06-sop-budget.md.

### F-MAN-102 — Taper le draft de baseline
- **Déclencheur** : frappe/collage dans les mois bleus des lignes BASELINE pendant une révision ouverte.
- **Ce que fait l'utilisateur** : tape un montant, vide une cellule, colle une rangée de mois.
- **Résultat** : montant enregistré aussitôt, marqué comme tapé à la main.
- **Sources** : 06-sop-budget.md.

### F-MAN-103 — Consulter une version passée de la baseline
- **Déclencheur** : **Budget Filters... → Baseline Version** (numéro).
- **Ce que fait l'utilisateur** : tape un numéro de version.
- **Résultat** : matrice en lecture seule sur cette version (les lignes ACTUAL restent éditables en vue ALL).
- **Sources** : 06-sop-budget.md.

### F-MAN-104 — Compare Versions (baseline budgétaire)
- **Déclencheur** : **Budget → Baseline → Compare Versions** ; **Variance → Compare Versions** ; clic droit.
- **Ce que fait l'utilisateur** : lance la comparaison.
- **Résultat** : différences, élément par élément, entre la dernière version et la précédente ; dernière ligne sur le not dated de chacune.
- **Sources** : 06-sop-budget.md.

### F-MAN-105 — Budget Variance (rapport)
- **Déclencheur** : **Budget → Tools → Show Variance** ; **Home → Navigate → Variance** ; **Variance → Refresh Variance** ; **Back to Budget**.
- **Ce que fait l'utilisateur** : lit **Item**, **Budget (BAC)**, **Estimate at Completion (EAC)**, **Actual (AC)**, **Variance at Completion (VAC)**, **Estimate to Complete (ETC)** ; puis **Cost indicators**, **Commitments and budget changes**, **Earned value**, table des purchase orders, **Monthly variance - Forecast (MML) vs Actual**.
- **Résultat** : rapport en lecture seule.
- **Sources** : 06-sop-budget.md.

### F-MAN-106 — Variance Filters...
- **Déclencheur** : **Variance → Variance Filters...** ; clic droit **View → Variance Filters...**.
- **Ce que fait l'utilisateur** : choisit **Project**, **Baseline Version**, **Show the project total**, **Status Month**.
- **Résultat** : rapport reconstruit une fois si un filtre a changé ; projet et version partagés avec le Budget.
- **Sources** : 06-sop-budget.md.

### F-MAN-107 — Comment Variance...
- **Déclencheur** : double clic sur un mois de la Monthly variance ; clic droit **Comment Variance...** ; **Variance → Comment Variance...**.
- **Ce que fait l'utilisateur** : formulaire **Add Project Event** prérempli (projet, **Budget Month**, description « *Variance of Nov 2026:* ») ; **Save Event**.
- **Résultat** : rapport reconstruit ; colonne **Events** incrémentée.
- **Sources** : 06-sop-budget.md.

### F-MAN-108 — Project Events... (journal des événements)
- **Déclencheur** : **Budget → Tools → Project Events...** ; **Variance → Project Events...**.
- **Ce que fait l'utilisateur** : liste (plus anciens d'abord) : **Event Date**, **Budget Month**, **PN Level**, **Category**, **Description**, **Created By** ; **Add...**, **Edit...** (double clic, Enter), **Delete**, **Filter...** (Project, Budget Month).
- **Résultat** : événements créés/modifiés/supprimés (annulables par Undo).
- **Sources** : 06-sop-budget.md.

### F-MAN-109 — Purchase Orders (formulaire et lignes)
- **Déclencheur** : **Home → Data → Purchase Orders → All ... → Add** ; **Create PO** depuis Add Entry ; double clic sur une ligne d'ordre du Budget Variance ; clic droit **Edit Purchase Order...**.
- **Ce que fait l'utilisateur** : **PO Number**, **Project**, **Supplier** (obligatoires), **Status**, **Currency**, dates ; section **Lines** : **Add...** (formulaire **Purchase Order Line** : PN Level du projet pas encore dans l'ordre, **Amount**), **Edit...**, **Delete** ; **Save**.
- **Résultat** : **Amount** de l'ordre = somme des lignes ; lignes enregistrées au Save seulement.
- **Sources** : 06-sop-budget.md.

### F-MAN-110 — Check Orders
- **Déclencheur** : **Budget → Tools → Check Orders**.
- **Ce que fait l'utilisateur** : lance le contrôle.
- **Résultat** : trouve les purchase orders dont le montant diffère de la somme de leurs lignes et propose de corriger.
- **Sources** : 03-features.md.

### F-MAN-111 — Copie du forecast pour Power BI
- **Déclencheur** : automatique à chaque sauvegarde du classeur.
- **Ce que fait l'utilisateur** : rien.
- **Résultat** : une ligne par activité et mois, plus une ligne sans mois pour la part Not dated ; ajustements comptés ; Start Date écrite dans les données.
- **Sources** : 06-sop-budget.md, 04-sop-schedule.md.

### F-MAN-112 — Import From WATS (rapport de transition Gate A)
- **Déclencheur** : **Import → From Excel → From WATS** ; guide **Import from WATS...**.
- **Ce que fait l'utilisateur** : choisit le fichier (lu sans rien écrire ; si ouvert dans Excel : « *'…' is open in Excel. Close it and import it?* ») ; fenêtre **Import Options** (4 cases indépendantes avec compteurs, liste des valeurs que Replace/Clear changeraient, **Copy text**) ; **Import** / **Cancel** (« *Import cancelled: nothing was written.* »).
- **Résultat** : fenêtre de rapport **PN Level Import Completed** (ou **… Completed with Rejections**) : état en première ligne (« *Import succeeded.* », « *Import completed with rejections: …* », « *Import completed, except Gate A and IPT activities: …* », « *Import interrupted: …* ») puis log : options, compteurs, une ligne par champ (written, same, replaced, cleared, different, refused), colonnes manquantes, valeurs remplacées/effacées, enregistrements non créés, erreurs et avertissements ; **Copy text**.
- **Sources** : 07-sop-imports-documents.md.

### F-MAN-113 — Import ECE Estimate (assistant en 5 étapes)
- **Déclencheur** : **Import → From Excel → ECE Estimate** ; guide **Import ECE...**.
- **Ce que fait l'utilisateur** : parcourt *Source > Activity mapping > Part mapping > Project steps > Import* (**Next**, **< Back**, **Cancel**) : choisit le projet cible (Search) et lit **Warnings** ; mappe chaque colonne ECE à un type d'activité (**< Map**, **Do not map**, **New Activity Type…**, **Edit type...**) ; répond pour les activités sans part (**Project level** / **Ignore** / **Clear**) ; mappe les parts non trouvées et les lignes sans part number (part du projet via **< Map** / **Unmap**, **Project level**, **Ignore**) ; choisit le project step des lignes sans part (**< Map**, **(no activity)**, **Clear**, **New Activity Type...**) ; lit le **Summary** et coche **Add** / **Replace** / **Remove** ; **Import**.
- **Résultat** : rapport « *ECE import complete* » (ou « *… with warnings* ») : fichier et feuille, mode de comparaison (*first import*, *re-import*, *update of …*, *additional estimate*), cases, lignes ajoutées/remplacées/retirées/gardées, colonnes non mappées, coût du dossier par catégorie, section Information, estimations recalculées/effacées, Forecasted Costs alignés, estimations changées sous un Forecasted Cost manuel, warnings, détail des lignes remplacées/retirées ; **Copy text**.
- **Sources** : 07-sop-imports-documents.md.

### F-MAN-114 — ECE : autre fichier dans le projet (update ou additional estimate)
- **Déclencheur** : assistant ECE, fenêtre *Step 1 - Source: another ECE file in the project* (quand le projet a déjà le dossier d'un autre fichier ECE et aucun de celui-ci).
- **Ce que fait l'utilisateur** : choisit **Update of <fichier>** (un choix par dossier, « *ECE_v1.xlsx: 120 row(s), estimated cost 12,345.00* ») ou **Additional estimate (a separate folder)**.
- **Résultat** : update → comparé à ce dossier, renommé au nom du nouveau fichier ; additional → dossier propre, estimations additionnées par activité.
- **Sources** : 07-sop-imports-documents.md.

### F-MAN-115 — Documents (références externes) d'un projet ou d'un PN Level
- **Déclencheur** : section **Documents** (onglet **Comments & Documents** du formulaire Project ; bas du formulaire PN Level) ; **Home → Documents → Documents... / Project Documents...** ; clic droit **Documents**.
- **Ce que fait l'utilisateur** : **Add...** (type — liste fermée —, numéro, statut, date d'approbation, propriétaire), **Details...** / **Edit** / double clic, **Delete**, **Open**.
- **Résultat** : document suivi avec type, numéro, statut, **Approved On**, owner ; colonne `Doc`.
- **Sources** : 07-sop-imports-documents.md.

### F-MAN-116 — Attacher / remplacer / détacher un fichier
- **Déclencheur** : **Details...** → **Attach...** ; une fois attaché, bouton **Document...** (Yes = remplacer, No = détacher, Cancel = suggéré).
- **Ce que fait l'utilisateur** : choisit le fichier.
- **Résultat** : fichier copié dans le dossier du projet sous `<project number> \ <type code>` ; le champ **Document** montre l'emplacement.
- **Sources** : 07-sop-imports-documents.md.

### F-MAN-117 — Supplier quotes d'un PN Level
- **Déclencheur** : section **Quotes** du formulaire PN Level ; **Home → Documents → Quotes...** ; clic droit **Documents → Quotes...**.
- **Ce que fait l'utilisateur** : **Add...** (formulaire **New Quote** : **Supplier**, **Quote Number**, **Received On**, **Expires On**, **Unit Price**, **NRE**, **Currency**, **Comments**), **Details...**, **Attach...**, **Document...**, **Open**, **Delete**.
- **Résultat** : liste des quotes avec supplier, numéro, expiration, prix et devise, état, colonne `Doc`.
- **Sources** : 07-sop-imports-documents.md.

### F-MAN-118 — Document Types... (catalogue)
- **Déclencheur** : **Setup → Documents → Document Types...** ; **Restore Default Document Types**.
- **Ce que fait l'utilisateur** : **Add** (code, nom, form number, **scope** project ou PN Level, actif), **Edit**, **Move Up**, **Move Down**, **Deactivate**, **Activate**.
- **Résultat** : types offerts dans les formulaires selon leur portée et leur ordre.
- **Sources** : 07-sop-imports-documents.md.

### F-MAN-119 — Activity Types (catalogue) : formulaire et liste
- **Déclencheur** : **Home → Data → Activity Types → Add... / All Activity Types...** ; **New Activity Type...** (assistants) ; en-tête **Change Stage...** ; **Edit type...** (import ECE).
- **Ce que fait l'utilisateur** : renseigne nom, **Code** (lecture seule, formé au Save), **Stage**, **Level** (PN Level / Project), lead time par défaut, *Default Status*, **Active**, **Default Expense Category**, **Default Budget Type**, section *Predecessors* (liste *Catalogue types* filtrable → **Add >** / **< Remove**, colonnes *Code*, *Name*, *Stage*), task template ; dans la liste : **Move Up** / **Move Down**, **Activate** / **Deactivate**.
- **Résultat** : « *Activity type saved, code PILOT_RUN.* » ; colonnes *Stage* et *Predecessors* de la liste mises à jour ; le Schedule suit au prochain Refresh.
- **Sources** : 08-rules.md.

### F-MAN-120 — Change of level (changement de niveau d'un type)
- **Déclencheur** : **Save** du formulaire d'un type dont le **Level** a changé et qui a des activités sur l'ancien niveau.
- **Ce que fait l'utilisateur** : lit la fenêtre **Change of level** (compte, liste projet par projet de ce que Convert ferait ou « *NOT converted:* » + raison, ce que Delete emporte) ; choisit *Convert the activities (recommended)* (défaut), *Delete the activities* ou, au second passage, *Leave them as they are* ; **Save the type** / **Cancel**.
- **Résultat** : rapport **Change of level** projet par projet avec totaux vérifiés avant/après ; mêmes lignes au log.
- **Sources** : 08-rules.md.

### F-MAN-121 — Project Stages (fenêtre des stages)
- **Déclencheur** : **Home → Data → Project Stages** ; **Change Color...** sur une colonne d'activité.
- **Ce que fait l'utilisateur** : liste **Stages, in their order** ; champs **Name**, **Colour, in hex (RRGGBB)**, **On Transitions (also on the part rows)** + **Apply** ; **Move Up**, **Move Down**, **Add** (« New Stage », identifiant neuf ex. S07), **Remove**, **Restore Defaults**, **OK** / **Cancel**.
- **Résultat** : « *Project stages saved.* » ; liste des types, formulaire d'activité et Gantt suivent.
- **Sources** : 08-rules.md.

### F-MAN-122 — Milestone Templates (gestion)
- **Déclencheur** : **Home → Data → Milestone Templates**.
- **Ce que fait l'utilisateur** : **New From Catalogue** (sept Milestones du parcours), **New Empty**, **Duplicate**, **Name** + **Rename**, **Delete**, **Assign To Projects**, **Edit Milestones...**, **OK**.
- **Résultat** : « *Milestone templates saved.* » (+ « *N project(s) now follow '…'.* ») ; la liste montre pour chaque template le nombre de projets qui le suivent.
- **Sources** : 08-rules.md.

### F-MAN-123 — Template Milestones (Milestones d'un template)
- **Déclencheur** : **Milestone Templates → Edit Milestones...**.
- **Ce que fait l'utilisateur** : **Add** (« New Milestone »), **Remove**, **Move Up**, **Move Down**, **Name** + **Apply**, **Level** (PROJECT ou PN Level), coche des types obligatoires (types actifs du niveau, avec leur stage), **Closing Activity** (parmi les types cochés, ou **(none)**) ; **OK** puis **OK** de Milestone Templates.
- **Résultat** : la feuille Milestones suit au prochain Refresh.
- **Sources** : 08-rules.md.

### F-MAN-124 — Phase Templates (gestion)
- **Déclencheur** : **Home → Data → Phase Templates**.
- **Ce que fait l'utilisateur** : **Add** (**Start From** : **Empty** ou **Copy of …**), **Edit** (fenêtre **Template Activities**), **Delete**, **Assign To Project...**, **Apply To Project...**, **Rename Template...**.
- **Résultat** : la liste montre chaque template, son nombre d'activités et de projets suiveurs ; après Apply, fenêtre **Phase Template Applied** (activités et tâches créées, nommées ; ce qui est sauté ; PN Levels sans Substantiation Type).
- **Sources** : 08-rules.md.

### F-MAN-125 — Template Activities (activités d'un Phase Template)
- **Déclencheur** : **Phase Templates → Edit**.
- **Ce que fait l'utilisateur** : liste par phase (type, level, **Substantiation Types**, lead time, predecessors, nombre de tâches) ; **Add** (fenêtre **Add Activities**, colonne **In The Template For**, **Add Selected**) ; **Edit** (**Lead Time**, **Predecessors** codes séparés par « ; », **Substantiation Types (e.g. CR; CRAM; empty: all)**, **Tasks** une par ligne) ; **Delete**.
- **Résultat** : template modifié ; les activités déjà créées dans les projets restent.
- **Sources** : 08-rules.md.

### F-MAN-126 — Colonne Phase Template du Project Schedule
- **Déclencheur** : saisie dans la colonne **Phase Template** du Project Schedule.
- **Ce que fait l'utilisateur** : tape l'identifiant **PTPL-NN** (lu d'abord) ou le nom ; vide = ne suit plus de template.
- **Résultat** : change seulement le template suivi ; ne crée rien.
- **Sources** : 08-rules.md.

### F-MAN-127 — Mise à jour automatique des données par défaut et de la structure
- **Déclencheur** : automatique à la première ouverture en écriture après une nouvelle version.
- **Ce que fait l'utilisateur** : rien (puis Ctrl+S).
- **Résultat** : copie de sauvegarde puis migration ; ajout de ce qui manque (types, template **eSync**…) ; barre d'état « *Tracker data updated: activity type … added.* » ; message « *Tracker update* ».
- **Sources** : 08-rules.md.

### F-MAN-128 — Catalogue d'activités livré (parcours du coordonnateur)
- **Déclencheur** : création d'un tracker (**New Data Workbook**, **Demo Workbook**, **Import Tracker v1**) ou mise à jour des données par défaut.
- **Ce que fait l'utilisateur** : rien ; il modifie ensuite le catalogue par **Home → Data → Activity Types**.
- **Résultat** : le tracker contient les types d'activité livrés, classés par stage, chacun avec son niveau (P = project, N = PN Level), son code et, pour certains, le type de Document qu'il produit ; un type livré (`TAKEOVER_POST_GC_5012`, « Post Gate C - 5012 ») est **inactif**. Liste complète en C-MAN (catalogue par stage).
- **Sources** : parcours-coordonnateur.md § 4.

### F-MAN-129 — Phase Template eSync livré avec trois variantes
- **Déclencheur** : première ouverture en écriture d'un tracker (une fois par tracker).
- **Ce que fait l'utilisateur** : rien ; le template se modifie ensuite dans **Home → Data → Phase Templates**, jamais dans le code.
- **Résultat** : template **eSync** (« Resourcing Template for Active Projects ») : 11 activités communes (étapes projet) + variantes PN Level **CR**, **CRAM** (sert CRAM et MD-CRAM), **QS**, avec lead times et prédécesseurs (détail en C-MAN).
- **Sources** : parcours-coordonnateur.md § 5 ; 10-glossary.md.

### F-MAN-130 — Task templates documentés mais non livrés
- **Déclencheur** : sans objet (état du produit).
- **Ce que fait l'utilisateur** : écrit ses propres listes de tâches dans le task template d'un type ou dans ses Phase Templates.
- **Résultat** : un nouveau tracker est livré sans aucun task template ; les checklists documentées (Pre-Gate A Completion, Gate A Completion, eCAR Approval, Gate B Approval, Supplier Kick-off Meeting, Gate B Completion, 5012 Approval, Side by Side, Gate C Approval, Post-Gate C Buyer Checklist) restent une référence (C-MAN).
- **Sources** : parcours-coordonnateur.md § 3-4 ; 10-glossary.md.

### F-MAN-131 — Champ Project Phase du projet
- **Déclencheur** : formulaire Project.
- **Ce que fait l'utilisateur** : choisit **Project Phase** parmi Initiating, Defining, Planning, Launching, Executing, Closing.
- **Résultat** : champ informatif du projet, distinct des stages (qui ne le remplacent pas).
- **Sources** : parcours-coordonnateur.md § 3.

### F-MAN-132 — Évolutions prévues (feuille de route, non livrées)
- **Déclencheur** : sans objet — besoins exprimés, à prévoir comme extensions de l'application cible.
- **Ce que fait l'utilisateur** : —
- **Résultat** : (à faire) terminologie approuvée des PC remplaçant les termes vagues (V-126) ; projet passant à COMPLETED au passage de Gate C (V-128) ; projets Completed/Cancelled masqués des vues sauf demande (V-130) ; champs et statuts de projet alignés sur SPARK avec leurs value lists (V-158, V-131) ; PN Level importé d'une archive sans sa part relié quand la part est créée (V-290) ; un nouveau DVP met à jour projet et budget sans doublons (V-132) ; import des actuals du fichier Managed par projet et mois, et analyse mensuelle par projet et catégorie (V-133, V-136) ; fenêtre de choix des colonnes plus petite (V-140) ; saisie d'un lead time et d'un prédécesseur sans formule (V-142) ; dates de PO influençant le Schedule (V-143) ; choix champ par champ de ce qui est importé de WATS ou ECE (V-150) ; import de champs d'autres systèmes (flag PPAP) sans doublons (V-147) ; accès aux informations PO, pièces reçues, QM Lot, QN (V-148) ; export vers formulaires récurrents (Form XYZ, 5012, PO) (V-149) ; reporting par supplier (V-151) ; signaler qu'un élément a changé, est bloqué ou a besoin de support (V-152) ; détection d'un décalage horizontal de cellules dans le Schedule (V-325) ; essais co-édition/AutoSave (V-345) ; mesure de performance du Budget et de la création en lot (V-347). (À valider — construits, non livrés) page des dépendances en lecture seule (V-316) ; import ECE : correspondance manuelle des parts et activités sans part (V-317), assistant de correspondance pas à pas — écrans Source, Activity mapping, étape Import (V-318 à V-320).
- **Sources** : feuille-de-route.md § 3 ; parcours-coordonnateur.md § 8.

## 2. Règles et logique métier

### R-MAN-01 — Hiérarchie des objets et ordre de création
Project → Part → Supplier → **PN Level** (= une part dans un projet, From current supplier → To future supplier) → **Activity** (une par type et par ligne) → **Task**. Project, part et supplier doivent exister avant le PN Level qui les nomme. Un projet seul apparaît dans le Project Schedule (sa **project row**) mais pas dans le PN Level Schedule : il faut une part et un PN Level. Une part peut être dans plusieurs projets. **Sources** : 00-at-a-glance.md, 01-getting-started.md.

### R-MAN-02 — Rien ne se rafraîchit seul
Après un import ou un changement fait ailleurs, la vue n'est régénérée que par le bouton refresh (exceptions : le Budget se redessine seul quand on y revient après des changements ; le Budget Variance se reconstruit à l'activation si activités/types/taux ont changé ; un formulaire ouvert depuis un Schedule redessine la matrice s'il a enregistré). **Sources** : 00-at-a-glance.md, 04-sop-schedule.md, 06-sop-budget.md.

### R-MAN-03 — Un seul éditeur à la fois, sauvegarde manuelle
Un tracker n'a qu'un éditeur : le second qui l'ouvre l'obtient en lecture seule, un message nomme le premier. AutoSave est désactivé ; la sauvegarde est Ctrl+S. Une nouvelle version de l'add-in est annoncée une fois par session (« *... is available: save your work and restart Excel* ») et prise au redémarrage. **Sources** : 01-getting-started.md.

### R-MAN-04 — Comportement en lecture seule
Les formulaires s'ouvrent verrouillés (titre « Read only » + raison, fermeture par **Close**) ; les commandes qui écrivent sont grisées ; les menus contextuels affichent « *Read-only: …* » ; les vues nommées s'appliquent mais rien n'est enregistré ; toute saisie est refusée avant écriture. **Sources** : 03-features.md, 04-sop-schedule.md.

### R-MAN-05 — Delete masque, n'efface pas (soft delete en cascade)
Un projet, part, PN Level, activité ou tâche supprimé quitte toutes les vues et listes avec ce qui en dépend (PN Levels, activités, tâches du projet ; budget, documents, quotes, purchase orders restent dans le classeur, masqués). La confirmation dit ce qui sera masqué. Le numéro/la clé reste pris (recréer est refusé avec date et auteur de la suppression). **Restore Deleted...** restaure avec ce qui a été supprimé au même moment ; ce qui avait été supprimé avant reste supprimé. Refus de restauration : parent supprimé (restaurer le parent d'abord), PN Level utilisant une part supprimée, activité vivante du même type (ou tâche du même titre) occupant la place. **Sources** : 00-at-a-glance.md, 03-features.md, 04-sop-schedule.md.

### R-MAN-06 — Désactivation au lieu de suppression
Activity Types, Suppliers, Employees et Roles ne se suppriment jamais : ils sont désactivés/réactivés. Un élément inactif reste lisible mais n'est plus proposé. Employee : payroll number optionnel. **Sources** : 03-features.md.

### R-MAN-07 — Guide : périmètre de Remove...
**Remove...** ne retire que ce qui a été créé depuis l'ouverture du guide, après une question qui compte ce qui part : projet → ses PN Levels, activités, tâches, lignes supplier ; part → ses PN Levels ; PN Level → ses activités (la part reste). L'élément est **effacé** réellement (le numéro est réutilisable aussitôt). Si quelque chose y a été ajouté hors du guide (lignes de budget, documents, quotes, rôles…), il est marqué supprimé à la place (restaurable). Refusé : part utilisée par un PN Level antérieur ; tout ce qui existait avant l'ouverture du guide. **Sources** : 01-getting-started.md.

### R-MAN-08 — Guide : Paste a list, analyse des lignes
Une part par ligne ; séparateurs acceptés : tabulation (2 colonnes Excel), `;` ou `,`. Le numéro se termine à la première virgule, la description garde ses propres virgules. Parts déjà présentes : sautées et nommées. Ligne illisible : nommée avec son numéro de ligne. **Sources** : 01-getting-started.md.

### R-MAN-09 — Guide : Set type (Substantiation Type en masse)
Écrit le type de tous les PN Levels sélectionnés en une fois après confirmation (combien changent, ce qui n'est pas touché). Leurs activités existantes restent ; **Create for <project>** ajoute ensuite ce que le nouveau type reçoit et qui manque. Un PN Level fermé (Completed, Cancelled) prend le type et ne reçoit rien. Pour vider un type : **Edit...**. **Sources** : 01-getting-started.md.

### R-MAN-10 — Guide : création automatique des PN Levels avec un seul projet
Avec un seul projet (le seul créé dans le guide, ou le seul du tracker), les nouvelles parts reçoivent leur PN Level automatiquement à l'arrivée sur l'étape (« *12 PN Levels created for P-100: remove those that don't belong.* »). Un PN Level retiré n'est pas recréé. Avec plusieurs projets : rien d'automatique. Sans Substantiation Type (*(not set)*) le PN Level ne reçoit que les activités communes. **Sources** : 01-getting-started.md.

### R-MAN-11 — Guide : Set suppliers sur plusieurs PN Levels
Parmi plusieurs PN Levels, les fermés (Completed, Cancelled) sont exclus et gardent leurs suppliers (le formulaire dit combien) ; un PN Level sélectionné seul est modifié quel que soit son statut. Chaque rôle (**Current**, **Future**) montre les suppliers partagés si tous ont les mêmes suppliers avec les mêmes parts ; sinon lignes vides + note : les laisser vides garde les suppliers propres de chacun, en choisir remplace ceux de tous. Un rôle laissé tel quel n'est pas écrit. Max 3 suppliers par rôle, parmi les actifs ; un seul : **%** vide ; plusieurs : part en % pour chacun, total 100 ; un même supplier une seule fois par rôle. Un supplier conservé garde toutes ses lignes (une par plant…) avec coûts, plant, devise, commentaires ; un supplier retiré d'un rôle perd ses lignes (question préalable qui les nomme ; non annulable par Undo). Sans ligne supprimée, un seul **Undo** reprend tout. **New supplier...** crée le supplier immédiatement (Active). Une ligne masquée par Search ou New/All n'est plus sélectionnée. **Sources** : 01-getting-started.md.

### R-MAN-12 — Guide : Create for <project> / Create for all N projects
Les activités existantes ne sont jamais modifiées : chaque projet et ses PN Levels ouverts ne reçoivent que ce qui leur manque du Phase Template ; un projet sans template reçoit d'abord **eSync** (le guide le dit). « all » : tous les projets de la liste (quels que soient Search et New/All) sauf completed et cancelled (libellé *Create for all N open projects*) ; question préalable (combien de projets, combien sans Phase template) ; un rapport unique. Une activité supprimée revient si le template l'a. Un projet refusé est sauté, les autres traités ; si l'un échoue, le guide s'arrête et nomme les projets non traités. Grisé sans projet ouvert, et avec un seul projet ouvert (« *One open project only: Create for <project> does the same.* »). **Sources** : 01-getting-started.md.

### R-MAN-13 — Guide : coût estimé d'un fichier ECE
**Estimated cost** = heures × coût horaire + montants direct services + material + tooling. Plusieurs fichiers par projet : chaque import demande si le nouveau fichier met à jour le précédent ou est une estimation additionnelle. **Sources** : 01-getting-started.md.

### R-MAN-14 — Guide : Edit ECE... (remapper un fichier importé)
Rejoué depuis le tracker sans le fichier Excel (projet figé). Revient : colonnes importées, parts, lignes de travail, montants, lignes sans part (une ligne générale au niveau projet), étape projet de chaque colonne. Ne revient pas : colonnes laissées à *(Do not map)*, lignes générales ignorées à l'import, colonnes Information et commentaires, totaux du fichier. Une ligne non reconstructible reste telle quelle ; sans changement rien n'est écrit. Une colonne remappée vers une autre activité y déplace ses lignes et leur estimation ; l'activité quittée garde l'estimation de ses autres lignes (aucune : effacée) et n'est jamais supprimée. Non annulable. Grisé sur une ligne *none*. **Sources** : 01-getting-started.md.

### R-MAN-15 — Guide : Edit lead time (surcharge par projet)
Change le lead time des lignes sélectionnées pour ce projet seulement (son activité projet, ou cette activité dans chaque PN Level) ; les autres projets gardent le défaut du type. Vide = retour au défaut du type propre à chaque activité. Multi-sélection : le formulaire montre le lead time s'il est commun, sinon vide. Les dates ne sont pas recalculées. **Sources** : 01-getting-started.md.

### R-MAN-16 — Guide : Set a start date (ancrage et calcul)
Grisé sur un projet sans activité ouverte de type connu. Une date sur une activité projet (*Gate A Completion*) date le projet puis chaque PN Level, dans le même aperçu (= **Select Date...** sur la cellule puis **Update Line → From Selected Date...**). Une date sur une activité de PN Level (ex. *DVP Approval*) date chaque PN Level qui l'a, après les activités projet datées, puis les étapes projet après eux (*Post-Mortem* suit le dernier PN Level). Toute activité ouverte de ce type dans le projet prend la date. Les étapes projet déjà **completed** avec date sont proposées comme ancre (« *Gate A Completion (project, completed on …, kept)* ») : leur date est gardée, la date tapée n'est pas utilisée. **Sources** : 01-getting-started.md.

### R-MAN-17 — Guide : synchronisation avec le tracker
Les changements faits dans le tracker pendant que le guide est ouvert apparaissent au prochain clic dans le guide (l'étape est relue). Si la ligne sélectionnée a été supprimée entre-temps, le guide le dit et réaffiche l'étape. Fermer le tracker du guide ferme le guide. Sur tracker lecture seule : note « *Read-only tracker: nothing can be changed here.* » et tous les boutons d'écriture grisés. **Sources** : 01-getting-started.md.

### R-MAN-18 — Colonnes par défaut à la première ligne
Champs par défaut : **Project number (RSG/PID)**, **Project name**, **MAM #**, **Business Case #**, **eCAR #**, **Project IO # (Budget and Capital)**, **NNPO #**, **DVPM / CRAM / CR #**, **Project Space**, **Part number**, **PN Description**, **PN Engine Model**, **PPAP PN Flag**, puis une colonne par type d'activité. **Sources** : 01-getting-started.md.

### R-MAN-19 — Imports : confirmation et atomicité
Pour les deux imports (**From WATS**, **ECE Estimate**) : rien n'est écrit avant confirmation ; un import interrompu n'enregistre rien ; un import n'est pas annulable. **Sources** : 03-features.md.

### R-MAN-20 — Archivage d'un projet clos
Éligibles : projets COMPLETED, CANCELLED ou supprimés. Écriture d'un fichier JSON par projet puis, une fois tous les fichiers écrits et vérifiés, retrait du tracker avec tout ce qui en dépend (lignes supprimées comprises). Refusé sur un tracker jamais enregistré. **Import Archive...** remet le projet avec ses propres ids ; refusé si le projet ou un de ses ids est déjà présent, ou si le fichier vient d'une version plus récente. **Sources** : 03-features.md.

### R-MAN-21 — Devises : taux unique vers la devise par défaut
1 unité = *Rate* unités de la devise par défaut ; sans taux, pas de conversion. **Delete...** refusé pour une devise utilisée et pour la devise par défaut ; **Set as Default** recalcule les taux. Pas d'historique des taux. **Sources** : 03-features.md, 06-sop-budget.md.

### R-MAN-22 — Free area : règles
Le refresh ne redessine que les colonnes de la table. Sur Schedules, Budget et Gantt, la free area colle à la table (une colonne blanche appartenant à la table — effacée au refresh — puis les cellules utilisateur, note grise en ligne 1 de la première colonne libre) et glisse quand la table gagne/perd des colonnes. Limites : une formule pointant la table suit la cellule (pas l'activité) ; filtre/niveau replié/hauteur de ligne affectent les mêmes lignes ; supprimer une ligne de la table supprime celle de la free area ; si la free area remplit la feuille, le Schedule omet ses derniers types (dit en ligne 2), le Gantt coupe son axe, le Budget refuse de dessiner. **Sources** : 03-features.md.

### R-MAN-23 — Agenda : contenu et exclusions
Montre les activités et tâches ouvertes classées par urgence. Exclus : activités et tâches completed ou cancelled, celles entièrement au-delà de la fenêtre, et tout ce qui n'a pas de date (compté dans la ligne d'information, pas listé). Bloc `-- Overdue --` : tout ce qui est en retard, quel que soit l'âge. Aucun rappel à l'ouverture du tracker. La page est une photographie : rafraîchir après minuit et après tout changement de dates/statuts. **Sources** : 05-sop-agenda.md.

### R-MAN-24 — Agenda : colonnes calculées
**Due date** = date de l'activité, ou forecast date de la tâche. **Start by** = deadline − lead time (celui de l'activité, sinon **Default Lead Time** du type) ; vide sur une tâche ; sans lead time ni sur l'activité ni sur le type, Start by retombe sur la deadline et le flag `Lead time missing` est posé. **Next action** = jour où l'agenda veut qu'on regarde (date de report si reportée). **Flag** ∈ `No task` (activité sans aucune tâche), `Lead time missing`, `No date`, `Postponed`, `Postponed past due`. **Sources** : 05-sop-agenda.md.

### R-MAN-25 — Couleurs d'échéance (Agenda et Schedule)
Rouge : la date est passée ; jaune : dans les 14 prochains jours ; rien/blanc : au-delà. Mêmes seuils dans l'Agenda, le Schedule et le Gantt. La couleur ne parle que d'échéances : une tâche bloquée se reconnaît au mot `Blocked` dans **Status** et au préfixe `[BLOCKED]` sur son titre. **Sources** : 05-sop-agenda.md, 04-sop-schedule.md.

### R-MAN-26 — Agenda : Weeks shown
Entier de 1 à 26 ; vide = 4. Hors plage : refusé, la fenêtre revient avec la saisie. **Cancel** ou **OK** sans changement ne redessine rien. Une ancienne Agenda garde le nombre de son ancienne cellule `A5` au premier redessin. **Sources** : 05-sop-agenda.md.

### R-MAN-27 — Agenda : commentaire et concurrence
Seules les cellules **Comments** sont inscriptibles. Un commentaire modifié ailleurs (Schedule, formulaire) depuis la génération n'est pas écrasé : la page se régénère pour le montrer, puis on retape. En lecture seule la cellule reprend sa valeur avec un message. Dans l'agenda Ctrl+Z reste celui d'Excel ; l'undo passe par **Undo ...** du clic droit. **Sources** : 05-sop-agenda.md.

### R-MAN-28 — Postpone Follow-up : ne touche aucune date de planification
Le report déplace seulement **Next action** ; **Due date** et **Start by** ne bougent pas. Garde-fous : date choisie au-delà de la deadline → avertit que l'élément sera en retard, rappelle qu'un suivi peut être requis, laisse reporter ou reculer ; date déjà passée → dit que le suivi est dû et où la ligne sera classée ; date dépassant seulement *Start by* → aucun message. Annulation : rouvrir et vider la date. **Sources** : 05-sop-agenda.md.

### R-MAN-29 — Deux niveaux d'activité : project-level et part-level
Chaque type d'activité est soit project-level (une fois par projet, sur le Project Schedule, sans Part Number), soit part-level (une fois par part, sur la ligne de son PN Level). Une seule activité par type et par ligne (projet ou PN Level). Les colonnes sont ordonnées par Milestone de processus de gauche à droite : **Initiating**, **Pre-Gate A**, **Gate A**, **Gate B**, **Gate C**, **Post-Gate C**. **Sources** : 04-sop-schedule.md.

### R-MAN-30 — Current Step
Colonne calculée, écrite « stage - type ». Sur le Project Schedule elle ne compte que les étapes du projet ; sur le PN Level Schedule que celles du PN Level. Les stages cachés restent pris en compte. **Sources** : 04-sop-schedule.md.

### R-MAN-31 — En-tête en Tasks mode
Trois lignes d'en-tête : le stage (ligne 2, à droite de « Last refreshed »), le nom de l'activité au-dessus de ses colonnes de tâches et de sa propre colonne (couleur du stage), puis les titres de tâches ; la colonne de l'activité vient en dernier, après ses tâches. **Sources** : 04-sop-schedule.md.

### R-MAN-32 — Colonnes fixes : règles du choix
**Project number (RSG/PID)** (et **Part number** sur le PN Level Schedule) est toujours affiché (**< Remove** grisé) mais déplaçable. Le Project Schedule n'offre que la famille **Project** et **Current Step**. Un choix déjà enregistré (feuille ou vue nommée) est conservé tel quel quand les défauts changent ; **Default** puis **OK** ramène les colonnes d'origine. Une colonne cachée ne perd rien. **Cancel** ne change rien ; **OK** sans changement ne régénère pas. Dates affichées `yyyy-mm-dd`. Commentaires ECE sur une ligne, lignes séparées par « | », coupés à 255 caractères. **Sources** : 04-sop-schedule.md.

### R-MAN-33 — Colonnes fixes non éditables dans la grille
Les deux clés (**Project number (RSG/PID)**, **Part number**) ; les colonnes calculées (**Current Step**, **Project Status (Current Step)**, **Other Current Suppliers**) ; les colonnes ECE (**PN Level ECE …**, **Project ECE Comments**) ; les colonnes lues ailleurs : **Unit Price (future source)**, **Tooling cost**, **PN RM (To be review)** (première ligne FUTURE du PN Level), **PN Plant location** (lignes supplier), **PN Supplier Country** (formulaire du future supplier), **PN yearly demand** (demande de l'année courante de la part, import WATS). Y taper est annulé avec « *… is read-only in the Schedule* » qui dit où changer. **Sources** : 04-sop-schedule.md.

### R-MAN-34 — Couleurs des en-têtes
En-tête de colonne fixe : couleur de sa famille (toutes #305496 par défaut). En-tête de colonne d'activité : couleur de son Stage (réglée dans **Project Stages**), texte blanc ou navy selon la couleur ; activité sans stage : navy. **Sources** : 04-sop-schedule.md.

### R-MAN-35 — Menu d'en-tête : conditions
**Hide This Column** : colonnes fixes seulement, sauf les clés, sans question. **Add Activity...** : PN Level Schedule → assistant en lot (type et PN Level de la ligne sélectionnée préchoisis) ; Project Schedule → formulaire sur le projet de la ligne sélectionnée, grisé sans ligne sélectionnée ou si le projet a déjà cette activité. **Add Task...** : grisé sans ligne sélectionnée ou si la ligne n'a pas l'activité ; titre d'une colonne de tâche prérempli. **Change Stage...** : ouvre le formulaire du type. **Change Color...** : colonne fixe → Schedule Colors ; colonne d'activité/tâche/bande → Project Stages sur ce stage (grisé sans stage). **Freeze Panes Here** : fige les 4 lignes d'en-tête et les colonnes jusqu'à celle cliquée ; le choix persiste. La « ligne sélectionnée » = dernière ligne de données sélectionnée sur la feuille (un clic d'en-tête ne la change pas). **Sources** : 04-sop-schedule.md.

### R-MAN-36 — Stages cachés
**Hide Stage** agit par feuille ; un type sans stage n'est jamais caché ; la colonne n'est pas dessinée (pas un masquage Excel) et ses données ne changent pas. **Sources** : 04-sop-schedule.md.

### R-MAN-37 — Vues nommées : contenu et règles
Une vue garde, pour la feuille : colonnes fixes visibles et leur ordre, mode (Dates, Next Deadline, Comments, Lead Time, Forecasted Cost, avec ou sans Tasks), stages cachés, volets figés. Elle ne garde ni couleurs, ni filtre, ni tri. Nom unique par feuille (insensible à la casse) ; « Standard » réservé ; même nom possible sur les deux feuilles. **Save View** remplace la vue active après question (grisé pour Standard). **Standard** = colonnes par défaut, mode Dates, aucun stage caché, figeage par défaut ; jamais renommée, remplacée ni supprimée ; supprimer la vue active ramène à Standard. Colonne ou stage disparu depuis l'enregistrement : ignoré, dit en barre d'état. Marque « *View: <name>* » + « *(modified)* » dès qu'une colonne, le mode, un stage caché ou les volets diffèrent. Le mode est partagé par les deux feuilles (appliquer une vue sur l'une peut rendre l'autre « (modified) »). **Sources** : 04-sop-schedule.md.

### R-MAN-38 — Persistance du filtre
Le filtre reste au redessin, sauf (barre d'état : « *The filter on '…' was removed when the … was redrawn…* ») : colonne plus affichée ou ne montrant plus la même chose (dates/commentaires) ; filtre fait en cochant jours/mois/années d'une colonne date (utiliser **Date Filters**) ; *Top 10* ou filtre d'icône ; autre projet comparé (Baseline Comparison). **Sources** : 04-sop-schedule.md.

### R-MAN-39 — Validation des colonnes fixes
Liste fermée (status, phase, project type, GWT status, part status, currency, Substantiation Type…) : seulement une valeur de la liste. Date : `yyyy-mm-dd`, ≥ 2000-01-01 dans la grille et Mass Update (un simple `15` ou `2026` est refusé). Quantité (**Development part QTY**, **Contingency part QTY**, **PPAP PN Quantity of pces @ PWC**) : entier ≥ 0. **Project name** et **PN Description** obligatoires. Texte libre ailleurs (y compris **NNPO #**, **PN RFA Status**, **PN Tooling - Go- Nogo**, **PN NRE status (Payed)**…). Un refus nomme la colonne, la valeur et ce qui est accepté, et la cellule reprend sa valeur ; en collage les refus sont groupés avec leur nombre de cellules. Vider une cellule efface la valeur, sauf champ obligatoire (status, phase, project type, currency, name, supplier) : refusé. **Sources** : 04-sop-schedule.md.

### R-MAN-40 — Règles particulières de saisie en grille
**Project Start date (Handoff de WATS)** ne peut être après **Project End Date** (sinon les deux dates reviennent). Supplier courant/futur : modifiable par numéro ou nom ; doit exister ; la ligne de sourcing `CURRENT`/`FUTURE` le prend (créée si absente) ; vider est refusé (retrait dans **Suppliers...**). **PN VSM - USM** (current)/(future) écrits sur la ligne de sourcing une fois le supplier choisi. Enregistrement partagé (projet, part, supplier sur plusieurs lignes) : si un geste lui donne des valeurs différentes dans une colonne, il garde sa valeur et chaque cellule est refusée (« *The same project … receives several values for …* ») ; valeurs identiques écrites une fois. Collage : 2 000 cellules max, valeurs seules (pas de format). Lignes cachées exclues du collage et de Delete (« *3 hidden rows ignored: they were left unchanged.* »). Un projet dont le statut passe à fermé quitte le Project Schedule au redessin. **Project Budget Currency** ne change plus dès que le projet porte des entrées budget. **Sources** : 04-sop-schedule.md.

### R-MAN-41 — Mass Update : champs et règles
Sélection homogène obligatoire (mélange refusé). Champs — PN Levels : **Status**, **Substantiation Type**, **Priority**, **Project Coordinator**, **MA name**, **PCE name**, **STO name**, **Current Supplier Coverage End Date**, **Comments** ; activités : **Status**, **Forecasted Completion Date**, **Lead Time**, **Comments** ; tâches : **Status**, **Forecast Date**, **Comments**. Non offerts : **New Part Number**, clés, colonnes calculées, colonnes supplier. Comments : **Replace** ou **Append** (nouveau texte en haut, avec la date du jour, une ligne séparatrice, puis l'ancien). Lead Time : entier ≥ 0 ; vide = retour au défaut du type ; aucune date recalculée. Champ coché et vide = vide le champ, sauf statut (refusé). Lignes/colonnes cachées ignorées et comptées. Plus de 50 000 cellules : refusé. Confirmation : éléments, champs, valeurs changées, créations, activités et tâches fermées. **Sources** : 04-sop-schedule.md.

### R-MAN-42 — Undo : périmètre
Liste des 10 derniers changements manuels, session seulement (vidée à la fermeture ou au changement de classeur Tracker). Annulable : frappe, collage, Delete dans un Schedule (un changement pour tout le collage), un Mass Update entier, ce qu'enregistre un formulaire activité/tâche/PN Level/projet, **Close Activity**, **Select Date...**, commentaire Agenda, événements projet, changement de lead time du guide, Set suppliers (sans ligne supprimée), Set a start date du guide, fenêtre Spread depuis la vue Forecasted Cost (un pas). Non annulable : suppressions, imports, **Apply To Project...** et phase templates, assistant **Add Parts Activities** / **Add Activity...**, les six calculs de dates, mises à jour de données à l'ouverture, Rebuild, Reset, **Edit Part...**, saisies Budget (ACTUAL, forecast, draft, ajustements), Close/Reopen Month. L'undo ne recalcule rien ; refusé si une valeur a changé depuis (le changement quitte la liste). Activité ou tâche créée : supprimée seulement si inchangée et sans dépendants (tâches, budget, documents, affectations). Un undo ne s'annule pas. **Sources** : 04-sop-schedule.md, 06-sop-budget.md.

### R-MAN-43 — Add Parts Activities : règles
N'offre que les types part-level actifs. Chaque activité prend le lead time de son type. Statut **(type default)** = celui de chaque type. Dates : **Start Date** + **Forecasted Completion Date** → lead time = end − start pour toutes ; Start Date seule → end = start + lead time du type ; sans Start Date → start = end − lead time. **Forecasted Cost** vide → 0 ; libellé avec la devise des projets ; projets de devises différentes → coût verrouillé (« *Several currencies (USD, CAD): enter the cost per row in Review.* »). **Result** : *New*, *New (edited)*, *Exists: skipped* (présente ou supprimée, jamais écrite), *Refused* (en tête de liste). **Create N Activities** grisé tant qu'une ligne est refusée ou que rien n'est à créer. **< Back** garde les éditions ; changer une valeur de l'étape 2 ne reconstruit que les lignes non éditées. Refus : « *Select at least one PN Level.* », « *Select at least one Activity Type.* », « *Nothing to create: every activity already exists.* », « *Start Date must be on or before the Forecasted Completion Date.* », « *N activities are refused: fix them with Edit... or remove them, then Create.* ». **New Activity Type...** : nom, stage, level, lead time, prédécesseurs ; code formé depuis le nom ; un type project-level ou inactif reste au catalogue mais n'est pas offert. **Sources** : 04-sop-schedule.md.

### R-MAN-44 — Phase Template : trois voies d'application
Un Phase Template crée, pour un projet, les activités et tâches manquantes : project-level sur le projet, PN Level sur chacun de ses PN Levels ni completed ni cancelled. Voies : (1) formulaire Project, section **Phase Template** + case **Create the missing activities now (Apply)** ; (2) **Home → Data → Phase Templates → Apply To Project...** (**Assign To Project...** assigne sans créer) ; (3) automatiquement pour tout nouveau PN Level d'un projet qui suit un template (formulaire **New PN Level** et import WATS) : activités et tâches PN Level que son **Substantiation Type** admet (communes + réservées à son type : variantes **CR**, **CRAM**, **QS** du template **eSync**). Sans Substantiation Type : communes seulement (dit en barre d'état / rapport). Rien d'existant ne change ; une activité créée reçoit ses tâches, son lead time et ses prédécesseurs. **Sources** : 04-sop-schedule.md.

### R-MAN-45 — Start Date, Forecasted Completion Date et Lead Time
Le tracker est piloté par la **Forecasted Completion Date**. Start Date d'une activité ouverte = Forecasted Completion Date − Lead Time (le sien, sinon **Default Lead Time** du type, sinon 0), en jours calendaires (1er janvier → 10 janvier = lead time 9). Sans Forecasted Completion Date : pas de Start Date calculée (elle garde celle qu'elle a jusqu'à recevoir une fin). À la sauvegarde, selon ce qui a été tapé : fin modifiée → Start suit, lead time gardé ; lead time modifié → Start bouge, fin gardée ; Start modifiée avec fin → lead time = end − start ; Start modifiée sans fin → fin = start + lead time (aucun lead time : lead time = 0 et fin = start) ; Start et fin modifiées → lead time = end − start ; les trois en désaccord → refus « *Start Date, Forecasted Completion Date and Lead Time do not agree…* ». Start > fin refusé. Lead time égal au défaut du type : laissé vide (l'activité continue de suivre son type). Activité Completed/Cancelled : garde sa propre Start Date. La Start Date est écrite dans les données à la sauvegarde du classeur (pour Power BI). **Sources** : 04-sop-schedule.md.

### R-MAN-46 — Section Budget de l'activité : Estimated Cost, Forecasted Cost, Gap
**Estimated Cost** : importé de l'ECE, lecture seule, non compté par le budget. **Forecasted Cost** : seul montant compté par le forecast ; démarre de l'Estimated Cost (0 sans estimation) et le suit à chaque import ECE tant que l'utilisateur ne l'a pas changé ; modifié, il est gardé et l'import suivant signale l'écart. Vide = 0 ; jamais négatif (« *Forecasted Cost cannot be negative.* » ; un négatif déjà stocké ne bloque pas et compte 0). **Gap to Estimate** = Forecasted − Estimated (*+200.00 CAD*, *-300.00 CAD*, « *--* » sans estimation ; « *negative, counted 0* »). **Currency** : devise du projet présélectionnée ; une fois un montant enregistré, l'activité garde sa devise même si celle du projet change. **Expense Category**, **Budget Type**, **Spread** : défaut du type présélectionné ; enregistrés sur l'activité seulement si différents du défaut (sinon l'activité suit son type). **Budget (months)** / **Budget (not dated)** : ce que le budget compte, en devise du projet ; « *no rate (CAD)* » sans taux. **Sources** : 04-sop-schedule.md.

### R-MAN-47 — Spread manuel : invariants
Total = mois + Unallocated (Not dated) ; rien n'est jamais négatif. Total = Forecasted Cost (devise de l'activité). On peut laisser un surplus non alloué, jamais répartir plus que le Total : en montants, des mois dépassant le Total le relèvent ; un Total tapé sous les mois est relevé à eux au **OK**. Total vidé → somme des mois (montants) ; en pourcentages **OK** demande de le taper. Changer Forecasted Cost dans le formulaire ne bouge aucun mois (seul Unallocated change) et ne peut descendre sous les mois (Save le dit avec les deux montants). Total 0 ou absent : les mois seuls font le budget. Pourcentages : chaque % de 0 à 100, somme ≤ 100 % (le reste Not dated) ; changer Forecasted Cost change les montants en proportion. Conversion montants↔% : % = montant ÷ Total (10 décimales) ; montant = Total × % avec les centimes d'arrondi sur le dernier mois (pris sur le mois précédent si le dernier n'en a pas) ; Total 0 : valeurs effacées après question. Liste des mois : de (fin − lead time) à fin, plus les mois tapés hors fenêtre marqués **\*** ; **Add month...** pour un paiement hors dates. **Spread evenly** : parts égales, centimes sur le dernier mois. Les mois sont des paiements : ils restent quand les dates bougent. Mois négatif (tapé dans les données) : affiché « (?) », compte 0, activité marquée *to review*. Un crédit se saisit en ACTUAL, pas sur l'activité. **Sources** : 04-sop-schedule.md.

### R-MAN-48 — Transitions de mode Spread
Start/End/Even → Manual : les mois démarrent de ce que le spread précédent y mettait (budget inchangé au centime) ; sans date ou sans montant : tout en Not dated. Manual → Start/End/Even : Forecasted Cost garde le Total, le spread choisi le partage. Manual jamais saisi : suit Forecasted Cost et les dates (remplissage Even). Spread vidé volontairement (**Clear**, **OK**, **Save**) : reste vide. **Sources** : 04-sop-schedule.md.

### R-MAN-49 — Fermeture et réouverture d'une activité
COMPLETED ou CANCELLED (formulaire ou mot tapé en cellule) écrit la date du jour dans **Completed On** seulement si le champ est vide ; une date existante n'est jamais remplacée ni effacée. Mettre ensuite une date dans la cellule rouvre l'activité (*In Progress*) sans effacer sa date de complétion. Fermer une activité ferme ses tâches ouvertes. **Sources** : 04-sop-schedule.md.

### R-MAN-50 — Justification d'annulation : cycle
Annuler n'est jamais bloqué. Champ éditable seulement si Status = CANCELLED. Changer le texte → auteur et date réinitialisés ; vider le texte → auteur et date effacés ; laisser le texte → inchangés ; rouvrir l'activité (autre Status, ou **OPEN** tapé dans le Schedule) → texte, auteur, date effacés ; taper **CANCELLED** dans le Schedule → annulée sans justification. **Sources** : 04-sop-schedule.md.

### R-MAN-51 — Activité requise non supprimable
Une activité requise par un Milestone du Milestone Template du projet ne peut être supprimée (formulaire, Delete, lot) : « *This activity is required by the Milestone "…" of its project: it cannot be deleted. If it is not needed, set it to Cancelled with a justification (the Milestone counts it as closed), or set the project's Milestone Template to (none) first.* » En lot : l'activité refusée figure au rapport, les autres sont supprimées. Supprimer un PN Level ou un projet masque ses activités, requises comprises. **Sources** : 04-sop-schedule.md.

### R-MAN-52 — Touche Delete sur les cellules d'activité
Cellule montrant une date : efface la date sans demander (retour à *Missing*, l'activité reste). Cellule montrant un état (`Missing`, `Completed`, `Cancelled`) : supprime l'activité avec confirmation ; sur Completed/Cancelled une question supplémentaire nomme l'état (défaut **No**). Vue Next Deadline : efface la date montrée, jamais la tâche. Multi-sélection : dates seules → effacées sans demander ; états seuls → confirmation avec le nombre ; mixte → **Yes** (supprime activités et efface dates) / **No** (dates seulement) / **Cancel** (présélectionné). Un blanc collé n'efface que des dates. Supprimer une activité avec coût ou lignes budget retire son budget des totaux (actual et baseline compris) : pour le garder, la passer **Cancelled** (actual et baseline restent, forecast non compté). Le type reste pris dans son PN Level (recréation refusée). **Sources** : 04-sop-schedule.md.

### R-MAN-53 — Tâches : règles
Titre obligatoire, unique sur l'activité. Statuts : **Open**, **In progress**, **Blocked**, **Completed**, **Cancelled** ; vide = Open. Passer à Completed propose la date du jour si vide. Une activité créée arrive avec la checklist de son type (task template du catalogue), chaque titre devenant une tâche Open. Un nouveau tracker est livré sans aucune checklist. En Tasks mode : taper une date ou un statut (vue Dates) ou le commentaire (vue Comments) dans la cellule de tâche ; sur une cellule vide, taper crée la tâche (titre = colonne) ; le PN Level doit avoir l'activité de la colonne. Supprimer l'activité masque ses tâches. **Sources** : 04-sop-schedule.md.

### R-MAN-54 — Formulaire PN Level : règles
Projet et parts choisis à la création seulement (grisés en Edit). Plusieurs parts à la création : un PN Level par part, chacun recevant les valeurs de la vue ; **New Part Number** saisissable pour une seule part. Champs communs aux deux vues : **MA name**, **PCE name**, **STO name**, **Current supplier coverage end date**, **PN Comments**. Champs lecture seule lus de la première ligne `CURRENT` / `FUTURE` de Sourcing (nom, code, VSM - USM, Plant location, Supplier Country, Unit Price, Tooling cost + devise, PN RM). **Save** valide comme la grille et n'écrit que ce qui a changé. Paire projet × part unique, y compris supprimée. Projet suivant un Phase Template : Save crée les activités/tâches admises par le Substantiation Type. **Sources** : 04-sop-schedule.md.

### R-MAN-55 — Lignes de sourcing : validations
Une ligne par supplier et par rôle (même supplier deux fois dans un rôle : refusé) ; plusieurs `FUTURE` autorisés (multi-sourcing avec quota). Montant non numérique : refusé (champ nommé) ; quota hors 0–100 : refusé ; délai non entier de jours : refusé ; ligne vide (ni supplier ni valeur) : refusée. Tous les montants d'une ligne sont dans sa devise ; rien n'est converti. Dans le Schedule, les colonnes supplier montrent le premier `CURRENT` et le `FUTURE` ; **Other Current Suppliers** compte le reste. **Sources** : 04-sop-schedule.md.

### R-MAN-56 — État de la quote d'une ligne de sourcing
La liste **Quote** n'offre que les quotes du PN Level pour ce supplier. Choisir une quote copie **Unit Cost**, **NRE**, **Currency** (un champ vide de la quote laisse le champ de la ligne : vide = « non coté »). Le prix reste celui de la ligne (modifiable ; écart signalé sans blocage). Changer le supplier vide le choix. Colonne **Quote** : *(blank)* ; `Valid` ; `No expiry` ; `Expired` ; `Changed` (prix, NRE ou devise ne correspondent plus) ; `Expired, changed` ; `Missing` (quote désignée supprimée). **Sources** : 04-sop-schedule.md.

### R-MAN-57 — Les calculs de dates n'écrivent que la Forecasted Completion Date
Aucun statut, lead time, commentaire ni autre table. Commandes fermées dans les vues Comments, Lead Time, Forecasted Cost. Aperçu et confirmation avant écriture ; non annulable ; refus en lecture seule avant calcul. Si le redessin échoue après le calcul, les dates sont enregistrées (Refresh Schedule). **Sources** : 04-sop-schedule.md.

### R-MAN-58 — Jour de référence des couleurs
Les couleurs se comparent au « jour du tracker », mis à jour à l'ouverture, au retour sur le tracker ou un Schedule, ou au clic sur une cellule du Schedule. **Sources** : 04-sop-schedule.md.

### R-MAN-59 — Saisie en cellule d'activité
Accepte une date ou un statut ; autre chose est refusé et rien n'est créé. Sur une cellule sans activité, la saisie crée l'activité. **Sources** : 04-sop-schedule.md.

### R-MAN-60 — Dépendances : sources des liens
*Type* (prédécesseurs du type) ; *Own* (prédécesseurs propres à l'activité, remplacent ceux du type ; viennent du Phase Template qui l'a créée) ; *Project step* (étape projet dans un PN Level : ses prédécesseurs sur la ligne projet) ; *Column order* (aucun type n'a de prédécesseur : chaque activité suit les colonnes avant elle) ; *Follows F* (activité ouverte sans aucun prédécesseur : suit la première activité du projet). *Float* = jours de glissement possibles sans bouger la fin de la ligne ; *Critical* = sans float. Notes : **Latest: drives the date**, **Cancelled: ignored**, **Completed**, **Inactive type: ignored**, **Not in this line: the dates pass through it** (ligne projet : **Dated in no line**), **Project line**, **PN Level** + part number. **Sources** : 04-sop-schedule.md.

### R-MAN-61 — Calcul avant / arrière selon les prédécesseurs
Avant : une étape finit son lead time après la fin la plus tardive de ses prédécesseurs ; deux étapes suivant la même avancent en parallèle (A → B → (C 30 j, D 10 j) : B finit J → C = J+30, D = J+10). Arrière (depuis l'étape de départ) : chaque étape amont finit quand la première des étapes qui la suivent commence ; chaque étape est datée au plus tôt. Les autres branches partant de ces étapes sont datées depuis leurs prédécesseurs. **Sources** : 04-sop-schedule.md.

### R-MAN-62 — Étape manquante traversée
Si une ligne n'a pas B — ou B est completed sans date, cancelled, ou d'un type inactif — C et D suivent A comme B l'aurait fait. Une étape completed avec date n'est pas traversée. Une étape projet sans date est traversée. **Sources** : 04-sop-schedule.md.

### R-MAN-63 — Lien entre niveaux projet et PN Level
Un PN Level suit les étapes datées de son projet : une étape projet datée (ouverte ou completed) compte dans chaque PN Level ; le calcul d'un PN Level ne la bouge jamais. Une étape completed compte à son *Completed On* (sinon sa *Forecasted Completion Date*) ; cancelled ne compte pas. Les étapes projet suivent le PN Level le plus tardif : un type des PN Levels que le projet ne porte pas (ex. *Transition Completed*) compte à sa date la plus tardive parmi les PN Levels (un PN Level sans date pour ce type n'est pas compté : « *Not counted in the latest ...* »). Un calcul date toujours le projet entier (étapes projet et tous ses PN Levels) en un aperçu. **Sources** : 04-sop-schedule.md.

### R-MAN-64 — From Selected Date : règles
Garde la date de la cellule et date ce qui suit sur les deux niveaux. Un autre PN Level portant le même type n'est pas recalculé depuis elle (seules les étapes projet modifiées le bougent). Départ d'une cellule completed : sa date (*Completed On*, sinon forecast) est gardée, jamais réécrite (« *Start: … of …, completed on … (kept).* ») ; completed sans date → refus « *'…' is completed without a date (no Completed On, no forecast): no date to start from.* » ; cancelled ou cellule vide → « *No active '…' activity to start from.* ». Départ d'une étape projet venant après des étapes PN Level (ex. *Post-Mortem*) : les étapes projet avant ces PN Levels ne bougent pas ; une étape projet completed intermédiaire arrête de même. Une activité completed sur le chemin n'arrête pas les étapes amont ayant un autre lien ; une étape peut alors finir après l'activité completed (compté dans l'aperçu). **Update All** : chaque ligne portant le type de la colonne garde sa date ; projet où l'étape est completed : part de son *Completed On* ; projets sans activité datée du type listés « *N project(s) with no date to calculate from:* ». **Sources** : 04-sop-schedule.md.

### R-MAN-65 — Activités completed et étapes sans lien
Une activité completed avec date n'est jamais déplacée ; ce qui la suit est daté après elle. Une étape sans lien avec l'étape de départ garde sa date. Une activité de type inactif ou hors catalogue n'est pas datée (sauf comme étape de départ, qui garde sa date). Une étape à dater a besoin de son lead time, de même que l'étape de départ dès que des étapes amont doivent être datées ; sinon le calcul s'arrête et la nomme ; la première d'une chaîne n'en a pas besoin. Deux types en tête de catalogue sans prédécesseur ne se datent pas l'un l'autre. **Sources** : 04-sop-schedule.md.

### R-MAN-66 — Lignes non calculables
Une ligne (étapes projet ou un PN Level) non datable est sautée : « *N line(s) not calculated:* » + raison (deux activités ouvertes du même type, boucle de prédécesseurs…) ; ses dates enregistrées comptent pour l'autre niveau. Un projet dont étapes projet et PN Levels se dateraient en boucle n'est pas calculé (l'aperçu nomme les types de la boucle). **Sources** : 04-sop-schedule.md.

### R-MAN-67 — From First Date / From Last Date
Recalculent le projet entier. Date de référence lue parmi les activités **ouvertes** datées ; à dates égales : colonne la plus à gauche (From Last : la plus à droite), puis étapes projet, puis PN Levels dans leur ordre. **From First** : toute activité ouverte datée en avant (lead time après le dernier prédécesseur ; completed comptée à sa date de complétion). Une activité datée sans rien de daté avant elle garde sa date, sauf si elle n'a aucun prédécesseur : elle suit la première activité du projet. Une activité sans date ayant un prédécesseur mais rien de daté avant démarre avec le projet. **From Last** : mêmes dates que From First, toutes décalées du même nombre de jours pour que la plus tardive tombe sur la dernière date ; les deux commandes sont idempotentes entre elles. Si des activités completed fixent la fin du projet, la dernière date ne peut être atteinte (l'aperçu le dit et donne les dates de From First). L'aperçu compte les dates calculées avant aujourd'hui. Sans activité ouverte datée : From First part de *Project Start Date*, sinon de la plus ancienne activité completed ; From Last vise *Project End Date*. Sans l'un ni l'autre : **Update Line** refuse (« *… has no dated activity and no Project Start Date: no date to calculate from.* » / « *… has no open dated activity and no Project End Date …* ») ; **Update All** liste le projet. Projet sans activité ouverte : laissé de côté. Relancer une commande sur son résultat n'écrit rien. **Sources** : 04-sop-schedule.md.

### R-MAN-68 — Activité sans aucun prédécesseur
Une activité ouverte sans prédécesseur (ni propre ni du type) suit la première activité du projet — l'étape projet la plus à gauche, ouverte ou completed avec date — et finit son lead time après elle (sa date remplacée ; comptée dans l'aperçu). Avec From Selected Date : seulement si le calcul part de cette première activité ou la bouge. **Sources** : 04-sop-schedule.md.

### R-MAN-69 — Schedule baseline : contenu et immutabilité
Snapshot des dates d'un projet : pour chaque activité (projet et PN Levels) et chaque tâche : forecast date, completion date si fermée, statut. Version numérotée par projet (1, 2, 3…), avec name, reason, approver, date/heure et utilisateur ; jamais modifiée ni supprimée. Ne crée aucun mode, ne verrouille rien. **(All open projects)** : une version par projet ouvert (ni COMPLETED ni CANCELLED), même nom/raison/approbateur, numérotation propre ; projet sans activité sauté. Supprimer le projet garde ses versions. **State** : **Intact** / **Altered** (empreinte des lignes vérifiée à chaque lecture) ; version supprimée hors Tracker annoncée (« *A version was removed outside the Tracker* »), numéro jamais réattribué. **Sources** : 04-sop-schedule.md.

### R-MAN-70 — Comparaison de baselines : calculs
Dates comparées = forecast dates (Forecasted Completion Date ; date de la tâche). **Late activities** = nombre d'activités dont la date B est postérieure à la date A ; **Biggest slip (days)**, **Slips most** ; **End date** = la plus tardive des activités de chaque côté ; **End date gap (days)** ; **Gap (days)** en rouge si glissement ; **Added / Removed** pour une présence d'un seul côté. Le résumé ne compte que les activités. Une sélection : comparée aux dates courantes ; deux : l'ancienne est A. **Sources** : 04-sop-schedule.md.

### R-MAN-71 — Gantt : barres et jalons
Barre = de (date de fin − lead time) à la date de fin ; date de fin = *Forecasted Completion Date*, ou *Completed On* pour une activité fermée ; lead time propre sinon **Default Lead Time** du type ; la Start Date ne la déplace pas. Sans lead time (ni propre ni type) : jalon ◆ sur la date de fin ; lead time 0 : barre d'un jour. Sans date de fin : ligne sans barre, comptée. Barre projet/part : du premier début à la dernière fin de leurs activités affichées, découpée par stage (couleur du stage ; chevauchement : le plus avancé ; segment **(no stage)** gris qui ne cache jamais un stage). Couleurs d'activité : rouge (fin passée), jaune (≤ 14 jours), bleu (*Completed*), gris (*Cancelled*), bleu moyen sinon. Échelles : **Weekly** (colonne par semaine depuis le lundi), **Monthly**, **Quarterly** (Q1–Q4 : janvier, avril, juillet, octobre), **Annual**. Ordre des types = ordre des colonnes du Schedule. **Sources** : 04-sop-schedule.md.

### R-MAN-72 — Gantt : critical path, tâches, stages, Milestones
▶ devant une activité ouverte sans float ; jamais sur activité fermée ni lignes projet/part ; si deux types sont mutuellement prédécesseurs : rien n'est marqué (« *Critical path not shown: …* »). **Task rows** : ◆ sur la date de la tâche (completion date une fois fermée), couleur de son état ; tâches fermées suivent **Show closed activities** ; triées par date puis titre. **Stage rows** : une ligne par stage ayant des activités datées, dans l'ordre des stages ; sous une part seulement les stages cochés **On Transitions**. **Gate milestones** : ▲ dans la colonne de la date de chaque Milestone daté (ligne projet ou part), couleur de son état, bordure orange si activités requises manquantes ; même colonne → un seul ▲, l'état le plus pressant. Baseline : ligne finissant sur la forecast date figée ; ligne fine au-delà de 1 500 lignes ; choix par projet. Première ouverture : **Gantt Settings** s'ouvre seule. **Sources** : 04-sop-schedule.md.

### R-MAN-73 — États d'un Milestone et classement
**Late** (rouge), **Due Soon** (jaune, dans les 28 jours), **Undated** (gris), **Open** (vert), **No Closing Activity** (sans couleur), **Done** (vert foncé) ; la feuille les classe dans cet ordre. Filtre **Show** : **All Milestones**, **Late**, **Due in 4 Weeks**, **Missing Required** (**Missing** > 0), **Cancelled Without Justification** (colonne non vide), **Done**. Les compteurs **Missing required** et **Cancelled without justification** comptent des types, une fois par portée (projet ou part), alors que le filtre garde des lignes Milestone. Une activité requise annulée avec justification compte comme fermée. **Sources** : 04-sop-schedule.md.

### R-MAN-74 — Add Missing : périmètre
Seuls les types **actifs** du catalogue et **du niveau du Milestone** (projet ou part) sont créés ; un type désactivé ou d'un autre niveau reste **Missing**. Les types déjà présents sont sautés. **Sources** : 04-sop-schedule.md.

### R-MAN-75 — Trois types d'entrée et qui les alimente
BASELINE (enveloppe approuvée, copie du forecast ou tapée dans un draft), FORECAST (calculé à chaque dessin depuis les activités, non versionné), ACTUAL (seul type saisi librement). Vues : BASELINE · FORECAST · ACTUAL · FORECAST + ACTUAL (= ALL sans BASELINE) · ALL (trois lignes par activité, toujours présentes, dans l'ordre BASELINE, FORECAST, ACTUAL ; trois totaux en tête au lieu de *TOTAL PROJECT*). Les lignes FORECAST enregistrées par d'anciennes versions sont ignorées (ni affichées ni supprimées). **Sources** : 06-sop-budget.md.

### R-MAN-76 — Structure et ordre des lignes du Budget
« Project level » d'abord (ce qui n'appartient à aucun PN Level : activité sans part, ACTUAL saisi sur un budget type ou une catégorie entière) ; puis les PN Levels dans l'ordre du PN Level Schedule (« *P/N 12345* » ; ceux que le Schedule ne montre plus après) ; groupe **Unknown PN Level** ; lignes **ADJUSTMENT** (une par budget type) en dernier. Activité libellée « part number - nom du type » ou type seul. Montant saisi sur une part entière : sur la ligne catégorie ou sur une ligne « *Not broken down to activity* » quand la catégorie a aussi des activités ; clé courte `PROJECT|PART`. Chaque ligne additionne tout ce qui est sous elle. Cellule vide = pas d'entrée ; zéro = montant explicite. **Sources** : 06-sop-budget.md.

### R-MAN-77 — Colonnes de période et Total
Mois détaillés (**Detailed Months**, 1 à 60) puis colonnes annuelles (**`2027`**, **`Remaining 2026`**, **`Total 2026`**, **`Past 2025`**). **Past Months** : By Month ou By Year (une colonne **Past [yyyy]** par année). Colonnes **Before** (mois avant **From**), **After** (mois après **To**), **Not dated** : affichées quand elles portent un montant, comptées dans **Total**, jamais éditables. **Total** exclut `Total [yyyy]` pour ne compter chaque montant qu'une fois. **Sources** : 06-sop-budget.md.

### R-MAN-78 — Validation de Budget Filters
Valeur refusée dite au **OK** (ex. « *Detailed Months: a whole number from 1 to 60.* ») ; rien n'est changé tant que tout n'est pas valide ; champ non modifié non revérifié ; OK sans changement n'écrit ni ne redessine. **Project** : choisi dans la liste (numéro seul accepté ; autre texte : « *Choose the project from the list.* »). **Baseline Version** : vide ou 1 à 9999 ; changer de projet la vide ; version inexistante refusée et sélecteur vidé. **Currency** gardée par projet. Le Budget Variance partage projet et version. **Sources** : 06-sop-budget.md.

### R-MAN-79 — Filtre par activité (Activity Types / Activity Status)
**Active** = Open, In Progress ou Blocked. Aucun type coché = tous ; tous cochés = aucun filtre. Sous filtre : lignes sans activité cachées (ajustements, ACTUAL sur budget type/catégorie/PN Level entier) ; totaux = ceux des activités montrées ; seuls des ACTUAL sur les lignes montrées sont saisissables (notice « *ACTUAL ONLY -- filtered by activity* ») ; tout le reste refusé (« *The Budget is filtered by Activity Types or Activity Status: only an ACTUAL amount on a line shown can be entered…* ») ; un montant n'est jamais écrit là où le filtre le cache (« *The Budget is filtered by activity: this amount would go to a line the filter hides…* ») ; une activité cancelled n'a pas de forecast ; aucun mois marqué *off target* (la notice nomme quand même les ajustements hors cible). Le Budget Variance n'applique pas ces filtres. **Sources** : 06-sop-budget.md.

### R-MAN-80 — Bloc « totaux par Budget Type et Expense Category »
Pour chaque type d'entrée affiché : une ligne par budget type et, dessous, une par expense category ; colonne PN Level = « *All PN Levels* » ; additionne tout le projet (tous PN Levels, Project level et, pour le FORECAST, les lignes ADJUSTMENT comme catégorie propre) ; montant saisi sur un budget type entier = ligne « *Not broken down to category* ». Suit les filtres ; ne compte dans aucun autre total ; jamais replié par +/−. Un mois d'un budget type ou d'une catégorie ACTUAL/FORECAST prend un nouveau total ; lignes BASELINE, **UNKNOWN**, **ADJUSTMENT**, « Not broken down to category » en lecture seule (crème). **Sources** : 06-sop-budget.md.

### R-MAN-81 — Devise du budget d'un projet
Tous les montants d'un projet sont montrés dans sa **Budget Currency**, qui ne change plus dès que le projet porte une entrée BASELINE ou ACTUAL. Le forecast d'une activité tenue dans une autre devise est converti au taux du jour, au centime (mois + Not dated = total converti exact ; centimes d'arrondi sur le dernier mois, pris sur le mois précédent si besoin ; jamais de mois négatif). Activité (ou projet) sans taux : non comptée, nommée « *NOT COUNTED (no rate): P/N 123 - Design (CAD)…* » (15 max puis « *… and N other(s)* »). **Sources** : 06-sop-budget.md.

### R-MAN-82 — Calcul du FORECAST depuis les activités
Activités comptées : ni cancelled ni supprimées. Montant = **Forecasted Cost** seul (négatif compte 0 : pas de ligne ; en Manual seuls les mois tapés). Ligne = l'activité sous son **Budget Type** et son **Expense Category** (ceux de l'activité, sinon défauts du type). Mois selon **Spread** : *Start* (tout sur le premier mois de la fenêtre), *End* (tout sur le mois de la date de fin prévue), *Even* (réparti sur les mois de [fin − lead time ; fin], chaque mois pondéré par ses jours : un mois entier compte 1, le premier et le dernier la part de leurs jours couverte) ; lead time vide = défaut du type ; *Manual* : mois tapés (montants tels quels ; pourcentages = part du Forecasted Cost). **Not dated** : activité sans date de fin prévue (tout son montant, sauf Manual) et ce qu'un spread Manual laisse de son Total ; jamais négatif. **Sources** : 06-sop-budget.md.

### R-MAN-83 — Taper un mois FORECAST : règles
Accepté seulement pour une activité Manual en montants, dans la devise du projet, sur un mois détaillé. Les autres mois et Not dated ne changent pas : le total et le Forecasted Cost suivent le mois (ex. Forecasted Cost 1 000, un mois 200, Not dated 800 ; taper 300 → Not dated 800, total 1 100 ; puis 2 000 dans un autre mois → total 3 100). Vider : le mois quitte le spread (total et Forecasted Cost baissent). 0 = mois de 0. Même montant : rien d'écrit. Refus (cellule remise) : négatif (« *Mar 2027: An amount cannot be negative.* »), texte (« *"abc" is not a number.* »), activité Start/End/Even (« *This activity spreads its cost automatically (Even)… Open the activity to change its forecast?* » — Yes ouvre le formulaire), Manual en pourcentages, Manual avec mois négatif, activité dans une autre devise, colonne annuelle/Before/After/Not dated, budget converti ou filtré, ligne additionnant plusieurs activités (même type sur le même PN Level : propose **Forecast of the Cell**). Hors liste Undo. **Sources** : 06-sop-budget.md.

### R-MAN-84 — Ajustement du total FORECAST
Condition : vue FORECAST, FORECAST + ACTUAL ou ALL, **Show the project total** coché, devise du projet, écriture. Un ajustement par projet, budget type et mois ; au plus un par mois vise le total des deux budget types. Sous **ALL** : total des deux types (si aucun ajustement existant, la fenêtre montre la différence pour MANAGED et CAPITAL et demande le **Budget Type of the adjustment**) ; sous MANAGED/CAPITAL : celui du type (remplace un ajustement de ce type tapé sous ALL). **Reason** obligatoire. Quand les activités changent, l'ajustement garde son montant : le total bouge, le mois devient **jaune** (ligne ADJUSTMENT et total visé), notice « *ADJUSTMENT OFF TARGET: Mar 2027 MANAGED total (1,180.00 USD, typed 1,200.00 USD)* ». Retaper le total recalcule l'ajustement. Taper le total calculé ou vider la cellule : **Remove adjustment** (sans raison). Refus : activité sans taux de change ; frappe sur la ligne ADJUSTMENT ; colonne annuelle/Before/After/Not dated (« *Type the total of one month…* ») ; collage sur plusieurs cellules du total. Double clic sur un mois de la ligne ADJUSTMENT : qui, quand, montant, total tapé, état actuel ; modifier **Total typed** ou **Reason**. Variance et copie Power BI comptent les ajustements. **Sources** : 06-sop-budget.md.

### R-MAN-85 — Ajustement d'un sous-total
Le montant tapé est le nouveau total du sous-total ; la différence va sur une ligne **Adjustment** sous lui (ex. lignes 8 500, tapé 10 000 → 1 500 ; retapé 9 000 → 500). Un ajustement par sous-total et mois. Sur une catégorie : montant de cette catégorie sur son PN Level ; sur un budget type ou un PN Level : montant de catégorie ADJUSTMENT de ce budget type. PN Level tenant MANAGED et CAPITAL (n'importe quel mois) ou ayant déjà un ajustement UNKNOWN : différence sous le budget type **UNKNOWN**. Mois sans UNKNOWN mais avec un seul ajustement MANAGED ou CAPITAL : celui-là est recalculé/retiré ; avec les deux : refus. PN Level sans aucun montant de ce type d'entrée : refus. ACTUAL en mois clos : raison demandée et journalisée ; ACTUAL en mois à venir : refus (retrait permis). Sous-total affiché périmé : rien d'écrit (« *The subtotal shown is not the one the data gives…* »), redessin. Hors cible : jaune + notice « *ADJUSTMENT OFF TARGET: Nov 2026 ACTUAL P/N 12345 / MANAGED / TOOLING (11,500.00 USD, typed 10,000.00 USD)* ». Les lignes BASELINE ne s'ajustent pas. Collage dans un sous-total ou une ligne Adjustment : rien d'écrit. Hors Undo. La liste **Budget Entries** ne montre pas les ajustements. Une baseline prise du forecast garde les ajustements des sous-totaux FORECAST comme montant ADJUSTMENT de leur budget type. **Sources** : 06-sop-budget.md.

### R-MAN-86 — Ajustement d'un total de projet et groupe Unknown PN Level
Total ACTUAL → *Unknown PN Level / UNKNOWN / Adjustment* ; *All PN Levels / MANAGED* (ACTUAL) → *Unknown PN Level / MANAGED / Adjustment* ; *All PN Levels / MANAGED / TOOLING* (ACTUAL ou FORECAST) → *Unknown PN Level / MANAGED / TOOLING / Adjustment* ; *All PN Levels / MANAGED* (FORECAST) → ajustement du total FORECAST de MANAGED. **UNKNOWN** n'est jamais un budget type choisissable ailleurs. Sous Budget Type MANAGED ou CAPITAL, un ajustement UNKNOWN est exclu. Dans le Budget Variance : ajustements du total ACTUAL et d'un budget type dans les lignes *ADJUSTMENT / <type>* ; groupe **Unknown PN Level** pour ceux tapés dans une catégorie ; tout ajustement FORECAST dans la ligne *ADJUSTMENT* de son budget type. **Sources** : 06-sop-budget.md.

### R-MAN-87 — Budget en autre devise = lecture seule
Conversion via la devise par défaut, au taux du jour. Une devise sans taux ne peut être choisie (« *CAD has no rate towards the default currency…* »). Toute saisie refusée (« *The Budget shows the amounts converted from USD to CAD: it is read-only. Choose USD as the Currency in Budget Filters... to enter amounts.* »). **Sources** : 06-sop-budget.md.

### R-MAN-88 — Saisie d'un ACTUAL : validations
Texte refusé (« *Budget amounts must be numeric.* ») ; montant gardé au centime (333.3333 → 333.33). Colonne annuelle : refus (« *This column adds up several months. An ACTUAL amount is entered one month at a time…* »). Cellule tenant plusieurs entrées : frappe/collage/Delete n'écrit rien (« *This cell holds several ACTUAL entries…* ») — passer par le formulaire. À un niveau replié on ne saisit pas. **Sources** : 06-sop-budget.md.

### R-MAN-89 — Mois ouverts, clos, à venir (ACTUAL)
Deux mois au plus acceptent des ACTUAL : le mois courant (date de l'ordinateur), toujours ouvert, et le mois précédent tant qu'il n'est pas clos. Ouvert (bleu) : tout permis. Clos : correction avec raison seulement. À venir : aucun nouveau montant (« *Jan 2027 has not started: an ACTUAL amount is entered in the current month (Dec 2026) or in a month before it, never in a month to come.* ») ; un montant existant peut être supprimé. La règle ne couvre que les nouvelles saisies ; imports, mises à jour de données, changement de niveau et Undo non concernés ; FORECAST et BASELINE non concernés. **Close Month...** ne clôt que le plus ancien mois ouvert, jamais le mois courant (« *Nothing to close: the oldest open month is Dec 2026…* »). **Reopen Month...** ne rouvre que le dernier mois clos et seulement si deux mois au plus restent ouverts (« *Nothing to reopen: two months at most are open…* ») ; aucune raison demandée. Tracker jamais clôturé : se comporte comme clos jusqu'à l'avant-dernier mois. Refusés en lecture seule ; non annulables par Undo. **Sources** : 06-sop-budget.md.

### R-MAN-90 — Rappel de clôture mensuelle
À partir du **20** du mois, tant que le mois précédent est ouvert, le Budget demande à l'activation : « *Close Nov 2026? Its actuals will then need a reason to change.* » Yes clôt ; No : plus demandé pour ce tracker avant la prochaine session ; jamais en lecture seule. **Sources** : 06-sop-budget.md.

### R-MAN-91 — Correction d'un mois clos
Raison obligatoire ; journal avec ancien et nouveau montant, nom, date, heure. Une raison par geste (cellule ; collage/Delete/recopie sur un mois = une raison, une ligne de journal par montant) ; formulaire : nouveau montant ou Delete = une raison, changer seulement **PO Number**, **Source Reference** ou **Comments** ne demande rien ; **Delete Line** : une raison après la question, une ligne par mois clos supprimé. Une entrée d'un mois clos garde sa ligne (pour déplacer : supprimer puis recréer). Hors Undo. Le journal reste avec son projet (projet supprimé, archive) ; les corrections suivent la ligne si un type est renommé, si une ligne change d'activité ou si un part number retrouve son zéro. **Sources** : 06-sop-budget.md.

### R-MAN-92 — Collage dans le Budget
Un collage change au plus un mois ACTUAL (sinon rien : « *Nothing was written: this paste would change ACTUAL amounts in several months…* ») ; cellule à plusieurs entrées → rien ; mois à venir → rien (Delete permis) ; mois clos → une raison ; atteinte d'une ligne ACTUAL cachée/repliée → rien (« *Nothing was changed: this change reaches ACTUAL lines that are hidden…* ») ; valeur dans un sous-total ou une ligne Adjustment → rien. Un collage changeant un ACTUAL : ses cellules FORECAST d'activités sont remises et comptées. Un collage ne changeant aucun ACTUAL est tout-ou-rien sur les FORECAST : chaque cellule vérifiée comme tapée (« *Nothing was changed: N FORECAST cell(s) cannot take their value.* ») ; plus d'une cellule → question « *Change 12 month(s) of the forecast of 3 activities? … This cannot be undone.* ». **Sources** : 06-sop-budget.md.

### R-MAN-93 — Niveaux du Budget
**ACTIVITY** (toute la table, défaut), **CATEGORY**, **BUDGET_TYPE**, **PN_LEVEL**. Les lignes ADJUSTMENT se montrent à tous les niveaux. Valeur inconnue : toute la table. **Sources** : 06-sop-budget.md.

### R-MAN-94 — Add Entry : règles
Type ACTUAL seulement. PN Level et activité s'excluent. Spread : **Manual (no spread)** seulement (sinon « *A spread writes several months… Choose Manual (no spread) in Spread Mode.* »). **Period Month** : un mois (annuel refusé). **PO Number** optionnel, choisi dans les PO du projet (tous statuts, « *PO-123 (ISSUED)* ») ; un numéro inconnu reste affiché *(not found)* et est conservé. Mois tenant déjà une entrée : une entrée → **Yes** ajoute, **No** remplace (PO Number, Source Reference, Comments perdus), **Cancel** ; plusieurs → **OK** ajoute. La cellule montre la somme de ses entrées. Entrée ouverte depuis sa cellule : garde son mois (« *An ACTUAL entry keeps its month…* »). Passage d'une entrée de son activité/PN Level au niveau catégorie : question (No par défaut). **Sources** : 06-sop-budget.md.

### R-MAN-95 — Delete Line : refus
Ligne agrégée refusée ; ligne FORECAST refusée (« *Forecast amounts come from the activities…* ») ; ligne BASELINE refusée (« *The baseline is typed in the cells of the Budget, on the BASELINE rows of the open revision…* »). **Sources** : 06-sop-budget.md.

### R-MAN-96 — Baseline budgétaire : versionnage et statuts
Une révision (draft) à la fois par projet ; la version en vigueur le reste jusqu'à l'application du draft. Draft nommé *v1* puis numéro suivant. Statuts de version : draft, **CURRENT** (appliquée, en vigueur), **SUPERSEDED** (remplacée). Une version approuvée n'est jamais modifiée. Montants convertis aux taux du moment (la baseline ne bouge plus quand un taux change). **Apply** : approbateur obligatoire. **Discard** : toutes les lignes du draft perdues (confirmation avec compte et « *LOST: the N amount(s) typed by hand…* »). Pour repartir à blanc : discard puis Start Revision blank (numéro suivant). Changer une activité ensuite change le forecast, jamais une baseline prise. **Sources** : 06-sop-budget.md.

### R-MAN-97 — Contenu d'une baseline prise du forecast
Une ligne par activité et mois, mêmes montants que le forecast ; un ajustement du total donne une ligne ADJUSTMENT ; la part **Not dated** est prise (colonne propre) ; les **actuals des activités cancelled** sont pris (seulement ceux saisis sur l'activité), mois par mois ; activité sans taux : absente (« NOT COUNTED »). **Update Draft from Forecast** remplace toutes les lignes du draft par le forecast du jour après confirmation. **Sources** : 06-sop-budget.md.

### R-MAN-98 — Taper le draft : règles
Pendant une révision ouverte, chaque activité comptée a sa ligne BASELINE (même sans Forecasted Cost ni taux) ; chaque catégorie (Project level ou PN Level, sous chaque budget type) et chaque budget type de Project level affiché a sa ligne « *Not broken down to activity* » / « *to category* ». Un PN Level n'a pas de ligne propre. Un niveau par budget type et mois (« *This month of the line takes no amount: the draft holds one at another level…* »). Refus : sous-total, total, ligne ADJUSTMENT ; colonne annuelle/Before/After/Not dated ; version choisie dans Baseline Version ; budget filtré/converti ; lecture seule. Collage/Delete/recopie : tout ou rien. Ligne partagée par deux activités : un mois tapé remplace les deux par un montant. Pas d'Undo. **Sources** : 06-sop-budget.md.

### R-MAN-99 — Compare Versions (budget)
Compare seulement la dernière paire (version la plus récente vs la précédente), élément par élément ; montre seulement les différences ; un élément retiré apparaît côté ancienne version ; éléments nommés PN Level d'abord (« *P/N 12345 / MANAGED / TOOLING / 12345 - Design* », « *Project level / CAPITAL / OTHER* », « *ADJUSTMENT / MANAGED* ») ; chaque élément compte ses mois et son not dated. **Sources** : 06-sop-budget.md.

### R-MAN-100 — Budget Variance : colonnes
**BAC** = toutes les lignes de la version de référence (not dated compris). **EAC** = forecast calculé (tous les mois, not dated, ajustements) + actuals saisis sur une activité cancelled (une fois, à chaque niveau). **AC** = entrées ACTUAL, tous les mois. **VAC = BAC − EAC** (négatif = dépassement, rouge ; tiret si nul). **ETC = EAC − AC** (négatif en rouge). Version de référence : celle choisie, sinon la version en vigueur ; un draft n'est lu que s'il est choisi ou si le projet n'a aucune version approuvée. Sans baseline : BAC = 0, VAC = tout l'EAC en rouge, note. Un actual saisi sur le PN Level ou la catégorie d'une activité cancelled n'est pas ajouté. **Sources** : 06-sop-budget.md.

### R-MAN-101 — Status Month
Mois où s'arrête l'earned value : vide (défaut) = dernier mois complet avant aujourd'hui (au 1er décembre 2026 : novembre 2026) ; tapé `yyyy-mm` ou une date : fixe jusqu'à changement. Refus : « *Status Month: type a month as yyyy-mm (2026-11), or leave it empty for the last full month.* ». Propre au Variance. **Sources** : 06-sop-budget.md.

### R-MAN-102 — Cost indicators
Pour **Project** et chaque budget type (MANAGED, CAPITAL) portant un montant : **% spent (AC / BAC)** ; **% of EAC spent (AC / EAC)** ; **VAC % (VAC / BAC)** (négatif en rouge). Cellule vide si le dénominateur est ≤ 0. Ligne projet toujours affichée. **Sources** : 06-sop-budget.md.

### R-MAN-103 — Commitments and budget changes
**Open commitments** = Σ (Committed − Invoiced) des ordres ouverts dans la devise du budget ; un ordre sur-facturé compte 0. **Available** = BAC − AC − open commitments (négatif rouge ; vide sans baseline). **Left to commit** = EAC − AC − open commitments (négatif rouge). **Original budget** = BAC de la première version appliquée (plus petit numéro de statut CURRENT ou SUPERSEDED). **Approved changes** = BAC de la version de référence − original budget, avec le nombre de révisions (signé, jamais rouge ; « *BAC of v4 (not applied yet) - original budget: 2 revisions applied* » pour un draft). Ordre ouvert = statut autre que **CLOSED** ou **CANCELLED** (vide = ouvert) ; Committed = son montant ; Invoiced = ACTUAL citant son numéro. Ordre ouvert dans une autre devise : exclu et nommé (10 max puis « *and n more* »). **Sources** : 06-sop-budget.md.

### R-MAN-104 — Earned value : progrès estimé par le temps
Aucun pourcentage d'avancement saisi. Progrès à la fin du status month : avant la fenêtre 0 % ; dans la fenêtre = jours écoulés ÷ jours de la fenêtre (premier et dernier jour comptés) ; à/après la fin 100 % quel que soit le statut ; Completed avec Completed On ≤ status month (ou sans) 100 % ; Completed après le status month : fenêtre finissant à son Completed On ; Cancelled 0 % (baseline reste dans la PV) ; sans Forecasted Completion Date : inconnu (baseline hors PV et EV, actuals hors AC counted, compté dans une note). Fenêtre = [Forecasted Completion Date − Lead Time (sinon défaut du type, sinon 0) ; Forecasted Completion Date]. **Sources** : 06-sop-budget.md.

### R-MAN-105 — Earned value : mesures
**PV** = Σ lignes de baseline d'activité × part de la fenêtre planifiée écoulée ; ligne de baseline sans activité : mois jusqu'au status month. **EV** = Σ lignes de baseline d'activité × progrès. **AC to date** = ACTUAL des mois jusqu'au status month. **AC counted** = AC to date − actuals des activités sans forecast date. **CV = EV − AC counted** ; **SV = EV − PV** ; **CPI = EV / AC counted** ; **SPI = EV / PV** ; **TCPI = (BAC − EV) / (BAC − AC counted)**. Rouge : CV < 0, SV < 0, CPI < 1, SPI < 1, TCPI > 1. Indice vide si dénominateur ≤ 0. Ligne de baseline liée à aucune activité : gagnée comme planifiée (EV = PV). Sans baseline : seul AC to date. Pour Project et chaque budget type portant un montant. **Sources** : 06-sop-budget.md.

### R-MAN-106 — Fenêtre planifiée (PV)
Start/End/Even : la fenêtre du jour est décalée d'autant de mois que diffèrent les mois de la baseline et ceux sur lesquels la fenêtre du jour se répartit (début : écart des premiers mois ; fin : écart des derniers ; un 31 tombe sur le dernier jour d'un mois plus court). Manual : fenêtre planifiée = mois de la baseline, du premier jour du premier au dernier jour du dernier (au jour près de la fenêtre du jour si elle commence et finit dans ces mois). Exemples : status month nov. 2026, activité 1 000, fenêtre 1 nov. 2026 → 31 mars 2027 : PV = EV = 30/151 × 1 000 = 198,68 ; baseline prise deux mois plus tôt : PV = 91/153 × 1 000 = 594,77, SV = −396,09. Activité sans fenêtre du jour : mois de sa baseline. **Sources** : 06-sop-budget.md.

### R-MAN-107 — Purchase orders : structure et lecture
Un ordre couvre un ou plusieurs PN Levels de son projet, une ligne par PN Level avec son montant ; **Committed** = somme des lignes. **Project** se grise dès que l'ordre a une ligne. Table du Variance : **Order**, **Committed**, **Invoiced**, **Left to invoice**, **Status**, **Supplier** ; sous chaque ordre, une ligne grise par part couverte ; ligne *Outside its PN Levels* (statut **NOT ON A PO LINE**) ; ligne **Actuals citing an unknown purchase order** ; *TOTAL UNDER ORDER*. Statuts dérivés : **OTHER CURRENCY (CAD)** (pas de reste à facturer, hors totaux), **CLOSED, LEFT TO INVOICE**. *(no line)* signale un ordre dont les PN Levels ont été supprimés. **Sources** : 06-sop-budget.md.

### R-MAN-108 — Confirmation « Budget Under Purchase Order »
Changer ou supprimer une entrée ACTUAL d'un PN Level (ou d'une de ses activités) couvert par un ordre **ouvert** demande confirmation (« *2 open purchase order(s) cover the PN Level of P/N 12345, for 12,000.00 USD. Changing its budget may require action on the purchasing side. Continue?* ») ; **No** annule ; question non reposée pour ce PN Level jusqu'à la fermeture du classeur. S'applique à la matrice, au formulaire et à Delete Line ; pas au forecast ni au draft. **Sources** : 06-sop-budget.md.

### R-MAN-109 — Monthly variance et seuils d'alerte
Une ligne par mois portant un budget, un forecast ou un actual, le plus ancien d'abord : **Month**, **Budget (BAC)**, **Forecast (MML)** (forecast + ajustements + actuals du mois sur activité cancelled), **Actual**, **Forecast - Actual**, **Events**. Un mois est signalé (rouge sur fond rose) quand son écart dépasse l'**alert amount** OU l'**alert % of forecast** du mois. Seul un mois passé, ou le mois courant dès qu'il a un actual, est jugé ; les autres sont en gris. Ligne de rappel : « *red gap: Forecast - Actual over 30,000.00 or 10% of the forecast: 2 months* ». Les montants sans mois sont donnés en totaux sous la table. **Sources** : 06-sop-budget.md.

### R-MAN-110 — Project events : règles
**Event Date** obligatoire (aujourd'hui par défaut). **Budget Month** : *(no budget month)* ou un mois de 3 ans avant à 2 ans après aujourd'hui. **PN Level** : *(project level)* ou un PN Level du projet. **Expense Category** : *(no category)* ou une des sept catégories. **Description** obligatoire, multi-lignes, 4 000 caractères max ; le préfixe seul est refusé (« *Describe the event.* »). Auteur et date/heure conservés. Delete : marqué supprimé (non listé par Restore Deleted). Tri : date de l'événement puis ordre de saisie. Suivent leur projet (masqués, restaurés, archivés avec lui). **Sources** : 06-sop-budget.md.

### R-MAN-111 — Redessin automatique du Budget et du Variance
Le Budget se redessine seul quand on y revient après un changement d'activités, types, devises, projets ou entrées. Un projet renommé voit son libellé réécrit ; un projet supprimé quitte la liste et le Budget se vide. Le Variance s'ouvre tel quel s'il montre déjà le projet et la version du Budget et que les activités n'ont pas changé ; sinon il est reconstruit. Une activité ou un PN Level supprimé retire ses lignes du Budget et du Variance (les lignes de PO d'un PN Level supprimé restent visibles dans leur ordre). **Sources** : 06-sop-budget.md.

### R-MAN-112 — WATS : colonnes lues
Huit colonnes de base obligatoires : *Instance number*, *Project Name*, *Part Number*, *Description*, *Incumbent Vendor Name*, *Incumbent Vendor Code*, *Future Supplier name* (ou *Future Vendor Name*), *Future vendor code*. Seize optionnelles (absentes : nommées au log) : *Project Type* → project type ; *Business Unit*, *Department Number*, *Department Name* → mêmes champs du projet ; *Required Starting Date*, *Required Ending Date* → dates de début/fin du projet ; *Decision* → Substantiation Type du PN Level ; *Project Leader* → coordinator du PN Level ; *Design PCE Name*/*Design PCE*, *STO-PE Name*/*STO-PE*, *MA/ME Name*/*MA/ME* → rôles PCE Design, STO-PE, MA/ME ; *TQE Name*/*TQE* → TQE du PN Level ; *Volume (Yearly)* → yearly demand de la part pour l'année courante ; *Gate A Created Date* → Start Date de l'étape **Gate A Completion** ; *GateA Completion Date* → *Completed On* de **Gate A Completion** ; *Date of Meeting (IPT)* → *Completed On* de **IPT Meeting**. Si nom court et nom long sont tous deux présents, le nom long est lu (« *Column 'TQE' ignored: the file also has 'TQE Name', which is read.* »). *Assigned to* n'est jamais lu. **Sources** : 07-sop-imports-documents.md.

### R-MAN-113 — WATS : quatre options indépendantes
**Create the records missing from the workbook** (coché) : projets, parts, suppliers, PN Levels et étapes Gate A / IPT manquants. **Fill the blank fields with the file values** (coché). **Replace existing values with the file values** (décoché). **Clear the fields the file leaves blank** (décoché). Par défaut une valeur déjà saisie n'est jamais remplacée (différence seulement rapportée). Une case sans effet est grisée. Si le fichier n'apporte rien, la fenêtre ne s'ouvre pas : rapport direct. **Sources** : 07-sop-imports-documents.md.

### R-MAN-114 — WATS : ce qui n'est jamais écrit
Un projet, part ou PN Level supprimé (lignes refusées avec date et auteur ; activité Gate A/IPT supprimée non recréée) ; un numéro de projet, part ou supplier ; le supplier (current ou future) d'un PN Level existant, même avec Fill ou Replace (« *Future supplier differs, not changed: …* » ; comparaison par numéro ; cellule vide ne dit rien ; un des suppliers du même rôle compte comme identique) ; une valeur refusée ; **Clear** n'efface pas le nom du projet, son type, la description de la part ni le nom du supplier, et rien quand la colonne manque. Le type d'un projet existant ne change qu'avec **Replace**. Une ligne refusée ne crée rien. **Sources** : 07-sop-imports-documents.md.

### R-MAN-115 — WATS : valeurs refusées
*Project Type* hors liste : nouveau projet = *Unknown*, existant garde son type. *Decision* hors liste : non écrite. Date : seulement une vraie date Excel ou le texte `yyyy-mm-dd` (texte ambigu non deviné). *TQE Name* ne correspondant à aucun employé ou à plusieurs : personne n'est affecté. *Volume (Yearly)* : entier seulement (texte avec séparateur, négatif ou décimal refusé). Pour les listes, casse, espaces et tirets ne comptent pas (*MDCRAM* = *MD-CRAM*). Avertissements répétés regroupés par sujet avec leurs lignes (« rows 37-63 (27 rows) »). **Sources** : 07-sop-imports-documents.md.

### R-MAN-116 — WATS : TQE et volume
TQE = employé connu ; reconnu « First Last » comme « Last, First », insensible à la casse et aux espaces ; un employé inactif compte ; l'import ne crée jamais d'employé ; avec **Replace** un TQE différent remplace le précédent (un seul TQE par PN Level). Volume écrit sur l'année de la date d'import ; les autres années ne changent pas ; provenance *WATS*. **Sources** : 07-sop-imports-documents.md.

### R-MAN-117 — WATS : étapes Gate A et IPT
Étapes projet du groupe **Gate A** : les trois dates vont à l'étape du projet. Étape manquante créée avec **Create**, avec les tâches de son template ; sinon listée parmi les non créés. Une date de complétion passe l'étape à *Completed* (une étape cancelled garde son statut). Étape créée avec sa date de complétion : tâches du template créées déjà *Completed* à la même date. **Fill** date une étape sans date, **Replace** remplace une date différente, **Clear** n'efface jamais ces dates. Deux lignes du même projet avec des dates différentes : la première gagne. *Gate A Created Date* : gardée telle quelle quand l'import ferme l'étape, quand elle est fermée, ou ouverte sans Forecasted Completion Date ; sur une étape ouverte avec Forecasted Completion Date, rien ne change. Un PN Level créé dans un projet qui suit un Phase Template reçoit ses activités et tâches dans la même sauvegarde. **Sources** : 07-sop-imports-documents.md.

### R-MAN-118 — ECE : prérequis et navigation de l'assistant
Projet cible existant (un projet supprimé n'est pas offert) ; tracker non lecture seule (« *The tracker is read-only: nothing can be imported.* »). **Next** refusé tant qu'une réponse manque (« *Choose the target project before going on.* », « *Map at least one ECE column to a tracker activity before going on.* », « *2 row(s) still without an answer ...* »). Seules les réponses données par l'utilisateur sont gardées au **< Back** ; les réponses *[suggested]* / *[preset]* sont recalculées. Changer de projet efface les réponses des parts, des project steps et le choix du dossier. **Sources** : 07-sop-imports-documents.md.

### R-MAN-119 — ECE : mapping des colonnes vers les types d'activité
Une ligne par colonne du fichier (*ECE Category*, *ECE Type*, *Tracker Activity*). Proposition *[saved]* (règle du dernier import, rejouée par type) ou *[suggested]* (nom le plus proche). Plusieurs colonnes peuvent viser un type (note puis fusion au second **Next** : heures et montants additionnés sur une activité) ; deux colonnes de même nom partagent leur mapping. Une colonne mappée suffit ; une colonne *(Do not map)* ne crée rien et ne retire rien (permet de travailler par étapes). Les colonnes **Information** ne sont pas listées. Types offerts : types actifs du catalogue avec leur *Level* (*PN Level* ou *Project*). **Sources** : 07-sop-imports-documents.md.

### R-MAN-120 — ECE : New Activity Type préremplie depuis la colonne
*Activity Type Name* = type ECE de la colonne (sa catégorie si pas de type) ; nom déjà pris : suffixe *Design (Project)* pour un project step, *Design (2)* sinon. *Level* = **PN Level** si la colonne a des coches ou montants sur des parts, **Project** sinon. *Default Expense Category* = celle que nomme la catégorie ECE (*Engineering* → *ENGINEERING*, *Quality* → *QUALITY*) ; sinon *SUBSTANTIATION* pour une colonne de travail (heures), *TOOLING* pour une colonne TOOLING, *RAW_MATERIALS* pour une colonne MATERIAL. *Stage* = le stage nommé comme la catégorie ECE, sinon comme cette expense category, sinon *(none)*. Un type créé ou édité reste au catalogue même si l'import est annulé. **Edit type...** : type rendu inactif → colonnes retournent à *(Do not map)* ; changement de **Level** : question (les activités de l'ancien niveau ne sont supprimées que sur **Yes**). **Sources** : 07-sop-imports-documents.md.

### R-MAN-121 — ECE : parts importées et refusées
Seules les parts dont le PN Level est actif sont importées ; PN Level COMPLETED, CANCELLED ou supprimé : part refusée entièrement (ses lignes antérieures restent, même avec Remove). Part sans PN Level dans le projet : question (mapper à une part libre du projet, Project level, Ignore) ; refusée sans question si aucune part du projet n'est libre. Une part reçoit une seule ligne du fichier. Comparaison des numéros insensible à casse et espaces ; trouvée = mappée automatiquement (*[same number]*). Présélection *[suggested]* quand le libellé commence par le numéro d'une part offerte suivi de la fin, d'un espace ou d'un signe (*ABC123-REV*, *ABC123 rev B* → *ABC123* ; *ABC1234*, *ABC123REV* → rien). Rien n'est mémorisé pour le prochain import. Heures génériques et montants des tables Direct services / Material (sans part) : toujours importés. **Sources** : 07-sop-imports-documents.md.

### R-MAN-122 — ECE : lignes sans part number
Ligne dont le part number est vide ou un mot général (*General*, *Generic*, *All*, *Global*, *Project*, *Common*, *N/A*, *NA*, *-*, *--*, *All parts*, *All P/N*, *Whole project* ; français : *Général(e)*, *Généraux*, *Tous*, *Toutes*, *Toutes les pièces*, *Projet*, *Commun(e)*, *Globale* ; insensible à casse, accents, pluriel, deux-points final) et portant une coche ou un montant : jamais lue comme une part (sauf si le mot est le part number d'un PN Level du projet). Choix sans défaut : **Project level** (heures × taux de chaque colonne cochée, montant MATERIAL/TOOLING ; deux lignes sur la même colonne s'additionnent) ou **Ignore** (rien n'est écrit ; l'écart apparaît dans le contrôle des coûts). Ligne ne portant rien : sautée ; ne portant que des valeurs Information : avertissement ; cellule part number en erreur (`#N/A`, `#REF!`) : ignorée avec avertissement. **Sources** : 07-sop-imports-documents.md.

### R-MAN-123 — ECE : project step des lignes sans part
Pour chaque colonne mappée à un PN Level step qui reçoit des lignes sans part (lignes mises au project level, heures génériques, montants Direct services / Material) : choisir le **project step** destinataire ou **(no activity)**. Présélection *[preset]* : le project step déjà porté par ces lignes dans le dossier (re-import), sinon celui qui porte le nom du type de la colonne. **(no activity)** non offert si le type a un project step du même nom. Le project step est créé dans le projet s'il n'existe pas. Sans project step actif au catalogue : colonnes présélectionnées **(no activity)**. Une colonne à heures mais sans part cochée : **Project level** ou **Ignore** (sans défaut). **Sources** : 07-sop-imports-documents.md.

### R-MAN-124 — ECE : catégories de coût et lignes
Chaque ligne ECE porte sa *Cost Category* : *Labour* (heures × taux), *Direct services*, *Material*, *Tooling* (montant en dollars), *Information* (sans coût, anciens imports). Colonne MATERIAL ou TOOLING des parts : une ligne par part avec montant. Tables DIRECT SERVICES et MATERIAL sous la table des heures : une ligne du projet (sans part) par ligne (*Travel*, *Contracted services*, *Fuel & Oil*…) et par colonne d'activité portant un montant. **Sources** : 07-sop-imports-documents.md.

### R-MAN-125 — ECE : Estimated Cost et Forecasted Cost après import
**Estimated Cost** d'une activité = somme du coût de toutes ses lignes ECE, tous dossiers du projet confondus ; **Source Reference** nomme les fichiers. Activité laissée sans ligne ECE : estimation effacée si elle venait d'ECE. L'estimation vient toujours de l'import, quel que soit le **Cost Source** de l'activité (même `MANUAL`). Forecasted Cost : activité créée ou sans montant → prend l'estimation ; jamais changé à la main (égal à l'estimation précédente) → suit la nouvelle (0 si effacée ou négative) ; changé à la main (0 tapé compris) → gardé, et l'activité est nommée avec l'écart (« *P/N 123 - Design: estimate 1,000.00 CAD -> 1,200.00 CAD, Forecasted Cost 900.00 CAD kept (gap -300.00 CAD)* », 15 max). Estimation dans la devise de l'activité ; sans devise, elle reçoit la Budget Currency du projet. Estimation négative écrite telle quelle avec avertissement ; le Forecasted Cost qui la suit devient 0. Les activités créées n'ont pas de date : leur coût compte en **Not dated**. Un import ne crée jamais d'activité sur un PN Level COMPLETED ou CANCELLED, ni ne recrée une activité supprimée (« *Rows refused, their activity is deleted…* »). **Sources** : 07-sop-imports-documents.md.

### R-MAN-126 — ECE : options Add / Replace / Remove
Affichées quand le dossier a déjà des lignes et que le fichier en change. **Add the rows missing from the folder** (coché) ; **Replace the existing rows with the file values** (décoché ; coché pour **Edit ECE...**) : autres heures, autre taux, autre valeur, autre activité, autre catégorie de coût ; **Remove the rows the file no longer has** (décoché). Elles ne touchent que les colonnes mappées. Une colonne vidée dans le nouveau fichier garde son mapping : ses anciennes lignes comptent parmi celles à retirer. Un mapping changé apparaît sous Replace. Avertissement « *CAUTION -- Activities with both new rows and rows the file no longer has…* » (cocher Remove aussi). Aucune case cochée : « *Check at least one box -- Add, Replace or Remove -- before importing…* ». Premier import : pas de cases. Dossier inchangé : Import recalcule quand même les estimations, peut créer/lier l'activité d'une ligne qui n'en a pas, enregistre les mappings et la référence ECE. Les compteurs incluent les valeurs Information. **Sources** : 07-sop-imports-documents.md.

### R-MAN-127 — ECE : identité du dossier
Le **nom de fichier** identifie le dossier ECE. Ré-importer sous le même nom : comparé à son propre dossier, sans question. Autre nom : question update / additional estimate. Chaque dossier apparaît parmi les Documents du projet : un Document de type **ECE** par dossier, nommé d'après le fichier (un update le renomme et garde le document attaché). Il n'existe pas de commande Remove ECE. **Sources** : 07-sop-imports-documents.md.

### R-MAN-128 — ECE : colonnes Information
Non mappées, sans ligne ECE ; reconnues par leur titre (insensible à casse, espaces, ponctuation, ordre des mots) : *QTY new HW* → **ECE QTY New HW** (nombre) ; *QTY old HW* → **ECE QTY Old HW** (nombre) ; *CRAM/ Change Request* → **ECE Change Request** ; *NEW P/N required* → **ECE New PN Required** ; *Consumed Material (number of pieces)* → **ECE Consumed Material Qty** (nombre) ; *Comments* → **ECE Comments** du PN Level ; *P/N description* → **PN Description** de la part, seulement si vide (jamais remplacée ; différence signalée). Seule une part avec PN Level actif reçoit ses valeurs. Cellule vide : valeur en place gardée. Texte là où une quantité est attendue : non importé et nommé. Colonne Information inconnue du tracker (*Supplier*…) : ignorée et nommée une fois. Les commentaires de la table de travail (un par département) vont aux **ECE Comments** du projet, une ligne « *Systems: to be confirmed* » chacun, sous une ligne « *[ECE_v2.xlsx]* » ; chaque import ne réécrit que le bloc de son fichier (un bloc finit à sa première ligne vide) ; les notes de l'utilisateur au-dessus de la première ligne [file] ou après une ligne vide ne sont jamais touchées. Add remplit un vide ; Replace remplace une valeur différente et les commentaires ; Remove retire les commentaires d'un fichier qui n'en a plus. **Sources** : 07-sop-imports-documents.md.

### R-MAN-129 — ECE : lecture du fichier
Feuille lue : la première feuille visible portant la mise en page ECE et des données, sinon une cachée (avertissement si plusieurs). Formules et nombres en texte lus par leur valeur ; taux horaire lu par sa valeur. Ligne de travail = ligne à heures tapées ; ligne dont toutes les heures sont des formules = catégorie de travail ; les lignes de travail s'arrêtent au premier libellé commençant par *Hours for*, *Cost for*, *Total*, *Estimate*, ou égal à *Direct services* / *Material*. Travail à taux 0 importé (coût 0) avec avertissement. Colonne générique dont les heures font 0 : non importée. Tables de montants : commencent à *DIRECT SERVICES* / *MATERIAL* (variantes), finissent à leur ligne *Total …* ; une formule de total n'est jamais lue. Non lu = signalé (formule de total, valeur d'erreur, texte). Catégorie fusionnée ou centrée sur plusieurs colonnes : couvre chacune. Colonne sans nom : *Empty activity [1]*, *[2]*… Part listée deux fois : avertissement, la première valeur Information gagne. **Sources** : 07-sop-imports-documents.md.

### R-MAN-130 — ECE : contrôle des coûts contre les totaux du fichier
Le rapport compare le coût du dossier, catégorie par catégorie, aux totaux du fichier trouvés par leur libellé — *Estimates total cost* (labour), *Total Direct services cost*, *Total Material cost*, *ENGINEERING Total Cost* (les trois ensemble) — et avertit d'un écart de plus d'un dollar (« *Cost check, Labour: the folder holds …, the file's 'Estimates total cost' says …* »). **Tooling** est tenu à part (hors total du fichier). Un total absent n'est pas contrôlé. **Sources** : 07-sop-imports-documents.md.

### R-MAN-131 — Documents : règles
Champs obligatoires : type (liste fermée) et numéro. Statuts : **Draft** (défaut), **Submitted**, **Approved**, **Rejected**, **Cancelled** ; passer à **Approved** propose la date du jour si **Approved On** est vide. La portée du type décide du formulaire : projet (ERF, QCE, PCR…) ou part (Form 5012, QN, RFA, NNPO…) ; on ne choisit jamais à quoi le Document s'attache. Plusieurs Documents du même type par part. Le type ne change pas après création. Disponible après sauvegarde du projet/PN Level (*Documents (available after save)*). Supprimer le projet ou le PN Level masque ses Documents. Un Document et la colonne numéro du Schedule (**NNPO #**, **PN RFA #**, **PN QN #**) ne sont pas liés. **Sources** : 07-sop-imports-documents.md.

### R-MAN-132 — Racine documentaire et attachement
Racine fixée une fois par classeur : dossier d'une bibliothèque SharePoint synchronisée (ou OneDrive) ; le contrôle refuse un dossier de profil ordinaire (`Downloads`). Chemin mémorisé relativement à la bibliothèque. Attacher copie le fichier (l'original reste) dans `<project number> \ <type code>` ; un Document porte un seul fichier ; attacher n'enregistre que le document ; nom déjà pris → suffixe date-heure (`quote_20260916-143512.pdf`). Remplacer : même nom → écrasé ; autre nom → classé à côté, l'ancien reste. Détacher efface le lien, jamais le fichier. L'outil ne supprime jamais de fichier. **Open** refuse les fichiers programme (`.exe`, `.bat`, `.ps1`, `.vbs`, `.lnk`, `.url`…) et tout chemin sortant de la racine. Colonne `Doc` : `Yes`, `Gone`, `Offline`, `No root`, vide. **Sources** : 07-sop-imports-documents.md.

### R-MAN-133 — Supplier quotes : règles
Aucun champ obligatoire ; seule une quote entièrement vide est refusée. Devise **USD** ou **CAD**. États : **Valid** (jusqu'à la date d'expiration incluse), **Expired** (dès le lendemain), **No expiry** (date inconnue). Un PN Level garde toutes ses quotes (historique). PDF classé sous `<project number> \ QUOTE`. Refus (champ nommé) : expiration avant réception ; date illisible ; prix ou NRE non numérique ou négatif ; supplier absent de la liste. Une quote désignée par une ligne de sourcing ne peut être supprimée. Supprimer le PN Level masque ses quotes. Disponible après sauvegarde (*Quotes (available after save)*). **Sources** : 07-sop-imports-documents.md.

### R-MAN-134 — Types de document : règles
Code non modifiable après création ; scope project ou PN Level ; **Deactivate** retire un type des listes sans toucher aux Documents existants ; **Restore Default Document Types** rajoute les types livrés manquants sans toucher aux autres ; l'ordre de la liste est réglable. **Sources** : 07-sop-imports-documents.md.

### R-MAN-135 — Niveau imposé à la création
Une étape projet saisie sur une part (ou l'inverse) est refusée avec un message disant où la créer. Exemples : étapes projet = business case, eCAR, Gate A, CRAM/CR Approval, Gate B Completion ; étapes part = DVP Approval, NRE, Side by Side, Gate C. **Current Step** = première étape **ouverte** de la ligne, dans l'ordre du processus. **Sources** : 08-rules.md.

### R-MAN-136 — Next Deadline Date (calculée)
= la plus proche de deux sources : la tâche ouverte la plus proche et la Forecasted Completion Date de l'activité. Les tâches fermées (Completed, Cancelled) ne comptent pas ; une date déjà passée compte (elle ne saute pas à la suivante) ; aucune des deux → `Missing`. Une activité fermée n'a plus d'échéance (champ vide, la cellule montre son statut). Champ grisé partout. **Sources** : 08-rules.md.

### R-MAN-137 — Saisie directe d'une fin : effet sur le lead time
Une Forecasted Completion Date tapée à la main (Schedule, Select Date, Mass Update, formulaire, sans taper Start Date ni lead time) garde la Start Date et change le **lead time** en end − start ; une fin avant la Start Date donne lead time 0 ; un lead time égal au défaut du type reste vide ; une activité Completed/Cancelled rouverte par une date tapée dans le Schedule garde son lead time. Changer le **Default Lead Time** d'un type déplace la Start Date de toutes les activités qui le suivent ; un lead time changé change aussi le budget mensuel de l'activité. (Nuance par rapport à la table du SOP, voir Points d'attention.) **Sources** : 08-rules.md.

### R-MAN-138 — Fermeture d'une activité : cascade sur les tâches
Quel que soit le chemin (formulaire, cellule, création en lot), les tâches encore ouvertes se ferment avec l'activité, prennent son statut et sa date de complétion (ou aujourd'hui). Les tâches déjà fermées ne bougent pas. Rouvrir l'activité ne rouvre pas ses tâches. **Sources** : 08-rules.md.

### R-MAN-139 — Vue Next Deadline
La frappe va à l'enregistrement d'où vient la date (tâche ou activité ; à égalité l'activité) ; *Delete* efface l'échéance, jamais la tâche ; un statut tapé reste un statut d'activité ; les six calculs de dates sont fermés. Le choix de vue est mémorisé dans le classeur (partagé). **Sources** : 08-rules.md.

### R-MAN-140 — Vue Comments
Le commentaire se lit en entier (retour à la ligne, hauteur de ligne adaptée) ; activité sans commentaire : *(no comment)* en gris ; frappe/collage remplace le commentaire (Alt+Enter = nouvelle ligne) ; *Delete* le vide, jamais l'activité ; un texte ressemblant à une date ou une formule est enregistré tel quel ; une cellule sans activité crée l'activité (ouverte, avec le commentaire, sans date) ; **Select Date...** et les six calculs grisés. **Sources** : 08-rules.md.

### R-MAN-141 — Vue Lead Time
Montre le lead time en jours calendaires ; sans lead time propre : **Default Lead Time** du type en gris italique ; édition : entier ≥ 0 ; *Delete* vide le lead time propre ; aucune date ne bouge (« *Lead time updated: run Schedule > Dates > Update Line or Update All (View > Dates)…* ») ; une cellule sans activité ne crée rien. Lead time vide = celui du type pour les calculs de dates, critical path, floats, budget, barre du Gantt, *Start by* ; 0 est une vraie valeur. **Sources** : 08-rules.md.

### R-MAN-142 — Vue Forecasted Cost
Montre le total de l'activité dans le Budget (devise du projet, 2 décimales ; annulée = 0). Blanc : activité ouverte, spread automatique, devise du projet → saisie d'un montant ≥ 0 (= Forecasted Cost ; *Delete* écrit 0 ; texte ou négatif refusé). Jaune pâle italique : autre devise (montant converti, « *(USD)* » ou « *no rate (CAD)* »). Gris italique : fermée (« *(Completed)* ») ou spread Manual. Cellule verrouillée : refus + proposition de l'outil (Spread avec le montant tapé comme Total, ou ouverture de l'activité). Collage tout-ou-rien ; plusieurs activités → question ; un seul Undo. **Total Forecasted Cost** : somme des activités de la ligne (colonnes non affichées comprises ; sans taux exclue et comptée « *(no rate: 1)* ») ; jamais saisi. **Sources** : 08-rules.md.

### R-MAN-143 — Tasks mode
Se combine avec Dates, Comments, Lead Time, Forecasted Cost ; Next Deadline est grisé (l'activer depuis Next Deadline ramène Dates). Une colonne par titre de tâche rencontré pour le type, dans l'ordre du task template, puis les autres titres. Cellule de tâche — Dates : forecast date, *Completed*/*Cancelled*, *Missing* ; Comments : commentaire ou *(no comment)* ; Lead Time et Forecasted Cost : rien ; vide si le PN Level n'a pas cette tâche. Saisie — date = forecast date (tâche fermée repasse **In progress**, sa date de complétion reste) ; statut (Completed/Cancelled mettent la date du jour si vide) ; *Delete* efface la date, ou propose de supprimer la tâche si la cellule montre Completed, Cancelled ou Missing. Date ou statut ouvert sur une tâche dont l'activité est fermée : question de réouverture (Yes → activité **In progress**). Cellule vide : crée la tâche **Open** avec le titre de la colonne. Collage tout-ou-rien. En-tête de tâche gris clair avec « *Task* ». **Sources** : 08-rules.md.

### R-MAN-144 — Contrôle d'écriture concurrente
L'add-in écrit par blocs ; le contrôle est refait avant chaque sauvegarde : une table changée depuis sa lecture n'est jamais écrasée (rien n'est écrit, message demandant d'enregistrer, fermer et rouvrir). Si AutoSave ne peut être désactivé, le tracker s'ouvre en lecture seule. **Sources** : 08-rules.md.

### R-MAN-145 — Mise à jour obligatoire du tracker
Quand une version change la structure : à la première ouverture en écriture, copie de sauvegarde, migration, sauvegarde, message demandant à tous de fermer et rouvrir Excel. Un add-in trop ancien ouvre le tracker en lecture seule. **Sources** : 08-rules.md.

### R-MAN-146 — Ce qui reste réellement effacé
Une ligne de budget, un purchase order, une référence ou une quote supprimés un par un, une affectation, un rôle, un stage, un template, une vue, **Reset Workbook Data** ; **Archive Projects...** (après écriture du fichier). Une part ne peut être supprimée tant qu'un PN Level vivant l'utilise (« *PN Levels are still associated with it* »). Refus de réutilisation : « *Project Number 'P1' belongs to a project deleted on 2026-11-23 by J. Smith: restore it with Setup > Restore Deleted...* ». **Sources** : 08-rules.md.

### R-MAN-147 — Archive : détails
Fichier `archive\<Project Number>-<date>.json` (second du jour : `-2`, `-3`…). Projets listés dans l'ordre textuel du Project Number ; projet sans Project Number non listé. Une ligne liant deux des projets cochés arrête le geste. Part avec le projet : PN Levels, activités, tâches, budget, purchase orders et lignes, références de documents et quotes, affectations, sourcing, lignes ECE, baselines — supprimés compris ; restent : parts, suppliers, employees, fichiers des documents. Écriture sûre : fichier temporaire `.tmp`, relu, vérifié, renommé ; un échec supprime tous les fichiers du geste et rien ne quitte le tracker. Import : refuse un non-archive, une version plus récente, un projet déjà présent (vivant ou supprimé), des ids déjà utilisés, des lignes hors projet, un PN Level vivant dont la part est supprimée ; colonne inconnue ignorée, colonne manquante vide. Les deux commandes vident la liste Undo. **Sources** : 08-rules.md.

### R-MAN-148 — Mise à jour des données par défaut
À la première ouverture en écriture après une version : ajoute seulement ce qui manque (type reconnu par son code, template par son nom) ; ce qui existe n'est jamais changé ; une correction ne touche qu'une donnée encore telle que livrée ; une seule fois (un eSync supprimé ensuite ne revient pas) ; jamais en lecture seule ; un échec n'écrit rien et sera retenté. **New Data Workbook**, **Demo Workbook** et **Import Tracker v1** donnent un tracker déjà doté d'eSync. **Sources** : 08-rules.md.

### R-MAN-149 — Liste par défaut eSync et migration associée
Stages et activités livrés — Sourcing Strategy : *Source Selected*, *Quote Received*, *Transition project request* ; Project Launch : *Pre-Gate A Completion* … *Gate B Completion (NNPO Placed)* ; puis sur les PN Levels *NRE* … *SAP Parameters Change* ; *CRAM/CR Approval* et *Gate B Completion (NNPO Placed)* sont des étapes projet ; stage S06 nommé *Project Take over*. Onze types renommés (*Source Selection* → *Source Selected*, *Transition Project Request* → *Transition project request*, *ECE - Engineering Cost Estimate* → *ECE- Engineering Cost Estimate*, *NNPO Placed* → *Gate B Completion (NNPO Placed)*, *PPAP Interim B Development* → *PPAP Interim B Completion*, *Hardware Promise on Dock* → *Hardware Promise on dock*, *Side By Side* → *Side by Side*, *Trial Fit* → *Trial fit*, *A/B/E&Ti Test/Check* → *A/B E&Ti Test/Check*, *DVPM Completion* → *DVPM Approval*, *PPAP Interim A or Full Completion* → *PPAP Interim A or full Completion*) ; deux types ajoutés (*Quote Received*, *NRE*) ; types *Transition project request* et *FAIR Validation* ajoutés. Passage de *CRAM/CR Approval* et *Gate B Completion* au niveau projet : les activités PN Level sont supprimées (récupérables, *Deleted By* = « *Tracker data update 8* ») et une activité projet est créée à la date la plus tardive (Completed si toutes l'étaient, Cancelled si toutes, ouverte sinon), lignes de budget fusionnées par cellule. **Sources** : 08-rules.md.

### R-MAN-150 — Milestones livrés et Closing Activity
Template *Default (from catalogue)* : sept Milestones ; *Initiating* se ferme avec *Transition project request* ; *Gate B* avec *Gate B Completion (NNPO Placed)* ; *Gate C* avec *Gate C Approval* sur chaque PN Level (les variantes **CR** et **CRAM** d'eSync la créent, **QS** non → **No Closing Activity**) ; *Post-Gate C - Transition Completed* avec *SAP Parameters Change* ; *Post-Gate C - Project Closing* : Milestone projet sans Closing Activity ni activité obligatoire. Un Milestone sans Closing Activity montre **No Closing Activity**, ne devient jamais **Done**, n'a pas de date et ne bloque rien. Un Milestone sert tous les PN Levels d'un projet quel que soit leur Substantiation Type. **Sources** : 08-rules.md.

### R-MAN-151 — Valeur hors liste refusée, jamais remplacée
Dans une colonne à liste fermée, une valeur hors liste est refusée (colonne, valeur, « *(accepted: …)* ») ; casse, espaces, tirets et underscores ne comptent pas ; la valeur est écrite dans l'orthographe de la liste ; une valeur faite seulement de séparateurs est refusée. **Sources** : 08-rules.md.

### R-MAN-152 — Copie active après collage
Après Ctrl+C (ou **Copy** du menu), la plage copiée reste active après chaque collage dans une vue, tant que les cellules collées portent les valeurs copiées ; après Ctrl+X un seul collage. **Sources** : 08-rules.md.

### R-MAN-153 — Règle de granularité des montants
Un montant se place à un niveau : projet, catégorie, PN Level ou activité. Pour un mois, un budget type et un type d'entrée donnés : un seul niveau à la fois (une cellule parente se verrouille dès qu'un enfant porte un montant, et inversement). Vérifiée type d'entrée par type d'entrée ; ne concerne que l'ACTUAL et la BASELINE tapée en révision ouverte. Un total tapé dans un sous-total est un ajustement, pas un montant à ce niveau : il ne verrouille rien. **Sources** : 08-rules.md.

### R-MAN-154 — Source Type des lignes de baseline
Lignes copiées du forecast : *Source Type* **DERIVED** ; lignes tapées dans le draft : **MANUAL**. Une révision part du forecast du jour ou à blanc, jamais de la version en vigueur. **Sources** : 08-rules.md.

### R-MAN-155 — Forecasted Cost « changé » détecté par sa valeur
Le tracker distingue un montant changé par sa seule valeur : un Forecasted Cost tapé égal à l'estimation la suit de nouveau. Migration : chaque activité sans Forecasted Cost reçoit le montant que le budget comptait (estimation ou 0). **Sources** : 08-rules.md.

### R-MAN-156 — Spread Even pondéré par les jours
Mois intermédiaires = poids 1 ; premier mois = jours couverts (jour de début inclus) ÷ jours du mois ; dernier mois = jour de fin ÷ jours du mois. Du 15 janvier au 8 avril : janvier 17/31, février 1, mars 1, avril 8/30 → 1 000,00 donne 194,80 ; 355,23 ; 355,23 ; 94,74. Fenêtre du 1er au dernier jour : mois égaux ; fenêtre dans un seul mois : tout dessus ; centimes d'arrondi sur le dernier mois. Une baseline déjà prise garde ses mois. **Sources** : 08-rules.md.

### R-MAN-157 — Un mois actualisé ne verrouille rien
Un ACTUAL ne verrouille aucun mois du FORECAST ni de la BASELINE. (Ancienne règle supprimée.) Règles historiques de répartition annuelle (le montant tapé est le nouveau total de la colonne ; les mois passés gardent leurs montants ; reste réparti sur les mois restants ; refus si inférieur à ce que portent les mois sautés) : décrites « comme c'était », l'ACTUAL se saisit désormais mois par mois. **Sources** : 08-rules.md.

### R-MAN-158 — Libellés des colonnes annuelles
**`2027`** = l'année entière ; **`Remaining 2026`** = ce qui reste de 2026 après les mois détaillés ; **`Total 2026`** = toute l'année quelles que soient les bornes From/To ; marqueur **`(partial)`** = colonne couvrant moins que son titre (jamais sur `Total [yyyy]`) ; **`Past [yyyy]`** = somme exacte des mois remplacés (**`Past 2026 (partial)`** si From/To coupe l'année). Le total d'une ligne est le même dans les deux modes. **Past Months** invalide → **By Month** sans message. **Sources** : 08-rules.md.

### R-MAN-159 — Seuils de la Monthly variance : précisions
Strictement au-dessus (un écart d'exactement 30 000,00 ou d'exactement 10 % n'est pas signalé) ; montants arrondis au centime d'abord ; le pourcentage est celui du forecast du mois, signe mis à part ; un mois sans forecast est jugé sur le montant seul ; vide ou 0 désactive un seuil ; une valeur illisible prend le défaut. **Sources** : 08-rules.md.

### R-MAN-160 — Devise : règles complémentaires
Changement de **Budget Currency** refusé dès qu'il y a une entrée BASELINE ou ACTUAL (le message dit combien). Un nouveau tracker a `USD` (défaut, 1) et `CAD` sans taux. Exemple : 1 CAD = 0,74 USD ; 100 CAD en EUR = 100 × 0,74 ÷ taux de l'EUR. Changer un taux change tous les montants convertis, jamais un montant tapé. **Set as Default** exige que la devise ait un taux. Devise en usage (projet, activité, purchase order, ligne de sourcing, quote) non supprimable. Devise d'une activité : la sienne, sinon la Budget Currency du projet ; écrite avec le premier montant non nul. Un nouveau projet prend la devise par défaut. Un ACTUAL citant un ordre d'une autre devise est enregistré dans la devise du projet (message **Currency**). **Sources** : 08-rules.md.

### R-MAN-161 — Value Lists : règles
**Add** (valeur tapée dans **New value**), **Move Up** / **Move Down**, **Deactivate** / **Activate**, **OK**. Casse, espaces et tirets ne comptent pas (`md cram` = **MD-CRAM**, `new source` = **NEW_SOURCE**) ; doublon sous une autre orthographe refusé. Valeur désactivée : plus offerte, conservée là où elle est portée (affichée « (inactive) ») ; désactiver une valeur utilisée est permis ; la dernière valeur active ne peut être désactivée (« *'X' is the last active value of the list…* ») ; ajouter une valeur présente mais inactive ne l'ajoute pas (message vers Activate). Le premier project type est celui d'un projet créé sans type. Une valeur ne se renomme pas. **Sources** : 08-rules.md.

### R-MAN-162 — Élément inactif
Reste lisible partout où il est porté (suivi de « (inactive) ») ; plus offert à la saisie ; un type désactivé garde sa colonne dans le Schedule (même rang, même stage) ; créer une activité d'un type inactif est refusé (« *'X' is an inactive activity type: it is no longer offered for new activities…* ») ; supprimer un supplier est refusé (« *A supplier is deactivated, not deleted…* »). **Project Stages** et **Milestone Templates** gardent **Remove**. **Sources** : 08-rules.md.

### R-MAN-163 — Agenda : ce qui remonte
Une activité remonte dès que quoi que ce soit en elle devient urgent : sa propre date de début, ou l'échéance d'une de ses tâches. Le retard n'est jamais classé dans une semaine passée (tout dans `-- Overdue --`). La ligne d'information compte des activités, une fois chacune (trois tâches en retard sous une activité = une activité en retard), les bloquées annoncées à part (« *of which N blocked* »). Un bloc activité + tâches se déplace d'un seul tenant. **Sources** : 08-rules.md.

### R-MAN-164 — Report : comportements
Une ligne reportée reste rouge (la couleur juge l'échéance réelle). Un report n'expire pas : passé sa date, la ligne revient dans `-- Overdue --`, classée au jour du report. Une ligne peut sortir de la page si le report dépasse l'horizon. Flag `Postponed`, ou `Postponed past due` si le report dépasse la deadline. **Sources** : 08-rules.md.

### R-MAN-165 — Catalogue des types : identité et code
Nom de type unique dans tout le catalogue ; plus de groupes d'activités. Une activité est identifiée par projet + part + type. Code formé du nom au premier Save : majuscules, sans accents, tout autre caractère → `_`, 30 caractères max (« *Pilot Run* » → `PILOT_RUN`) ; code pris → suffixe `_2`, `_3`… ; un nom donnant `CUSTOM_…` reçoit le préfixe `TYPE_`. Renommer garde le code, donc les liens. **Sources** : 08-rules.md.

### R-MAN-166 — Catalogue des types : prédécesseurs
Choisis sur le type ; une boucle est refusée (« *These predecessors would make a loop, so nothing was saved:* » + `A -> B -> C -> A`) ; un type cité comme prédécesseur ne peut être supprimé. Une étape projet a les mêmes prédécesseurs vue de sa ligne projet et de ses PN Levels : ceux de son activité sur la ligne projet (du Phase Template), sinon ceux du type. Dans le catalogue livré seul le tout premier type (*SSRB Sourcing Strategy*) n'a pas de prédécesseur. Aperçu : « *N activity(ies) with no predecessor start when the first activity 'Source Selected' ends.* » ; sans étape projet : première activité de son propre PN Level ; une activité sans prédécesseur placée avant la première garde sa date. **Sources** : 08-rules.md.

### R-MAN-167 — Catalogue des types : ordre et stage
Le stage est une donnée du type (*01 - Sourcing Strategy* à *05 - Project Take over* ; *(none)*) ; il ne change ni les dates, ni le gate, ni le budget. L'ordre de tri place les colonnes : un nouveau type va en bas de son stage (sans stage : en bas de la liste) ; **Move Up** / **Move Down** l'échangent avec son voisin (un seul type sélectionné). Défauts budget du type : **Default Expense Category** vide = la catégorie que suggère le nom (*Raw Material Allocation* → *RAW_MATERIALS*), sinon *OTHER* ; **Default Budget Type** vide = *MANAGED* ; les changer déplace toute activité sans valeur propre. **Sources** : 08-rules.md.

### R-MAN-168 — Stages : règles
Cinq stages livrés (ceux d'eSync) : *Sourcing Strategy*, *Project Launch*, *Development*, *Substantiation*, *Project Take over* ; le numéro du libellé est le rang (« 03 - Development »). Rien n'est écrit avant **OK**. Refus : nom vide ou en double, couleur illisible, identifiant en double. Un stage retiré laisse ses types sans stage. **Restore Defaults** ne touche pas aux types. **Sources** : 08-rules.md.

### R-MAN-169 — Changement de niveau d'un type : Convert
Le nouveau niveau est enregistré dans tous les cas. Le passé (mois avant le mois courant) reste sur les anciennes activités : leur forecast des mois passés, leurs corrections, toutes leurs lignes ACTUAL et BASELINE ; seul le forecast à partir du mois courant passe aux nouvelles activités ; totaux du type dans le projet identiques avant/après au centime (vérifiés, sinon le projet est remis). Ancienne activité avec passé : fermée (*Completed*, *Completed On* = dernier jour du mois précédent), note en tête des Comments ; sans passé : supprimée. PN Levels → Project : une activité projet par projet ; statut = Blocked si l'une l'est, sinon In Progress, sinon Open, sinon Completed, Cancelled seulement si toutes ; dates = Start la plus ancienne, fin la plus tardive ; commentaires concaténés par PN Level ; coût = somme des forecasts à partir du mois courant ; tâches vivantes déplacées. Project → PN Levels : copie sur chaque PN Level ouvert ; forecast partagé en parts égales au centime (100,00 sur 3 : 33,33 ; 33,33 ; 33,34) ; tâches vers le premier PN Level ouvert. Non converti quand : devises/catégories/budget types différents ou spread manuel ; activité supprimée à la main occupant la place ; activité projet Cancelled avec coût ; plusieurs activités projet du type ou pas de Project Number ; aucun PN Level ouvert ; lead time texte ; totaux différents. Non annulable par Undo. **Sources** : 08-rules.md.

### R-MAN-170 — Milestone Templates : règles
Rien n'est écrit avant OK. Un template suivi (même par des projets supprimés) ne peut être supprimé ; le template par défaut non plus. Nom non vide et unique. **Assign To Projects** ne donne le template qu'aux projets sans template, à l'OK. Noms libres proposés : « Copy of … », « New Template ». Un type absent, inactif ou d'un autre niveau est exclu des Milestones construits. **Sources** : 08-rules.md.

### R-MAN-171 — Milestones d'un template : règles
Chaque Milestone : nom, **Level** (PROJECT ou PN Level), types obligatoires (parmi tous les types actifs du niveau ; aucun lien entre Milestone et stage), **Closing Activity** choisie parmi les types cochés ou **(none)**. La date du Milestone est celle de sa Closing Activity ; il devient **Done** quand elle est complétée. Changer le niveau décoche les types qui n'appartiennent plus au niveau. **Sources** : 08-rules.md.

### R-MAN-172 — Phase Templates : règles
Chaque fenêtre n'écrit qu'à son OK. Un template suivi ne peut être supprimé. Nom non vide, unique, pas de la forme **PTPL-** + chiffres. Un type au plus une fois par Substantiation Type (deux activités d'un type refusées si leurs listes se recouvrent ; liste vide = tous). Un PN Level reçoit les activités sans Substantiation Types et celles dont la liste contient le sien (**MDCRAM** = **MD-CRAM**). Les valeurs doivent être dans la liste Substantiation Types. La phase d'une activité de template est le stage de son type. Lead time et prédécesseurs vides ou égaux à ceux du type suivent le catalogue au moment de l'application ; seule une valeur différente reste dans le template. Prédécesseurs : pas soi-même, code du catalogue, boucle refusée (à l'application, une activité dont les prédécesseurs feraient une boucle est créée avec ceux de son type). Appliquer ne crée que ce qui manque ; PN Level Completed ou Cancelled ne reçoit rien ; type absent ou inactif sauté et nommé. Une activité créée prend les tâches du template à la place du task template du type, le lead time du template, et ses prédécesseurs propres s'ils diffèrent. Assigner n'est pas appliquer. Case Apply cochée avec **(none)** : refusée. Template **eSync** : variantes **CR**, **CRAM** (sert aussi **MD-CRAM**) et **QS**. **Sources** : 08-rules.md.

### R-MAN-173 — Un Milestone informe, il ne bloque rien
Les gates sont des approbations du département Qualité, gérées dans WATS ; le tracker ne les approuve pas : il suit les étapes qui préparent chaque Milestone et la date de sa complétion. La complétion d'un Milestone est sa Closing Activity (pas de groupe d'activités, pas de drapeau de complétion). Le niveau compte : Gate C est par PN Level (un projet de quarante parts a un Gate A, un Gate B et quarante Gate C). **Sources** : parcours-coordonnateur.md § 2-3 ; 10-glossary.md.

### R-MAN-174 — Quatre niveaux de classement d'une étape
Stage (grande étape de gestion de projet, identique pour tous les projets) ; Milestone (approbation Qualité et sa Closing Activity, selon le Milestone Template suivi par le projet) ; Activity (étape du projet ou du PN Level ; son type porte stage, niveau, lead time, prédécesseurs) ; Task (sous-étape, créée par le task template du type). Le stage n'est pas un Milestone : seconde classification du type, qui ne suit pas toujours son gate (Gate C couvre trois stages ; Contingency Hardware Order est au stage Project Take over). Le numéro du stage est son rang ; son identifiant ne change jamais et n'est jamais réutilisé (`S03` supprimé). **Sources** : parcours-coordonnateur.md § 3, 6, 7.

### R-MAN-175 — États d'un Milestone : seuils
Six états, classés dans cet ordre : **Late** (date de la Closing Activity passée), **Due Soon** (dans les 28 jours), **Undated** (Closing Activity sans date), **Open** (à venir), **No Closing Activity** (aucune activité du type de la Closing Activity, ou Milestone sans Closing Activity), **Done** (Closing Activity fermée). **Sources** : 10-glossary.md.

### R-MAN-176 — Template de Milestones par défaut figé à la création
Le template **Default (from catalogue)** est écrit à la création du tracker (*Rebuild Workbook* l'installe, *Reset Workbook Data* le réécrit) ; une fois créé il ne bouge pas : un type ajouté ensuite au catalogue n'entre pas dans le template par défaut d'un tracker existant. Type absent, inactif ou d'un autre niveau : laissé de côté ; si c'est la Closing Activity, le Milestone reste sans Closing Activity. **Sources** : 10-glossary.md ; parcours-coordonnateur.md § 8.

### R-MAN-177 — eSync : chaque activité a un prédécesseur
Dans le template eSync, chaque activité a un prédécesseur : son lien eSync, sinon l'activité qui la précède dans la liste de sa variante (pour la première d'une variante : la dernière commune) ; *Source Selected* est la racine. Une activité PN Level peut suivre une étape projet (NRE après Gate B Completion) : une étape projet datée est un prédécesseur fixe des PN Levels de son projet. Un lead time « type » = Default Lead Time du type. Un PN Level reçoit les activités communes et celles de son Substantiation Type ; sans Substantiation Type, seulement les communes. Un code absent du catalogue ou un prédécesseur refusable (code inconnu, boucle) est laissé de côté et nommé dans le rapport. **Sources** : parcours-coordonnateur.md § 5.

### R-MAN-178 — Float et critical path
**Float** = nombre de jours dont une étape ouverte peut glisser sans retarder la **reference end** de son PN Level (date de sa dernière étape ouverte) ; lu depuis les prédécesseurs et les lead times ; étape sans lead time = 0 jour ; négatif quand l'étape dépasse déjà ce que ses successeurs permettent. **Critical path** = étapes ouvertes d'un PN Level dont le float est ≤ 0 ; marquées **▶** devant la date (vue Next Deadline) et devant le nom (Gantt). **Sources** : 10-glossary.md.

### R-MAN-179 — Statuts : listes et synonymes historiques
Tâche : **OPEN**, **IN PROGRESS**, **BLOCKED**, **COMPLETED**, **CANCELLED** (vide = OPEN). Document : **DRAFT**, **SUBMITTED**, **APPROVED**, **REJECTED**, **CANCELLED** (vide = DRAFT) ; APPROVED propose la date du jour. Statuts de clôture d'une activité : **COMPLETED** et **CANCELLED** ; les orthographes historiques *COMPLETE* et *CANCELED* des données reprises comptent avec eux. Choisir un statut de clôture propose la date du jour dans **Completed On** si vide ; une date déjà là n'est jamais remplacée ni effacée. **BLOCKED** n'est pas un statut de clôture. **Sources** : 10-glossary.md.

### R-MAN-180 — Supplier quote : état de validité
**Valid** jusqu'à la date d'expiration incluse, **Expired** après, **No expiry** si la date manque. Rien n'est obligatoire dans une quote. Une ligne de sourcing désigne la quote d'où vient son prix : prix, NRE et devise sont copiés dans la ligne ; une quote désignée ne peut être supprimée. **Sources** : 10-glossary.md.

### R-MAN-181 — Consolidation : lignes de total jamais éditables
Une ligne de consolidation additionne une branche entière pour un seul type d'entrée. En vue **ALL**, un budget type et une catégorie en reçoivent trois (BASELINE, FORECAST, ACTUAL) dès qu'ils ont des descendants ; à un niveau replié, toute ligne masquant des descendants en devient une. Teintée, en gras, jamais éditable ; aucune n'additionne deux types d'entrée. **Sources** : 10-glossary.md.

### R-MAN-182 — Budget type UNKNOWN et groupe Unknown PN Level
**UNKNOWN** = budget type d'un Adjustment tapé dans une cellule qui ne le dit pas (total ACTUAL, PN Level portant MANAGED et CAPITAL) ; affiché en dernier dans le Budget et le Variance, jamais offert ailleurs. **Unknown PN Level** = groupe, dernier du Budget, des Adjustments tapés dans un total de projet ; ne reçoit aucune saisie. Dans le Variance il ne contient que ceux de l'ACTUAL tapés dans une catégorie d'un total ; les autres comptent dans les lignes *ADJUSTMENT / MANAGED* (ou CAPITAL, UNKNOWN). **ADJUSTMENT** est une catégorie réservée. **Sources** : 10-glossary.md.

### R-MAN-183 — Formules de synthèse du Budget Variance
BAC = baseline de la version de référence ; EAC = forecast (tous mois, non daté, ajustements) + actuals des activités annulées ; AC = entrées ACTUAL de tous les mois ; VAC = BAC − EAC (négatif en rouge) ; VAC % = VAC ÷ BAC (vide si BAC ≤ 0) ; ETC = EAC − AC ; Open commitments = Committed − Invoiced des ordres ouverts (ni CLOSED ni CANCELLED) dans la devise du budget, un ordre sur-facturé comptant 0, un ordre d'une autre devise exclu et nommé ; Available = BAC − AC − open commitments ; Left to commit = EAC − AC − open commitments ; Original budget = BAC de la première version appliquée ; Approved changes = BAC de référence − original budget, avec le nombre de révisions ; % spent = AC ÷ BAC ; % of EAC spent = AC ÷ EAC ; CV = EV − AC counted ; SV = EV − PV ; CPI = EV ÷ AC counted ; SPI = EV ÷ PV ; TCPI = (BAC − EV) ÷ (BAC − AC counted) ; ratios vides si dénominateur ≤ 0 ; AC counted = AC to date − actuals portés par une activité sans forecast date. **Sources** : 10-glossary.md.

### R-MAN-184 — Document root relative à la bibliothèque synchronisée
Le dossier racine est réglé une fois par classeur ; il doit être un dossier de la bibliothèque SharePoint synchronisée de l'équipe ; le classeur le mémorise relativement à cette bibliothèque (le même classeur ouvre les mêmes documents sur deux machines). Un fichier attaché est copié sous `<project number> \ <type code>` ; le classeur ne contient jamais le fichier. **Sources** : 10-glossary.md.

### R-MAN-185 — Activity key
Identité composite d'une activité : project | part | type. L'activité n'a plus de catégorie d'identité ni de groupe. **Sources** : 10-glossary.md.

## 3. Configuration

| ID | Élément | Type et valeurs possibles | Valeur par défaut ou contenu livré (verbatim) | Où c'est réglé aujourd'hui | Effet |
| --- | --- | --- | --- | --- | --- |
| C-MAN-01 | Liste des vues et onglets contextuels | Fixe : 6 vues + Milestones + Baseline Comparison ; 3 onglets permanents + 6 contextuels | Home, Import, Setup ; Schedule, Budget, Variance, Gantt, Agenda, Milestones | codé en dur (ribbon) | Navigation |
| C-MAN-02 | Étapes du guide Getting Started | Liste ordonnée | Start, Projects, Parts, PN Levels, Suppliers, Templates, ECE, Dates, Ready | codé en dur | Parcours d'initialisation |
| C-MAN-03 | Réponses à la question WATS | 3 choix | *Yes, I have a WATS report* ; *No, I'll enter my project by hand* ; *I'm not sure* (= saisie à la main) | codé en dur | Branche du guide |
| C-MAN-04 | Filtre de liste du guide Show | New / All | New | choix dans le guide (session) | Limite les listes à ce qui a été créé dans le guide |
| C-MAN-05 | Phase template proposé par défaut | Référence à un Phase Template | *eSync (proposed)* quand le projet n'en a pas | codé en dur (guide) | Template appliqué par Create si le projet n'en suit aucun |
| C-MAN-06 | Milestone template d'un nouveau projet | Référence à un Milestone Template ou (none) | DEFAULT | formulaire Project, liste **Milestone Template** ; guide **Change templates...** | Détermine les Milestones et activités requises |
| C-MAN-07 | Activité d'ancrage proposée pour Set a start date | Type d'activité | *Gate A Completion* | codé en dur (guide) | Point de départ du calcul de dates |
| C-MAN-08 | Nombre max de suppliers par rôle (guide) | Entier | 3 Current, 3 Future | codé en dur | Limite du formulaire Set suppliers |
| C-MAN-09 | Rôles de sourcing | Liste fermée | `CURRENT`, `FUTURE` | codé en dur | Rôle d'une ligne supplier d'un PN Level |
| C-MAN-10 | Séparateurs de Paste a list | Liste | tabulation, `;`, `,` | codé en dur | Analyse des parts collées |
| C-MAN-11 | Colonnes fixes par défaut du PN Level Schedule (liste « requested field list », default) | Liste ordonnée de champs | Project number (RSG/PID), NNPO #, DVPM / CRAM / CR #, Project Space, Part number, PN Description, PN Engine Model, PPAP PN Flag (8) | fenêtre **Schedule Columns** (**Default**) | Colonnes affichées avant les colonnes d'activité |
| C-MAN-12 | Colonnes fixes par défaut du Project Schedule | Liste ordonnée | Project number (RSG/PID), Project name, MAM #, Business Case #, eCAR #, Project IO # (Budget and Capital) (6) | fenêtre **Schedule Columns** | idem |
| C-MAN-13 | Substantiation Types | Liste configurable (actif/inactif, ordre) | CR, CRAM, MD-CRAM, QS, MID-TRACK, REMOVED, REJECT, LLS-NPI-MRP | **Setup → Referentials → Value Lists...** | Valeurs du formulaire PN Level ; pilote les activités reçues du Phase Template |
| C-MAN-14 | Project Types | Liste configurable (actif/inactif, ordre) | non listé dans les documents du périmètre | **Setup → Referentials → Value Lists...** | Valeurs du formulaire Project |
| C-MAN-15 | Devises et taux | Liste : code, Rate vers la devise par défaut, devise par défaut | non listé (exemples : USD, CAD, EUR) | **Setup → Settings → Currencies...** | Devises offertes (projet, activité, sourcing, PO) ; conversions |
| C-MAN-16 | Couleurs d'en-tête par famille de colonnes fixes | Couleur par famille : Project, Part, PN Level, Supplier, Computed | même bleu #305496 pour toutes | **Setup → Settings → Schedule Colors...** (**Default**) | Couleur des en-têtes de colonnes fixes |
| C-MAN-17 | Alert amount (monthly variance) | Montant ≥ 0, vide ou 0 = désactivé | 30,000 (devise du projet) | **Setup → Settings...** (Tracker Settings) | Seuil de signalement d'un mois |
| C-MAN-18 | Alert % of forecast (monthly variance) | % ≥ 0, vide ou 0 = désactivé | 10 | **Setup → Settings...** | Seuil de signalement d'un mois |
| C-MAN-19 | Timings in the log | Booléen | non précisé | **Setup → Settings...** | Journalise les durées |
| C-MAN-20 | Document Root | Chemin de dossier, par classeur | aucun | **Setup → Documents → Document Root...** | Emplacement de classement des documents |
| C-MAN-21 | Document Types | Catalogue | voir section imports/documents | **Setup → Documents → Document Types...** | Types offerts à l'attachement |
| C-MAN-22 | Roles et Role Assignments | Catalogue (activable) + affectations | non listé | **Setup → Referentials → Roles...**, **Role Assignments...** | Rôles des projets et PN Levels |
| C-MAN-23 | Limite de cases d'Archive Projects | Entier | 15 (au-delà : filtre préalable) | codé en dur | UI d'archivage |
| C-MAN-24 | Nom de fichier d'archive | Motif | `archive\<Project Number>-<date>.json` à côté du tracker | codé en dur | Emplacement des archives |
| C-MAN-25 | Début de la free area par feuille | Colonne | Budget Variance H ; Agenda L ; Milestones N ; Baseline Comparison K ; autres : 2 colonnes après la table | codé en dur | Spécifique Excel |
| C-MAN-26 | Agenda : Weeks shown | Entier 1–26 | 4 | **Agenda Filters...** (enregistré dans le classeur) | Nombre de tables hebdomadaires |
| C-MAN-27 | Seuil « bientôt dû » (jaune) | Jours | 14 | codé en dur | Couleurs Agenda / Schedule / Gantt |
| C-MAN-28 | Flags de l'Agenda | Liste | `No task`, `Lead time missing`, `No date`, `Postponed`, `Postponed past due` | codé en dur | Signalement des lignes |
| C-MAN-29 | Statuts d'activité / de tâche | Liste fermée | `Open`, `In Progress`, `Blocked`, `Completed`, `Cancelled` (tâche vide = Open) | codé en dur | Cycle de vie ; closing statuses = Completed, Cancelled |
| C-MAN-30 | Préfixe de tâche bloquée | Texte | `[BLOCKED]` | codé en dur | Affichage Agenda |
| C-MAN-31 | Milestones de processus (ordre des colonnes) | Liste ordonnée | Initiating, Pre-Gate A, Gate A, Gate B, Gate C, Post-Gate C | Milestone Templates / catalogue (voir inventaires dédiés) | Ordre gauche→droite des colonnes d'activité |
| C-MAN-32 | Champs optionnels offerts dans Schedule Columns | Liste de champs | Project Scope, Project Leader name, Project Start date (Handoff de WATS), Unit Price (future source), PN NRE status (Payed), Development part QTY, Contingency part QTY, Tooling cost, ECE #, PN Status (DVP/CR/CRAM), PCE name, STO name, MA name, PN NHA, PN RM (To be review), RM information, PN VSM - USM (current)/(future), PN Plant location (current)/(future), PN Purchase organisation, PN Current supplier name, PN current supplier code, PN future supplier name, PN future Supplier code, PN Supplier Country, PN Comments, PN Actionnees, PN yearly demand, PN NNPO Date, PN Shopping cart #, PN Tooling - Go- Nogo, PPAP PN Status (Interim D to Full), PPAP PN Quantity of pces @ PWC, PN RFA #, PN RFA Status, PN QN #, PN QN # Status, Current supplier coverage end date ; aussi Current Step, Project Status (Current Step), WBS et SAP du projet, commentaires des suppliers, Other Current Suppliers, PN Level Substantiation Type ; colonnes ECE (PN Level ECE QTY New HW, PN Level ECE QTY Old HW, PN Level ECE Change Request, PN Level ECE New PN Required, PN Level ECE Consumed Material Qty, PN Level ECE Comments, Project ECE Comments) ; toute autre information du projet, de la part et du PN Level | fenêtre **Schedule Columns** | Colonnes fixes ajoutables |
| C-MAN-33 | Familles de colonnes fixes | Liste | Project, Part, PN Level, Supplier, Computed | codé en dur | Regroupement et couleur |
| C-MAN-34 | Choix de colonnes par feuille | Liste ordonnée par feuille | défaut de la feuille | **Schedule Columns**, enregistré dans le classeur | Colonnes fixes affichées |
| C-MAN-35 | Vues nommées du Schedule | Liste par feuille : colonnes + ordre, mode, stages cachés, volets | **Standard** (réservée) | **Save View As...**, **Manage Views...** | Affichages rappelables partagés |
| C-MAN-36 | Stages cachés par feuille | Ensemble de stages | aucun | **Hide Stage** / **Show Stage** | Colonnes d'activité non dessinées |
| C-MAN-37 | Mode d'affichage du Schedule | Dates, Next Deadline Date, Comments, Lead Time, Forecasted Cost ; + Tasks on/off | Dates, Tasks off | **Schedule → View** (partagé par les deux feuilles) | Contenu des cellules d'activité |
| C-MAN-38 | Couleur d'un Stage | Couleur | non listé | **Home → Data → Project Stages** | En-têtes d'activité, segments et lignes de stage du Gantt |
| C-MAN-39 | Stage : On Transitions | Booléen par stage | non listé | **Project Stages** | Lignes de stage sous une part dans le Gantt |
| C-MAN-40 | Date minimale acceptée en grille | Date | 2000-01-01 | codé en dur | Validation |
| C-MAN-41 | Taille max d'un collage en colonnes fixes | Entier | 2 000 cellules | codé en dur | Limite |
| C-MAN-42 | Taille max d'une sélection Mass Update | Entier | 50 000 cellules | codé en dur | Limite |
| C-MAN-43 | Champs de Mass Update par type de sélection | Listes | PN Levels : Status, Substantiation Type, Priority, Project Coordinator, MA name, PCE name, STO name, Current Supplier Coverage End Date, Comments ; activités : Status, Forecasted Completion Date, Lead Time, Comments ; tâches : Status, Forecast Date, Comments | codé en dur | Champs modifiables en masse |
| C-MAN-44 | Profondeur de la liste Undo | Entier | 10 | codé en dur | Nombre de changements annulables |
| C-MAN-45 | Longueur d'affichage des commentaires ECE en grille | Entier | 255 caractères, séparateur « \| » | codé en dur | Affichage |
| C-MAN-46 | Catalogue Activity Types | Par type : nom, code (dérivé du nom), Stage, level (project/part), Default Lead Time, prédécesseurs, statut par défaut, Active, défauts Expense Category / Budget Type / Spread, task template | non listé dans ce périmètre | **Home → Data → Activity Types** | Colonnes du Schedule, calcul des dates, défauts budget |
| C-MAN-47 | Statut par défaut des nouvelles activités (assistant) | (type default) ou un statut | (type default) | assistant Add Parts Activities | Statut initial |
| C-MAN-48 | Spread (mode de répartition du Forecasted Cost) | Start, End, Even, Manual | Even (ou défaut du type) | formulaire d'activité / défaut du type | Répartition mensuelle du forecast |
| C-MAN-49 | Mode de la fenêtre Spread | Amounts / Percentages of the Total | Amounts | fenêtre **Spread...** | Unité des mois manuels |
| C-MAN-50 | Précision des pourcentages de spread | Décimales | 10 | codé en dur | Conversion sans perte |
| C-MAN-51 | Défauts d'une Sourcing Line | Rôle, devise | `CURRENT`, `USD` | codé en dur | Valeurs initiales du formulaire |
| C-MAN-52 | Bornes du quota de sourcing | % | 0 à 100 | codé en dur | Validation |
| C-MAN-53 | États de quote d'une ligne | Liste | (blank), `Valid`, `No expiry`, `Expired`, `Changed`, `Expired, changed`, `Missing` | codé en dur | Colonne Quote |
| C-MAN-54 | Sections et champs du formulaire PN Level | Structure fixe | General : Project & Parts, Sourcing, Team, Comments, Documents, Quotes ; PN Level Fields : Identification, Team and status, Numbers, RFA and QN, Quantities, Current supplier, Future supplier, PPAP and tooling, Raw material, Comments | codé en dur | Mise en page (à rendre configurable) |
| C-MAN-55 | Sources de lien de dépendance | Liste | Type, Own, Project step, Column order, Follows F | codé en dur | Fenêtre Dependencies |
| C-MAN-56 | Gantt : Scope | All projects ou un projet | choisi à la première ouverture | **Gantt Settings...** (classeur) | Périmètre |
| C-MAN-57 | Gantt : Time scale | Weekly, Monthly, Quarterly, Annual | non précisé | **Gantt Settings...** | Échelle de temps |
| C-MAN-58 | Gantt : Show closed activities | Booléen | non coché (à confirmer) | **Gantt Settings...** | Affiche Completed et Cancelled |
| C-MAN-59 | Gantt : Show critical path | Booléen | coché | **Gantt Settings...** | Marque ▶ |
| C-MAN-60 | Gantt : Project rows / Part rows / Activity rows | Booléens (au moins un) | tous cochés | **Gantt Settings...** | Niveaux affichés |
| C-MAN-61 | Gantt : Task rows | Booléen (seulement avec Activity rows) | non coché | **Gantt Settings...** | Lignes de tâches ◆ |
| C-MAN-62 | Gantt : Stage rows | Booléen | non coché | **Gantt Settings...** | Une ligne par stage |
| C-MAN-63 | Gantt : Gate milestones | Booléen | non coché | **Gantt Settings...** | ▲ des Milestones |
| C-MAN-64 | Gantt : baseline affichée par projet | Version ou (none) | (none) | **Gantt → Baseline...** | Ligne de baseline |
| C-MAN-65 | Gantt : seuil de ligne fine pour la baseline | Entier | 1 500 lignes | codé en dur | Performance (Excel) |
| C-MAN-66 | Gantt : couleurs d'état des barres | Couleurs | rouge (passé), jaune (≤ 14 j), bleu (Completed), gris (Cancelled), bleu moyen (autres), gris ((no stage)), ligne rouge (today), gris foncé (baseline), bordure orange (Milestone avec manquants) | codé en dur | Lecture |
| C-MAN-67 | Milestones : filtre Show | All Milestones, Late, Due in 4 Weeks, Missing Required, Cancelled Without Justification, Done | All Milestones | **Milestone Filters...** (classeur) | Lignes gardées |
| C-MAN-68 | Milestones : filtre Project | Projet ou vide | vide (tous) | **Milestone Filters...** | Périmètre |
| C-MAN-69 | États de Milestone et couleurs | Liste ordonnée | Late (rouge), Due Soon (jaune), Undated (gris), Open (vert), No Closing Activity (aucune), Done (vert foncé) | codé en dur | Classement et couleur |
| C-MAN-70 | Seuil Due Soon d'un Milestone | Jours | 28 (4 semaines) | codé en dur | État Due Soon |
| C-MAN-71 | États d'une activité requise (Milestone Detail) | Liste | Closed, Open, Open, due after the gate, Cancelled without justification, Missing | codé en dur | Détail |
| C-MAN-72 | Champs requis d'une Schedule baseline | 4 champs obligatoires | Project, Version Name, Reason, Approved By | codé en dur | Prise de version |
| C-MAN-73 | Types d'entrée budget | Liste fermée | BASELINE, FORECAST, ACTUAL | codé en dur | Nature d'une ligne |
| C-MAN-74 | Budget : filtre View | BASELINE · FORECAST · ACTUAL · FORECAST + ACTUAL · ALL | non précisé | **Budget Filters...** (classeur) | Types d'entrée affichés |
| C-MAN-75 | Budget Types | Liste fermée | MANAGED, CAPITAL (+ UNKNOWN, système, non choisissable) ; filtre : ALL · MANAGED · CAPITAL | codé en dur | Classement des montants |
| C-MAN-76 | Expense Categories | Liste de sept catégories (+ ADJUSTMENT système) | citées : TOOLING, OTHER ; ECE par nature : Labour, Direct services, Material, Tooling (liste complète dans l'inventaire budget) | codé en dur (à confirmer) | Classement des montants |
| C-MAN-77 | Budget : Activity Status | All · Active · Completed · Cancelled | All | **Budget Filters...** | Filtre par statut d'activité |
| C-MAN-78 | Budget : Activity Types | Ensemble de types cochés | aucun coché (= tous) | **Budget Filters... → Activity Types...** | Filtre par type |
| C-MAN-79 | Budget : From / To | Mois | non précisé | **Budget Filters...** | Période |
| C-MAN-80 | Budget : Detailed Months | Entier 1–60 | 12 | **Budget Filters...** | Mois détaillés avant regroupement annuel |
| C-MAN-81 | Budget : Baseline Version | vide ou 1–9999 | vide (= version active) | **Budget Filters...** / **Variance Filters...** | Version montrée (lecture seule si numéro) |
| C-MAN-82 | Budget : Level | PN_LEVEL · BUDGET_TYPE · CATEGORY · ACTIVITY | ACTIVITY | **Budget Filters...** | Profondeur de la table |
| C-MAN-83 | Budget : Past Months | By Month · By Year | By Month | **Budget Filters...** | Regroupement des mois passés |
| C-MAN-84 | Budget : Currency (affichage) | Devise du tracker, par projet | Budget Currency du projet | **Budget Filters...** | Conversion d'affichage (lecture seule) |
| C-MAN-85 | Budget : Show the project total | Booléen | non coché | **Budget Filters...** / **Variance Filters...** | Lignes de total en tête |
| C-MAN-86 | Budget : Show totals by Budget Type and Expense Category | Booléen | non coché | **Budget Filters...** | Bloc de totaux |
| C-MAN-87 | Project Budget Currency | Devise par projet | non précisé | formulaire Project / grille | Devise unique d'affichage du budget |
| C-MAN-88 | Nombre max de mois ouverts pour les ACTUAL | Entier | 2 (mois courant + précédent) | codé en dur | Fenêtre de saisie |
| C-MAN-89 | Jour du rappel de clôture | Jour du mois | 20 | codé en dur | Question « Close <mois>? » |
| C-MAN-90 | Précision des montants | Décimales | 2 (au centime) | codé en dur | Arrondi |
| C-MAN-91 | Limite de nommage NOT COUNTED | Entier | 15 activités nommées | codé en dur | Notice |
| C-MAN-92 | Limite de nommage des ordres en autre devise | Entier | 10 | codé en dur | Note |
| C-MAN-93 | Point de départ du draft | The forecast of today / Blank: no amount, typed in the Budget | The forecast of today | fenêtre **Start Revision** | Contenu initial du draft |
| C-MAN-94 | Champs d'Apply Revision | approbateur (obligatoire), référence de changement, commentaire (optionnels) | — | fenêtre **Apply Revision** | Traçabilité |
| C-MAN-95 | Statuts de version de baseline | Liste | draft, CURRENT, SUPERSEDED | codé en dur | Cycle de vie |
| C-MAN-96 | Variance : Status Month | vide ou `yyyy-mm` | vide (= dernier mois complet) | **Variance Filters...** | Date d'arrêt de l'earned value |
| C-MAN-97 | Statuts de purchase order considérés fermés | Liste | CLOSED, CANCELLED (autres, dont ISSUED et vide = ouvert) | codé en dur | Open commitments, confirmation |
| C-MAN-98 | Statuts dérivés d'ordre dans le Variance | Liste | OTHER CURRENCY (<devise>), CLOSED, LEFT TO INVOICE, NOT ON A PO LINE | codé en dur | Lecture |
| C-MAN-99 | Project event : plage de Budget Month | Mois | de 3 ans avant à 2 ans après aujourd'hui | codé en dur | Liste offerte |
| C-MAN-100 | Project event : longueur de Description | Entier | 4 000 caractères | codé en dur | Validation |
| C-MAN-101 | Préfixe de description de Comment Variance | Texte | « Variance of <Mon yyyy>: » | codé en dur | Préremplissage |
| C-MAN-102 | Couleurs du Budget | Couleurs | bleu = éditable ; blanc = verrouillé ; crème = total en lecture seule ; jaune = ajustement hors cible ; rouge = dépassement ; rose = mois signalé ; gris = mois non jugé | codé en dur | Lecture |
| C-MAN-103 | Seuils rouges des indices EVM | Seuils | CPI < 1, SPI < 1, TCPI > 1, CV < 0, SV < 0, VAC < 0, ETC < 0 | codé en dur | Mise en évidence |
| C-MAN-104 | WATS : colonnes de base obligatoires | Liste | Instance number, Project Name, Part Number, Description, Incumbent Vendor Name, Incumbent Vendor Code, Future Supplier name (ou Future Vendor Name), Future vendor code | codé en dur | Mapping d'import |
| C-MAN-105 | WATS : colonnes optionnelles | Liste (16) | Project Type, Business Unit, Department Number, Department Name, Required Starting Date, Required Ending Date, Decision, Project Leader, Design PCE Name / Design PCE, STO-PE Name / STO-PE, MA/ME Name / MA/ME, TQE Name / TQE, Volume (Yearly), Gate A Created Date, GateA Completion Date, Date of Meeting (IPT) | codé en dur | Mapping d'import (à rendre configurable) |
| C-MAN-106 | WATS : option Create the records missing from the workbook | Booléen | coché | fenêtre **Import Options** | Création des manquants |
| C-MAN-107 | WATS : option Fill the blank fields with the file values | Booléen | coché | **Import Options** | Remplit les champs vides |
| C-MAN-108 | WATS : option Replace existing values with the file values | Booléen | décoché | **Import Options** | Remplace les valeurs différentes |
| C-MAN-109 | WATS : option Clear the fields the file leaves blank | Booléen | décoché | **Import Options** | Efface les champs |
| C-MAN-110 | WATS : étapes projet alimentées | Types d'activité | Gate A Completion, IPT Meeting (groupe Gate A) | codé en dur | Dates Gate A / IPT |
| C-MAN-111 | Project Type de repli à l'import | Valeur | *Unknown* | codé en dur | Nouveau projet de type hors liste |
| C-MAN-112 | ECE : étapes de l'assistant | Liste | Source, Activity mapping, Part mapping, Project steps, Import | codé en dur | Parcours |
| C-MAN-113 | ECE : règles de mapping colonne → type | Règles enregistrées par import | aucune au départ ; marquées [saved] / [suggested] / [imported] / [preset] | enregistré dans le classeur à l'import | Proposition au prochain import |
| C-MAN-114 | ECE : option Add the rows missing from the folder | Booléen | coché | fenêtre **Step 5 - Import** | Ajout |
| C-MAN-115 | ECE : option Replace the existing rows with the file values | Booléen | décoché (coché pour Edit ECE...) | **Step 5 - Import** | Remplacement |
| C-MAN-116 | ECE : option Remove the rows the file no longer has | Booléen | décoché | **Step 5 - Import** | Retrait |
| C-MAN-117 | ECE : Cost Categories | Liste | Labour, Direct services, Material, Tooling, Information | codé en dur | Nature de coût d'une ligne ECE |
| C-MAN-118 | ECE : Default Expense Category déduite | Table de correspondance | Engineering → ENGINEERING ; Quality → QUALITY ; colonne d'heures → SUBSTANTIATION ; colonne TOOLING → TOOLING ; colonne MATERIAL → RAW_MATERIALS | codé en dur | Préremplissage d'un nouveau type |
| C-MAN-119 | ECE : mots « ligne générale » | Liste | General, Generic, All, Global, Project, Common, N/A, NA, -, --, All parts, All P/N, Whole project, Général(e), Généraux, Tous, Toutes, Toutes les pièces, Projet, Commun(e), Globale | codé en dur | Détection des lignes sans part |
| C-MAN-120 | ECE : titres des colonnes Information | Table titre → champ | QTY new HW ; QTY old HW ; CRAM/ Change Request ; NEW P/N required ; Consumed Material (number of pieces) ; Comments ; P/N description (et variantes) | codé en dur | Alimentation des champs ECE du PN Level |
| C-MAN-121 | ECE : libellés des totaux contrôlés | Liste | Estimates total cost ; Total Direct services cost ; Total Material cost ; ENGINEERING Total Cost | codé en dur | Contrôle des coûts |
| C-MAN-122 | ECE : tolérance du contrôle des coûts | Montant | 1 dollar | codé en dur | Seuil d'avertissement |
| C-MAN-123 | ECE : libellés d'arrêt des lignes de travail | Liste | Hours for, Cost for, Total, Estimate, Direct services, Material | codé en dur | Lecture du fichier |
| C-MAN-124 | Statuts de Document | Liste fermée | Draft (défaut), Submitted, Approved, Rejected, Cancelled | codé en dur | Cycle de vie |
| C-MAN-125 | Document Types livrés | Catalogue : code, nom, form number, scope (project / PN Level), actif, ordre | cités : ERF, QCE, PCR (projet) ; Form 5012, QN, RFA, NNPO (part) ; RFQ ; ECE ; QUOTE (dossier) — liste complète dans l'inventaire documents | **Setup → Documents → Document Types...** ; **Restore Default Document Types** | Types offerts par portée |
| C-MAN-126 | Arborescence de classement | Motif | `<project number> \ <type code>` ; quotes : `<project number> \ QUOTE` ; doublon : `<nom>_<yyyymmdd-hhmmss>.<ext>` | codé en dur | Classement des fichiers |
| C-MAN-127 | Extensions jamais ouvertes | Liste | .exe, .bat, .ps1, .vbs, .lnk, .url… | codé en dur | Sécurité |
| C-MAN-128 | Valeurs de la colonne Doc | Liste | Yes, Gone, Offline, No root, (vide) | codé en dur | État du fichier |
| C-MAN-129 | Devises d'une quote | Liste | USD, CAD | codé en dur (à confirmer : le reste de l'outil utilise la liste Currencies) | Devise du prix et du NRE |
| C-MAN-130 | États d'une quote | Liste | Valid, Expired, No expiry | codé en dur | Validité |
| C-MAN-131 | Stages livrés | Liste ordonnée : identifiant (S0n), Name, Colour hex RRGGBB, On Transitions | 01 - Sourcing Strategy, 02 - Project Launch, 03 - Development, 04 - Substantiation, 05 - Project Take over (ancien stage *Execution* supprimé) ; couleurs non listées | **Home → Data → Project Stages** (**Restore Defaults**) | Regroupement des colonnes, couleurs, Gantt |
| C-MAN-132 | Milestone Templates | Liste de templates ; par Milestone : nom, Level (PROJECT / PN Level), types obligatoires, Closing Activity ou (none) | *Default (from catalogue)* : sept Milestones — Initiating, Pre-Gate A, Gate A, Gate B, Gate C, Post-Gate C - Transition Completed, Post-Gate C - Project Closing ; Closing Activities : Initiating → Transition project request ; Gate B → Gate B Completion (NNPO Placed) ; Gate C → Gate C Approval ; Post-Gate C - Transition Completed → SAP Parameters Change ; Post-Gate C - Project Closing → (none) | **Home → Data → Milestone Templates** / **Edit Milestones...** | Gates d'approbation et activités requises |
| C-MAN-133 | Phase Templates | Liste de templates ; par activité : type, Substantiation Types, Lead Time, Predecessors, Tasks | **eSync** avec variantes CR, CRAM (+ MD-CRAM), QS : Sourcing Strategy (Source Selected, Quote Received, Transition project request) ; Project Launch (Pre-Gate A Completion … Gate B Completion (NNPO Placed)) ; PN Levels (NRE … SAP Parameters Change) — liste détaillée dans l'inventaire templates | **Home → Data → Phase Templates** | Création automatique d'activités et de tâches |
| C-MAN-134 | Identifiant de Phase Template | Motif | PTPL-NN | codé en dur | Référence dans la colonne Phase Template |
| C-MAN-135 | Règle de formation du code d'un type | Algorithme | majuscules, sans accents, autres caractères → `_`, 30 caractères max, suffixe `_2`…, préfixe `TYPE_` devant `CUSTOM_…` | codé en dur | Identité stable du type |
| C-MAN-136 | Défauts budget d'un type | Default Expense Category ; Default Budget Type | vide → catégorie suggérée par le nom, sinon OTHER ; MANAGED | formulaire du type | Classement budget des activités sans valeur propre |
| C-MAN-137 | Types d'activité cités comme livrés | Catalogue | SSRB Sourcing Strategy (premier, sans prédécesseur), Source Selected, Quote Received, Transition project request, Pre-Gate A Meeting, Pre-Gate A Completion, Gate A Completion, IPT Meeting, CR / CRAM Created, CRAM/CR Approval, 5012 Approval, Gate B Completion (NNPO Placed), End User Statement, ECE- Engineering Cost Estimate, NRE, DVP Approval, DVPM Approval, PPAP Interim B Completion, PPAP Interim A or full Completion, Hardware Promise on dock, Side by Side, Trial fit, A/B E&Ti Test/Check, FAIR Validation, Gate B Approval, Gate C Approval, Transition Completed, Production Take-Over Review, Raw Material Allocation, SAP Parameters Change, Post-Mortem, Project Closing (liste non exhaustive : celle des documents du périmètre) | **Home → Data → Activity Types** | Catalogue |
| C-MAN-138 | Vue Schedule mémorisée | Vue + Tasks mode | Dates | classeur (partagé) | « Showing: … » |
| C-MAN-139 | Devises d'un nouveau tracker | Liste | USD (défaut, taux 1), CAD (sans taux) | **Currencies...** | Conversions |
| C-MAN-140 | Source Type d'une ligne de baseline | Liste | DERIVED, MANUAL | codé en dur | Provenance |
| C-MAN-141 | Cost Source d'une activité | Liste | `MANUAL` (et ECE) | codé en dur | Provenance de l'estimation |
| C-MAN-142 | Choix de Change of level | Liste | Convert the activities (recommended) [défaut], Delete the activities, Leave them as they are | fenêtre **Change of level** | Sort des activités de l'ancien niveau |
| C-MAN-143 | Fichier de log | Chemin | `%TEMP%\Tracker-log.txt` | codé en dur | Journal technique |
| C-MAN-144 | Catalogue livré — stage 01 Sourcing Strategy (`S01`) | Types (nom, niveau, code) | Tous niveau P : SSRB Sourcing Strategy `INIT_SSRB` ; Part Number List `INIT_PN_LIST` ; Export Review Form `INIT_ERF` ; Request for Quotation `INIT_RFQ` ; RFQ Analysis `INIT_RFQ_ANALYSIS` ; Source Selected `INIT_SOURCE_SELECTION` ; Quote Received `INIT_QUOTE_RECEIVED` ; Project Created in WATS `INIT_WATS_PROJECT` ; Sourcing Checklist `INIT_SOURCING_CHECKLIST` ; Handoff to Transition Team `INIT_HANDOFF` ; Transition project request `INIT_TRANSITION_REQUEST` | **Home → Data → Activity Types** | Colonnes d'activité du Project Schedule |
| C-MAN-145 | Catalogue livré — stage 02 Project Launch (`S02`) | Types | P : Preliminary IO `PGA_PRELIM_IO` ; NHA / Functionality Analysis `PGA_NHA` ; Pre-Gate A Checklist `PGA_CHECKLIST` ; Pre-Gate A Meeting `PGA_MEETING` ; Pre-Gate A Completion `LAUNCH_PRE_GATE_A` ; ECE- Engineering Cost Estimate `LAUNCH_ECE` ; Quality Cost Estimate `GA_QCE` ; MA/ME Estimate `GA_MAME` ; MAM Approval `LAUNCH_MAM` ; Business Case `LAUNCH_BC` ; Business Write-up `GA_WRITEUP` ; eCAR Approval `LAUNCH_ECAR` ; IPT Meeting `GA_IPT_MEETING` (ordre 37) ; Gate A Completion `LAUNCH_GATE_A` (ordre 38) ; WBS / IO / Network `GB_WBS_IO` ; Gate B Approval `GB_GATE_B` ; Supplier Kick-off Meeting `GB_SUPPLIER_KICKOFF` ; CRAM/CR Approval `LAUNCH_CRAM_CR_APPRO` ; Gate B Completion (NNPO Placed) `LAUNCH_GATE_B`. N : CR / CRAM Created `LAUNCH_LINK_CR` ; 5012 Approval `LAUNCH_5012_APPROVAL` ; End User Statement `GB_EUS` | idem | idem |
| C-MAN-146 | Catalogue livré — stage 03 Development (`S04`) | Types | Tous N : NRE `DEV_NRE` ; DVP Approval `DEV_DVP` ; Raw Material Allocation `DEV_RM_ALLOC` ; Supplier RM Received `DEV_SUPPLIER_RM` ; Substantiation Hardware Development `DEV_SHD` ; PPAP Interim B Completion `DEV_PPAP` ; Hardware Promise on dock `DEV_HPOD` | idem | idem |
| C-MAN-147 | Catalogue livré — stage 04 Substantiation (`S05`) | Types | Tous N : FAIR Submission `SUBSTANTIATION_FAIR_SUB` ; FAIR Inspection `SUBSTANTIATION_FAIR` ; FAIR Validation `SUBSTANTIATION_FAIR_VALIDATION` ; LRS/LAIR `SUBSTANTIATION_LRS_LAIR` ; Side by Side `SUBSTANTIATION_SXS` ; SBS Approval `SUBSTANTIATION_SBS_APPRO` ; Form 3 Approval `SUBSTANTIATION_FORM3` ; PRI `SUBSTANTIATION_PRI` ; DVPM Approval `DEV_DVPM` ; Risk Release `DEV_RISK_RELEASE` ; tests : Key Characteristic Comparison `SUBSTANTIATION_KCC` ; Trial fit `SUBSTANTIATION_TF` ; Oil Jet Quality Comparison `SUBSTANTIATION_OJQC` ; Oil Jet Flow Comparison `SUBSTANTIATION_OJFC` ; Salt Spray Test `SUBSTANTIATION_SPT` ; Flow Test A/B `SUBSTANTIATION_FTAB` ; Engine Test A/B `SUBSTANTIATION_ETAB` ; Prod Engine Test A/B `SUBSTANTIATION_PETAB` ; 3D Overlay for Wall Thickness Check `SUBSTANTIATION_3DOWTC` ; Patch Test Comparison `SUBSTANTIATION_PTC` ; Weight Comparison `SUBSTANTIATION_WC` ; A/B E&Ti Test/Check `SUBSTANTIATION_ABETITC` ; Fire Proof Validation `SUBSTANTIATION_FPV` | idem | idem |
| C-MAN-148 | Catalogue livré — stage 05 Project Take over (`S06`) | Types | N : Contingency Hardware Order `TAKEOVER_CHO` ; UPPAP Interim `TAKEOVER_UPPAP_INTERIM` ; PPAP Interim A or full Completion `TAKEOVER_PPAPIA` ; Gate C Approval `TAKEOVER_GCA` ; Post-Gate C Buyer Checklist `PGC_BUYER_CHECKLIST` ; SAP Parameters Change `TAKEOVER_SAPPC` ; Production PO `TAKEOVER_POST_GC_PO` ; Move Part to Production Store `PGC_PRODUCTION_STORE` ; PN Completion `TAKEOVER_PN_COMPLETION` ; Transition Completed `TAKEOVER_TRANSITION_DONE` ; Post Gate C - 5012 `TAKEOVER_POST_GC_5012` (**inactif**). P : Post-Mortem Meeting `PGC_POST_MORTEM` ; Project Closing `TAKEOVER_POST_GC_CLOSE` | idem | idem |
| C-MAN-149 | Identifiants de stage | Liste | `S01` Sourcing Strategy, `S02` Project Launch, `S04` Development, `S05` Substantiation, `S06` Project Take over ; `S03` (CRAM/CR Approval, puis Execution) supprimé et jamais réutilisé ; nouveau stage : `S07`… | **Project Stages** | Clé stable du stage |
| C-MAN-150 | Milestone Template par défaut — niveaux et activités requises | Par Milestone : niveau, Closing Activity (★), types requis | Initiating (project) : Source Selected, ★ Transition project request. Pre-Gate A (project) : ★ Pre-Gate A Completion. Gate A (project) : ECE- Engineering Cost Estimate, MAM Approval, Business Case, eCAR Approval, ★ Gate A Completion. Gate B (project) : ★ Gate B Completion (NNPO Placed). Gate C (PN Level) : DVP Approval, Raw Material Allocation, Substantiation Hardware Development, PPAP Interim B Completion, Hardware Promise on dock, PPAP Interim A or full Completion, ★ Gate C Approval. Post-Gate C - Transition Completed (PN Level) : ★ SAP Parameters Change. Post-Gate C - Project Closing (project) : aucune | **Milestone Templates** | Feuille Milestones, Add Missing Activities |
| C-MAN-151 | eSync — activités communes (project) | Activité : lead time (jours calendaires) ; prédécesseurs | Source Selected : type ; — · Quote Received : type ; Source Selected · Transition project request : 1 ; Quote Received · Pre-Gate A Completion : 30 ; Transition project request · ECE- Engineering Cost Estimate : 20 ; Pre-Gate A Completion · MAM Approval : 60 ; Pre-Gate A Completion · Business Case : 30 ; ECE + MAM Approval · eCAR Approval : 30 ; Business Case · Gate A Completion : 20 ; eCAR Approval · CRAM/CR Approval : 25 ; Gate A Completion · Gate B Completion (NNPO Placed) : 15 ; Gate A Completion | **Phase Templates → Edit** | Activités créées à l'application |
| C-MAN-152 | eSync — variante CR | idem | NRE : type ; Gate B Completion (NNPO Placed) · DVP Approval : 60 ; CRAM/CR Approval · Raw Material Allocation : 1 ; Gate B Completion · Substantiation Hardware Development : 120 ; DVP Approval · PPAP Interim B Completion : 30 ; Substantiation Hardware Development · Hardware Promise on dock : 10 ; PPAP Interim B Completion · FAIR Validation : 120 ; DVP Approval + Hardware Promise on dock · « the 14 substantiation tests (§ 4.4) » (le tableau des tests du § 4.4 n'en nomme que 13 — écart à lever) : 1 ; DVP Approval + Hardware Promise on dock · DVPM Approval : 20 ; FAIR Validation et les 14 tests · Contingency Hardware Order : 60 ; DVPM Approval · PPAP Interim A or full Completion : 30 ; Contingency Hardware Order · Gate C Approval : 20 ; PPAP Interim A or full Completion · SAP Parameters Change : 10 ; Gate C Approval | idem | idem |
| C-MAN-153 | eSync — variante CRAM (et MD-CRAM) | idem | Raw Material Allocation : 1 ; Gate B Completion · Substantiation Hardware Development : 120 ; CRAM/CR Approval · PPAP Interim B Completion : 30 ; Substantiation Hardware Development · Hardware Promise on dock : 10 ; PPAP Interim B Completion · FAIR Validation : 120 ; Hardware Promise on dock · Side by Side : 1 ; FAIR Validation · Contingency Hardware Order : 60 ; Side by Side · PPAP Interim A or full Completion : 30 ; Contingency Hardware Order · Gate C Approval : 20 ; PPAP Interim A or full Completion · SAP Parameters Change : 10 ; Gate C Approval | idem | idem |
| C-MAN-154 | eSync — variante QS | idem | Raw Material Allocation : 1 ; Gate B Completion · Substantiation Hardware Development : 120 ; CRAM/CR Approval · PPAP Interim B Completion : 30 ; Substantiation Hardware Development · Hardware Promise on dock : 10 ; PPAP Interim B Completion · Contingency Hardware Order : 60 ; Hardware Promise on dock · PPAP Interim A or full Completion : 30 ; Contingency Hardware Order · Post-Gate C Buyer Checklist : 20 ; PPAP Interim A or full Completion · SAP Parameters Change : 10 ; Post-Gate C Buyer Checklist | idem | idem |
| C-MAN-155 | Task templates documentés (non livrés) | Liste de titres de tâches par type | Pre-Gate A Completion : Pre-Gate A IO obtenu du comptable de la business unit ; numéro de projet RSG obtenu de l'analyste GWT ; formulaire 12157 (checklist) déposé ; fichier NHA / Functionality reçu ; décisions de substantiation saisies dans WATS. Gate A Completion : 11568 (11703 sans business case), 11341, 11615, 11164, 12112 si le 11164 l'exige, 10317, 10311, 10314, 10316, 10315, 11144/11143/11145 pour un projet A&T, 11467 en option. eCAR Approval : documents à joindre (Business Case 10317, signed summary, business write-up, executive summary pour un projet de plus de 1 M USD, formulaire MAM), puis envoi du Gate A approuvé au dernier approbateur. Gate B Approval : approbateurs assignés dans WATS, 11568, 10317 si changé depuis Gate A, 10312 si design job, 10314, 10311 en option. Supplier Kick-off Meeting : revue des dessins avec STO, MA, TQE et Qualité ; dates de livraison du matériel de substantiation confirmées ; dates de livraison de contingence confirmées. Gate B Completion (NNPO Placed) : 5012 approuvé ; table de demande NNPO envoyée au materials planner ; numéro NNPO reçu. 5012 Approval : Gate A approuvé, eCAR approuvé, MAM approuvé, Contract Passport 4 approuvé (LTPA / PA signé), plan de communication complété, quotation valide jointe, formulaire 5012 envoyé au transition buyer. Side by Side : pièces reçues au transition store (934) ; side by side demandé. Gate C Approval : 11568, 10311, 10312 si design job, 10314 (partiel). Post-Gate C Buyer Checklist (10314) : demandé à l'account specialist de la future source ; copie signée envoyée à GP PWC MasterData Procurement et à GP.PWC.Resourcing.gate | task template du type / Phase Template (vide à la livraison) | Tâches créées avec l'activité |
| C-MAN-156 | Types de Document cités par le parcours | Code (n° de formulaire) | `ERF` (11341), `RFQ_ANALYSER` (12010), `SOURCING_CHECKLIST` (12431), `ECE`, `QCE` (12112), `MAME_ESTIMATE` (12166), `BUSINESS_WRITEUP` (12496), `NNPO`, `FORM_5012` (5012), `EUS`, `DVP`, `DVPM`, `FORM_3`, PCR (10255, type projet) ; 28 types livrés au total (RFA distinct du QN) | **Setup → Documents → Document Types...** | Documents offerts par scope |
| C-MAN-157 | Project Phase | Liste | Initiating, Defining, Planning, Launching, Executing, Closing | formulaire Project (emplacement de la liste non précisé) | Champ informatif du projet |
| C-MAN-158 | Seuil Due Soon d'un Milestone | Entier (jours) | 28 | codé en dur | État **Due Soon** |
| C-MAN-159 | Statuts de tâche | Liste | OPEN, IN PROGRESS, BLOCKED, COMPLETED, CANCELLED (vide = OPEN) | codé en dur | Cycle de vie des tâches |
| C-MAN-160 | Statuts de Document | Liste | DRAFT, SUBMITTED, APPROVED, REJECTED, CANCELLED (vide = DRAFT) | codé en dur | Cycle de vie des documents |
| C-MAN-161 | Expense categories | Liste | SUBSTANTIATION, QUALITY, TRAVEL_EXPENSES, TOOLING, RAW_MATERIALS, ENGINEERING, OTHER (+ ADJUSTMENT réservée) | non réglable d'après ces documents | Lignes du Budget |
| C-MAN-162 | Budget types | Liste | MANAGED, CAPITAL (+ UNKNOWN réservé aux ajustements) | codé en dur | Enveloppes étanches |
| C-MAN-163 | Cost Category d'une ligne ECE | Liste | Labour, Direct services, Material, Tooling, Information | assistant ECE | Nature du coût importé |
| C-MAN-164 | Marqueurs du Gantt | Symboles | ▶ critical path ; ◆ activité sans lead time ; ▲ Closing Activity (si **Milestones** coché) ; trait épais = baseline | codé en dur | Lecture du Gantt |

## 4. Données

Le manuel décrit les données par leurs champs à l'écran ; les noms de tables ne sont cités que quatre fois (`tb_project_stages`, `tb_activities`, `tb_tasks`, `tb_actual_corrections`). Le dictionnaire de données (`docs/dictionnaire-de-donnees.md`) est hors de ce périmètre : les colonnes ci-dessous sont celles que les documents lus nomment, pas une liste exhaustive du schéma.

### 4.1 Entités et relations

| Entité | Sens | Clé / identité | Champs nommés par le manuel | Relations |
| --- | --- | --- | --- | --- |
| Project | Projet de transition | **Project Number** (unique ; reste pris après suppression) | nom, statut, Project Type (value list), **Project Phase**, **Budget Currency**, **Milestone Template**, **Phase Template**, champs MAM / BCM (Business Case) / eCAR / ECE (champs du projet, pas des documents) | 1 → n PN Levels, activités projet, documents, purchase orders, événements, baselines |
| Part | Pièce | Part Number | champs non détaillés ici (voir inventaire Schedule) | référencée par les PN Levels ; non supprimable tant qu'un PN Level vivant l'utilise |
| Supplier | Fournisseur | numéro ou nom | code, Plant location, Supplier Country, Active | lignes de sourcing, quotes, purchase orders ; désactivé, jamais supprimé |
| Employee | Personne | — | payroll number (optionnel), Active | affectations de rôle |
| Role / Role Assignment | Rôle et affectation d'un employé à un projet ou PN Level | — | Active (rôle) | Employee × Project / PN Level |
| PN Level (transition) | Une part d'un projet qui change de fournisseur ; une ligne du PN Level Schedule | project × part (`PROJECT\|PART`) | statut (dont Completed, Cancelled), **Substantiation Type** (CR, CRAM, MD-CRAM, QS…), TQE, volume, MA name, PCE name, STO name, Current supplier coverage end date, PN Comments, champs lus de WATS | n → 1 Project, n → 1 Part ; 1 → n activités, lignes de sourcing, quotes, documents |
| Sourcing line | Supplier d'un PN Level dans un rôle (`CURRENT` / `FUTURE`) | PN Level × rôle × supplier (un supplier au plus une fois par rôle ; plusieurs `FUTURE` permis) | Role, USM/VSM, Plant, devise, Unit Cost, NRE, quota (0–100), délai en jours, quote désignée | n → 1 PN Level, Supplier, Supplier quote |
| Activity Type | Type d'étape du catalogue | **Code** (dérivé du nom, stable) ; nom unique | Name, Stage, Level (Project / PN Level), Default Lead Time, Default Status, Active, Default Expense Category, Default Budget Type, Predecessors (codes), task template (titres), ordre de tri | n → 1 Stage ; n ↔ n Activity Type (prédécesseurs, sans boucle) |
| Stage (`tb_project_stages`) | Grande étape de gestion de projet | identifiant `S01`… (jamais réutilisé) | Name, Colour (RRGGBB), On Transitions, rang | 1 → n Activity Types |
| Activity (`tb_activities`) | Étape d'un projet (ligne projet, sans part) ou d'un PN Level | **Activity key** = project \| part \| type (un type au plus une fois par ligne) | Status (Open, In Progress, Blocked, Completed, Cancelled), **Start Date**, **Forecasted Completion Date**, **Completed On**, Lead Time propre, Predecessors propres, Comments, **Estimated Cost**, **Forecasted Cost** (colonne *Forecasted Total Cost*), devise, Expense Category, Budget Type, **Spread** (Start / End / Even stocké *EQUAL* / Manual) et mois manuels (montants ou %), Cost Source, **Cancellation Justification**, **Cancelled By**, **Cancelled On**, report de suivi (Postponed) | n → 1 Project, PN Level (optionnel), Activity Type ; 1 → n Tasks |
| Task (`tb_tasks`) | Sous-élément (checklist) d'une activité | activité × titre (titre unique dans l'activité) | title, forecast date, status, completion date, creation date (automatique), comment | n → 1 Activity |
| Milestone Template / Milestone | Liste de Milestones suivie par un projet | nom du template (unique) | par Milestone : Name, Level (PROJECT / PN Level), types requis, Closing Activity, rang | Project n → 1 Milestone Template |
| Phase Template | Modèle de création d'activités | identifiant **PTPL-NN** ; nom unique | par activité : type, Substantiation Types, Lead Time, Predecessors, Tasks | Project n → 1 Phase Template |
| Schedule baseline | Version figée des dates d'un projet | projet × numéro (1, 2, 3…) | name, reason, approver, date de prise, auteur ; par activité et tâche : forecast date, completion date, status ; état Intact / Altered | n → 1 Project |
| Budget entry | Montant d'un mois | projet × niveau (projet / catégorie / PN Level / activité) × budget type × expense category × mois × entry type | Entry type (BASELINE, FORECAST, ACTUAL), montant, devise, purchase order cité, Source Type (DERIVED / MANUAL pour la baseline) | n → 1 Project, PN Level, Activity |
| Budget baseline version | Version de l'enveloppe | projet × version | statut (draft, CURRENT, SUPERSEDED), lignes par activité et mois + une ligne sans mois (Not dated) | n → 1 Project |
| Adjustment | Écart fixant un total tapé | projet × budget type × mois (total FORECAST) ou sous-total × mois | montant, total tapé, auteur, date, raison (obligatoire) | catégorie réservée ADJUSTMENT |
| Month closing / `tb_actual_corrections` | Clôture mensuelle de l'ACTUAL et corrections d'un mois clos | projet × mois | correction : montant, raison, auteur, date | n → 1 Budget entry |
| Purchase order + lignes | Engagement auprès d'un supplier | numéro d'ordre | statut (dont CLOSED, CANCELLED), devise, **Committed** (somme des lignes), **Invoiced** ; une ligne par PN Level avec son montant | n → 1 Project, Supplier ; lignes n → 1 PN Level |
| Project event | Ligne du journal d'un projet | — | date, description, mois de budget, PN Level, expense category (optionnels) | n → 1 Project |
| Document (référence) | Document numéroté du processus | — | type (non modifiable), number, status, approval date, owner, source et creation date (automatiques), chemin du fichier attaché | n → 1 Project **ou** PN Level selon le scope du type |
| Document type | Catalogue | code | name, Webcon form number, scope (PROJECT / PN Level), phase informative, active | 1 → n Documents |
| Supplier quote | Quote reçue pour la part d'un PN Level | — | supplier, quote number, received date, expiry date, unit price, NRE, currency, comment, PDF | n → 1 PN Level, Supplier |
| ECE folder / ECE rows | Dossier d'estimation importé et ses lignes | identité du dossier (fichier / projet) | par ligne : part, activity type, Cost Category, heures, taux, montant, colonnes Information | n → 1 Project, Activity |
| Currency | Devise | code | Rate (vers la devise par défaut), défaut | référencée par projet, activité, PO, sourcing, quote |
| Value list | Liste fermée configurable | liste × valeur | ordre, actif | Project Type, Substantiation Types, etc. |
| Named view | Vue nommée d'un Schedule | feuille × nom | colonnes fixes et ordre, mode, Tasks, stages cachés, volets figés | partagée par toute l'équipe |
| Setting | Paramètre du tracker | clé | alert amount, alert %, timings, document root, vue mémorisée… | — |

### 4.2 Métadonnées transverses

- Suppression douce : toute ligne de project, part, PN Level, activity, task porte la date, l'heure et l'auteur de la suppression (*Deleted By*…) ; restauration par lot de suppression.
- Les identifiants internes sont conservés par l'archive JSON (réimport « with its own ids »).
- Copies écrites à chaque sauvegarde pour Power BI : Start Date des activités ; forecast mensuel calculé (mois + non daté, ajustements compris) ; feuilles de données *Transitions* et *Projects* portant le Current Step.

### 4.3 Valeurs dérivées (jamais saisies)

| Valeur | Dérivation |
| --- | --- |
| Current Step | première étape ouverte de la ligne, écrite « stage - type » ; **All steps closed** ; **Completed** / **Cancelled** si le PN Level porte ce statut |
| Next Deadline Date | min(forecast date de la tâche ouverte la plus proche, Forecasted Completion Date) ; sinon `Missing` |
| Start Date (activité ouverte) | fin prévue − lead time (propre, sinon Default Lead Time du type, sinon 0), en jours calendaires |
| Float / critical path | depuis prédécesseurs et lead times, par PN Level |
| État d'un Milestone, date d'un Milestone | état et date de sa Closing Activity |
| FORECAST mensuel | Forecasted Cost × Spread, converti dans la devise du projet, + ajustements |
| Total Forecasted Cost (ligne) | somme des Forecasted Cost des activités de la ligne |
| Gap to Estimate | Forecasted Cost − Estimated Cost |
| BAC, EAC, AC, VAC, ETC, PV, EV, CV, SV, CPI, SPI, TCPI, Available, Left to commit, Open commitments, % spent | voir R-MAN (formules de synthèse du Budget Variance) |
| État d'une quote | Valid / Expired / No expiry d'après la date d'expiration |
| Committed d'un purchase order | somme de ses lignes |
| État Intact / Altered d'une Schedule baseline | comparaison des lignes à celles prises |

## 5. Points d'attention pour le portage

### 5.1 Propre à Excel (à ne pas porter tel quel)

- Add-in `Tracker.xlam` + classeur de données ; **Rebuild Workbook**, **Rebuild Interface**, **Verify Installation**, **Show / Hide Data Sheets**, **Development Mode**, réparation d'une table perdue : plomberie du classeur.
- Ruban, onglets contextuels, clic droit de cellule, formulaires modaux et « seconde instance » d'Excel : à remplacer par la navigation et les panneaux de l'application web. Les gestes eux-mêmes (double-clic pour ouvrir, saisie directe en cellule, collage de blocs tout-ou-rien, touche Delete, Alt+Enter) sont un vrai besoin d'ergonomie de grille.
- « Rien ne se rafraîchit seul » (Refresh par vue, Refresh Gantt) : contrainte Excel ; une application web recalcule en direct. Attention : certains recalculs sont volontairement manuels et doivent le rester (**Update Line**, **Update All** : changer un lead time ne déplace aucune date tant que l'utilisateur ne lance pas le calcul).
- **Free area** à côté des tables, filtre Excel persistant, **Freeze Panes** : équivalents à prévoir (colonnes personnelles / notes, filtres mémorisés, colonnes figées) mais sans la mécanique de feuille.
- AutoSave désactivé, ouverture en lecture seule, sauvegarde manuelle Ctrl+S, copie de sauvegarde avant migration, add-in trop ancien = lecture seule : conséquences du fichier partagé.
- **Document root** dans une bibliothèque SharePoint synchronisée, chemin relatif : le besoin réel est « joindre un fichier classé par projet et type, rouvrable par tous » ; en POC HTML local, prévoir une abstraction de stockage.
- Copie du forecast et des Start Dates « pour Power BI » à la sauvegarde : le besoin réel est une exposition des données calculées pour le reporting (export / API).
- Fichier de log `%TEMP%\Tracker-log.txt`, **Open Log**, **Timings in the log**.
- Import Tracker v1, migrations de schéma et « data updates » numérotées (5, 8, 10) : historique du produit ; à porter seulement comme mécanisme générique de données par défaut versionnées (« ajoute ce qui manque, ne change jamais ce que l'équipe a modifié »).

### 5.2 Besoin métier réel (à porter)

- Tout le modèle : projets, parts, PN Levels, deux niveaux d'activité, catalogue de types configurable (stage, niveau, lead time, prédécesseurs, défauts budget, task template), stages, Milestone Templates, Phase Templates avec variantes par Substantiation Type, tâches, vues nommées, cinq modes d'affichage + Tasks mode, Mass Update, Undo (dix derniers changements), calculs de dates avant/arrière, Dependencies, Schedule baselines et comparaison, Gantt, feuille Milestones, Agenda et report de suivi, budget calculé depuis les activités (spread), ACTUAL mensuel avec clôture et corrections, ajustements, baselines budgétaires versionnées, Variance et earned value, purchase orders, événements de projet, devises, imports WATS et ECE, documents et quotes, soft delete + restauration, archive / import d'archive JSON, value lists, rôles et affectations, settings.
- Le contenu livré (catalogue, eSync, Milestone Template par défaut, 28 types de document, value lists, devises) doit devenir de la **configuration importable** (template de l'application générique), pas du code : c'est l'exigence « tout configurable et templatable ».
- Les constantes aujourd'hui codées en dur et candidates à la configuration : seuil Due Soon 28 jours, couleurs d'échéance, expense categories, budget types, statuts, règle de formation des codes, nombre d'Undo, seuils d'alerte (déjà réglables), mots réservés (ADJUSTMENT, UNKNOWN, `Missing`, `(no comment)`).

### 5.3 Multi-utilisateur et concurrence

- Hypothèse actuelle : **un seul éditeur à la fois** sur le classeur ; les autres en lecture seule ; contrôle optimiste « table changée depuis la lecture → rien n'est écrit ». Une version serveur devra remplacer cela par un contrôle de concurrence par enregistrement ; le POC mono-fichier peut garder la règle.
- Sont **partagés par toute l'équipe** (stockés dans le classeur) : les vues nommées, la vue active mémorisée, les stages cachés, les couleurs, les filtres d'Agenda. À décider : préférences par utilisateur ou par équipe (la feuille de route F-041 parle de « chaque PC règle son Schedule »).
- L'auteur est enregistré (suppression, annulation, ajustement, correction, baseline) à partir de l'utilisateur Windows/Office : prévoir une identité explicite.
- Aucune notion de droits : pas de rôle d'approbateur technique ; « approver » d'une baseline est un texte saisi. Les Roles servent à décrire les affectations, pas les permissions.
- Undo est local à la session et vidé par Archive / Import Archive ; un changement de niveau de type n'est pas annulable.

### 5.4 Surprises et points à trancher

- Vocabulaire à double nom : *transition* = PN Level (feuilles *Transitions*, formulaire transition), *gate* = Milestone (les noms configurés gardent « Gate »), *Request Date* = Start Date, *Cost Override* = Forecasted Cost, Even stocké *EQUAL*.
- Les Milestones sont des **gates d'approbation purement informatives** : la clôture vient d'une activité (Closing Activity), rien n'est bloqué, aucune approbation n'est donnée dans l'outil. La demande d'origine parle de « gestion des gates d'approbations » : la parité demande ce comportement informatif, toute approbation bloquante serait un ajout.
- Les tâches sont à **un seul niveau** sous l'activité (pas de récursion) ; la hiérarchie réelle est Project → PN Level → Activity → Task, plus les classements Stage et Milestone. La « tâche récursive » et le WBS de l'application générique doivent pouvoir représenter ce cas particulier.
- Le niveau (Project / PN Level) est porté par le **type** et vaut pour tout le tracker ; le changer convertit les activités existantes avec des règles de fusion/partage précises.
- Durées en **jours calendaires**, sans calendrier ouvré ni jours fériés ; Start = fin − lead time sans ajouter un jour.
- Aucun pourcentage d'avancement saisi : l'earned value est estimée par le temps écoulé.
- Le FORECAST n'est jamais stocké ni versionné : il est recalculé à chaque lecture ; seuls BASELINE, ACTUAL, ajustements et mois manuels sont des données.
- Règles documentées en double avec des nuances : 08-rules.md décrit des règles « historiques » de répartition annuelle (l'ACTUAL se saisit désormais mois par mois) ; l'effet d'une fin tapée à la main sur le lead time est décrit dans 04 et 08 (R-MAN correspondants) : à vérifier dans l'inventaire du code.
- Incohérences relevées dans les documents : le parcours nomme le cinquième stage « Production Take-Over » dans son § 6 et « Project Take over » ailleurs ; il annonce « 14 substantiation tests » alors que son tableau en liste 13 ; le glossaire rattache Contingency Hardware Order à Gate B alors qu'aucun Milestone ne le requiert ; *Gate C Approval* est absent de la variante QS (un PN Level QS ne ferme jamais Gate C depuis le template) ; CRAM ne crée pas DVP Approval pourtant requis par Gate C ; dans un tracker ancien, CRAM/CR Approval et Gate B Completion peuvent rester des étapes PN Level.
- Les identifiants de stage ne suivent pas le rang (`S04` = 03 - Development).
- Cet inventaire vient de la documentation seule : aucun comportement n'a été vérifié dans le code ni exécuté.

## 7. Glossaire

| Terme | Définition |
| --- | --- |
| PC | Project coordinator, l'utilisateur principal du Tracker. |
| PN Level | Une part qui change de fournisseur ; une ligne du PN Level Schedule (ancien nom : transition). |
| Project row | Ligne de chaque projet dans le Project Schedule ; porte les étapes projet ; un projet ouvert sans part en a une aussi. |
| Activity | Étape du parcours, avec un type ; une colonne d'un Schedule. Étape **part** portée par un PN Level, étape **project** sans part sur la ligne projet. |
| Activity key | project \| part \| type. |
| Level | Où vit une étape : **Project** ou **Part** (PN Level) ; contrôlé à la création. |
| Stage | Étape de gestion de projet, identique pour tous les projets ; seconde classification du type d'activité ; ni un gate ni une étape. |
| Milestone | Approbation du département Qualité, tenue dans WATS : Pre-Gate A, Gate A, Gate B (un par projet), Gate C (un par part), Post-Gate C ; Initiating précède. Le Tracker ne l'approuve pas. |
| Milestone completion / Closing Activity | L'étape qui ferme son Milestone ; sa complétion rend le Milestone **Done** et sa date est celle du Milestone ; ▲ dans le Gantt. |
| Required activity | Étape qu'un template demande pour un Milestone. |
| Milestone Template | Liste des Milestones suivie par un projet (niveau, Closing Activity, activités requises). |
| Milestone state | Late, Due Soon (28 jours), Undated, Open, No Closing Activity, Done. |
| Phase Template | Modèle de création d'activités : types du catalogue avec tâches, lead time, prédécesseurs, éventuellement réservés à des Substantiation Types. |
| eSync | Phase template livré (« Resourcing Template for Active Projects ») et source de la liste par défaut des stages et activités. |
| Substantiation Type | Type de substantiation d'un PN Level (CR, CRAM, MD-CRAM, QS) ; choisit la variante du Phase Template. |
| Current Step | Première étape ouverte de la ligne, écrite « stage - type ». |
| View | Réglage nommé d'un Schedule (colonnes fixes, mode, stages cachés, volets) ; **Standard** = défaut non supprimable ; **(modified)**. |
| Tasks mode | Mode du Schedule plaçant une colonne par tâche devant chaque activité. |
| Task | Sous-élément d'une activité (checklist) : titre, forecast date, statut, completion date. |
| Task template | Checklist documentée d'un type ; l'activité créée reçoit une tâche OPEN par titre. |
| Deleted element | Project, part, PN Level, activity ou task masqué par Delete, restaurable par **Restore Deleted...**. |
| Document | Document numéroté du processus (ERF, RFQ, Form 5012, QN, PCR…) attaché à un projet ou à un PN Level selon le scope de son type. |
| Attached document | Fichier derrière un document, copié dans la document root sous `<project number> \ <type code>`. |
| Document root | Dossier (bibliothèque SharePoint synchronisée) où sont classés les fichiers attachés. |
| Document type | Ligne du catalogue : code, nom, numéro de formulaire Webcon, scope, phase informative, actif. |
| Supplier quote | Quote reçue pour la part d'un PN Level ; Valid / Expired / No expiry. |
| Next Deadline Date | Prochaine échéance d'une activité : la plus proche de la tâche ouverte et de sa Forecasted Completion Date ; calculée. |
| Missing | Ce qu'affiche un champ date qui attendait une date et n'en a pas. |
| (no comment) | Affichage gris d'une activité sans commentaire en vue Comments. |
| Lead time | Durée de l'activité en jours calendaires ; propre ou **Default Lead Time** du type. |
| Start Date | Date de début (ancien *Request Date*) = fin prévue − lead time. |
| Float | Jours dont une étape ouverte peut glisser sans retarder la reference end de son PN Level. |
| Critical path | Étapes ouvertes d'un PN Level dont le float est ≤ 0 ; marque ▶. |
| Predecessor | Type d'activité à finir avant un autre ; une étape suit tous ses prédécesseurs. |
| Gantt Chart | Vue en lecture des activités sur un axe de temps (semaines ou mois) ; ◆ pour une activité sans lead time. |
| Entry type (View) | BASELINE, FORECAST, ACTUAL. |
| Budget type | MANAGED ou CAPITAL, deux enveloppes étanches. |
| Expense category | SUBSTANTIATION, QUALITY, TRAVEL_EXPENSES, TOOLING, RAW_MATERIALS, ENGINEERING, OTHER. |
| Granularity | Niveau de saisie d'un montant : projet, catégorie, PN Level ou activité ; un seul à la fois par mois, budget type et entry type. |
| Consolidation | Ligne qui additionne une branche pour un seul entry type ; jamais éditable. |
| Baseline | Enveloppe approuvée : instantané du forecast ou draft tapé ; versionnée et immuable. |
| Schedule baseline | Version figée des dates d'un projet ; Intact / Altered. |
| Revision | Draft de la prochaine version de la baseline ; une à la fois ; appliquée ou abandonnée. |
| Forecast | Dépense prévue mois par mois, calculée depuis les activités ; jamais tapée ni versionnée. |
| Adjustment | Écart qui amène un total (mois du FORECAST, sous-total) au montant tapé ; catégorie réservée ADJUSTMENT. |
| UNKNOWN (budget type) | Budget type d'un ajustement tapé dans une cellule qui ne le dit pas. |
| Unknown PN Level | Groupe des ajustements tapés dans un total de projet. |
| BAC | Budget at Completion : baseline de la version de référence. |
| EAC | Estimate at Completion : forecast + actuals des activités annulées. |
| AC | Actual Cost : entrées ACTUAL. |
| VAC | BAC − EAC. |
| ETC | EAC − AC. |
| Open commitments | Reste à facturer sur les purchase orders ouverts. |
| Available | BAC − AC − open commitments. |
| Left to commit | EAC − AC − open commitments. |
| Original budget | BAC de la première version de baseline appliquée. |
| Approved changes | BAC de référence − original budget. |
| % spent | AC ÷ BAC ; % of EAC spent = AC ÷ EAC. |
| Monthly variance | Projet mois par mois : budget, forecast (MML), actual, écart Forecast − Actual, événements. |
| Project event | Ligne du journal d'un projet ; ne change aucun montant. |
| Status month | Mois où s'arrêtent les mesures d'earned value. |
| PV / EV | Planned Value / Earned Value, estimées par le temps. |
| AC to date / AC counted | Actuals jusqu'au status month / moins ceux d'activités sans forecast date. |
| CV, SV, CPI, SPI, TCPI | Indicateurs d'earned value (voir R-MAN). |
| Spread | Répartition du Forecasted Cost sur les mois : Start, End, Even (stocké *EQUAL*), Manual. |
| Manual spread | Mois tapés un par un (montants ou pourcentages) ; Total = mois + Unallocated (Not dated). |
| Estimated cost | Montant importé de l'ECE sur une activité ; point de départ du Forecasted Cost. |
| Forecasted Cost | Budget d'une activité, seul montant que compte le forecast (ancien *Cost Override*). |
| Gap to Estimate | Forecasted Cost − Estimated Cost. |
| Activity type defaults | Default Expense Category et Default Budget Type d'un type. |
| Default currency | Devise dans laquelle tous les taux sont exprimés. |
| Currency of an activity | La sienne, sinon la Budget Currency du projet. |
| Closing status | COMPLETED et CANCELLED (synonymes historiques COMPLETE, CANCELED). |
| Cancellation justification | Raison, auteur et date d'annulation d'une activité. |
| Blocked | Statut d'une activité ou tâche empêchée de l'extérieur ; pas un statut de clôture. |
| Purchase order (PO) | Engagement auprès d'un supplier, une ligne par PN Level ; Committed, Invoiced. |
| ECE | Fichier d'estimation amont (Engineering Cost Estimate) ; Cost Category : Labour, Direct services, Material, Tooling, Information. |
| WATS | Outil d'où vient le rapport de PN Levels (*Gate A transition report*) et où se tiennent les gates. |
| MML | Nom donné au forecast mensuel dans la Monthly variance. |
| NNPO, CRAM, CR, QS, DVP, DVPM, PPAP, FAIR, NRE, eCAR, MAM, IPT, ERF, RFQ, EUS, PCR, QN, TQE, USM/VSM, SPARK, Webcon | Sigles métier de l'organisation utilisatrice, repris tels quels comme noms de types, de documents ou de champs ; non définis par les documents lus. |

## 8. Cas d'usage et rôles

### 8.1 Rôles

| Rôle | Ce qu'il fait dans le Tracker |
| --- | --- |
| Project coordinator (PC) | Utilisateur principal et seul rôle décrit : met en place le suivi, tient le calendrier, travaille le budget, charge et classe. |
| Équipe du tracker | Partage un classeur de données : un éditeur à la fois, les autres en lecture ; partage vues, stages, templates, catalogues. |
| Administrateur / référent (implicite) | Gestes **Setup** : création du classeur, document root, document types, roles, value lists, currencies, settings, archive, restore, reset. Aucun droit distinct n'est appliqué. |
| Approver | Nom saisi sur une baseline (Schedule ou Budget) ; n'agit pas dans l'outil. |
| Département Qualité | Approuve les gates dans WATS, hors du Tracker. |
| Parties citées par les tâches documentées | business unit accountant, GWT analyst, transition buyer, materials planner, STO, MA, TQE, account specialist : destinataires ou sources de tâches, pas des utilisateurs. |
| Lecteurs de rapports | Consomment les copies Power BI. |

### 8.2 Cas d'usage (« I want to… »)

| Famille | Cas d'usage | Où |
| --- | --- | --- |
| Set up the tracking of a project | partir de zéro | Getting Started |
| | ajouter une part à un projet existant | formulaire PN Level |
| | créer les activités de plusieurs parts à la fois | Add Parts Activities |
| | créer une étape sans part (Gate A, business case) | Add Project Activity |
| | charger projets et parts depuis un rapport | Import From WATS |
| | enregistrer les suppliers d'une part et leurs quotas | Suppliers... |
| | changer le supplier d'un PN Level dans la grille | colonne fixe du Schedule |
| Keep the calendar | dater une activité | cellule / Select Date... |
| | décaler une ligne entière ou une colonne entière | Update Line / Update All |
| | fermer une activité | Close Activity |
| | changer un champ sur plusieurs lignes | Mass Update... |
| | ajouter une checklist à une activité | Tasks |
| | savoir par quoi commencer ce matin | Agenda |
| | reporter un suivi sans mentir sur la date | Postpone Follow-up |
| | retrouver dans le Schedule la cellule d'une ligne d'Agenda | Show in Schedule |
| | comprendre pourquoi une cellule est rouge | couleurs d'échéance |
| | voir l'état des Milestones ou ce qui manque à un projet | feuille Milestones |
| Work on the budget | saisir un montant sur un mois | Budget (ACTUAL) |
| | saisir une année entière | colonne annuelle (règle historique) |
| | budgéter une part entière plutôt qu'une activité | Add Entry |
| | voir d'où vient le forecast et le changer | Forecast of the Cell / formulaire d'activité |
| | faire approuver une enveloppe | Start Revision → Apply |
| | corriger une baseline déjà approuvée | nouvelle révision |
| | lire une version passée de la baseline | choix de version |
| | comparer approuvé, forecast et actual | Budget Variance |
| | voir où en sont les purchase orders | Commitments |
| | raccourcir une matrice trop longue | Level (repli) |
| Load and file | importer un rapport de PN Levels | Import From WATS |
| | importer une estimation de coûts | Import ECE Estimate |
| | attacher une quote, un formulaire | Attach... |
| | remplacer ou détacher un document | Replace / Detach |
| | régler où les documents sont classés | Document Root... |
| | suivre un ERF, un 5012, un QN | Documents |
| When something goes wrong | comprendre un refus, réparer un classeur, comprendre une règle, vérifier un mot | Q&A, Rules, Glossary |

### 8.3 Ordre de mise en place d'un projet (guide Getting Started)

1. Créer ou ouvrir le classeur de données (Setup), régler la document root.
2. Projects (saisie ou import WATS) → 3. Parts (saisie, **Paste a list...**) → 4. PN Levels (project × part, Substantiation Type) → 5. Suppliers (lignes de sourcing par rôle) → 6. Templates (Milestone Template, Phase Template : assigner puis appliquer → activités et tâches) → 7. ECE (import des coûts estimés) → 8. Dates (lead times par projet, date de départ, calcul) → 9. Ready (bilan).

### 8.4 Routine du PC

- Chaque matin : **Agenda** (Overdue, puis semaines), agir sur les lignes (fermer, dater, commenter, reporter).
- Au fil de l'eau : Schedule (dates, statuts, commentaires, tâches), **Update Line** après un changement de date ou de lead time, Milestones pour l'état des gates.
- À chaque jalon de planification : **Take Schedule Baseline...**, puis **Compare Baselines...** / Gantt **Baseline...**.
- Chaque mois : saisir l'ACTUAL, **Close Month...**, lire la **Monthly variance**, commenter les écarts (**Comment Variance...**), consigner les **Project Events**.
- À chaque changement d'enveloppe : **Start Revision** → taper / **Update Draft from Forecast** → **Apply Revision** (nouvelle version CURRENT, l'ancienne SUPERSEDED) ou **Discard Revision**.
- À la clôture : fermer les activités, puis **Archive Projects...** pour sortir le projet du tracker.

### 8.5 Parcours métier d'une transition (stages, dans l'ordre)

1. **01 - Sourcing Strategy** : stratégie de sourcing jusqu'au handoff à l'équipe de transition (le PC reçoit le projet au handoff) ; Milestone *Initiating* fermé par *Transition project request*.
2. **02 - Project Launch** : Milestones projet *Pre-Gate A*, *Gate A*, *Gate B* (CRAM/CR Approval, NNPO), puis étapes PN Level préparant l'approbation et la commande (CR / CRAM Created, 5012 Approval, End User Statement).
3. **03 - Development** (PN Level) : NRE, DVP Approval, matière, Substantiation Hardware Development, PPAP Interim B, Hardware Promise on dock.
4. **04 - Substantiation** (PN Level) : FAIR, Side by Side, tests, DVPM Approval.
5. **05 - Project Take over** : Contingency Hardware Order, PPAP Interim A, *Gate C Approval* (Milestone Gate C, par PN Level), puis Post-Gate C (SAP Parameters Change, Production PO, PN Completion, Transition Completed, Post-Mortem Meeting, Project Closing).
