// The profile of a user: a name, initials and a colour (architecture
// § 8 bis D). Pure rules; what is personal is stored under the id of a profile.
import { refusal, type Rec, type Refusal } from '../model/records';

export interface Profile {
  id: string;
  name: string;
  initials: string;
  color: string;
}

export const PROFILE_NAME_MAX = 60;
/** Colours offered for a profile: readable under white initials. */
export const PROFILE_COLORS: readonly string[] = ['#3D5AFE', '#00897B', '#C2185B', '#EF6C00', '#6D4C41', '#5E35B1', '#2E7D32', '#455A64'];

/** "AM" from "Alex Martin", "MO" from "Moi": two signs at most, upper case. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/[\s\-_.]+/).filter((word) => word.length > 0);
  if (words.length === 0) return '?';
  const signs = words.length === 1 ? Array.from(words[0]!).slice(0, 2) : [Array.from(words[0]!)[0]!, Array.from(words[words.length - 1]!)[0]!];
  return signs.join('').toUpperCase();
}

/** The colour a name gets until one is picked: always the same for the same name. */
export function colorOf(name: string): string {
  let sum = 0;
  for (const sign of name.trim().toLowerCase()) sum = (sum * 31 + sign.codePointAt(0)!) % 9973;
  return PROFILE_COLORS[sum % PROFILE_COLORS.length]!;
}

export function profileOf(rec: Rec): Profile {
  const name = String(rec.name ?? '');
  return {
    id: rec.id, name,
    initials: typeof rec.initials === 'string' && rec.initials.trim().length > 0 ? rec.initials.trim() : initialsOf(name),
    color: typeof rec.color === 'string' && rec.color.length > 0 ? rec.color : colorOf(name),
  };
}

/** Null when a profile may take this name: required, 60 characters at most, unique whatever the case. */
export function profileNameProblem(name: string, others: readonly Profile[], exceptId?: string): Refusal | null {
  const wanted = name.trim().toLowerCase();
  if (wanted.length === 0) return refusal('PROFILE_NO_NAME', 'A profile needs a name.');
  if (name.trim().length > PROFILE_NAME_MAX) return refusal('PROFILE_NAME_LONG', `A name has ${PROFILE_NAME_MAX} characters at most.`, { params: { max: PROFILE_NAME_MAX } });
  if (others.some((profile) => profile.id !== exceptId && profile.name.trim().toLowerCase() === wanted)) {
    return refusal('PROFILE_NAME_TAKEN', `A profile is already named '${name.trim()}'.`, { params: { name: name.trim() } });
  }
  return null;
}

/** Initials as stored: three signs at most, upper case; empty reads as those of the name. */
export function cleanInitials(initials: string | undefined, name: string): string {
  const typed = Array.from((initials ?? '').trim()).slice(0, 3).join('').toUpperCase();
  return typed.length > 0 ? typed : initialsOf(name);
}
