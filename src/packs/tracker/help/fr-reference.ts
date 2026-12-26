// Le guide utilisateur du Tracker, en français : les règles qui surprennent,
// questions et réponses, glossaire, clavier. Mêmes rubriques que
// en-reference.ts.
import type { HelpTexts } from './types';

export const FR_REFERENCE: HelpTexts = {
  rules: {
    title: 'Les règles qui surprennent',
    body: `## Étapes de projet et étapes de pièce

Le **niveau** appartient au type d’activité. Un type *Projet* est une étape de la ligne du projet ; un type *Niveau PN* est une étape de chaque pièce. Une activité n’est jamais les deux, et son niveau est imposé à sa création.

## La date de prochaine échéance est calculée, pas saisie

C’est la tâche ouverte la plus proche de l’activité, sinon la fin de l’activité ; une date passée compte quand même ; sans aucune date elle affiche *Manquant*.

## La date de début suit la fin

Début = date de fin prévue − délai. On ne la fixe jamais seule : taper un début change le délai ou la fin. Une fin tapée seule sur une activité qui avait un début change son délai.

## Fermer une activité ferme ses tâches

Un statut fermant (*Completed*, *Cancelled*) pose *Terminée le* et ferme les tâches encore ouvertes. Une date prévue tapée ensuite rouvre l’activité.

## Un élément supprimé est masqué, pas effacé

Il quitte toutes les vues avec ce qui en dépend ; son numéro ou sa clé reste pris ; **Restaurer les éléments supprimés** ramène le lot. Ce qui est réellement effacé : un projet archivé (il est dans son fichier d’archive), et une rubrique ou une vue que vous retirez vous-même.

## Une valeur hors liste est refusée, jamais remplacée

Tapée, collée ou importée, une valeur qu’une liste fermée ne contient pas est refusée et nommée. La casse, les espaces et les tirets sont pardonnés (\`md cram\` se lit *MD-CRAM*).

## Un jalon informe, il ne bloque rien

Son état est calculé ; aucune saisie n’est refusée parce qu’un jalon est en retard. Le modèle de jalons d’un projet est celui qu’il avait à sa création, jusqu’à ce que vous le changiez.

## La prévision est calculée, les ajustements sont des différences

La prévision n’est jamais stockée à la main : elle est recalculée depuis les activités. Un total que vous tapez est gardé comme la **différence** avec le total calculé, avec sa raison ; quand le total calculé bouge, l’ajustement est *hors cible* et le dit.

## Les totaux ne se saisissent jamais directement

Une ligne de total additionne ce qui est dessous. Taper un nouveau total crée un ajustement, sans jamais changer les lignes du dessous. Un mois qui a des réels ne verrouille rien : la prévision de ce mois reste calculée.

## Un seul niveau par mois

Pour un type de budget, un type d’écriture et un mois, les montants vivent à un seul niveau (projet, catégorie, niveau PN ou activité). C’est ce qui empêche les totaux de compter deux fois.

## Une seule personne écrit à la fois

La première fenêtre écrit ; les autres lisent. L’auteur et la date sont gardés sur les suppressions, les annulations, les ajustements, les corrections et les références.`,
  },
  troubleshooting: {
    title: 'Questions et réponses',
    body: `## Le planning

**Mon projet n’est pas dans le planning des niveaux PN.** Il n’a pas de niveau PN. Créez une pièce, puis le niveau PN.

**Une colonne attendue manque.** Aucune activité de ce type n’existe encore, son étape est masquée, ou le type est inactif. Regardez la vue : *(modifiée)* dit que quelque chose diffère de la vue enregistrée.

**La cellule refuse ce que je tape.** Elle accepte une date (année, mois, jour ; rien avant 2000) ou un statut. En vue Commentaires, Délai ou Coût prévu, elle accepte un texte, un nombre entier de jours ou un montant.

**Je ne peux pas supprimer cette activité.** Un jalon la requiert. Annulez-la avec une justification.

**La création de l’activité est refusée : elle a été supprimée.** Son type reste pris sur cette ligne. Restaurez-la avec **Restaurer les éléments supprimés**.

**Mettre à jour la ligne n’a rien changé sur une ligne.** L’aperçu l’a nommée : une boucle entre prédécesseurs, ou un délai manquant.

## Le Budget

**La cellule n’accepte pas la saisie.** Les lignes de prévision sont calculées ; les lignes de référence ne se saisissent que dans une révision ouverte ; un Budget converti (autre devise d’affichage) est en lecture seule ; les lignes de total ne prennent un total que là où un ajustement est possible. Le refus dit lequel.

**Mon réel est refusé.** Le mois est à venir, ou un montant existe déjà à un autre niveau pour ce mois et ce type de budget, ou le montant n’est pas un nombre au centime.

**Le mois est clos.** Tapez quand même : c’est une correction, elle demande une raison. Ou **Rouvrir le mois...** si c’est le dernier mois clos.

**Une activité est « non comptée ».** Sa devise n’a pas de taux. Donnez-en un dans **Devises...**.

**Un ajustement est hors cible.** Le total calculé a bougé depuis que l’ajustement a été tapé. Ouvrez l’ajustement : gardez la différence, ou retapez le total.

## Les imports

**Une ligne du fichier WATS est refusée.** Le compte rendu nomme la ligne et la valeur : un type de projet ou une décision hors de sa liste, ou une colonne obligatoire laissée vide.

## En général

**Tout est grisé.** L’espace de travail est en lecture seule : une autre fenêtre le tient, ou il a été écrit par une version plus récente. Le bandeau dit lequel.

**J’ai fait une erreur.** Ctrl+Z. L’historique (barre du haut) liste chaque geste et vous ramène à n’importe lequel.

**Je ne trouve pas une commande.** Ctrl+K et tapez son nom, ou Alt+M pour le menu complet.`,
  },
  glossary: {
    title: 'Glossaire',
    body: `| Mot | Sens |
| --- | --- |
| **Activité** (Activity) | une étape du transfert : une colonne d’un planning, au plus une par type et par ligne. Sa clé est projet, pièce et type. |
| **Type d’activité** (Activity Type) | une entrée du catalogue des étapes ; il porte l’étape, le niveau, le délai par défaut et les prédécesseurs. |
| **Réel** (ACTUAL) | le type d’écriture de ce qui a réellement été dépensé. |
| **Ajustement** (Adjustment) | la différence qui amène un total au montant que vous avez tapé, avec sa raison. |
| **Référence du budget** (Baseline) | l’enveloppe approuvée, versionnée : brouillon, courante (CURRENT), remplacée (SUPERSEDED). |
| **Référence du planning** (Schedule Baseline) | un instantané numéroté et immuable des dates et statuts d’un projet. |
| **Type de budget** (Budget Type) | MANAGED ou CAPITAL ; UNKNOWN pour les ajustements d’un projet entier. |
| **Chemin critique** (Critical path) | les activités dont la marge est nulle ou négative. |
| **Étape en cours** (Current Step) | la première étape ouverte d’une ligne, montrée sous la forme *étape - type*. |
| **Espace de travail** (Workspace) | ce que le complément Excel appelait le classeur de données : toutes les données de l’équipe, gardées par cette application. |
| **Catégorie de dépense** (Expense Category) | Substantiation, Quality, Travel Expenses, Tooling, Raw Materials, Engineering, Other ; ADJUSTMENT est réservée. |
| **Prévision** (FORECAST) | le type d’écriture calculé depuis le coût prévu des activités. |
| **Délai** (Lead time) | la durée d’une activité en jours calendaires. |
| **Marge** (Float) | de combien de jours une activité peut glisser sans déplacer la fin de son niveau PN. |
| **Jalon** (Milestone) | une approbation Qualité, calculée depuis les activités qu’elle requiert. |
| **Manquant** (Missing) | une date qui était attendue et n’y est pas. |
| **Modèle de phases** (Phase Template) | une liste d’activités à créer pour un projet et ses niveaux PN. |
| **Niveau PN** (PN Level) | une pièce qui change de fournisseur dans un projet : une ligne du planning des niveaux PN. Autrefois « transition ». |
| **Ligne de projet** (Project row) | la ligne d’un projet dans le planning des projets : elle porte les étapes sans pièce. |
| **Révision** (Revision) | la façon de changer une référence de budget : un brouillon, appliqué comme version suivante. |
| **Ligne d’approvisionnement** (Sourcing line) | un fournisseur d’un niveau PN dans un rôle, *Current* ou *Future*. |
| **Répartition** (Spread) | comment un coût prévu se répartit sur les mois : Début, Fin, Égale, Manuelle. |
| **Étape** (Stage) | un groupe coloré de types d’activité ; les colonnes sont ordonnées par étape. |
| **Statut fermant** (Closing status) | *Completed* ou *Cancelled*. |
| **Type de substantiation** (Substantiation Type) | comment une pièce est justifiée (CR, CRAM, MD-CRAM, QS…) ; il choisit la variante d’un modèle de phases. |
| **Tâche** (Task) | un élément de checklist sous une activité. |`,
  },
  shortcuts: {
    title: 'Clavier et aide',
    body: `| Touche | Effet |
| --- | --- |
| **F1** | ouvre cette aide sur la rubrique de la vue où vous êtes |
| **Ctrl+K** | chercher ou lancer n’importe quelle commande |
| **Alt+M** | toutes les commandes, onglet par onglet |
| **Ctrl+Z** / **Ctrl+Y** | annuler, rétablir |
| **Ctrl+Shift+H** | l’historique |
| **Ctrl+S** | enregistrer une copie de l’espace de travail |
| **Alt+N** | nouveau projet |
| **F2**, **Entrée** | modifier la cellule |
| **Delete** | vider les cellules, ou supprimer ce qu’elles représentent |
| **Shift+F10** | le menu du clic droit |
| **Échap** | fermer le panneau de devant |

La liste complète, avec les raccourcis que vous avez changés, est dans [Raccourcis clavier](cmd:maintenance.keys).

## À propos de cette aide

Cherchez avec la boîte du haut : chaque mot doit être trouvé, accents et casse mis à part. Le **?** à côté des onglets d’un projet ouvre la rubrique de la vue montrée.

Une rubrique se réécrit pour votre équipe (le crayon), dans la langue affichée, et une rubrique à vous s’ajoute (le plus). **Rétablir le texte livré** revient à l’original. Ces changements font partie de l’espace de travail et de son historique.`,
  },
};
