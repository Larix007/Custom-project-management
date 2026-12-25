// Store rules of the people of a project: the scope of a role, the level of
// an assignment, the primary holder of a role on a line (kept by itself), the
// name and the e-mail of a person.
import type { Rec } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { StoreRule } from '../../domain/model/rules';
import { isDeleted } from '../../domain/data/deleted';
import { sameValue } from '../../domain/data/values';
import { clean, parseBool } from '../../domain/util/text';
import { workRefusal } from '../../domain/work/messages';
import { lineChain, lineLabel, lineOwnLabel, type WorkContext } from '../../domain/work/model';
import type { PeopleOptions } from '../../domain/work/options';
import { personProblem, placeText, primaryAfterLeave, primaryAfterWrite, resolveScope, roleAccepts, scopeLoses, scopeRefusal, type Place } from '../../domain/work/people';
import { contextOf, type WorkServices } from './context';

type Assignments = NonNullable<PeopleOptions['assignments']>;

/** The level an assignment is held at: the deepest level whose field is filled. */
export function assignmentLevel(ctx: WorkContext, options: Assignments, rec: Record<string, unknown>): { key: string; id: string } | undefined {
  for (let i = ctx.levels.length - 1; i >= 0; i--) {
    const field = options.lineFields[ctx.levels[i]!.key];
    const id = field ? clean(rec[field]) : '';
    if (id !== '') return { key: ctx.levels[i]!.key, id };
  }
  return undefined;
}

const holdingKey = (ctx: WorkContext, options: Assignments, rec: Record<string, unknown>): string => {
  const level = assignmentLevel(ctx, options, rec);
  return `${level?.key ?? ''}\u0000${level?.id ?? ''}\u0000${clean(rec[options.fields.role])}`;
};

/** The assignments that hold the same role on the same line, in the order of the table. */
function holdingsLike(ctx: WorkContext, options: Assignments, rec: Record<string, unknown>): Rec[] {
  const key = holdingKey(ctx, options, rec);
  return ctx.reader.table(options.entity).find(options.fields.role, rec[options.fields.role]).filter((other) => holdingKey(ctx, options, other) === key);
}

const isPrimary = (options: Assignments, rec: Record<string, unknown>): boolean => (options.fields.primary ? parseBool(rec[options.fields.primary]) : false);

function roleRecord(reader: Reader, people: PeopleOptions, roleId: unknown): Rec | undefined {
  return people.roles ? reader.table(people.roles.entity).get(clean(roleId)) : undefined;
}

