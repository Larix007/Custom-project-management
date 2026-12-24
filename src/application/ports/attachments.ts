// The ports of the files a workspace keeps beside its records (documents,
// quotes, any attachment): where their content is stored on the device, how a
// file is picked and shown, how several files travel as one archive, and how
// the tables of a workbook are read. The browser adapters use IndexedDB, a
// file input, a new tab and a zip; another host plugs its own.
import type { Result } from '../../domain/model/records';

/** A file as the library keeps it: found by its filed path, case aside. */
export interface StoredFile {
  /** The path it is filed under, as written: `<container>\<folder>\<name>`. */
  path: string;
  name: string;
  /** The media type the browser gave, "" when unknown. */
  type: string;
  storedOn: string;
  bytes: Uint8Array;
}

/** What the library says of a file without reading its content. */
export interface StoredFileInfo {
  key: string;
  path: string;
  size: number;
  storedOn: string;
}

/** The content of the files, kept on the device beside the workspace. */
export interface AttachmentStorage {
  /** False when the device offers no lasting storage for files. */
  readonly available: boolean;
  list(): Promise<StoredFileInfo[]>;
  get(key: string): Promise<StoredFile | null>;
  put(key: string, file: StoredFile): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface PickedBytes {
  name: string;
  type: string;
  bytes: Uint8Array;
}

/** One file of an archive: its path inside it and its content. */
export interface BundleEntry {
  path: string;
  bytes: Uint8Array;
}

/** Several files as one (a zip), and back. */
export interface BundleCodec {
  pack(entries: readonly BundleEntry[]): Uint8Array;
  /** Refused when the bytes are not an archive this codec reads. */
  unpack(bytes: Uint8Array): Result<BundleEntry[]>;
  /** True when the bytes start as an archive of this codec. */
  recognises(bytes: Uint8Array): boolean;
}

/** One table of a workbook: its name, its headers, its rows of cells (text, number, boolean or null). */
export interface WorkbookTable {
  name: string;
  headers: string[];
  rows: unknown[][];
}

export interface WorkbookContent {
  tables: WorkbookTable[];
  /** The names defined in the workbook that hold a constant: name → its text. */
  names: Record<string, string>;
}

export interface DocumentGateway {
  files: AttachmentStorage;
  bundles: BundleCodec;
  /** Lets the user pick one file; resolves with its content, or null when nothing is picked. */
  pickBytes(accept: string): Promise<PickedBytes | null>;
  /** Shows a stored file to the user (a new tab, or a download when the browser cannot show it). */
  show(file: StoredFile): void;
  /** Opens the address of a page in the browser. */
  openLink(url: string): void;
  /** Reads the tables and the defined names of a workbook (.xlsx, .xlsm). */
  readWorkbook(bytes: Uint8Array): Result<WorkbookContent>;
}
