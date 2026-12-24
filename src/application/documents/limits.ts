// The two limits of the library (C-IMP-36) — the largest file accepted and the
// extensions refused — changed where the pack keeps them: a setting of the
// workspace when it declares one, else the option of its `documents` feature,
// overridden in the workspace. Either way one gesture, undone like any other.
import { setOption } from '../../domain/config/options';
import { DOCUMENTS_FEATURE, parseExtensions } from '../../domain/documents/options';
import { ok, refused, type Result } from '../../domain/model/records';
import { BLOCKED_SETTING, MAX_SIZE_SETTING, documentOptions, refusalOf, say, type DocumentServices } from './context';

export interface Limits {
  maxFileMb: number;
  /** "exe, bat, …" as typed. */
  blocked: string;
}

/** The limits in force, and whether each can be changed here. */
export function limitsOf(services: DocumentServices): (Limits & { editable: { max: boolean; blocked: boolean } }) | undefined {
  const options = documentOptions(services);
  if (!options) return undefined;
  const raw = services.config.feature<Record<string, unknown>>(DOCUMENTS_FEATURE) ?? {};
  return {
    maxFileMb: options.maxFileMb,
    blocked: options.blockedExtensions.join(', '),
    editable: {
      max: services.settings.def(options.maxSizeSetting ?? MAX_SIZE_SETTING) !== undefined || typeof raw.maxFileMb === 'number',
      blocked: services.settings.def(options.blockedSetting ?? BLOCKED_SETTING) !== undefined || typeof raw.blockedExtensions === 'string',
    },
  };
}

export function setLimits(services: DocumentServices, limits: Limits): Result<void> {
  const options = documentOptions(services);
  const current = limitsOf(services);
  if (!options || !current) return refused(refusalOf(services.i18n, { code: 'DOC_NO_STORAGE' }));
  if (!(limits.maxFileMb > 0)) return refused(refusalOf(services.i18n, { code: 'DOC_LIMIT_SIZE' }));
  const blocked = (parseExtensions(limits.blocked) ?? []).join(', ');
  const maxKey = options.maxSizeSetting ?? MAX_SIZE_SETTING;
  const blockedKey = options.blockedSetting ?? BLOCKED_SETTING;
  const changes: (() => Result<void>)[] = [];
  const option = (key: string, value: number | string) => (): Result<void> => services.config.updateOverrides(
    (draft) => setOption(draft, services.config.delivered().features ?? {}, services.config.pack().features ?? {}, [DOCUMENTS_FEATURE, key], value),
    { label: say(services.i18n, 'documents.gesture.limits') },
  );
  if (current.editable.max && limits.maxFileMb !== current.maxFileMb) {
    changes.push(services.settings.def(maxKey) ? () => services.settings.set(maxKey, limits.maxFileMb) : option('maxFileMb', limits.maxFileMb));
  }
  if (current.editable.blocked && blocked !== current.blocked) {
    changes.push(services.settings.def(blockedKey) ? () => services.settings.set(blockedKey, blocked) : option('blockedExtensions', blocked));
  }
  let outcome: Result<void> = ok(undefined);
  services.store.group({ label: say(services.i18n, 'documents.gesture.limits') }, () => {
    for (const change of changes) {
      outcome = change();
      if (!outcome.ok) return;
    }
  });
  return outcome;
}
