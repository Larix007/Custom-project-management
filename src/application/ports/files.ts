// The files port: handing a text to the user as a file, and reading the text
// of a file the user picks. The browser adapter uses a download and a file
// input; another host (desktop shell, server) plugs its own.

export interface PickedFile {
  name: string;
  text: string;
}

export interface FileGateway {
  /** Hands a text to the user as a file of that name. */
  saveText(fileName: string, text: string, type?: string): void;
  /** Hands binary content (a workbook) to the user as a file of that name. */
  saveBytes(fileName: string, bytes: Uint8Array, type: string): void;
  /** Lets the user pick one file; resolves with its text, or null when nothing is picked. */
  pickText(accept: string): Promise<PickedFile | null>;
}
