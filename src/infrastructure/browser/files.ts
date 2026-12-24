// Files in a browser: a text or a workbook is handed over as a download, a file is read
// through a file input the user answers.
import type { FileGateway, PickedFile } from '../../application/ports/files';

/** Hands a content to the browser as a downloaded file. */
function download(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lets the user pick one file; resolves with its text, or null when nothing is picked. */
function pickText(accept: string): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) resolve(null);
      else file.text().then((text) => resolve({ name: file.name, text }), () => resolve(null));
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}

function saveText(fileName: string, text: string, type = 'application/json'): void {
  download(fileName, new Blob([text], { type }));
}

function saveBytes(fileName: string, bytes: Uint8Array, type: string): void {
  // A copy: the blob must not follow a buffer the caller may reuse.
  download(fileName, new Blob([bytes.slice().buffer as ArrayBuffer], { type }));
}

export const browserFiles: FileGateway = { saveText, saveBytes, pickText };
