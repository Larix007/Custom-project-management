// What the referential screens read of the pack: the groups of the navigation
// and the entities they hold. Nothing is hard-coded: an entity of class
// "reference" is a referential, the pack only arranges them (feature "referentials").
import type { EntityDef } from '../../domain/model/schema';
import { REFERENTIALS_FEATURE, type ReferentialOptions } from '../../domain/referentials/options';
import type { KernelServices } from '../ports/services';

export type ReferentialServices = Pick<KernelServices, 'store' | 'config' | 'lists'>;

export function referentialOptions(services: Pick<KernelServices, 'config'>): ReferentialOptions {
  return services.config.feature<ReferentialOptions>(REFERENTIALS_FEATURE) ?? {};
}

export interface GroupView { id: string; label: string; entities: EntityDef[] }

export const OTHER_GROUP = 'other';

/** The groups in the order of the pack; the reference entities no group names come last. */
export function referentialGroups(services: Pick<KernelServices, 'config'>, otherLabel = 'Other'): GroupView[] {
  const options = referentialOptions(services);
  const hidden = new Set(options.hidden ?? []);
  const entities = services.config.pack().entities;
  const byKey = new Map(entities.map((def) => [def.key, def]));
  const placed = new Set<string>();
  const groups: GroupView[] = [];
  for (const group of options.groups ?? []) {
    const defs = group.entities.map((key) => byKey.get(key)).filter((def): def is EntityDef => def !== undefined && !hidden.has(def.key));
    defs.forEach((def) => placed.add(def.key));
    if (defs.length > 0) groups.push({ id: group.id, label: group.label, entities: defs });
  }
  const others = entities.filter((def) => def.class === 'reference' && !placed.has(def.key) && !hidden.has(def.key));
  if (others.length > 0) groups.push({ id: OTHER_GROUP, label: otherLabel, entities: others });
  return groups;
}

/** True when the screens show the entity. */
export function isReferential(services: Pick<KernelServices, 'config'>, entity: string): boolean {
  return referentialGroups(services).some((group) => group.entities.some((def) => def.key === entity));
}
