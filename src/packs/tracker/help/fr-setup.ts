// Le guide utilisateur du Tracker, en français : imports, documents, données
// de référence, réglages et entretien. Mêmes rubriques que en-setup.ts.
import type { HelpTexts } from './types';

export const FR_SETUP: HelpTexts = {
  imports: {
    title: 'Imports',
    body: `Deux imports chargent des données depuis des fichiers Excel. Tous deux montrent ce qu’ils vont faire avant d’écrire, finissent par un compte rendu, et sont une seule entrée de l’historique.

## Depuis WATS

Le rapport de transition crée et remplit projets, pièces, fournisseurs et niveaux PN. Huit colonnes sont obligatoires ; seize colonnes facultatives sont prises si elles sont là. Quatre options indépendantes :

| Option | Effet |
| --- | --- |
| **Créer les nouveaux enregistrements** | nouveaux projets, pièces, fournisseurs, niveaux PN |
| **Remplir les cases vides** | n’écrase jamais ce que vous avez saisi |
| **Remplacer les valeurs différentes** | le fichier l’emporte |
| **Vider ce que le fichier laisse vide** | seulement les champs effaçables |

Le fournisseur d’un niveau PN existant n’est jamais écrit. Une valeur hors d’une liste fermée est refusée et nommée, jamais remplacée. *TQE Name* affecte le rôle TQE, *Volume (Yearly)* la demande annuelle de la pièce, et les dates Gate A et IPT alimentent les étapes de projet correspondantes.

## Estimation ECE

L’import ECE charge les coûts estimés d’un projet depuis le fichier ECE lui-même, en cinq étapes que l’on peut remonter :

1. **Source** : le fichier et son projet ; un second fichier du même projet **met à jour** un dossier déjà importé ou en ajoute un.
2. **Correspondance des colonnes** : chaque colonne de coût va à un type d’activité. Un nouveau type s’ouvre dans la fiche du catalogue, préremplie depuis la colonne ; le type choisi se modifie de la même façon.
3. **Correspondance des pièces** : les lignes que le fichier nomme autrement que vos pièces.
4. **Étapes du projet** : où vont les coûts sans pièce.
5. **Étape d’import** : ce qui sera ajouté, complété, remplacé ou vidé, puis le compte rendu.

Le **Coût estimé** des activités est recalculé ; le **Coût prévu** suit l’estimation tant que vous ne l’avez pas changé. Dans le guide de démarrage, **Modifier l’ECE...** rouvre un fichier déjà importé, sans le fichier Excel.

## Vos propres imports

[Ouvrez l’import](cmd:imports.open) pour charger un fichier CSV, Excel ou JSON, ou un tableau collé, avec un profil : les colonnes sont rapprochées des champs, et l’aperçu dit ce que chaque ligne fera. **Profils d’import…** crée, duplique et modifie les profils.

## Le compte rendu

Chaque import finit par son journal : ce qui a été créé, modifié et laissé, puis une ligne par valeur refusée, avec sa ligne du fichier et la raison. **Copier** et **Exporter le rapport…** le gardent. Une ligne refusée n’arrête pas les autres ; l’import entier est une seule entrée de l’historique et s’annule en un geste.`,
  },
  documents: {
    title: 'Documents et devis',
    body: `## Les références externes

L’onglet **Documents** liste les documents d’un projet et de ses niveaux PN : un type (ERF, Form 5012, NNPO… 28 sont livrés), un numéro, un statut (*Draft*, *Submitted*, *Approved*, *Rejected*, *Cancelled*), une date d’approbation, un responsable, et au plus un fichier. Un type appartient au projet ou au niveau PN.

## Joindre un fichier

Joignez, remplacez, détachez ou ouvrez le fichier d’un document depuis sa ligne. Les fichiers sont gardés dans la bibliothèque de cet appareil ; la colonne **Doc** dit si un fichier est joint et retrouvé. Certaines extensions (programmes, scripts) ne sont jamais acceptées.

> Note : il n’y a plus de racine des documents à choisir. **Racine des documents...** ouvre la bibliothèque : les fichiers gardés et leurs limites.

## Les devis fournisseur

L’onglet **Devis** liste les devis d’un niveau PN : fournisseur, numéro, dates, prix unitaire, NRE, devise. Un devis est *Valide*, *Expiré* ou *Sans échéance*. Une ligne d’approvisionnement peut désigner le devis d’où vient son prix ; supprimer un devis désigné est refusé.

## Les types de documents

Configuration → Documents → **Types de document...** modifie le catalogue ; **Restaurer les types de document par défaut** ramène les types livrés sans toucher aux vôtres.`,
  },
  'reference-data': {
    title: 'Données de référence',
    body: `Tout ce dont les vues sont faites est une liste modifiable : Accueil → Données, ou les pages **Référentiels** et **Modèles**.

## Les listes

Chaque liste a une recherche, une sélection multiple et **Ajouter / Modifier / Supprimer**. Fournisseurs, employés et rôles ne se suppriment jamais : on les **désactive**. Un élément inactif n’est plus proposé mais reste sur les enregistrements qui le portent. Une pièce ne se supprime pas tant qu’un niveau PN l’utilise.

## Types d’activité

Le catalogue des étapes : 76 types sont livrés, rangés en cinq étapes. Un type a un nom (unique), un **code** formé depuis le nom (*Pilot Run* donne \`PILOT_RUN\` ; un code déjà pris reçoit \`_2\`) qui ne change plus ensuite, une étape, un **niveau** (Projet ou Niveau PN), un délai et un statut par défaut, ses **prédécesseurs** (sans boucle) et des défauts de budget. On les ordonne avec les flèches ; on désactive plutôt que supprimer.

**Changement de niveau** demande quoi faire des activités existantes : *Convertir* (fusionner les activités des niveaux PN en une étape de projet, ou partager une étape de projet entre les niveaux PN, au centime), *Supprimer*, *Laisser*.

## Étapes

Cinq livrées : Sourcing Strategy, Project Launch, Development, Substantiation, Project Take over. Une étape a une couleur, un rang et *Sur les transitions* (montrée sur le planning des niveaux PN). Son identifiant n’est jamais réutilisé.

## Modèles de jalons

Un modèle est une liste de jalons : pour chacun un niveau, des types d’activité requis et une activité de clôture. **Assign To Projects** donne un modèle à plusieurs projets.

## Modèles de phases

Un modèle de phases est une liste d’activités à créer : type, types de substantiation concernés (vide = tous), délai, prédécesseurs, tâches. Le modèle livré **eSync** a des activités de projet communes et trois variantes (CR, CRAM / MD-CRAM, QS). Affecter un modèle à un projet ne crée rien ; **Apply To Project** crée, et seulement ce qui manque.

## Listes de valeurs, rôles, devises

- **Listes de valeurs...** : types de projet, types de substantiation. Une valeur utilisée est désactivée, jamais retirée.
- **Rôles...** et **Affectations de rôles...** : qui tient quel rôle sur un projet ou un niveau PN.
- **Devises...** : un taux par devise vers la devise par défaut, sans historique. USD et CAD sont livrées.

Les entités, les champs, les formulaires, les vues et les libellés eux-mêmes se changent dans [Configuration](help:configuration).`,
  },
  configuration: {
    title: 'Configuration',
    body: `Tout ce dont le tracker est fait se change dans l’application, sur la page **Configuration** (menu de votre profil). Chaque changement est une entrée de l’historique et s’annule comme les autres. Une mise à jour de l’application n’écrase jamais ce que votre équipe a modifié.

## Les onglets

| Onglet | On y change |
| --- | --- |
| **Listes de valeurs** | les valeurs proposées, leur couleur, leur rôle, et ce que chacune peut devenir |
| **Entités** | ce que l’espace conserve : ajouter une entité à vous, en renommer une |
| **Champs personnalisés** | les champs ajoutés à une entité |
| **Formulaires** | l’ordre et les groupes des champs d’un formulaire |
| **Vues et onglets** | les onglets d’un projet et les vues de l’espace de travail |
| **Libellés** | tout mot de l’interface |
| **Options** | les options de chaque fonction : seuils, choix, listes |
| **Fichier de configuration** | l’ensemble, écrit dans un fichier ou repris d’un fichier |

## Ajouter une entité

Donnez son nom, son pluriel, le nom de son champ titre et, au besoin, ce dont elle **dépend**. L’entité reçoit sa table ; sous les projets, elle reçoit aussi son onglet, sur la même grille que les autres listes. Ajoutez-lui des champs dans **Champs personnalisés** : ils sont alors dans son formulaire, sa grille et ses imports. Une entité désignée par une autre ne se retire pas ; celle qui contient des fiches demande d’abord, et Annuler la ramène avec elles.

## Ajouter ou ranger une vue

Choisissez où elle va, sa sorte (une grille, un diagramme de Gantt, un agenda…) et ce qu’elle montre. Les vues se renomment dans la table, se déplacent, se retirent ; une vue livrée retirée ou modifiée revient telle que livrée en un clic.

## Ce qu’un statut peut devenir

Dans une liste de valeurs, **Peut devenir** dit quelles valeurs peuvent suivre chacune. La règle vaut partout où la valeur s’écrit : formulaire, grille, collage, import. Rien de coché veut dire toute valeur.

## Les options

Chaque option a son nom, son aide et ses bornes ; une valeur hors des bornes est refusée avec la raison. Le câblage du pack est masqué tant que vous ne le demandez pas.

## Les grilles des réglages

Les tableaux de ces pages sont la grille des autres vues : trier, filtrer, copier, coller un bloc, ranger les colonnes.

## Vos choix

**Préférences** porte ce qui est à vous : langue, thème, formats, raccourcis, ordre des onglets. La langue change aussi les noms du tracker (vues, champs, commandes) ; les noms donnés par votre équipe ne sont jamais traduits. Un profil se duplique, s’exporte dans un fichier et s’importe sur un autre poste.`,
  },
  'settings-maintenance': {
    title: 'Réglages et entretien',
    body: `## Réglages

Configuration → Réglages → **Réglages...** porte les réglages du tracker (seuils d’alerte, devise par défaut, semaines de l’Agenda…) ; **Couleurs du planning...** la couleur d’en-tête de chaque famille de colonnes fixes. Vos choix personnels (langue, thème, format de date, raccourcis) sont dans **Préférences**.

## Enregistrement et copies

Chaque changement est enregistré quand vous le faites. **Ctrl+S** écrit une copie de tout l’espace de travail dans un fichier ; un point de restauration par jour est gardé automatiquement. Ouvrez l’historique (barre du haut) pour annuler, rétablir ou revenir à un état antérieur.

## Éléments supprimés

**Restaurer les éléments supprimés...** liste ce qui a été supprimé, par lot : restaurer un projet ramène ses niveaux PN, activités et tâches supprimés avec lui. Une restauration est refusée quand le numéro a été repris.

## Archive

**Archiver des projets...** écrit les projets clos dans un fichier d’archive et les retire de l’espace de travail ; **Importer une archive...** en ramène un avec ses identifiants. Le fichier est vérifié avant que quoi que ce soit ne soit effacé.

## Entretien

- [Vérifier l’installation](cmd:maintenance.verify) contrôle les tables, les clés et les références, et propose de réparer.
- **Reconstruire le classeur** rejoue les mises à jour livrées et recalcule ce qui est dérivé.
- **Ouvrir le journal** montre le journal d’activité ; **À propos** la version.
- **Réinitialiser les données du classeur...** vide les tables de travail après un point de restauration.

## Mises à jour des données livrées

Quand une version plus récente livre de nouvelles données par défaut (types, modèles, listes), elle ajoute une seule fois ce qui manque et ne change jamais ce que votre équipe a modifié.

## Lecture seule

Une seconde fenêtre sur le même espace de travail, ou un espace écrit par une version plus récente, s’ouvre en lecture seule : un bandeau dit pourquoi, et chaque commande qui écrit est grisée avec la raison.`,
  },
};
