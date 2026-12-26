// Ports to what the machine provides (architecture § 8 bis C): the time, the
// identity of the user, new identifiers and a small memory kept on the
// device. The infrastructure implements them; tests inject their own.

/** Current instant as an ISO-8601 UTC timestamp ("2026-11-07T14:05:09Z"). */
export type Clock = () => string;
/** Name of the current user, written in the audit stamps. */
export type UserProvider = () => string;
/** A new identifier (UUID version 4, lower case). */
export type IdGenerator = () => string;

/** A few texts kept on this device, outside the workspace (the name of the user, the theme). */
export interface DeviceMemory {
  /** The text kept under the key, null when there is none or when the device refuses. */
  get(key: string): string | null;
  /** Keeps the text; a device that refuses keeps it for the session at most. */
  set(key: string, value: string): void;
  /** The keys kept, where the device can list them: what a profile takes along when it is duplicated or exported. */
  keys?(): string[];
}

/** The identity of the user of this device: a name, asked once. */
export interface Identity {
  name: UserProvider;
  set(name: string): void;
}
