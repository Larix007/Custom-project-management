// The options of the planning feature as the configuration screen edits
// them (architecture § 8 bis D): the calendar, the modes offered, the limits of the calculation and of a baseline.
// Types, bounds, choices, a name and a help text in both languages. What is
// not declared here is still edited by its shape. Pure data.
import { both, choices, type FeatureOptions } from '../config/option-schema';

export const PLANNING_OPTION_SCHEMA: FeatureOptions = {
  specs: {
    'calendar.mode': { type: 'choice', choices: choices(['calendar', 'Calendar days', 'Jours calendaires'], ['working', 'Working days', 'Jours ouvrés']), label: both('Days a lead time counts', 'Jours comptés par un délai') },
    'calendar.week': { type: 'items', minItems: 1, maxItems: 7, unique: true, label: both('Working days of the week', 'Jours ouvrés de la semaine'), help: both('The days worked: 1 for Monday to 7 for Sunday.', 'Les jours travaillés : 1 pour lundi à 7 pour dimanche.') },
    'calendar.week.*': { type: 'number', integer: true, min: 1, max: 7, label: both('Day of the week', 'Jour de la semaine') },
    'calendar.holidays': { type: 'items', unique: true, label: both('Holidays', 'Jours fériés'), help: both('Dates written YYYY-MM-DD.', 'Dates écrites AAAA-MM-JJ.') },
    modes: { type: 'items', minItems: 1, unique: true, label: both('Calculation modes offered', 'Modes de calcul proposés'), help: both('In the order of the menus.', 'Dans l’ordre des menus.') },
    'modes.*': { type: 'choice', choices: choices(['selected', 'From the selected date', 'Depuis la date sélectionnée'], ['first', 'From the first date', 'Depuis la première date'], ['last', 'From the last date', 'Depuis la dernière date'], ['forward', 'Forward only', 'Vers l’avant seulement']), label: both('Mode', 'Mode') },
    maxPasses: { type: 'number', integer: true, min: 1, max: 100, label: both('Passes of the calculation', 'Passes du calcul'), help: both('How many times the dates are propagated before a loop is reported.', 'Combien de fois les dates sont propagées avant qu’une boucle soit signalée.') },
    criticalFloat: { type: 'number', integer: true, min: 0, max: 365, label: both('Float of the critical path (days)', 'Marge du chemin critique (jours)') },
    emptyLeadTime: { type: 'number', integer: true, min: 0, max: 3650, label: both('Lead time of an item without one (days)', 'Délai d’un élément qui n’en a pas (jours)') },
    'baselines.maxName': { type: 'number', integer: true, min: 10, max: 255, label: both('Longest name of a baseline', 'Nom de référence le plus long') },
    'baselines.maxApprover': { type: 'number', integer: true, min: 10, max: 255, label: both('Longest name of an approver', 'Nom d’approbateur le plus long') },
    'baselines.maxReason': { type: 'number', integer: true, min: 10, max: 32767, label: both('Longest reason of a baseline', 'Motif de référence le plus long') },
    'baselines.required': { type: 'items', unique: true, label: both('Required when a baseline is taken', 'Obligatoire à la prise d’une référence') },
    'baselines.required.*': { type: 'choice', choices: choices(['name', 'Name', 'Nom'], ['reason', 'Reason', 'Motif'], ['approvedBy', 'Approver', 'Approbateur']), label: both('Field', 'Champ') },
    'gantt.nearDays': { type: 'number', integer: true, min: 0, max: 365, label: both('Near-critical within (days)', 'Presque critique à moins de (jours)') },
  },
};
