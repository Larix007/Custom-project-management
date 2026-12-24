// The files of the documents in a browser: picked with a file input, kept in a
// database of the browser, shown in a new tab (or downloaded), zipped with
// fflate. Another host (desktop shell, server) plugs its own gateway.
import type { DocumentGateway, PickedBytes, StoredFile } from '../../application/ports/attachments';
import { indexedDbAttachments } from './attachment-storage';
import { zipBundles } from './bundles';
import { readWorkbookTables } from './workbook-tables';

function pickBytes(accept: string): Promise<PickedBytes | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept.length > 0) input.accept = accept;
    input.style.display = 'none';
    input.dataset.testid = 'documents-file-input';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) resolve(null);
      else file.arrayBuffer().then((buffer) => resolve({ name: file.name, type: file.type, bytes: new Uint8Array(buffer) }), () => resolve(null));
    });
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    document.body.appendChild(input);
    input.click();
  });
}

/** The types a browser shows itself; anything else is handed as a download (never run in the page). */
const SHOWN = /^(image\/(png|jpeg|gif|webp|bmp)|application\/pdf|text\/plain)$/;

function show(file: StoredFile): void {
  const shown = SHOWN.test(file.type);
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: shown ? file.type : 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  if (shown) { link.target = '_blank'; link.rel = 'noopener noreferrer'; } else link.download = file.name;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function openLink(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function browserDocuments(): DocumentGateway {
  return { files: indexedDbAttachments(), bundles: zipBundles, pickBytes, show, openLink, readWorkbook: readWorkbookTables };
}
