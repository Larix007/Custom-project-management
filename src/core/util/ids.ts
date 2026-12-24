// Identifiers (R-DAT-03..05): UUID v4 in lower case, prefixed sequences
// (highest + 1, never renumbered nor reused), derived ids, free names.

export type RandomBytes = (count: number) => Uint8Array;

const defaultRandomBytes: RandomBytes = (count) => {
  const bytes = new Uint8Array(count);
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?(array: Uint8Array): Uint8Array } }).crypto;
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < count; i++) bytes[i] = Math.floor(Math.random() * 256);
  return bytes;
};

/** A UUID version 4: 36 characters, lower case (R-DAT-04). */
export function uuid(randomBytes: RandomBytes = defaultRandomBytes): string {
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-` +
    `${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
}

export const MAX_ID_ATTEMPTS = 20;

/**
 * A UUID that `exists` does not know: up to 20 tries, then an error
 * "No unique id could be generated for <table>." (R-DAT-04).
 */
export function uniqueUuid(
  exists: (id: string) => boolean, table: string, generate: () => string = uuid,
): string {
  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    const id = generate();
    if (!exists(id)) return id;
  }
  throw new Error(`No unique id could be generated for ${table}.`);
}

export interface SequenceOptions {
  /** Width of the number, zero padded (2 gives "01"; a higher number is written whole). */
  pad?: number;
  /** The number is never below this one (stage ids never go under S07, R-DAT-05). */
  floor?: number;
}

/**
 * Prefix + (highest existing number + 1): "TPL-01", "VW-12", "S07". Ids that
 * do not read as prefix + digits are ignored; the prefix is compared without case.
 */
export function nextSequenceId(prefix: string, existing: Iterable<string>, opts: SequenceOptions = {}): string {
  const pad = opts.pad ?? 2;
  let highest = (opts.floor ?? 1) - 1;
  const wantedPrefix = prefix.toUpperCase();
  for (const id of existing) {
    const text = id.trim().toUpperCase();
    if (!text.startsWith(wantedPrefix)) continue;
    const digits = text.slice(wantedPrefix.length);
    if (!/^\d{1,9}$/.test(digits)) continue;
    highest = Math.max(highest, Number(digits));
  }
  return prefix + String(highest + 1).padStart(pad, '0');
}

/** "<parent id>-NN": the next rank among the ids already derived from the parent (R-DAT-05). */
export function nextDerivedId(parentId: string, existing: Iterable<string>, pad = 2): string {
  return nextSequenceId(`${parentId}-`, existing, { pad });
}

/**
 * `base` when no taken name bears it (case and edge spaces aside), else
 * "base (2)", "base (3)"… (Tracker Dom_Rules.FreeName).
 */
export function freeName(base: string, taken: Iterable<string>): string {
  const used = new Set<string>();
  for (const name of taken) used.add(name.trim().toLowerCase());
  const wanted = base.trim();
  let candidate = wanted;
  for (let suffix = 2; used.has(candidate.toLowerCase()); suffix++) candidate = `${wanted} (${suffix})`;
  return candidate;
}
