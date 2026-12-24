// A profile as the form of the application shows it: one table, its columns
// and what each feeds. A profile that writes several records per row is
// edited as a whole (its JSON); both ways end in the same check (F-IMP-02).
import type { ColumnRead, ImportChoices, ImportProfileSpec } from '../../domain/imports';

export interface FormColumn {
  key: string;
  label: string;
  /** Other accepted headers, separated by ";". */
  synonyms: string;
  field: string;
  isKey: boolean;
  required: boolean;
  clearable: boolean;
  read: ColumnRead;
}

export interface ProfileForm {
  id: string;
  label: string;
  description: string;
  entity: string;
  columns: FormColumn[];
  choices: ImportChoices;
}

export const EMPTY_FORM: ProfileForm = {
  id: '', label: '', description: '', entity: '', columns: [], choices: { create: true, fill: true, replace: false, clear: false },
};

/** The form of a profile that writes one record per row from its columns alone; null for any other profile. */
export function formOf(profile: ImportProfileSpec): ProfileForm | null {
  const target = profile.targets[0];
  if (!target || profile.targets.length !== 1 || profile.matrix || target.match.some((part) => part.column === undefined)) return null;
  if (target.held || target.createWith || target.fillsAs || target.constants || target.createNeeds) return null;
  const columns = profile.columns.map((column): FormColumn => {
    const part = target.match.find((candidate) => candidate.column === column.key);
    const field = target.fields.find((candidate) => candidate.column === column.key);
    return {
      key: column.key, label: column.label, synonyms: (column.headers ?? []).join('; '), field: part?.field ?? field?.field ?? '',
      isKey: part !== undefined, required: column.required === true, clearable: field?.clearable === true, read: column.read ?? 'entry',
    };
  });
  return {
    id: profile.id, label: profile.label, description: profile.description ?? '', entity: target.entity, columns,
    choices: { create: true, fill: true, replace: false, clear: false, ...profile.choices },
  };
}

const slug = (text: string): string => text.trim().toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The profile a form describes; `entityLabel` names its record in the report. */
export function profileOf(form: ProfileForm, entityLabel: string, base?: ImportProfileSpec): ImportProfileSpec {
  const columns = form.columns.filter((column) => column.label.trim() !== '').map((column, index) => ({ ...column, key: column.key || slug(column.label) || `column${index + 1}` }));
  return {
    ...base,
    id: form.id.trim() || slug(form.label),
    label: form.label.trim(),
    description: form.description.trim() || undefined,
    columns: columns.map((column) => ({
      key: column.key, label: column.label.trim(),
      headers: column.synonyms.split(';').map((header) => header.trim()).filter((header) => header !== ''),
      required: column.required || undefined, read: column.read === 'entry' ? undefined : column.read,
    })),
    targets: [{
      key: 'record', entity: form.entity, label: entityLabel,
      match: columns.filter((column) => column.isKey && column.field !== '').map((column) => ({ field: column.field, column: column.key })),
      fields: columns.filter((column) => !column.isKey && column.field !== '').map((column) => ({ field: column.field, column: column.key, clearable: column.clearable || undefined })),
      required: true,
    }],
    choices: form.choices,
  };
}

/** A profile read from the JSON the user typed; the problem as a text otherwise. */
export function parseProfile(text: string): ImportProfileSpec | string {
  let data: unknown;
  try { data = JSON.parse(text); } catch (error) { return error instanceof Error ? error.message : String(error); }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return 'object';
  const candidate = data as Partial<ImportProfileSpec>;
  if (typeof candidate.id !== 'string' || typeof candidate.label !== 'string') return 'id, label';
  if (!Array.isArray(candidate.columns) || !Array.isArray(candidate.targets)) return 'columns, targets';
  for (const column of candidate.columns) if (typeof column?.key !== 'string' || typeof column.label !== 'string') return 'columns[].key, columns[].label';
  for (const target of candidate.targets) {
    if (typeof target?.key !== 'string' || typeof target.entity !== 'string' || typeof target.label !== 'string' || !Array.isArray(target.match) || !Array.isArray(target.fields)) return 'targets[].key, entity, label, match, fields';
  }
  return candidate as ImportProfileSpec;
}
