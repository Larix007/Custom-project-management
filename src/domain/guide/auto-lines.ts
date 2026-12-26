// The lines a step of the guide creates by itself when it opens (R-CFG-40,
// Dom_GuideLevels.AutoProjectKey and AutoPartKeys): the subjects just typed
// become lines of the only project they can belong to, once.

/** The key of a line the guide gave, or tried to give: it is not created again when the user removes it. */
export const pairKey = (parentId: string, subjectId: string): string => `${parentId}|${subjectId}`;

/** The only parent created since the guide opened; without one, the only living parent; '' otherwise: nothing is automatic. */
export function autoParent(living: readonly string[], isNew: (id: string) => boolean): string {
  const fresh = living.filter(isNew);
  if (fresh.length === 1) return fresh[0]!;
  return fresh.length === 0 && living.length === 1 ? living[0]! : '';
}

/** The new subjects no line uses yet, those already given one in this opening of the guide aside. */
export function autoSubjects(free: readonly string[], isNew: (id: string) => boolean, parentId: string, tried: readonly string[]): string[] {
  return free.filter((id) => isNew(id) && !tried.includes(pairKey(parentId, id)));
}
