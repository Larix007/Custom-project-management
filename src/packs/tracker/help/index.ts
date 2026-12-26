// The Tracker user guide, delivered as data of the pack (`features.help`):
// the structure of the user manual of the Tracker v2 (at a glance, getting
// started, use cases, the views, the budget, imports and documents, the
// rules, Q&A, glossary), written for this application, in English and in
// French. Each topic names the views and pages whose "?" opens it. The team
// rewrites any topic in the application; nothing here is read by the engine
// otherwise than as data.
import type { HelpFeature, HelpTopicData } from '../../../domain/help/topics';
import { EN_BUDGET } from './en-budget';
import { EN_REFERENCE } from './en-reference';
import { EN_SETUP } from './en-setup';
import { EN_START } from './en-start';
import { EN_WORK } from './en-work';
import { FR_BUDGET } from './fr-budget';
import { FR_REFERENCE } from './fr-reference';
import { FR_SETUP } from './fr-setup';
import { FR_START } from './fr-start';
import { FR_WORK } from './fr-work';
import type { HelpTexts } from './types';

const EN: HelpTexts = { ...EN_START, ...EN_WORK, ...EN_BUDGET, ...EN_SETUP, ...EN_REFERENCE };
const FR: HelpTexts = { ...FR_START, ...FR_WORK, ...FR_BUDGET, ...FR_SETUP, ...FR_REFERENCE };

type Where = Pick<HelpTopicData, 'views' | 'kinds' | 'pages'> & { keywords?: { en: string; fr: string } };

/** The topics in the order of the guide: [id, section, where its "?" is]. */
const OUTLINE: readonly (readonly [string, string, Where])[] = [
  ['at-a-glance', 'start', { pages: ['projects'], keywords: { en: 'overview summary six views introduction', fr: 'résumé introduction six vues présentation' } }],
  ['excel-changes', 'start', { keywords: { en: 'excel add-in ribbon workbook refresh save macro free area', fr: 'excel complément ruban classeur rafraîchir enregistrer macro zone libre' } }],
  ['getting-started', 'start', { keywords: { en: 'guide wizard first steps demo paste a list', fr: 'guide assistant démarrage démo coller une liste' } }],
  ['use-cases', 'start', { keywords: { en: 'how do I procedure', fr: 'comment faire procédure' } }],
  ['schedule', 'work', { views: ['pnSchedule', 'projectSchedule'], kinds: ['matrix'], keywords: { en: 'matrix grid columns stages views mass update paste delete missing', fr: 'matrice grille colonnes stages vues collage suppression' } }],
  ['schedule-dates', 'work', { keywords: { en: 'update line update all lead time start date dependencies predecessors baseline critical path', fr: 'recalcul lead time date de début dépendances prédécesseurs baseline chemin critique' } }],
  ['activities', 'work', { views: ['activityTree', 'wbs'], kinds: ['tree', 'wbs'], keywords: { en: 'activity task checklist pn level transition suppliers sourcing spread phase template', fr: 'activité tâche checklist pn level transition fournisseurs sourcing répartition phase template' } }],
  ['agenda', 'work', { views: ['agenda'], kinds: ['agenda'], keywords: { en: 'overdue weeks postpone follow-up', fr: 'retard semaines reporter suivi' } }],
  ['gantt', 'work', { views: ['gantt'], kinds: ['gantt'], keywords: { en: 'bars timeline critical path baseline', fr: 'barres axe du temps chemin critique baseline' } }],
  ['milestones', 'work', { views: ['milestones'], kinds: ['checkpoints'], keywords: { en: 'gate approval due soon required closing activity', fr: 'gate approbation bientôt dû requis' } }],
  ['overview', 'work', { views: ['overview', 'dashboard'], kinds: ['dashboard'], pages: ['dashboard'], keywords: { en: 'widgets favourites dashboard', fr: 'widgets favoris tableau de bord' } }],
  ['budget', 'budget', { views: ['budget'], kinds: ['pivot'], keywords: { en: 'actual forecast adjustment close month correction currency spread entry', fr: 'réel prévision ajustement clôture mois correction devise répartition écriture' } }],
  ['budget-baseline', 'budget', { keywords: { en: 'revision draft apply discard compare versions', fr: 'révision brouillon appliquer abandonner comparer versions' } }],
  ['variance', 'budget', { views: ['budgetVariance'], kinds: ['report'], keywords: { en: 'evm earned value bac eac cpi spi purchase orders events alert', fr: 'valeur acquise bac eac cpi spi commandes événements alerte écarts' } }],
  ['imports', 'data', { keywords: { en: 'wats ece excel csv file journal report refused rows', fr: 'wats ece excel csv fichier journal compte rendu lignes refusées' } }],
  ['documents', 'data', { views: ['documents', 'quotes'], kinds: ['documents'], keywords: { en: 'file attach quote document root reference', fr: 'fichier joindre quote devis racine documentaire référence' } }],
  ['reference-data', 'setup', { pages: ['referentials', 'templates'], keywords: { en: 'catalogue activity types stages templates value lists roles currencies parts suppliers employees', fr: 'catalogue types stages modèles listes de valeurs rôles devises pièces fournisseurs employés' } }],
  ['configuration', 'setup', { pages: ['configuration'], keywords: { en: 'entity field form view tab label option language translate workflow profile file', fr: 'entité champ formulaire vue onglet libellé option langue traduire enchaînement profil fichier' } }],
  ['settings-maintenance', 'setup', { pages: ['settings', 'preferences'], keywords: { en: 'settings archive restore deleted verify rebuild log read-only save backup', fr: 'réglages archive restaurer vérifier reconstruire journal lecture seule sauvegarde' } }],
  ['rules', 'reference', { keywords: { en: 'why surprising', fr: 'pourquoi surprenant' } }],
  ['troubleshooting', 'reference', { keywords: { en: 'problem refused error greyed faq', fr: 'problème refusé erreur grisé faq dépannage' } }],
  ['glossary', 'reference', { keywords: { en: 'vocabulary definition word', fr: 'vocabulaire définition mot lexique' } }],
  ['shortcuts', 'reference', { keywords: { en: 'keyboard shortcut keys f1 help', fr: 'clavier raccourci touches f1 aide' } }],
];

const topics: HelpTopicData[] = OUTLINE.map(([id, section, where]) => ({
  id, section, ...where,
  title: { en: EN[id]?.title ?? '', fr: FR[id]?.title ?? '' },
  body: { en: EN[id]?.body ?? '', fr: FR[id]?.body ?? '' },
}));

export const HELP_FEATURE: HelpFeature = {
  title: { en: 'Project Tracker — user guide', fr: 'Project Tracker — guide utilisateur' },
  home: 'at-a-glance',
  sections: [
    { id: 'start', title: { en: 'Start here', fr: 'Pour commencer' } },
    { id: 'work', title: { en: 'Schedule and follow-up', fr: 'Calendrier et suivi' } },
    { id: 'budget', title: { en: 'Budget', fr: 'Budget' } },
    { id: 'data', title: { en: 'Load and file', fr: 'Charger et classer' } },
    { id: 'setup', title: { en: 'Configure and maintain', fr: 'Configurer et entretenir' } },
    { id: 'reference', title: { en: 'Reference', fr: 'Références' } },
  ],
  topics,
};
