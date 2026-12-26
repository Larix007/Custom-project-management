// The sentences of an application of a template in both languages of the
// engine: the English ones are the templates of the domain, a pack words them
// its own way.
import { TEMPLATE_APPLY_TEXTS } from '../../domain/work/template-texts';

export const TEMPLATE_REPORT_TEXTS: Record<'en' | 'fr', Record<string, string>> = {
  en: TEMPLATE_APPLY_TEXTS,
  fr: {
    'work.template.gesture': 'Appliquer {template}',
    'work.template.applied': 'Modèle « {template} » appliqué à {target}.',
    'work.template.nothing': "Rien ne manquait : aucun élément ni sous-élément n'a été créé.",
    'work.template.created': '{count} {count|élément créé|éléments créés}, avec {subItems} sous-élément(s).',
    'work.template.waiting': '{count} {count|élément|éléments} {line} {count|sera créé|seront créés} avec chaque nouvelle ligne {line}.',
    'work.template.left': 'Les éléments existants sont laissés tels quels.',
    'work.template.createdHeading': 'Créés :',
    'work.template.skippedHeading': 'Écartés ou ajustés :',
    'work.template.more': '... et {count} de plus.',
    'work.template.unknownType': '{type} : absent du catalogue.',
    'work.template.inactiveType': '{name} ({type}) : inactif dans le catalogue.',
    'work.template.ownRefused': '{item} : créé avec les prédécesseurs de son type ; ceux du modèle ont été refusés ({reason})',
    'work.template.ownSelf': '{type} ne peut pas être son propre prédécesseur',
    'work.template.ownUnknown': "le prédécesseur {type} n'est pas un type du catalogue",
    'work.template.loop': 'ils feraient une boucle : {path}',
    'work.template.loopIn': '{loop}, dans {line}',
    'work.template.untyped': "{line} : {field} vide, donc {count} {count|élément|éléments} du modèle {count|réservé|réservés} à des valeurs ({values}) en {count|attend|attendent} une. Remplissez {field} ({level}), puis appliquez de nouveau le modèle.",
    'work.template.reserved': '{count} {count|élément|éléments} {line} {count|est réservé|sont réservés} à des valeurs ({values}) : chaque nouvelle ligne {line} reçoit ceux de la sienne.',
    'work.template.lineDone': '{line} : {items} éléments et {subItems} sous-éléments du modèle « {template} ».',
    'work.template.lineWaits': '{count} {count|élément|éléments} de « {template} » {count|attend|attendent} une valeur de {field}.',
    'work.template.linesDone': 'Éléments du modèle du projet ajoutés à {count} nouvelles lignes.',
    'work.template.linesUntyped': "Éléments du modèle du projet ajoutés aux nouvelles lignes ; {count} sans {field} n'ont reçu que les éléments communs.",
    'work.template.gone': "le modèle « {template} » du projet n'existe plus ; aucun élément n'en a été créé.",
    'work.template.lineProblems': "Le modèle du projet n'a pas pu tout donner aux nouvelles lignes :",
  },
};
