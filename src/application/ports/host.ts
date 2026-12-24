// The host port: what the application asks of the machine it runs on beside
// storing and files — which build it is, how much room the storage has left,
// a timer for the diagnostics and the printing of the page. The browser
// adapter answers; a test or another host plugs its own.

/** The build of the application: embedded in the single file when it is built (R-APP-62). */
export interface BuildInfo {
  /** Semantic version "1.2.3"; "0.0.0" for a build that names none. */
  version: string;
  /** When it was built, ISO-8601; '' when unknown. */
  date: string;
}

/** What the storage of the device holds and may hold, in bytes. */
export interface StorageUsage {
  used: number;
  /** 0 when the device does not say. */
  quota: number;
}

export interface HostGateway {
  build: BuildInfo;
  /** The room used and offered by the storage of the device; null when the device does not say. */
  usage(): Promise<StorageUsage | null>;
  /** Milliseconds on a clock that only goes forward: what a duration is measured with. */
  now(): number;
  /** Opens the printing of the page shown. */
  print(): void;
  /** The size in bytes a text takes once stored. */
  sizeOf(text: string): number;
  /**
   * Claims the writing of the workspace stored on this device for as long as
   * the page lives (R-APP-07: one writer at a time). False when another
   * window holds it. Absent: nothing can be claimed, the page writes.
   */
  claimWriter?(): Promise<boolean>;
}
