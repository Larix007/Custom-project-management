// New identifiers from the random source of the machine (R-DAT-04).
import type { IdGenerator } from '../../application/ports/system';
import { uuid, type RandomBytes } from '../../domain/util/ids';

/** The random bytes of the platform's cryptography; a plain random number where there is none. */
export const systemRandomBytes: RandomBytes = (count) => {
  const bytes = new Uint8Array(count);
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?(array: Uint8Array): Uint8Array } }).crypto;
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < count; i++) bytes[i] = Math.floor(Math.random() * 256);
  return bytes;
};

export const systemUuid: IdGenerator = () => uuid(systemRandomBytes);
