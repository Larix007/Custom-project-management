// Proves that a view folder can be taken out of the application (architecture
// § 8 bis C): copies src/ to a temporary project, removes the folder and the
// lines of the composition root that plug it in, then type-checks and bundles
// what is left. Plain Node file access, kept out of the TypeScript sources
// because the project ships no Node typings.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The folders of src/ui/views. */
export function viewFolders() {
  return fs.readdirSync(path.join(root, 'src/ui/views'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

function run(file, args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [file, ...args], { cwd: root, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, output: `${stdout}${stderr}`.trim() });
    });
  });
}

/**
 * Builds the application without one view folder. `removedLines` are the
 * lines taken out of src/main.tsx: the import of the folder and its entry in
 * the list of features.
 */
export async function buildWithoutView(view) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'jalons-view-'));
  try {
    fs.cpSync(path.join(root, 'src'), path.join(project, 'src'), { recursive: true });
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(project, 'node_modules'), 'dir');
    fs.rmSync(path.join(project, 'src/ui/views', view), { recursive: true });

    const mainFile = path.join(project, 'src/main.tsx');
    const lines = fs.readFileSync(mainFile, 'utf8').split('\n');
    const importLine = lines.find((line) => line.includes(`/ui/views/${view}/`)) ?? '';
    const name = /\bregister as (\w+)\b/.exec(importLine)?.[1];
    const removedLines = lines.filter((line) => line === importLine || (name !== undefined && line.trim() === `${name},`));
    fs.writeFileSync(mainFile, lines.filter((line) => !removedLines.includes(line)).join('\n'), 'utf8');

    fs.writeFileSync(path.join(project, 'tsconfig.json'), JSON.stringify({ extends: path.join(root, 'tsconfig.json'), include: ['src'] }), 'utf8');
    const typecheck = await run(path.join(root, 'node_modules/typescript/bin/tsc'), ['--noEmit', '-p', project]);

    let bundle;
    try {
      const result = await build({
        absWorkingDir: project, entryPoints: ['src/main.tsx'], bundle: true, write: false, outdir: 'dist', format: 'iife',
        platform: 'browser', target: ['es2022'], jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'silent',
        loader: { '.svg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl' },
      });
      const js = result.outputFiles.find((file) => file.path.endsWith('.js'))?.text ?? '';
      bundle = { ok: js.length > 0, output: '' };
    } catch (error) {
      bundle = { ok: false, output: String(error?.message ?? error) };
    }
    return { removedLines: removedLines.map((line) => line.trim()), typecheck, bundle };
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
}
