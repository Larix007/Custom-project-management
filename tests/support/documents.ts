// The files of the documents for the tests: kept in memory, picked from what
// the test hands over, shown and opened into lists the test reads.
import type { DocumentGateway, PickedBytes, StoredFile } from '../../src/application/ports/attachments';
import { memoryAttachments } from '../../src/infrastructure/documents/attachment-storage';
import { zipBundles } from '../../src/infrastructure/documents/bundles';
import { readWorkbookTables } from '../../src/infrastructure/documents/workbook-tables';

export interface TestDocuments extends DocumentGateway {
  /** What the next pick gives (null: the user picks nothing). */
  picked: PickedBytes | null;
  shown: StoredFile[];
  opened: string[];
}

export function testDocuments(): TestDocuments {
  const gateway: TestDocuments = {
    files: memoryAttachments(), bundles: zipBundles, picked: null, shown: [], opened: [],
    pickBytes: async () => gateway.picked,
    show: (file) => void gateway.shown.push(file),
    openLink: (url) => void gateway.opened.push(url),
    readWorkbook: readWorkbookTables,
  };
  return gateway;
}

export const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);