/** R-SCH-11, R-SCH-47: roles and assignments. */
export function peopleRule(services: WorkServices): StoreRule {
  return {
    name: 'work.people',
    onWrite(write) {
      const ctx = contextOf(services, write.reader);
      const people = ctx?.options.people;
      if (!ctx || !people) return;
      const levelKeys = ctx.levels.map((level) => level.key);
      if (people.roles?.fields.scope && write.entity === people.roles.entity) {
        const field = people.roles.fields.scope;
        const any = people.roles.anyScope;
        const scope = resolveScope(write.after[field], levelKeys, any);
        if (scope === null) return workRefusal('WORK_ROLE_SCOPE_UNKNOWN', { scope: clean(write.after[field]), scopes: [...levelKeys, any].join(', ') }, { field });
        if (!write.before || !people.assignments || sameValue(write.before[field], write.after[field])) return;
        // R-SCH-47: no assignment may be left with a role that no longer accepts its level.
        const options = people.assignments;
        const places: Place[] = [];
        for (const rec of ctx.reader.table(options.entity).find(options.fields.role, write.after.id)) {
          const level = assignmentLevel(ctx, options, rec);
          if (!level || !scopeLoses(write.before[field], scope, level.key, levelKeys, any)) continue;
          const def = ctx.levels.find((candidate) => candidate.key === level.key)!;
          const target = ctx.reader.table(def.entity).get(level.id);
          const deleted = !target || ctx.reader.isHidden(def.entity, level.id) || isDeleted(target);
          const label = placeText(lineLabel(ctx, { level: def, id: level.id }), deleted);
          if (!places.some((place) => place.label === label)) places.push({ label, deleted });
        }
        const lost = ctx.levels.find((level) => level.key !== scope && places.length > 0);
        const refusal = scopeRefusal(
          clean(people.roles.fields.code ? write.after[people.roles.fields.code] : write.after.id), services.lists.label(ctx.reader.entityDef(write.entity)?.fields.find((f) => f.key === field)?.list ?? '', scope) || scope,
          `${lost?.label ?? 'line'}(s)`, places, (people.roles.restoreHint ?? ' A deleted {line} must first be restored.').replace('{line}', lost?.label ?? 'line'),
        );
        if (refusal) return { ...refusal, field, params: { ...refusal.params, variant: scope } };
      }
      if (people.assignments && write.entity === people.assignments.entity) {
        const options = people.assignments;
        const level = assignmentLevel(ctx, options, write.after);
        const role = roleRecord(ctx.reader, people, write.after[options.fields.role]);
        if (level && role && people.roles?.fields.scope && !roleAccepts(role[people.roles.fields.scope], level.key, levelKeys, people.roles.anyScope)) {
          // `variant`, `level`: a pack words the refusal by the level asked ("cannot be held on a PN Level").
          return workRefusal('WORK_ROLE_SCOPE', { role: clean(people.roles.fields.code ? role[people.roles.fields.code] : role.id), level: level.key, variant: level.key }, { field: options.fields.role });
        }
        // R-CFG-13 (Ref_Roles.AssignmentProblem): a line named with the line above it is one of ITS lines - a PN Level
        // of the project of the assignment, never of another one. An archive brings its rows back as stored.
        const moved = !write.before || Object.values(options.lineFields).some((field) => !sameValue(write.before![field], write.after[field]));
        if (level && moved && !write.gesture.asStored) {
          const def = ctx.levels.find((candidate) => candidate.key === level.key)!;
          const chain = lineChain(ctx, { level: def, id: level.id });
          for (const held of chain.slice(0, -1)) {
            const field = options.lineFields[held.level.key];
            const named = field ? clean(write.after[field]) : '';
            if (named === '' || named === held.rec.id) continue;
            const above = { level: held.level, id: named };
            return workRefusal('WORK_ASSIGNMENT_OTHER_LINE', {
              line: lineLabel(ctx, { level: def, id: level.id }), key: chain.map((part) => lineOwnLabel(ctx, { level: part.level, id: part.rec.id })).join('|'),
              above: lineOwnLabel(ctx, above), variant: level.key,
            }, { field: options.lineFields[level.key] });
          }
        }
        const twin = holdingsLike(ctx, options, write.after).find((other) => other.id !== write.after.id && sameValue(other[options.fields.person], write.after[options.fields.person]));
        if (twin) return workRefusal('WORK_ASSIGNMENT_DUPLICATE', { role: clean(role && people.roles?.fields.code ? role[people.roles.fields.code] : write.after[options.fields.role]) }, { field: options.fields.person });
      }
      if (people.persons && write.entity === people.persons.entity) {
        const fields = people.persons.fields;
        if (!fields.firstName && !fields.lastName) return;
        const refusal = personProblem(fields.firstName ? write.after[fields.firstName] : '', fields.lastName ? write.after[fields.lastName] : '', fields.email ? write.after[fields.email] : '');
        if (refusal) return { ...refusal, field: refusal.code === 'WORK_EMAIL' ? fields.email : fields.lastName ?? fields.firstName };
      }
    },
    afterWrite(write) {
      const ctx = contextOf(services, write.reader);
      const options = ctx?.options.people?.assignments;
      if (!ctx || !options?.fields.primary || write.entity !== options.entity) return;
      const primary = options.fields.primary;
      const holdings = holdingsLike(ctx, options, write.after).map((rec) => ({ id: rec.id, primary: isPrimary(options, rec) }));
      for (const [id, value] of primaryAfterWrite(holdings, { id: write.after.id, primary: isPrimary(options, write.after) })) {
        write.writer.update(options.entity, id, { [primary]: value });
      }
      // The holder that moved away leaves a place: the first holder left there becomes the primary one.
      if (write.before && isPrimary(options, write.before) && holdingKey(ctx, options, write.before) !== holdingKey(ctx, options, write.after)) {
        const next = primaryAfterLeave(holdingsLike(ctx, options, write.before).map((rec) => ({ id: rec.id, primary: isPrimary(options, rec) })));
        if (next) write.writer.update(options.entity, next, { [primary]: true });
      }
    },
    afterRemove(removal) {
      const ctx = contextOf(services, removal.reader);
      const options = ctx?.options.people?.assignments;
      if (!ctx || !options?.fields.primary || removal.entity !== options.entity || !isPrimary(options, removal.rec)) return;
      const next = primaryAfterLeave(holdingsLike(ctx, options, removal.rec).map((rec) => ({ id: rec.id, primary: isPrimary(options, rec) })));
      if (next) removal.writer.update(options.entity, next, { [options.fields.primary]: true });
    },
  };
}
