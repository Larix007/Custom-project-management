// The counts a guide names, read from the data: living records of an entity
// that match conditions, with or without records pointing to them.
import type { Reader } from '../model/reading';
import { matches } from '../util/conditions';
import { normalizeCode } from '../util/text';
import type { Metric, MetricLink } from './model';

function linked(reader: Reader, link: MetricLink): Set<string> {
  const ids = new Set<string>();
  for (const rec of reader.table(link.entity).all()) {
    if (reader.isHidden(link.entity, rec.id) || !matches(rec, link.where)) continue;
    const value = rec[link.field];
    for (const id of Array.isArray(value) ? value : [value]) if (typeof id === 'string' && id !== '') ids.add(link.by ? normalizeCode(id) : id);
  }
  return ids;
}

const keyOf = (rec: Record<string, unknown>, link: MetricLink | undefined): string => (link?.by ? normalizeCode(rec[link.by]) : String(rec.id));

/** The ids a metric counts. An entity the workspace does not have counts nothing. */
export function metricIds(reader: Reader, metric: Metric): string[] {
  if (!reader.entityDef(metric.entity)) return [];
  const having = metric.with && reader.entityDef(metric.with.entity) ? linked(reader, metric.with) : undefined;
  const lacking = metric.without && reader.entityDef(metric.without.entity) ? linked(reader, metric.without) : undefined;
  return reader.table(metric.entity).all()
    .filter((rec) => !reader.isHidden(metric.entity, rec.id) && matches(rec, metric.where))
    .filter((rec) => (!having || having.has(keyOf(rec, metric.with))) && (!lacking || !lacking.has(keyOf(rec, metric.without))) && (metric.with === undefined || having !== undefined))
    .map((rec) => rec.id);
}

export function metricValues(reader: Reader, metrics: Readonly<Record<string, Metric>> | undefined): Record<string, number> {
  const values: Record<string, number> = {};
  for (const [name, metric] of Object.entries(metrics ?? {})) values[name] = metricIds(reader, metric).length;
  return values;
}
