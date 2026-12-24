// The refusals of the breakdown: a code, the English sentence the kernel
// keeps, and what it names. The interface says them in its language
// (`refusal.<code>`), a pack may word them its own way.
import type { Refusal } from '../model/records';
import { fillTemplate } from '../util/text';

const MESSAGES = {
  OUTLINE_NONE: 'This workspace has no work items to break down.',
  OUTLINE_FLAT: 'The {item} list is a flat checklist: it has no deeper level.',
  OUTLINE_NOTHING: 'Select at least one row to move.',
  OUTLINE_NOT_MOVABLE: "'{title}' is placed by the configuration and cannot be moved here.",
  OUTLINE_INDENT_FIRST: "'{title}' has no row above it at the same level to become its parent.",
  OUTLINE_OUTDENT_TOP: "'{title}' is already at the top level.",
  OUTLINE_INTO_SELF: "'{title}' cannot be moved under itself.",
  OUTLINE_TOO_DEEP: 'The {item} list goes {max} level(s) deep at most.',
  OUTLINE_GROUP_FIXED: "The {group} of '{title}' comes from its type: change the type to move it.",
  OUTLINE_NO_ORDER: 'The {item} list keeps its own order: rows cannot be reordered by hand.',
  OUTLINE_TARGET: 'Nothing can be dropped here.',
  OUTLINE_DEP_UNKNOWN: "No row has the code '{code}'.",
  OUTLINE_DEP_SELF: "'{title}' cannot depend on itself.",
  OUTLINE_DEP_FAMILY: "'{title}' cannot depend on '{other}': one contains the other.",
  OUTLINE_DEP_LOOP: "'{title}' cannot depend on '{other}': '{other}' already depends on it.",
  OUTLINE_DEP_KIND: "'{other}' ({code}) is not a {item}: a dependency links two of them.",
  OUTLINE_SCHEME_STYLE: 'Choose a numbering style for at least one level.',
  OUTLINE_SCHEME_SEPARATOR: 'The separator is 1 to {max} characters that are neither letters, digits, blanks, commas nor semicolons.',
  OUTLINE_SCHEME_PREFIX: 'The prefix is at most {max} characters, without blanks, commas or semicolons.',
  OUTLINE_SCHEME_PAD: 'The number of digits is 1 to {max}.',
  OUTLINE_SCHEME_START: 'The numbering starts at 0 or at 1.',
  OUTLINE_BULK_FIELD: 'Choose the field to change.',
  OUTLINE_NO_FIELD: "'{column}' does not apply to '{title}'.",
  OUTLINE_COMPUTED: "'{column}' of '{title}' is computed from its breakdown: change the rows below it.",
} as const;

export type OutlineCode = keyof typeof MESSAGES;
export type OutlineRefusal = Refusal & { code: OutlineCode };

export function outlineRefusal(code: OutlineCode, params: Record<string, unknown> = {}, extra: Omit<Refusal, 'code' | 'message' | 'params'> = {}): OutlineRefusal {
  return { code, message: fillTemplate(MESSAGES[code], params), params, ...extra };
}

export const OUTLINE_MESSAGES: Readonly<Record<OutlineCode, string>> = MESSAGES;
