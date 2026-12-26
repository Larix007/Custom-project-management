// The services of the kernel as the use cases and the interface see them
// (architecture § 5.2 to § 5.4). A feature never imports another feature: it
// depends on the interfaces declared here and on the ports beside this file.
import type { ConfigPack, WorkspaceOverrides } from '../../domain/model/pack';
import type { ListLookup, SettingReader } from '../../domain/model/reading';
import type { GestureInfo, Refusal, Result } from '../../domain/model/records';
import type { EntityDef, FieldDef, ListDef, SettingDef } from '../../domain/model/schema';
import type { Store } from './store';
import type { Clock, UserProvider } from './system';

/**
 * How the services name their gestures in the history: the text registered
 * under the key in the language of the interface, else the English fallback.
 */
export type GestureNamer = (key: string, fallback: string, params?: Record<string, unknown>) => string;

/** Names every gesture by its English fallback (tests, a service built without an interface). */
export const plainGestureNames: GestureNamer = (_key, fallback) => fallback;

export interface SettingsService extends SettingReader {
  /** The declared definition of a setting, if any. */
  def(key: string): SettingDef | undefined;
  /** Stored value, else the declared default, else `fallback`. */
  get<T = unknown>(key: string, fallback?: T): T;
  getText(key: string, fallback?: string): string;
  getNumber(key: string, fallback?: number): number;
  getBool(key: string, fallback?: boolean): boolean;
  /** Written at once as a gesture of the history (§ 8 bis A); a value equal to the default is stored empty (R-DAT-32). */
  set(key: string, value: unknown): Result<void>;
  reset(key: string): Result<void>;
  /** True when a value is stored (differs from the default). */
  isStored(key: string): boolean;
}

/** The value lists of the workspace, as every feature reads them. */
export type ListService = ListLookup;

export interface ConfigService {
  /** The delivered pack with the workspace overrides applied. */
  pack(): ConfigPack;
  /** The pack as delivered, in the words its user reads (its reference wording unless `setLanguage` said otherwise). */
  delivered(): ConfigPack;
  /** The pack as it was written, in its own language: what a write stores from (list values, seeds), whatever the language of the reader. */
  reference(): ConfigPack;
  /**
   * The language the labels of the pack are read in (§ 8 bis D): a pack that carries the translation of its labels shows it;
   * a text it overrides without translating leaves the place to the text of the engine (`engineHas`). Nothing is stored.
   */
  setLanguage(locale: 'fr' | 'en', engineHas?: (key: string) => boolean): void;
  overrides(): WorkspaceOverrides;
  entity(key: string): EntityDef | undefined;
  field(entity: string, key: string): FieldDef | undefined;
  feature<T = Record<string, unknown>>(name: string): T | undefined;
  /**
   * Applies a change of the overrides, stores it as one gesture and refreshes the schema.
   * A change that returns a refusal writes nothing; `gesture` names it in the history.
   */
  updateOverrides(change: (draft: WorkspaceOverrides) => Refusal | null | void, gesture?: GestureInfo): Result<void>;
  addCustomField(entity: string, field: FieldDef): Result<FieldDef>;
  editCustomField(entity: string, key: string, patch: Partial<Omit<FieldDef, 'key'>>): Result<FieldDef>;
  /** `purge`: the values held by the records are erased too. */
  removeCustomField(entity: string, key: string, opts?: { purge?: boolean }): Result<void>;
  /** A value list created in the application, empty: its values are added like those of any list. */
  addCustomList(label: string): Result<ListDef>;
  /** Removes a list the user created; refused while a field takes its values from it. */
  removeCustomList(id: string): Result<void>;
  subscribe(fn: () => void): () => void;
}

export interface I18n {
  readonly locale: 'fr' | 'en';
  /** Translated text with `{name}` placeholders; `count` selects a plural form. */
  t(key: string, params?: Record<string, unknown>): string;
  has(key: string): boolean;
}

/** The kernel services every feature receives. */
export interface KernelServices {
  store: Store;
  config: ConfigService;
  settings: SettingsService;
  lists: ListService;
  i18n: I18n;
  clock: Clock;
  user: UserProvider;
}

/**
 * Interfaces a feature offers to the others (planning, budget, gates…). Each
 * feature declares its own here so that no feature imports another one
 * (architecture § 3).
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DomainServices {}

export type Services = KernelServices & Partial<DomainServices>;
