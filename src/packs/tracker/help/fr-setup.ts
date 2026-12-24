// Le guide utilisateur du Tracker, en français : imports, documents, données
// de référence, réglages et entretien. Mêmes rubriques que en-setup.ts.
import type { HelpTexts } from './types';

export const FR_SETUP: HelpTexts = {
  imports: {
    title: 'Imports',
    body: `Deux imports chargent des données depuis des fichiers Excel. Tous deux montrent ce qu’ils vont faire avant d’écrire, écrivent tout ou rien, finissent par un compte rendu que l’on peut copier, et sont une seule entrée de l’historique.

## From WATS

Le rapport de transition crée et remplit projets, pièces, fournisseurs et PN Levels. Huit colonnes sont obligatoires ; seize colonnes facultatives sont prises si elles sont là. Quatre options indépendantes :

| Option | Effet |
| --- | --- |
| **Create the records missing from the workbook** | nouveaux projets, pièces, fournisseurs, PN Levels |
| **Fill the blank fields with the file values** | n’écrase jamais ce que vous avez saisi |
| **Replace existing values with the file values** | le fichier l’emporte |
| **Clear the fields the file leaves blank** | seulement les champs effaçables |

Le fournisseur d’un PN Level existant n’est jamais écrit. Une valeur hors d’une liste fermée est refusée et nommée, jamais remplacée. *TQE Name* affecte le rôle TQE, *Volume (Yearly)* la demande annuelle de la pièce, et les dates Gate A et IPT alimentent les étapes de projet correspondantes.

## ECE Estimate

L’import ECE charge des coûts estimés : chaque colonne de coût est rattachée à un type d’activité, chaque ligne à une pièce, et l’**Estimated Cost** des activités est recalculé. Le **Forecasted Cost** suit l’estimation tant que vous ne l’avez pas changé.

> Note : dans cette version, l’import ECE lit un fichier à plat de lignes d’estimation (profil *From ECE*). L’assistant en cinq étapes qui lit directement la mise en page de la feuille ECE n’est pas encore disponible.

## Vos propres imports

[Ouvrez l’import](cmd:imports.open) pour charger un fichier CSV ou Excel avec un profil : les colonnes sont rapprochées des champs, le rapprochement est mémorisé, et les profils se modifient dans l’application.`,
  },
  documents: {
    title: 'Documents et quotes',
    body: `## Les références externes

L’onglet **Documents** liste les documents d’un projet et de ses PN Levels : un type (ERF, Form 5012, NNPO… 28 sont livrés), un numéro, un statut (*Draft*, *Submitted*, *Approved*, *Rejected*, *Cancelled*), une date d’approbation, un responsable, et au plus un fichier. Un type appartient au projet ou au PN Level.

## Joindre un fichier

Joignez, remplacez, détachez ou ouvrez le fichier d’un document depuis sa ligne. Les fichiers sont gardés dans la bibliothèque de cet appareil ; la colonne **Doc** dit si un fichier est joint et retrouvé. Certaines extensions (programmes, scripts) ne sont jamais acceptées.

> Note : il n’y a plus de Document Root à choisir. **Document Root...** ouvre la bibliothèque : les fichiers gardés et leurs limites.

## Les quotes fournisseur

L’onglet **Quotes** liste les quotes d’un PN Level : fournisseur, numéro, dates, prix unitaire, NRE, devise. Une quote est *Valid*, *Expired* ou *No expiry*. Une ligne de sourcing peut désigner la quote d’où vient son prix ; supprimer une quote désignée est refusé.

## Les types de documents

Setup → Documents → **Document Types...** modifie le catalogue ; **Restore Default Document Types** ramène les types livrés sans toucher aux vôtres.`,
  },
  'reference-data': {
    title: 'Données de référence',
    body: `Tout ce dont les vues sont faites est une liste modifiable : Home → Data, ou les pages **Référentiels** et **Templates**.

## Les listes

Chaque liste a une recherche, une sélection multiple et **Add / Edit / Delete**. Fournisseurs, employés et rôles ne se suppriment jamais : on les **désactive**. Un élément inactif n’est plus proposé mais reste sur les enregistrements qui le portent. Une pièce ne se supprime pas tant qu’un PN Level l’utilise.

## Activity Types

Le catalogue des étapes : 76 sont livrées en cinq stages. Un type a un nom (unique), un **code** formé depuis le nom (*Pilot Run* donne \`PILOT_RUN\` ; un code déjà pris reçoit \`_2\`) qui ne change plus ensuite, un stage, un **niveau** (Project ou PN Level), un lead time et un statut par défaut, ses **prédécesseurs** (sans boucle) et des défauts de budget. On les ordonne avec les flèches ; on désactive plutôt que supprimer.

**Change of level** demande quoi faire des activités existantes : *Convert* (fusionner les activités des PN Levels en une étape de projet, ou partager une étape de projet entre les PN Levels, au centime), *Delete*, *Leave*.

## Stages

Cinq livrés : Sourcing Strategy, Project Launch, Development, Substantiation, Project Take over. Un stage a une couleur, un rang et *On Transitions* (montré sur le PN Level Schedule). Son identifiant n’est jamais réutilisé.

## Milestone Templates

Un template est une liste de Milestones : pour chacun un niveau, des types d’activité requis et une Closing Activity. **Assign To Projects** donne un template à plusieurs projets.

## Phase Templates

Un Phase Template est une liste d’activités à créer : type, Substantiation Types concernés (vide = tous), lead time, prédécesseurs, tâches. Le template livré **eSync** a des activités de projet communes et trois variantes (CR, CRAM / MD-CRAM, QS). Affecter un template à un projet ne crée rien ; **Apply To Project** crée, et seulement ce qui manque.

## Listes de valeurs, rôles, devises

- **Value Lists...** : Project Types, Substantiation Types. Une valeur utilisée est désactivée, jamais retirée.
- **Roles...** et **Role Assignments...** : qui tient quel rôle sur un projet ou un PN Level.
- **Currencies...** : un taux par devise vers la devise par défaut, sans historique. USD et CAD sont livrées.

Les champs, formulaires, listes et libellés eux-mêmes se changent dans **Configuration**.`,
  },
  'settings-maintenance': {
    title: 'Réglages et entretien',
    body: `## Réglages

Setup → Settings → **Settings...** porte les réglages du tracker (seuils d’alerte, devise par défaut, semaines de l’Agenda…) ; **Schedule Colors...** la couleur d’en-tête de chaque famille de colonnes fixes. Vos choix personnels (langue, thème, format de date, raccourcis) sont dans **Préférences**.

## Enregistrement et copies

Chaque changement est enregistré quand vous le faites. **Ctrl+S** écrit une copie de tout l’espace de travail dans un fichier ; un point de restauration par jour est gardé automatiquement. Ouvrez l’historique (barre du haut) pour annuler, rétablir ou revenir à un état antérieur.

## Éléments supprimés

**Restore Deleted...** liste ce qui a été supprimé, par lot : restaurer un projet ramène ses PN Levels, activités et tâches supprimés avec lui. Une restauration est refusée quand le numéro a été repris.

## Archive

**Archive Projects...** écrit les projets clos dans un fichier d’archive et les retire de l’espace de travail ; **Import Archive...** en ramène un avec ses identifiants. Le fichier est vérifié avant que quoi que ce soit ne soit effacé.

## Entretien

- [Verify Installation](cmd:maintenance.verify) contrôle les tables, les clés et les références, et propose de réparer.
- **Rebuild Workbook** rejoue les mises à jour livrées et recalcule ce qui est dérivé.
- **Open Log** montre le journal d’activité ; **About** la version.
- **Reset Workbook Data...** vide les tables de travail après un point de restauration.

## Mises à jour des données livrées

Quand une version plus récente livre de nouvelles données par défaut (types, templates, listes), elle ajoute une seule fois ce qui manque et ne change jamais ce que votre équipe a modifié.

## Lecture seule

Une seconde fenêtre sur le même espace de travail, ou un espace écrit par une version plus récente, s’ouvre en lecture seule : un bandeau dit pourquoi, et chaque commande qui écrit est grisée avec la raison.`,
  },
};
