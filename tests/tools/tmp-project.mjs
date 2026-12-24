// Temporary project folders for the parity tool tests (plain Node file access,
// kept out of the TypeScript sources because the project ships no Node typings).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Creates an empty temporary project root and returns its path. */
export function createProject() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'parity-'));
}

/** Writes a text file, creating its folders. */
export function putFile(root, file, text) {
  const full = path.join(root, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text, 'utf8');
}

export function readFile(root, file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

export function removeProject(root) {
  if (root) fs.rmSync(root, { recursive: true, force: true });
}
