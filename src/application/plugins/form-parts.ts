// What a feature plugs into the generated form of a record (architecture
// § 8 bis C): a "form part" is named by the window of a pack
// (`features.forms[entity].parts`) and gives the form what the fields alone
// cannot say - the entries that follow a field that was just left (three
// dates that depend on each other), the choices of a field, read-only lines
// computed from what is typed, a save that arbitrates between the entries,
// questions asked before it. A "list part" gives a list window its computed
// columns. Opaque to the application: the host is the running interface.
import type { Rec, Refusal, Result } from '../../domain/model/records';
import type { FieldDef } from '../../domain/model/schema';

/** What a part reads of the form: the record edited, the entries as typed, those the form opened with. */
export interface FormPartInput {
  entity: string;
  mode: 'create' | 'edit' | 'view';
  /** The record edited; absent for a new one. */
  record?: Rec;
  /** What the form holds now, by field: text typed, value picked, box checked. */
  draft: Readonly<Record<string, unknown>>;
  /** What the form held when it opened. */
  opening: Readonly<Record<string, unknown>>;
  /** The fields the user typed in since the form opened. */
  typed: ReadonlySet<string>;
}

/** One read-only line of a form: a caption and what it says now. */
export interface FormInfoLine {
  key: string;
  label: string;
  value: string;
  tip?: string;
  /** The line is a remark under the others, without a caption. */
  note?: boolean;
}

export interface FormChoice { value: string; label: string; note?: string; held?: boolean }

export interface FormSave {
  /** The values the form read (all at creation, the changed ones in edit mode). */
  values: Record<string, unknown>;
  /** How the gesture is named in the history. */
  label: string;
}

export interface FormPart<THost> {
  /** The entries to change after `field` was left or picked (a live recalculation); nothing when none follows. */
  fieldLeft?(host: THost, input: FormPartInput, field: string): Record<string, unknown> | undefined;
  /** The choices of a field in place of the generic ones; undefined leaves them. */
  choices?(host: THost, input: FormPartInput, field: FieldDef): FormChoice[] | undefined;
  /** Fields the state of the entries locks now. */
  locked?(host: THost, input: FormPartInput): string[];
  /** The lines of an `info` section that names this part; `keys` is what the section asks of it (the pack says which lines). */
  info?(host: THost, input: FormPartInput, keys?: readonly string[]): FormInfoLine[];
  /** What the entries a new record starts with owe to the preset (the default of the type picked). */
  defaults?(host: THost, input: FormPartInput): Record<string, unknown> | undefined;
  /** Values the form does not read by itself (a field the engine computes, typed here): added to what is saved. */
  values?(host: THost, input: FormPartInput): Record<string, unknown> | undefined;
  /** Questions asked before the save, in order; a No gives the form back as typed. */
  questions?(host: THost, input: FormPartInput, save: FormSave): string[];
  /** Saves in place of the generic use case (one gesture); undefined leaves the save to it. */
  save?(host: THost, input: FormPartInput, save: FormSave): Result<Rec> | undefined;
  /** A refusal known before anything is written (said on the form). */
  problem?(host: THost, input: FormPartInput, save: FormSave): Refusal | undefined;
}

export interface ListPart<THost> {
  /** The text of a computed column (`key`) for one row of a list window. */
  text(host: THost, entity: string, row: Rec, key: string): string;
}
