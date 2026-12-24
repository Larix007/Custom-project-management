// The documents of the workspace: the options of the pack as the workspace
// changed them, the limits kept as settings, and how a problem of the rules
// becomes a refusal worded by the pack or by the engine.
import { DOCUMENTS_FEATURE, parseExtensions, readDocumentOptions, type DocumentOptions } from '../../domain/documents/options';
import type { Problem } from '../../domain/documents/references';
import type { Refusal } from '../../domain/model/records';
import { fillTemplate } from '../../domain/util/text';
import type { I18n, KernelServices } from '../ports/services';
import { DOCUMENT_TEXTS } from './texts';

export type DocumentServices = Pick<KernelServices, 'store' | 'config' | 'settings' | 'lists' | 'clock' | 'user' | 'i18n'>;

/** C-IMP-36: the settings that keep the limits when the pack names none. */
export const MAX_SIZE_SETTING = 'documents.maxFileMb';
export const BLOCKED_SETTING = 'documents.blockedExtensions';

export function documentOptions(services: Pick<KernelServices, 'config' | 'settings'>): DocumentOptions | undefined {
  const options = readDocumentOptions(services.config.feature<unknown>(DOCUMENTS_FEATURE));
  if (!options) return undefined;
  const max = services.settings.getNumber(options.maxSizeSetting ?? MAX_SIZE_SETTING, options.maxFileMb);
  const blocked = parseExtensions(services.settings.get<unknown>(options.blockedSetting ?? BLOCKED_SETTING));
  return { ...options, maxFileMb: max > 0 ? max : options.maxFileMb, blockedExtensions: blocked ?? options.blockedExtensions };
}

/** A text of the documents: the pack's own wording, else the engine's in the language of the workspace. */
export function say(i18n: I18n, key: string, params: Record<string, unknown> = {}): string {
  if (i18n.has(key)) return i18n.t(key, params);
  let template: string | undefined;
  if (typeof params.count === 'number') {
    const form = params.count === 1 || (i18n.locale === 'fr' && params.count === 0) ? 'one' : 'other';
    template = DOCUMENT_TEXTS[i18n.locale][`${key}_${form}`] ?? DOCUMENT_TEXTS.en[`${key}_${form}`];
  }
  template ??= DOCUMENT_TEXTS[i18n.locale][key] ?? DOCUMENT_TEXTS.en[key];
  return template === undefined ? key : fillTemplate(template, params);
}

/** The refusal of a problem: its code, its parameters and its message (the variant of the code when one is worded). */
export function refusalOf(i18n: I18n, problem: Problem, extra: Omit<Refusal, 'code' | 'message' | 'params'> = {}): Refusal {
  const params = problem.params ?? {};
  const variant = `refusal.${problem.code}.${String(params.variant ?? '')}`;
  const key = params.variant !== undefined && i18n.has(variant) ? variant : `refusal.${problem.code}`;
  return { code: problem.code, message: say(i18n, key, params), params, ...extra };
}

/** The word of the messages for a holder: "document", "quote". */
export const nounOf = (i18n: I18n, noun: string): string => say(i18n, `documents.noun.${noun}`);
