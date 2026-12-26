// Several files as one zip (the archive of a project with the files of its
// documents, the export of a workspace with its library), and back.
import { unzipSync, zipSync } from 'fflate';
import type { BundleCodec, BundleEntry } from '../../application/ports/attachments';
import { ok, refused } from '../../domain/model/records';

export const zipBundles: BundleCodec = {
  pack(entries: readonly BundleEntry[]): Uint8Array {
    const files: Record<string, Uint8Array> = {};
    for (const entry of entries) files[entry.path] = entry.bytes;
    return zipSync(files, { level: 6 });
  },
  unpack(bytes: Uint8Array) {
    try {
      const files = unzipSync(bytes);
      return ok(Object.entries(files).filter(([path]) => !path.endsWith('/')).map(([path, content]) => ({ path, bytes: content })));
    } catch (error) {
      return refused({ code: 'BUNDLE_UNREADABLE', message: `The file is not a zip archive that can be read (${error instanceof Error ? error.message : String(error)}).`, params: { problem: error instanceof Error ? error.message : String(error) } });
    }
  },
  // "PK\x03\x04": the signature of the first file of a zip.
  recognises: (bytes: Uint8Array): boolean => bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04,
};
